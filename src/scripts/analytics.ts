// Privacy-friendly analytics, client side. The backend is worker/index.js (same repo); read it to see
// exactly what is stored: daily counters only, no cookies, no IPs, no per-visitor records.
//
// - track("name") sends one anonymous counter hit, at most once per page load per name.
// - Any element with data-track="click:resume" is counted when clicked, no other code needed.
// - The footer notice (components/AnalyticsNotice.astro) has the opt-out and the See stats link; this
//   file wires both, and fills the stats panel (components/StatsPanel.astro).
// - Opt-out lives in localStorage ("noTrack"); Do Not Track / Global Privacy Control are honoured too.
//   Visit any page with ?notrack once to opt your own browser out.

// The deployed Worker (worker/index.js). PUBLIC_ANALYTICS_URL in a local .env overrides it for dev;
// set it to an empty string to switch analytics (and the footer notice) off.
const ENDPOINT: string = (import.meta.env.PUBLIC_ANALYTICS_URL ?? "https://jackgraver-stats.jackhgraver.workers.dev").replace(/\/$/, "");
const KEY = "noTrack";

let flagged = false;
try {
  if (new URLSearchParams(location.search).has("notrack")) {
    localStorage.setItem(KEY, "1");
    const u = new URL(location.href);
    u.searchParams.delete("notrack");
    history.replaceState(null, "", u);
  }
  flagged = localStorage.getItem(KEY) === "1";
} catch {}

const browserSaysNo = () => navigator.doNotTrack === "1" || (navigator as any).globalPrivacyControl === true;
const optedOut = () => flagged || browserSaysNo();

const sent = new Set<string>();
/** Count one anonymous event. Silent no-op when analytics is off or the visitor opted out. */
export function track(name: string, extra?: Record<string, string>) {
  if (!ENDPOINT || optedOut() || sent.has(name)) return;
  sent.add(name);
  const body = JSON.stringify({ e: name, ...extra });
  // text/plain keeps it a "simple" cross-origin request (no preflight); the beacon survives page unloads.
  if (!navigator.sendBeacon?.(`${ENDPOINT}/hit`, new Blob([body], { type: "text/plain" }))) {
    fetch(`${ENDPOINT}/hit`, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => {});
  }
}

if (ENDPOINT) {
  // Page view, with the referring site's hostname (nothing else from the referrer).
  let r = "";
  try { r = document.referrer ? new URL(document.referrer).hostname : ""; } catch {}
  track("view", r ? { r } : undefined);

  // Bubble phase on purpose: if another handler already took the click (e.g. the first tap on a touch
  // device only opens a hover card), it called preventDefault and we don't count it as a click.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented) return;
    const el = (e.target as Element).closest<HTMLElement>("[data-track]");
    if (el) track(el.dataset.track!);
  });
}

// --- Footer notice: opt-out + stats link ----------------------------------------------------------
const notice = document.getElementById("notice");
const optBtn = document.getElementById("opt-out");
if (notice && optBtn) {
  if (!ENDPOINT) notice.hidden = true;
  const paint = () => {
    const off = optedOut();
    optBtn.textContent = off ? "[✓]" : "[Opt out future visits]";
    optBtn.setAttribute("aria-pressed", String(off));
    optBtn.title = browserSaysNo() ? "Your browser's Do Not Track setting is already respected" : off ? "Opted out. Click to opt back in" : "Stop counting my visits";
    (optBtn as HTMLButtonElement).disabled = browserSaysNo();
  };
  optBtn.addEventListener("click", () => {
    flagged = !flagged;
    try { flagged ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch {}
    paint();
  });
  paint();
}

// --- Stats panel ----------------------------------------------------------------------------------
type Stats = {
  since: string | null;
  totals: { views: number; visitors: number };
  days: { day: string; views: number; uniques: number }[];
  countries: { country: string; n: number }[];
};
let loaded = false;
const $ = (id: string) => document.getElementById(id);
const fmt = (n: number) => n.toLocaleString("en-CA");

/** Fetch and draw the public stats (once per page load; the Worker caches them for a minute). */
let pending: Promise<void> | undefined;
export function loadStats() {
  return (pending ??= fillStats().finally(() => { if (!loaded) pending = undefined; }));
}
async function fillStats() {
  const status = $("stats-status");
  if (!ENDPOINT) { if (status) status.textContent = "Stats aren't connected yet."; return; }
  try {
    const res = await fetch(`${ENDPOINT}/stats`);
    if (!res.ok) throw new Error(String(res.status));
    const s = (await res.json()) as Stats;
    loaded = true;
    if (status) status.hidden = true;

    $("st-views")!.textContent = fmt(s.totals.views);
    $("st-visitors")!.textContent = fmt(s.totals.visitors);
    $("st-since")!.textContent = s.since ?? "-";

    // Last 30 days as bars, oldest to newest; days with no hits are zero-height ticks.
    const byDay = new Map(s.days.map((d) => [d.day, d]));
    const bars: { day: string; views: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
      bars.push({ day, views: byDay.get(day)?.views ?? 0 });
    }
    const max = Math.max(1, ...bars.map((b) => b.views));
    $("st-trend")!.hidden = !bars.some((b) => b.views > 0); // nothing to chart: leave the section out
    const spark = $("st-spark")!;
    const trendLabel = $("st-trend-label")!;
    const trendDefault = "Last 30 days";
    const els = bars.map((b) => {
      const el = document.createElement("i");
      el.style.setProperty("--h", String(b.views / max));
      return el;
    });
    spark.replaceChildren(...els);
    // The bar under the pointer's x, so a finger can slide along the chart instead of hitting 8px bars
    let active: HTMLElement | null = null;
    const pick = (e: PointerEvent) => {
      const r = spark.getBoundingClientRect();
      const i = Math.min(bars.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * bars.length)));
      const b = bars[i];
      active?.classList.remove("on");
      active = els[i];
      active.classList.add("on");
      const when = new Date(`${b.day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
      trendLabel.textContent = `${when} · ${b.views} view${b.views === 1 ? "" : "s"}`;
    };
    spark.onpointerdown = pick;
    spark.onpointermove = pick;
    // Touch keeps the last day shown after the finger lifts
    spark.onpointerleave = (e) => {
      if (e.pointerType !== "mouse") return;
      active?.classList.remove("on");
      active = null;
      trendLabel.textContent = trendDefault;
    };
    // Keeps a scrub from also counting as a page swipe in index.astro
    spark.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });

    // Top three countries (the named ones: not "other" or unknown), as a short vertical list.
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const flag = (c: string) => String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
    const list = $("st-countries")!;
    const top = s.countries.filter((c) => /^[A-Z]{2}$/.test(c.country) && c.country !== "XX").slice(0, 3);
    list.replaceChildren(...top.map((c) => {
      const li = document.createElement("li");
      let label = c.country;
      try { label = names.of(c.country) ?? c.country; } catch {}
      li.innerHTML = `<span>${flag(c.country)}</span><span class="nm"></span><span class="ct">${fmt(c.n)}</span>`;
      li.querySelector(".nm")!.textContent = label;
      li.title = label; // on phones only the flag and count show
      return li;
    }));
    $("st-top")!.hidden = !top.length; // no country data: leave the whole section out
  } catch {
    if (status) status.textContent = "Couldn't load the stats right now.";
  }
}
