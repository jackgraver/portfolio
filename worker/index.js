// jackgraver.ca analytics: a tiny Cloudflare Worker + D1 database. This one file is the whole backend.
//
// What it stores (and nothing else): daily COUNTERS.
//   daily           views and "unique visitors" per UTC day
//   country_daily   unique visitors per country per day (2-letter code from Cloudflare)
//   event_daily     how often each component was used per day (e.g. "hover:github-graph")
//   referrer_daily  which site sent the visitor, hostname only (private, never in the public stats)
//
// No IP address, user-agent or cookie is ever stored. To count each visitor once per day we compute
//   hash = HMAC-SHA256(secret, day + ip + user-agent)
// and keep that hash in `seen` for the rest of that day only. The cron job below deletes it at the next
// UTC midnight, and the day is part of the hash, so hashes from different days can't be linked.
// "Unique" therefore means unique per day: someone who comes back next week counts again.
//
// Endpoints
//   POST /hit        {"e": "view" | "<kind>:<name>", "r": "<referrer hostname>"}   -> 204
//   GET  /stats      public aggregates (countries with fewer than MIN_COUNTRY visitors are folded into "other")
//   GET  /stats/raw  everything incl. events and referrers; needs  Authorization: Bearer <STATS_TOKEN>
//
// Config: wrangler.toml (ALLOWED_ORIGINS, D1 binding, cron) and two secrets, SALT_SECRET and STATS_TOKEN.

const MIN_COUNTRY = 1; // public stats: a country needs this many visitors before it is named (1 = name every country)
const MAX_HITS_PER_DAY = 300; // per visitor; anything past this is ignored (rate limit)
const BOT = /bot|crawl|spider|slurp|headless|curl|wget|python|node-fetch|axios|preview|monitor|lighthouse/i;
const EVENT = /^[a-z]{2,12}:[a-z0-9-]{1,32}$/; // e.g. click:resume, hover:project-cs2c

const day = (d = new Date()) => d.toISOString().slice(0, 10);

/** The Origin header, if it is one of ours. */
function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  const ok = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim());
  return origin && ok.includes(origin) ? origin : null;
}

const cors = (origin) => ({
  "Access-Control-Allow-Origin": origin || "null",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  Vary: "Origin",
});

async function visitorHash(env, today, ip, ua) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SALT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${today}|${ip}|${ua}`));
  return [...new Uint8Array(sig).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hit(request, env, origin) {
  const ua = request.headers.get("User-Agent") || "";
  if (!origin || !ua || BOT.test(ua)) return new Response(null, { status: 204 }); // not a real browser on our site: ignore quietly

  let body;
  try {
    const text = await request.text();
    if (text.length > 512) return new Response(null, { status: 204 });
    body = JSON.parse(text);
  } catch {
    return new Response("bad request", { status: 400 });
  }
  const name = body?.e;
  if (name !== "view" && !(typeof name === "string" && EVENT.test(name))) return new Response("bad event", { status: 400 });

  const today = day();
  const country = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "XX";
  const h = await visitorHash(env, today, request.headers.get("CF-Connecting-IP") || "", ua);

  // One query does the dedupe and the rate limit: n is how many hits this visitor has made today.
  const { n } = await env.DB.prepare("INSERT INTO seen (day, h, n) VALUES (?, ?, 1) ON CONFLICT (day, h) DO UPDATE SET n = n + 1 RETURNING n").bind(today, h).first();
  if (n > MAX_HITS_PER_DAY) return new Response(null, { status: 204 });
  const first = n === 1; // first hit from this visitor today

  const up = (sql, ...args) => env.DB.prepare(sql).bind(...args);
  const stmts = [];
  if (name === "view" || first) {
    stmts.push(up("INSERT INTO daily (day, views, uniques) VALUES (?, ?, ?) ON CONFLICT (day) DO UPDATE SET views = views + excluded.views, uniques = uniques + excluded.uniques", today, name === "view" ? 1 : 0, first ? 1 : 0));
  }
  if (first) {
    stmts.push(up("INSERT INTO country_daily (day, country, uniques) VALUES (?, ?, 1) ON CONFLICT (day, country) DO UPDATE SET uniques = uniques + 1", today, country));
  }
  if (name === "view") {
    const ref = typeof body.r === "string" ? body.r.toLowerCase() : "";
    if (/^[a-z0-9.-]{3,60}$/.test(ref) && !/(^|\.)jackgraver\.ca$/.test(ref)) {
      stmts.push(up("INSERT INTO referrer_daily (day, host, n) VALUES (?, ?, 1) ON CONFLICT (day, host) DO UPDATE SET n = n + 1", today, ref));
    }
  } else {
    stmts.push(up("INSERT INTO event_daily (day, name, n) VALUES (?, ?, 1) ON CONFLICT (day, name) DO UPDATE SET n = n + 1", today, name));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return new Response(null, { status: 204 });
}

async function stats(env, raw) {
  const since = day(new Date(Date.now() - 29 * 864e5));
  const [totals, days, countries, first] = await Promise.all([
    env.DB.prepare("SELECT COALESCE(SUM(views), 0) AS views, COALESCE(SUM(uniques), 0) AS visitors FROM daily").first(),
    env.DB.prepare("SELECT day, views, uniques FROM daily WHERE day >= ? ORDER BY day").bind(since).all(),
    env.DB.prepare("SELECT country, SUM(uniques) AS n FROM country_daily GROUP BY country ORDER BY n DESC").all(),
    env.DB.prepare("SELECT MIN(day) AS d FROM daily").first(),
  ]);

  const shown = [];
  let other = 0;
  for (const c of countries.results) (raw || c.n >= MIN_COUNTRY ? shown.push(c) : (other += c.n));
  if (other) shown.push({ country: "other", n: other });

  const out = { since: first.d, totals, days: days.results, countries: shown };
  if (raw) {
    out.events = (await env.DB.prepare("SELECT name, SUM(n) AS n FROM event_daily GROUP BY name ORDER BY n DESC").all()).results;
    out.referrers = (await env.DB.prepare("SELECT host, SUM(n) AS n FROM referrer_daily GROUP BY host ORDER BY n DESC LIMIT 50").all()).results;
  }
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);
    const json = (data, extra = {}) =>
      new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", ...cors(origin), ...extra } });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });

    try {
      if (url.pathname === "/hit" && request.method === "POST") {
        const res = await hit(request, env, origin);
        for (const [k, v] of Object.entries(cors(origin))) res.headers.set(k, v);
        return res;
      }
      if (url.pathname === "/stats" && request.method === "GET") {
        return json(await stats(env, false), { "Cache-Control": "public, max-age=60" });
      }
      if (url.pathname === "/stats/raw" && request.method === "GET") {
        const given = request.headers.get("Authorization") || "";
        const want = `Bearer ${env.STATS_TOKEN}`;
        if (!env.STATS_TOKEN || given.length !== want.length || !crypto.subtle.timingSafeEqual(new TextEncoder().encode(given), new TextEncoder().encode(want))) {
          return new Response("unauthorized", { status: 401, headers: cors(origin) });
        }
        return json(await stats(env, true), { "Cache-Control": "no-store" });
      }
    } catch (err) {
      console.error(err);
      return new Response("error", { status: 500, headers: cors(origin) });
    }
    return new Response("not found", { status: 404 });
  },

  // Daily at 00:05 UTC: forget every visitor hash from before today.
  async scheduled(_event, env) {
    await env.DB.prepare("DELETE FROM seen WHERE day < ?").bind(day()).run();
  },
};
