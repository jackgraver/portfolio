// j-cicd scene, modelled on simple-track's real pipeline (its .cicd.yaml): stamp the version, run the
// checks (vet, Go tests, vulncheck, npm audit, lint, vitest), run the blocking Playwright e2e suite,
// build and push the images, deploy through the j-cicd agent on the VPS, then verify the live site
// serves the new commit.
//
// The story: the e2e suite catches the new version failing, so the deploy is blocked and prod is
// never touched. An agent reads the e2e output, finds the cause (the browser console error behind the
// failing specs), writes a patch, and the rerun ships and verifies.
//
// One GSAP timeline, on repeat. Positions are absolute seconds (`t` advances as the story is laid
// out), so the whole loop can be retimed from here. State changes that aren't tweenable (icons,
// labels) are timeline calls that set data-s / text; the CSS animates those.

import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { html, type SceneFactory, addStyles } from "./types";
import iconsCss from "./icons.css?inline";
import cicdCss from "./cicd.css?inline";
addStyles("icons", iconsCss);
addStyles("cicd", cicdCss);

gsap.registerPlugin(DrawSVGPlugin);

const STAGES = ["stamp", "checks", "e2e", "images", "deploy", "verify"];
const X0 = 40, DX = 80; // node centers: X0 + i * DX (cicd.css .cc-rail / .cc-node match)
const CHECKS = 7; // the check steps, drawn as ticks under the checks node
const E2E = 32; // specs in the e2e suite
const LINE = 12; // log line height, px
const ROWS = 8; // log lines visible

type Level = "info" | "ok" | "warn" | "err";
// [step, level, bar width, tag]. Abstract on purpose: a bar per line, a short tag where it matters.
const FIRST: [string, Level, number, string?][] = [
  ["stamp", "info", 120, "version.json"],
  ["vet", "info", 180],
  ["go test", "info", 150],
  ["vuln", "info", 140],
  ["lint", "info", 190],
  ["vitest", "ok", 100, "212 passed"],
  ["e2e", "info", 160],
  ["e2e", "warn", 110, "console: streak is null"], // the root cause (ROOT)
  ["e2e", "info", 120],
  ["e2e", "err", 130, "log meal › streak badge"],
  ["e2e", "err", 110, "timeout [data-streak]"],
  ["e2e", "err", 90, "3 failed"],
];
const ROOT = 7;
const ERRORS = [9, 10, 11];
const RERUN: [string, Level, number, string?][] = [
  ["stamp", "info", 120, "b7d0e42"], ["checks", "ok", 150, "7/7"], ["e2e", "ok", 130, "32 passed"],
  ["images", "info", 170, "2 pushed"], ["deploy", "info", 140, "st-vps"], ["verify", "ok", 110, "b7d0e42 live"],
];
const PATCH: [string, number][] = [["-", 150], ["-", 110], ["+", 170], ["+", 130], ["+", 90]];

const lineHtml = ([step, level, w, tag]: (typeof FIRST)[number]) =>
  `<div class="ln k-${level}"><b>${step}</b><span class="bar" style="width:${w}px"></span>${tag ? `<em>${tag}</em>` : ""}</div>`;

const make: SceneFactory = (root, { reduced }) => {
  const el = html(`
    <div class="cc">
      <div class="cc-pr"><span class="cc-hash"></span><span class="cc-msg"></span></div>
      <div class="cc-pill"><i></i><span></span></div>
      <div class="cc-rail"><div class="cc-fill"></div></div>
      ${STAGES.map((s, i) => `
        <div class="cc-node" style="left:${X0 + i * DX}px">
          <div class="cc-dot"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="16"/></svg></div>
          <b>${s}</b>${s === "checks" ? `<small class="cc-ticks">${"<i></i>".repeat(CHECKS)}</small>` : "<small></small>"}
        </div>`).join("")}
      <div class="cc-live">
        <span>live</span>
        <div class="cc-slot a"><i></i><span>a1b2c3</span></div>
        <div class="cc-slot b"><i></i><span>—</span><div class="cc-boot"></div></div>
        <div class="cc-mark"></div>
      </div>
      <div class="cc-logs">
        <div class="cc-logs-h">logs</div>
        <div class="cc-lines">
          <div class="cc-scroll first">${FIRST.map(lineHtml).join("")}</div>
          <div class="cc-scroll rerun">${RERUN.map(lineHtml).join("")}</div>
          <div class="cc-scan"></div>
          <div class="cc-patch">
            <div class="cc-patch-h">patch · backend/streak.go</div>
            ${PATCH.map(([s, w]) => `<div class="pl ${s === "+" ? "add" : "del"}"><b>${s}</b><span class="bar" style="width:${w}px"></span></div>`).join("")}
          </div>
        </div>
      </div>
      <div class="cc-cause"><b>root cause</b> streak is null for new users</div>
      <div class="cc-agent"><i></i><span>agent</span></div>
      <svg class="cc-link" viewBox="0 0 480 320"><path d="M 22 239 C 22 196, ${X0 + 2 * DX} 206, ${X0 + 2 * DX} 124"/><circle cx="22" cy="239" r="3"/></svg>
    </div>`);
  root.append(el);

  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const $$ = (s: string) => [...el.querySelectorAll<HTMLElement>(s)];
  const nodes = $$(".cc-node");
  const dots = $$(".cc-dot");
  const dets = nodes.map((n) => n.querySelector("small")!);
  const ticks = $$(".cc-ticks i");
  const pr = $(".cc-pr"), hash = $(".cc-hash"), msg = $(".cc-msg");
  const pill = $(".cc-pill");
  const fill = $(".cc-fill");
  const first = $(".cc-scroll.first"), rerun = $(".cc-scroll.rerun");
  const firstLines = [...first.children] as HTMLElement[], rerunLines = [...rerun.children] as HTMLElement[];
  const scan = $(".cc-scan"), patch = $(".cc-patch"), patchLines = $$(".cc-patch .pl .bar");
  const agent = $(".cc-agent"), agentText = $(".cc-agent span");
  const link = $(".cc-link path"), linkDot = $(".cc-link circle"), cause = $(".cc-cause");
  const slotA = $(".cc-slot.a"), slotB = $(".cc-slot.b"), slotBText = $(".cc-slot.b span"), boot = $(".cc-boot"), mark = $(".cc-mark");

  const tl = gsap.timeline({ repeat: -1, paused: true });
  tl.timeScale(1.12); // the story below is timed at 1x; this plays it a touch quicker overall
  let t = 0;

  // --- helpers: each places something on the timeline at time `at` ---------------------------------
  const call = (fn: () => void, at = t) => tl.call(fn, [], at);
  const setNode = (i: number, s: string, at = t) => call(() => (nodes[i].dataset.s = s), at);
  const setDet = (i: number, s: string, at = t) => call(() => (dets[i].textContent = s), at);
  const setPill = (s: string, text: string, at = t) =>
    call(() => { pill.dataset.s = s; pill.lastElementChild!.textContent = text; }, at);
  const setPr = (h: string, m: string, at = t) => call(() => { hash.textContent = h; msg.textContent = m; }, at);
  const live = (slot: "a" | "b", at = t) => {
    call(() => { slotA.classList.toggle("on", slot === "a"); slotB.classList.toggle("on", slot === "b"); }, at);
    tl.to(mark, { x: slot === "a" ? 0 : 92, duration: 0.45, ease: "power3.inOut" }, at);
  };
  const pop = (i: number, at = t) => tl.fromTo(dots[i], { scale: 0.78 }, { scale: 1, duration: 0.4, ease: "back.out(3)" }, at);
  const railTo = (i: number, d = 0.4, at = t) => tl.to(fill, { scaleX: i / (STAGES.length - 1), duration: d, ease: "power2.inOut" }, at);
  // Reveal one log line, scrolling the list once it overflows
  const log = (lines: HTMLElement[], list: HTMLElement, k: number, at = t) => {
    tl.fromTo(lines[k], { autoAlpha: 0, x: -8 }, { autoAlpha: 1, x: 0, duration: 0.25, ease: "power2.out" }, at);
    if (k >= ROWS) tl.to(list, { y: -(k - ROWS + 1) * LINE, duration: 0.25, ease: "power2.out" }, at);
  };
  const logFirst = (k: number, at = t) => log(firstLines, first, k, at);
  const logRerun = (k: number, at = t) => log(rerunLines, rerun, k, at);
  // The check steps tick off one by one under the checks node
  const tickAll = (d: number, at = t) => ticks.forEach((k, i) => call(() => k.classList.add("on"), at + ((i + 1) / CHECKS) * d));
  const count = (i: number, to: number, d: number, at = t, ease = "power1.in") => {
    const c = { n: 0 };
    tl.fromTo(c, { n: 0 }, { n: to, duration: d, ease, onUpdate: () => (dets[i].textContent = `${Math.round(c.n)}/${E2E}`) }, at);
  };

  // One stage: the rail reaches it, it spins for `d` seconds, it passes. `during` adds stage-specific detail.
  const stage = (i: number, d: number, during?: (start: number) => void, fast = false) => {
    railTo(i, fast ? 0.25 : 0.4);
    t += fast ? 0.25 : 0.4;
    setNode(i, "run");
    during?.(t);
    t += d;
    setNode(i, "ok");
    pop(i);
  };
  const resetNodes = (at: number) => call(() => {
    nodes.forEach((n, i) => { n.dataset.s = ""; if (i !== 1) dets[i].textContent = ""; });
    ticks.forEach((k) => k.classList.remove("on"));
  }, at);

  // --- reset (start of every loop) --------------------------------------------------------------------
  tl.set(el, { autoAlpha: 1 }, 0);
  tl.set(fill, { scaleX: 0 }, 0);
  tl.set([...firstLines, ...rerunLines], { autoAlpha: 0 }, 0);
  tl.set([first, rerun], { y: 0 }, 0);
  tl.set(first, { autoAlpha: 1 }, 0);
  tl.set(rerun, { autoAlpha: 0 }, 0);
  tl.set([scan, patch, agent, cause, linkDot], { autoAlpha: 0 }, 0);
  tl.set(scan, { y: 0 }, 0);
  tl.set(patchLines, { scaleX: 0 }, 0);
  tl.set(link, { drawSVG: "0%" }, 0);
  tl.set(mark, { x: 0 }, 0);
  tl.set(boot, { scaleX: 0 }, 0);
  resetNodes(0.001);
  call(() => {
    firstLines.forEach((l) => l.classList.remove("hit", "root"));
    first.classList.remove("scanning");
    el.classList.remove("shipped");
    pr.classList.remove("new");
    slotA.classList.add("on"); slotB.classList.remove("on");
    slotBText.textContent = "—";
    agentText.textContent = "agent";
    pill.dataset.s = ""; pill.lastElementChild!.textContent = "";
    hash.textContent = ""; msg.textContent = "";
  }, 0.001);

  // --- 1. The PR runs, and the e2e suite fails -------------------------------------------------------
  t = 0.3;
  setPr("a3f9c1e", "add streak badge");
  tl.fromTo(pr, { autoAlpha: 0, y: -6 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" }, t);
  setPill("run", "running", t + 0.2);
  t += 0.4;

  stage(0, 0.5, (s) => logFirst(0, s + 0.25));
  stage(1, 1.6, (s) => {
    tickAll(1.5, s);
    [1, 2, 3, 4, 5].forEach((k, j) => logFirst(k, s + 0.15 + j * 0.28));
  });
  // e2e: specs count up against the new version, then three fail
  railTo(2);
  t += 0.4;
  setNode(2, "run");
  count(2, 27, 1.6, t, "none");
  logFirst(6, t + 0.3); logFirst(7, t + 0.8); logFirst(8, t + 1.2);
  t += 1.7;
  setNode(2, "fail");
  tl.fromTo(dots[2], { x: 0 }, { keyframes: { x: [-4, 4, -3, 3, 0] }, duration: 0.4, ease: "none" }, t);
  logFirst(9, t + 0.05); logFirst(10, t + 0.2); logFirst(11, t + 0.35);
  setPill("bad", "e2e failed");
  t += 0.6;
  // A blocking suite: nothing after it runs, so prod never sees this commit
  [3, 4, 5].forEach((i, j) => setNode(i, "skip", t + j * 0.12));
  setPill("bad", "deploy blocked · prod untouched", t);
  tl.fromTo(slotA, { scale: 1 }, { scale: 1.06, duration: 0.18, yoyo: true, repeat: 1, ease: "sine.inOut" }, t + 0.3);
  t += 0.9;

  // --- 2. An agent reads the logs and finds the root cause ---------------------------------------------
  tl.fromTo(agent, { autoAlpha: 0, x: 24 }, { autoAlpha: 1, x: 0, duration: 0.45, ease: "power3.out" }, t);
  setPill("agent", "agent investigating");
  t += 0.5;
  // Sweep down the visible lines: everything dims, the errors light up as the scanner passes them
  call(() => first.classList.add("scanning"));
  tl.set(scan, { autoAlpha: 1, y: 0 }, t);
  tl.to(scan, { y: (ROWS - 1) * LINE, duration: 1.2, ease: "none" }, t);
  const top = FIRST.length - ROWS; // first visible line while the whole log is scrolled down
  ERRORS.forEach((k) => call(() => firstLines[k].classList.add("hit"), t + ((k - top) / (ROWS - 1)) * 1.2));
  t += 1.25;
  // ...then back up to the console error the failing specs share
  const rootRow = ROOT - top;
  tl.to(first, { y: -(ROOT - rootRow) * LINE, duration: 0.7, ease: "power2.inOut" }, t);
  tl.to(scan, { y: rootRow * LINE, duration: 0.7, ease: "power2.inOut" }, t);
  t += 0.75;
  call(() => firstLines[ROOT].classList.add("root"));
  tl.to(scan, { autoAlpha: 0, duration: 0.3 }, t + 0.2);
  // Trace it to the step that caught it
  tl.to(linkDot, { autoAlpha: 1, duration: 0.2 }, t + 0.2);
  tl.to(link, { drawSVG: "100%", duration: 0.7, ease: "power2.inOut" }, t + 0.25);
  setNode(2, "cause", t + 0.9);
  pop(2, t + 0.9);
  tl.fromTo(cause, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" }, t + 1.0);
  setPill("agent", "root cause found", t + 0.9);
  t += 1.7;

  // --- 3. The agent patches it ------------------------------------------------------------------------
  call(() => (agentText.textContent = "agent · writing patch"));
  setPill("agent", "writing patch");
  tl.fromTo(patch, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" }, t);
  // The diagnosis hands over to the patch: the trace and its label clear out of the way
  tl.to([cause, linkDot], { autoAlpha: 0, duration: 0.3 }, t);
  tl.to(link, { drawSVG: "100% 100%", duration: 0.45, ease: "power2.in" }, t);
  t += 0.4;
  patchLines.forEach((b, i) => tl.to(b, { scaleX: 1, duration: 0.35, ease: "power1.out" }, t + i * 0.3));
  t += PATCH.length * 0.3 + 0.3;
  setPr("b7d0e42", "fix: default streak to 0");
  call(() => pr.classList.add("new"));
  setPill("run", "re-running");
  // Clear the investigation away
  tl.to([patch, agent, first], { autoAlpha: 0, duration: 0.35 }, t + 0.2);
  resetNodes(t + 0.4);
  tl.to(fill, { scaleX: 0, duration: 0.4, ease: "power2.inOut" }, t + 0.2);
  tl.set(rerun, { autoAlpha: 1 }, t + 0.5);
  t += 0.8;

  // --- 4. The rerun ships, and the live site is verified -----------------------------------------------
  stage(0, 0.35, (s) => logRerun(0, s + 0.2), true);
  stage(1, 0.8, (s) => { tickAll(0.75, s); logRerun(1, s + 0.7); }, true);
  stage(2, 0.9, (s) => { count(2, E2E, 0.85, s, "power1.in"); logRerun(2, s + 0.85); }, true);
  stage(3, 0.6, (s) => { setDet(3, "↑ backend", s + 0.1); setDet(3, "↑ frontend", s + 0.35); setDet(3, "2 pushed", s + 0.6); logRerun(3, s + 0.55); }, true);
  stage(4, 0.9, (s) => {
    setDet(4, "st-vps", s);
    call(() => (slotBText.textContent = "b7d0e42"), s);
    tl.to(boot, { scaleX: 1, duration: 0.65, ease: "power1.inOut" }, s);
    live("b", s + 0.65);
    logRerun(4, s + 0.4);
  }, true);
  stage(5, 0.7, (s) => {
    setDet(5, "version.json", s);
    tl.to(dots[5], { scale: 1.12, duration: 0.14, yoyo: true, repeat: 1, ease: "sine.inOut" }, s + 0.1);
    setDet(5, "b7d0e42 live", s + 0.6);
    logRerun(5, s + 0.6);
  }, true);
  call(() => el.classList.add("shipped"));
  setPill("ok", "shipped · verified");
  tl.addLabel("still", t + 0.5);
  t += 2.0;
  tl.to(el, { autoAlpha: 0, duration: 0.45, ease: "power2.in" }, t);
  t += 0.6;
  tl.set({}, {}, t); // hold the loop open until here

  if (import.meta.env.DEV) (window as any).__tl = tl; // dev: scrub from the console, e.g. __tl.pause().seek(12)
  if (reduced) tl.seek("still", false).pause(); // one still frame, the shipped state (false: run the calls on the way)
  else tl.play(0);

  return {
    play: () => { if (!reduced) tl.resume(); },
    pause: () => tl.pause(),
    destroy: () => { tl.kill(); el.remove(); },
  };
};

export default make;
