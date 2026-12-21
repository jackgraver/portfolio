// vpsm scene: three VPS hosts, each running mini-bot (the tiny Rust agent), are polled over SSH by a
// collector, and the apps' logs on them (caddy, the API, postgres) stream into the vpsm-logs TUI. vps-2's CPU climbs and it starts throwing errors; a filter
// narrows the log to those errors; the service restarts, the filter clears and everything settles.
//
// One GSAP timeline on repeat, absolute positions in seconds. Sparklines and cpu numbers are
// deterministic (a function of time, sampled into polylines), driven by one linear "clock" tween so
// pause() freezes everything and the loop is seamless.

import { gsap } from "gsap";
import { html, type SceneFactory, addStyles } from "./types";
import vpsmCss from "./vpsm.css?inline";
addStyles("vpsm", vpsmCss);

const LOOP = 17.8;
const WIN = 31, DX = 4, RATE = 3; // sparkline: 32 points visible, 4px apart, 3 new points / s
const N = WIN + Math.ceil(LOOP * RATE) + 4;
const LINE = 13; // log line height, px
const QUERY = "vps-2 err";
const HOSTS = ["vps-1", "vps-2", "vps-3"];
const FOOT = ["mini-bot · 41d", "mini-bot · 12d", "mini-bot · 7d"];
// The apps whose logs the panel reads; each line says which host and app it came from
const APPS = ["caddy", "st-api", "postgres"];
const BAR = 0.72; // log bar widths below are scaled by this, to leave room for the app column

const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// cpu % of each host at time τ (negative τ = history before the loop starts)
const CPU: ((t: number) => number)[] = [
  (t) => 21 + 7 * Math.sin(t * 1.7) + 3 * Math.sin(t * 4.1),
  (t) => {
    const k = smooth((t - 4.0) / 3.0) - smooth((t - 12.4) / 2.4); // 0 -> 1 -> 0
    return Math.min(99, 29 + 5 * Math.sin(t * 1.3) + 2 * Math.sin(t * 3.9) + 65 * k + 3 * Math.sin(t * 5.3) * k);
  },
  (t) => 34 + 9 * Math.sin(t * 1.1 + 1) + 4 * Math.sin(t * 3.3),
];
const VALS = CPU.map((f) => Array.from({ length: N }, (_, i) => Math.max(1, f((i - WIN) / RATE))));
const Y = (v: number) => 24 - v * 0.22;

// Connectors (card bottom -> collector top)
const WIRES: [number, number][][] = [
  [[86, 86], [86, 106], [240, 106], [240, 112]],
  [[240, 86], [240, 112]],
  [[394, 86], [394, 106], [240, 106], [240, 112]],
];
function along(pts: [number, number][], p: number): [number, number] {
  const seg = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]));
  let d = p * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const f = seg[i] ? Math.min(1, d / seg[i]) : 1, a = pts[i], b = pts[i + 1];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    d -= seg[i];
  }
  return pts[0];
}

type Level = "info" | "ok" | "warn" | "err";
const LV = { info: "INFO", ok: "OK", warn: "WARN", err: "ERR" };
// [time, host (0-2), app (APPS index), level, bar width, tag]
const LOG: [number, number, number, Level, number, string?][] = [
  [0.6, 0, 0, "info", 150], [1.5, 2, 2, "info", 110], [2.4, 1, 1, "info", 170], [3.2, 2, 2, "warn", 90, "disk 81%"],
  [4.0, 1, 0, "info", 130], [4.9, 0, 1, "info", 160], [5.6, 1, 1, "warn", 100, "p99 2.1s"], [6.5, 1, 0, "err", 120, "502"],
  [7.2, 0, 0, "info", 140], [7.7, 1, 0, "err", 80, "upstream timeout"], [8.4, 2, 2, "info", 170], [8.9, 1, 1, "err", 110, "worker OOM"],
  [11.2, 1, 1, "err", 90, "oom-killed"], [13.05, 1, 1, "ok", 100, "restarted"],
  [14.6, 2, 2, "info", 150], [15.5, 0, 0, "info", 120], [16.2, 1, 1, "info", 140],
];
const stamp = (t: number) => `14:02:${String(10 + Math.round(t * 2.2)).padStart(2, "0")}`;
const lineHtml = ([t, h, app, lv, w, tag]: (typeof LOG)[number]) =>
  `<div class="vm-ln k-${lv}"><span class="vm-tm">${stamp(t)}</span><span class="vm-hn">${HOSTS[h]}</span><span class="vm-app">${APPS[app]}</span><span class="vm-lv">${LV[lv]}</span><span class="bar" style="width:${Math.round(w * BAR)}px"></span>${tag ? `<em>${tag}</em>` : ""}</div>`;

const make: SceneFactory = (root, { reduced }) => {
  const el = html(`
    <div class="vm">
      ${HOSTS.map((h, i) => `
        <div class="vm-host" style="left:${16 + i * 154}px">
          <span class="vm-name">${h}</span>
          <span class="vm-ag"><u></u></span>
          <span class="vm-pc">cpu <b></b>%</span>
          <svg class="vm-spark" viewBox="0 0 124 26"><polyline points="${VALS[i].map((v, k) => `${k * DX},${Y(v).toFixed(1)}`).join(" ")}"/><circle cx="122" cy="12" r="2"/></svg>
          <span class="vm-foot">${FOOT[i]}</span>
          <div class="vm-halo"></div>
        </div>`).join("")}
      <svg class="vm-wires" viewBox="0 0 480 320">
        ${WIRES.map((w) => `<path d="M ${w.map((p) => p.join(" ")).join(" L ")}"/>`).join("")}
        ${HOSTS.map(() => `<circle r="2.5" cx="0" cy="0"/>`).join("")}
      </svg>
      <div class="vm-coll"><i></i><span>collector · ssh</span></div>
      <div class="vm-logs">
        <div class="vm-logs-h">vpsm-logs · app logs</div>
        <div class="vm-filter"><span class="vm-sl">/</span><span class="vm-ph">filter</span><span class="vm-q"></span><i class="vm-caret"></i></div>
        <div class="vm-lines">${LOG.map(lineHtml).join("")}</div>
      </div>
    </div>`);
  root.append(el);

  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const cards = [...el.querySelectorAll<HTMLElement>(".vm-host")];
  const hosts = cards.map((c, i) => ({
    card: c, pct: c.querySelector<HTMLElement>(".vm-pc b")!, foot: c.querySelector<HTMLElement>(".vm-foot")!,
    poly: c.querySelector("polyline")!, head: c.querySelector("circle")!, ring: c.querySelector<HTMLElement>(".vm-ag u")!,
    halo: c.querySelector<HTMLElement>(".vm-halo")!, n: -1, i,
  }));
  const packets = [...el.querySelectorAll<SVGCircleElement>(".vm-wires circle")];
  const collDot = $(".vm-coll i");
  const filter = $(".vm-filter"), q = $(".vm-q"), caret = $(".vm-caret");
  const lines = [...el.querySelectorAll<HTMLElement>(".vm-ln")];
  const idx = (pred: (l: (typeof LOG)[number]) => boolean) => LOG.map((l, i) => (pred(l) ? i : -1)).filter((i) => i >= 0);

  const clock = { t: 0 };
  const tick = () => {
    const x = WIN + RATE * clock.t;
    hosts.forEach((h) => {
      const v = VALS[h.i];
      h.poly.setAttribute("transform", `translate(${(-RATE * DX * clock.t).toFixed(2)} 0)`);
      const xe = x - 0.5, a = Math.floor(xe);
      h.head.setAttribute("cy", Y(v[a] + (v[a + 1] - v[a]) * (xe - a)).toFixed(2));
      const n = Math.round(v[Math.floor(x)]);
      if (n !== h.n) { h.n = n; h.pct.textContent = String(n); }
    });
  };

  const tl = gsap.timeline({ repeat: -1, paused: true });
  const call = (fn: () => void, at: number) => tl.call(fn, [], at);
  const host = (i: number, s: string, foot: string | null, at: number) =>
    call(() => { hosts[i].card.dataset.s = s; if (foot) hosts[i].foot.textContent = foot; }, at);
  const reveal = (k: number, at: number) =>
    tl.fromTo(lines[k], { height: 0, autoAlpha: 0 }, { height: LINE, autoAlpha: 1, duration: 0.3, ease: "power2.out", immediateRender: false }, at);
  const fold = (ks: number[], at: number, step = 0.04) =>
    ks.forEach((k, j) => tl.fromTo(lines[k], { height: LINE, autoAlpha: 1 }, { height: 0, autoAlpha: 0, duration: 0.35, ease: "power2.inOut", immediateRender: false }, at + j * step));
  const unfold = (ks: number[], at: number, step = 0.04) =>
    ks.forEach((k, j) => tl.fromTo(lines[k], { height: 0, autoAlpha: 0 }, { height: LINE, autoAlpha: 1, duration: 0.35, ease: "power2.out", immediateRender: false }, at + j * step));

  // --- reset (start of every loop) ------------------------------------------------------------
  tl.set(lines, { height: 0, autoAlpha: 0 }, 0);
  tl.set(hosts.map((h) => h.ring), { autoAlpha: 0 }, 0);
  tl.set(hosts.map((h) => h.halo), { autoAlpha: 0 }, 0);
  tl.set(packets, { autoAlpha: 0 }, 0);
  tl.set(caret, { autoAlpha: 0 }, 0);
  call(() => {
    clock.t = 0; hosts.forEach((h) => (h.n = -1)); tick();
    hosts.forEach((h, i) => { h.card.dataset.s = ""; h.foot.textContent = FOOT[i]; });
    lines.forEach((l) => l.classList.remove("hit"));
    q.textContent = ""; filter.dataset.s = "";
  }, 0.001);

  // --- clock: sparklines scroll and cpu numbers update, all from CPU[] ---------------------------
  tl.fromTo(clock, { t: 0 }, { t: LOOP, duration: LOOP, ease: "none", onUpdate: tick, immediateRender: false }, 0);
  tl.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, ease: "power2.out" }, 0);

  // --- agent pulses (each host a little out of phase) -------------------------------------------
  hosts.forEach((h, i) => {
    const s = 0.2 + i * 0.4;
    tl.fromTo(h.ring, { scale: 1, autoAlpha: 0.55 }, { scale: 2.8, autoAlpha: 0, duration: 1.2, ease: "power2.out", repeat: Math.floor((LOOP - 0.5 - s) / 1.2) - 1, immediateRender: false }, s);
  });

  // --- SSH pulls: a dot per host travels host -> collector every 2.4 s, staggered ----------------
  hosts.forEach((h, i) => {
    const prog = { p: 0 };
    for (let st = 0.9 + i * 0.8; st + 0.9 <= 17.0; st += 2.4) {
      tl.set(packets[i], { autoAlpha: 1 }, st);
      tl.fromTo(prog, { p: 0 }, {
        p: 1, duration: 0.9, ease: "power1.inOut", immediateRender: false,
        onUpdate: () => { const [x, y] = along(WIRES[i], prog.p); packets[i].setAttribute("cx", x.toFixed(1)); packets[i].setAttribute("cy", y.toFixed(1)); },
      }, st);
      tl.set(packets[i], { autoAlpha: 0 }, st + 0.9);
      tl.fromTo(collDot, { scale: 2 }, { scale: 1, duration: 0.35, ease: "power2.out", immediateRender: false }, st + 0.9);
    }
  });

  // --- 1. Steady state: log lines stream in ---------------------------------------------------------
  LOG.forEach(([t], k) => reveal(k, t));

  // --- 2. vps-2 climbs (cpu from CPU[1]), turns red and pulses ---------------------------------------
  host(1, "hot", "high cpu", 6.2);
  tl.fromTo(hosts[1].halo, { scale: 1, autoAlpha: 0.7 }, { scale: 1.07, autoAlpha: 0, duration: 0.95, ease: "power2.out", repeat: 5, immediateRender: false }, 6.2);

  // --- 3. The filter is typed, non-matching lines fold away ---------------------------------------------
  call(() => (filter.dataset.s = "on"), 9.4);
  tl.set(caret, { autoAlpha: 1 }, 9.4);
  for (let k = 1; k <= QUERY.length; k++) call(() => (q.textContent = QUERY.slice(0, k)), 9.6 + k * 0.11);
  const others = idx(([t, h]) => h !== 1 && t < 11);
  const soft = idx(([t, h, , lv]) => h === 1 && lv !== "err" && t < 11);
  const errs = idx(([t, h, , lv]) => h === 1 && lv === "err" && t < 11);
  fold(others, 10.2);          // "vps-2" typed: other hosts go
  fold(soft, 10.7);            // "vps-2 err" typed: vps-2's non-errors go
  call(() => errs.forEach((k) => lines[k].classList.add("hit")), 10.9);
  tl.fromTo(caret, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.01, repeat: 3, repeatDelay: 0.5, yoyo: true, ease: "none", immediateRender: false }, 10.7);
  call(() => lines[LOG.findIndex(([t]) => t === 11.2)].classList.add("hit"), 11.2);

  // --- 4. Restart: filter clears, lines return, cpu settles --------------------------------------------
  host(1, "restart", "restarting", 12.0);
  tl.set(hosts[1].halo, { autoAlpha: 0 }, 12.0);
  tl.set(caret, { autoAlpha: 1 }, 12.8);
  for (let k = 1; k <= QUERY.length; k++) call(() => (q.textContent = QUERY.slice(0, QUERY.length - k)), 12.8 + k * 0.07);
  unfold(soft, 13.05, 0.05);   // "vps-2 " left: vps-2's own lines come back (restart line arrives at 13.05)
  call(() => lines.forEach((l) => l.classList.remove("hit")), 13.1);
  unfold(others, 13.45);       // filter empty: everything is back
  call(() => (filter.dataset.s = ""), 13.5);
  tl.set(caret, { autoAlpha: 0 }, 13.6);
  host(1, "ok", "recovered", 14.2);

  tl.addLabel("still", 10.95);
  tl.fromTo(el, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5, ease: "power2.in", immediateRender: false }, 17.1);
  tl.set({}, {}, LOOP);

  if (import.meta.env.DEV) (window as any).__tl = tl; // dev: scrub from the console, e.g. __tl.pause().seek(10)
  if (reduced) tl.seek("still", false).pause();
  else tl.play(0);

  return {
    play: () => { if (!reduced) tl.resume(); },
    pause: () => tl.pause(),
    destroy: () => { tl.kill(); el.remove(); },
  };
};

export default make;
