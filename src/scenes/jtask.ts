// j-task scene: the life of one ticket. A human files a request, an agent picks an older triage ticket
// from the backlog, researches it, writes the description and adds subtasks grouped in steps. The
// steps run in order (two subtasks in parallel; an agent that grabs a later step early is refused),
// a stacked PR per subtask, and the ticket moves ready -> in-progress -> review -> done.
//
// One GSAP timeline, on repeat; positions are absolute seconds (`t` marks story beats). State that
// can't be tweened (statuses, locks, labels) is set by timeline calls that flip data-s / classes; the
// CSS animates those. Everything the calls change is restored by one reset call at 0.001.
//
// Layout (480 x 320 scene space)
//   backlog: prompt y12-36, label y44-58, rows from y62, pitch 24 (22 tall), x16-464
//   ticket card: x16-464, y12-312 (card coords below = scene coords - (16, 12))
//     rail y7-37 | header y48-66 | request y72-98 | description/files y104-156 | steps y162-292
//     step rows y162 / 206 / 250 (cells 38 tall): cell x60-240 (and x252-432 for the parallel one)
//   agents are root-level tags, so they can glide from the backlog into the card.

import { gsap } from "gsap";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { html, type SceneFactory, addStyles } from "./types";
import iconsCss from "./icons.css?inline";
import jtaskCss from "./jtask.css?inline";
addStyles("icons", iconsCss);
addStyles("jtask", jtaskCss);

gsap.registerPlugin(DrawSVGPlugin);

const OX = 16, OY = 12; // card origin in scene space
const ROW0 = 62, PITCH = 24; // backlog rows
const PICK = 5; // row index of api-12
const STATUS = ["triage", "ready", "in-progress", "review", "done"];
const RX0 = 48, RDX = 88; // rail node centers (card coords)
const CLIP0 = `inset(${ROW0 + PICK * PITCH - OY}px 0px ${300 - (ROW0 + PICK * PITCH - OY) - 22}px 0px round 5px)`;
const CLIP1 = "inset(0px 0px 0px 0px round 8px)";

// What the human types, as [text, class]
const CMD: [string, string][] = [["j-task new", "cmd"], [' "dark mode charts"', "str"], [" --type feature --priority low", "fl"]];
const CMD_LEN = CMD.reduce((n, [s]) => n + s.length, 0);
const typedHtml = (n: number) => {
  let left = n;
  return CMD.map(([s, c]) => {
    const part = s.slice(0, Math.max(0, left));
    left -= s.length;
    return part ? `<span class="${c}">${part}</span>` : "";
  }).join("");
};
const CREATED = `<span class="ok"></span> <span class="cmd">web-14</span> <span class="fl">created · feature · low</span>`;

type Pri = "high" | "med" | "low";
interface Row { id: string; ty: string; pr: Pri; st: string; w?: number; text?: string }
const ROWS: Row[] = [
  { id: "web-14", ty: "feature", pr: "low", st: "triage", text: "dark mode charts" },
  { id: "api-14", ty: "bug", pr: "med", st: "ready", w: 118 },
  { id: "web-13", ty: "chore", pr: "low", st: "triage", w: 92 },
  { id: "api-13", ty: "feature", pr: "med", st: "ready", w: 140 },
  { id: "web-12", ty: "bug", pr: "low", st: "triage", w: 108 },
  { id: "api-12", ty: "bug", pr: "high", st: "triage", text: "“people are hammering /log…”" },
  { id: "web-11", ty: "feature", pr: "med", st: "ready", w: 128 },
  { id: "cli-4", ty: "chore", pr: "low", st: "triage", w: 88 },
  { id: "api-11", ty: "bug", pr: "high", st: "ready", w: 148 },
  { id: "web-10", ty: "feature", pr: "low", st: "triage", w: 102 },
  { id: "api-10", ty: "chore", pr: "low", st: "ready", w: 124 },
  { id: "web-9", ty: "bug", pr: "med", st: "triage", w: 96 },
];
const rowHtml = (r: Row, cls = "") => `
  <div class="jt-row ${cls}"><b>${r.id}</b>
    <span class="ti">${r.text ? `<u>${r.text}</u>` : `<i style="width:${r.w}px"></i>`}</span>
    <span class="ch"><em class="ty">${r.ty}</em><em class="pr p-${r.pr}">${r.pr}</em><em class="st s-${r.st}">${r.st}</em></span>
  </div>`;

// Subtasks: [number, name, step (row), column, PR]
const SUBS: [string, string, number, number, string?][] = [
  ["①", "rate_limits table", 0, 0, "#61"],
  ["②", "middleware", 1, 0, "#62"],
  ["③", "CLI flag", 1, 1, "#63"],
  ["④", "docs", 2, 0],
];
const CX = [60, 252], RY = (s: number) => 162 + s * 44; // cell x per column, row y per step
const FILES: [number, string][] = [[84, "log.go"], [64, "db.sql"], [100, "cli.go"]];
const DESC = [232, 204, 224, 112];

// Where each agent stands while working a subtask (scene coords): line 2 of its cell
const cellAgent = (i: number) => ({ x: CX[SUBS[i][3]] + 26 + OX, y: RY(SUBS[i][2]) + 21 + OY });
const DOCK = { x: 366 + OX, y: 102 + OY };
const PICK_X = 244;

const make: SceneFactory = (root, { reduced }) => {
  const el = html(`
    <div class="jt">
      <div class="jt-bl">
        <div class="jt-pr"><b class="jt-dl">$</b><span class="jt-typed"></span><i class="jt-caret"></i></div>
        <div class="jt-bh"><span>backlog</span><em>38</em></div>
        <div class="jt-vp"><div class="jt-list">${ROWS.map((r) => rowHtml(r)).join("")}</div></div>
        <div class="jt-hl"></div>
      </div>

      <div class="jt-card">
        <div class="jt-echo">${rowHtml(ROWS[PICK], "sel")}</div>
        <div class="jt-rail rv">
          <div class="jt-rt"></div><div class="jt-rf"></div>
          ${STATUS.map((s, i) => `<div class="jt-rn" style="left:${RX0 + i * RDX}px"><i></i><b>${s}</b></div>`).join("")}
        </div>
        <b class="jt-id rv">api-12</b>
        <div class="jt-hch rv"><em class="ty">bug</em><em class="pr p-high">high</em></div>
        
        
        
        <div class="jt-req rv"><small>request</small><q>people are hammering /log, add rate limiting</q></div>

        <small class="jt-lb jt-lbf rv">files</small>
        ${FILES.map(([w, n], k) => `<div class="jt-f rv" style="top:${120 + k * 12}px"><i></i><span class="bar" style="width:${w}px"></span><em>${n}</em></div>`).join("")}
        <div class="jt-sc rv"></div>
        <small class="jt-lb jt-lbd rv">description</small>
        <span class="jt-cause rv">cause: /log unthrottled</span>
        ${DESC.map((w, k) => `<div class="jt-db" style="top:${122 + k * 9}px;width:${w}px"></div>`).join("")}

        ${[0, 1, 2].map((s) => `<div class="jt-sl rv" style="top:${RY(s) + (s === 1 ? 6 : 13)}px"><b>step ${s + 1}</b>${s === 1 ? "<small>parallel</small>" : ""}</div>`).join("")}
        ${SUBS.map(([n, name, s, c, pr]) => `
          <div class="jt-c rv" style="left:${CX[c]}px;top:${RY(s)}px">
            <i class="ck"></i><span class="lb">${n} ${name}</span>${pr ? `<span class="jt-spr rv" data-s="open">${pr}</span>` : ""}
          </div>`).join("")}
        <div class="jt-par"></div>
        <b class="jt-mark rv">‖</b>
        
        <span class="jt-note jt-n3 rv">⊘ waits for step 2</span>
        <svg class="jt-lnk" viewBox="0 0 448 300">
          <path class="l1" d="M 216 227 V 197"/>
          <path class="l2" d="M 408 227 V 203 H 216"/>
        </svg>
      </div>

      ${[1, 2, 3].map((n) => `<div class="jt-ag"><div class="in"><i></i>agent-${n}</div></div>`).join("")}
    </div>`);
  root.append(el);

  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const $$ = (s: string) => [...el.querySelectorAll<HTMLElement>(s)];
  const bl = $(".jt-bl"), prompt = $(".jt-pr"), typed = $(".jt-typed"), cnt = $(".jt-bh em");
  const list = $(".jt-list"), hl = $(".jt-hl");
  const rows = $$(".jt-list .jt-row");
  const selRow = rows[PICK];
  const card = $(".jt-card"), echo = $(".jt-echo");
  const rail = $(".jt-rail"), rf = $(".jt-rf"), rnodes = $$(".jt-rn");
  
  const req = $(".jt-req");
  const lbf = $(".jt-lbf"), lbd = $(".jt-lbd"), files = $$(".jt-f"), sc = $(".jt-sc"), cause = $(".jt-cause"), dbars = $$(".jt-db");
  const slabs = $$(".jt-sl"), cells = $$(".jt-c"), cks = $$(".jt-c .ck"), prs = $$(".jt-spr");
  const par = $(".jt-par"), mark = $(".jt-mark"), n3 = $(".jt-n3");
  const l1 = $(".l1"), l2 = $(".l2");
  const [ag1, ag2, ag3] = $$(".jt-ag");
  const ins = $$(".jt-ag .in");
  const rvs = $$(".rv").filter((e) => !prs.includes(e) && !cells.includes(e) && !files.includes(e));

  const tl = gsap.timeline({ repeat: -1, paused: true });
  const call = (fn: () => void, at: number) => tl.call(fn, [], at);
  const setRail = (i: number, final = false) =>
    rnodes.forEach((n, j) => (n.dataset.s = j < i || (final && j === i) ? "done" : j === i ? "cur" : ""));
  const setCell = (i: number, s: string, at: number) => call(() => (cells[i].dataset.s = s), at);
  const railTo = (i: number, at: number) => tl.to(rf, { scaleX: i / (STATUS.length - 1), duration: 0.5, ease: "power2.inOut" }, at);
  const pop = (e: Element, at: number) => tl.fromTo(e, { scale: 0.7 }, { scale: 1, duration: 0.4, ease: "back.out(3)", immediateRender: false }, at);
  const shake = (target: Element, at: number) =>
    tl.fromTo(target, { x: 0 }, { keyframes: { x: [-4, 4, -3, 3, 0] }, duration: 0.4, ease: "none", immediateRender: false }, at);
  const popIn = (e: Element, at: number) => tl.to(e, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(3)" }, at);
  const fadeIn = (e: Element | Element[], at: number, d = 0.4, stagger = 0) =>
    tl.to(e, { autoAlpha: 1, y: 0, duration: d, ease: "power2.out", stagger }, at);
  const leave = (a: Element, at: number) => tl.to(a, { autoAlpha: 0, x: "+=18", duration: 0.35, ease: "power2.in" }, at);

  // --- reset (start of every loop) --------------------------------------------------------------------
  tl.set(el, { autoAlpha: 0 }, 0);
  tl.set(bl, { autoAlpha: 1, y: 0 }, 0);
  tl.set(list, { y: -PITCH }, 0);
  tl.set(hl, { autoAlpha: 0, y: 0 }, 0);
  tl.set(selRow, { autoAlpha: 1 }, 0);
  tl.set(ag1, { x: PICK_X, y: ROW0 + 4, autoAlpha: 0 }, 0);
  tl.set(ag2, { x: 470, y: cellAgent(2).y, autoAlpha: 0 }, 0);
  tl.set(ag3, { x: 470, y: cellAgent(3).y, autoAlpha: 0 }, 0);
  tl.set(ins, { x: 0 }, 0);
  tl.set(card, { autoAlpha: 0, clipPath: CLIP0 }, 0);
  tl.set(echo, { autoAlpha: 1 }, 0);
  tl.set(rvs, { autoAlpha: 0 }, 0);
  tl.set([req, cause], { y: 4 }, 0);
  tl.set(n3, { scale: 0.9 }, 0);
  tl.set(files, { autoAlpha: 0 }, 0);
  tl.set(cells, { autoAlpha: 0, y: 6, x: 0 }, 0);
  tl.set(prs, { autoAlpha: 0, scale: 0.6 }, 0);
  tl.set(rf, { scaleX: 0 }, 0);
  tl.set(dbars, { scaleX: 0 }, 0);
  tl.set(par, { scaleX: 0 }, 0);
  tl.set([l1, l2], { drawSVG: "0%" }, 0);
  tl.set(sc, { y: 0 }, 0);
  call(() => {
    typed.innerHTML = "";
    prompt.dataset.s = "";
    prompt.classList.remove("go");
    cnt.textContent = "38";
    rows.forEach((r) => r.classList.remove("new", "sel"));
    list.classList.remove("pick");
    setRail(0);
    cells.forEach((c, i) => { c.dataset.s = i === 0 ? "" : "lock"; c.dataset.d = ""; });
    slabs.forEach((s, i) => (s.dataset.s = i === 0 ? "on" : ""));
    
    
    prs.forEach((p) => (p.dataset.s = "open"));
    par.dataset.s = "";
    files.forEach((f) => f.classList.remove("hit"));
  }, 0.001);

  // --- 1. The human files a request (0-3 s) ----------------------------------------------------------
  tl.to(el, { autoAlpha: 1, duration: 0.35, ease: "power2.out" }, 0.05);
  const ty = { n: 0 };
  tl.fromTo(ty, { n: 0 }, { n: CMD_LEN, duration: 1.6, ease: "none", onUpdate: () => (typed.innerHTML = typedHtml(Math.round(ty.n))) }, 0.5);
  call(() => { prompt.dataset.s = "ok"; prompt.classList.add("go"); typed.innerHTML = CREATED; }, 2.2);
  call(() => rows[0].classList.add("new"), 2.4);
  tl.to(list, { y: 0, duration: 0.5, ease: "power3.out" }, 2.4);
  call(() => (cnt.textContent = "39"), 2.5);

  // --- 2. An agent picks an older triage ticket (3-5.5 s) ----------------------------------------------
  tl.to(hl, { autoAlpha: 1, duration: 0.2 }, 3.0);
  tl.to(ag1, { autoAlpha: 1, duration: 0.25 }, 3.0);
  tl.to(ag1, { y: ROW0 + 4 + PICK * PITCH, duration: 1.1, ease: "power2.inOut" }, 3.3);
  tl.to(hl, { y: PICK * PITCH, duration: 1.1, ease: "power2.inOut" }, 3.3);
  call(() => { selRow.classList.add("sel"); list.classList.add("pick"); }, 4.45);
  // The row lifts out: the card opens as a window over it, then grows to fill the stage
  tl.set(card, { autoAlpha: 1 }, 4.7);
  tl.set(selRow, { autoAlpha: 0 }, 4.7);
  tl.fromTo(card, { clipPath: CLIP0 }, { clipPath: CLIP1, duration: 0.8, ease: "power3.inOut", immediateRender: false }, 4.7);
  tl.to(bl, { autoAlpha: 0, y: 6, duration: 0.45, ease: "power2.in" }, 4.75);
  tl.to(echo, { autoAlpha: 0, duration: 0.35 }, 4.95);
  tl.to(ag1, { x: DOCK.x, y: DOCK.y, duration: 0.8, ease: "power3.inOut" }, 4.7);

  // --- 3. Triage: research, description, subtasks (5.5-10 s) -------------------------------------------
  fadeIn(rail, 5.2);
  fadeIn([$(".jt-id"), $(".jt-hch")], 5.3);
  fadeIn(req, 5.5, 0.45);
  fadeIn([lbf, ...files], 5.9, 0.35, 0.08);
  tl.to(sc, { autoAlpha: 1, duration: 0.2 }, 6.1);
  tl.to(sc, { y: 12, duration: 0.25, ease: "power2.inOut" }, 6.4);
  tl.to(sc, { y: 24, duration: 0.25, ease: "power2.inOut" }, 6.75);
  tl.to(sc, { y: 12, duration: 0.3, ease: "power2.inOut" }, 7.1);
  call(() => files[1].classList.add("hit"), 7.4);
  tl.to(cause, { autoAlpha: 1, y: 0, duration: 0.35, ease: "power2.out" }, 7.5);
  fadeIn(lbd, 7.5, 0.3);
  dbars.forEach((b, i) => tl.to(b, { scaleX: 1, duration: 0.4, ease: "power1.out" }, 7.6 + i * 0.2));
  // subtasks, grouped by step
  fadeIn([slabs[0], cells[0]], 8.7, 0.35);
  fadeIn([slabs[1], cells[1], cells[2]], 9.05, 0.35);
  fadeIn([slabs[2], cells[3]], 9.4, 0.35);
  // ticket is described: ready
  call(() => setRail(1), 10.1);
  railTo(1, 10.1);

  // --- 4. The first agent goes to the first step ---------------------------------------------------
  const c0 = cellAgent(0);
  tl.to(ag1, { x: c0.x, y: c0.y, duration: 0.75, ease: "power2.inOut" }, 10.35);

  // --- 5. Order of execution (13-21 s) --------------------------------------------------------------------
  setCell(0, "run", 13.0);
  call(() => setRail(2), 13.0);
  railTo(2, 13.0);
  setCell(0, "ok", 14.4);
  pop(cks[0], 14.4);
  popIn(prs[0], 14.5);
  // step 2 opens: two agents work two subtasks at once
  call(() => { cells[1].dataset.s = ""; cells[2].dataset.s = ""; slabs[1].dataset.s = "on"; }, 14.9);
  tl.to(par, { scaleX: 1, duration: 0.45, ease: "power2.out" }, 14.9);
  fadeIn(mark, 14.95, 0.3);
  const c1 = cellAgent(1), c2 = cellAgent(2), c3 = cellAgent(3);
  tl.to(ag1, { x: c1.x, y: c1.y, duration: 0.7, ease: "power3.inOut" }, 14.9);
  tl.fromTo(ag2, { x: 470, autoAlpha: 0 }, { x: c2.x, autoAlpha: 1, duration: 0.75, ease: "power2.out" }, 14.95);
  setCell(1, "run", 15.7);
  setCell(2, "run", 15.7);
  // stacked PRs: #62 and #63 both build on #61
  popIn(prs[1], 15.95);
  tl.to(l1, { drawSVG: "100%", duration: 0.35, ease: "power2.inOut" }, 16.0);
  popIn(prs[2], 16.3);
  tl.to(l2, { drawSVG: "100%", duration: 0.5, ease: "power2.inOut" }, 16.35);
  tl.addLabel("still", 17.9);
  // meanwhile a third agent grabs docs early and is refused
  tl.fromTo(ag3, { x: 470, autoAlpha: 0 }, { x: c3.x, autoAlpha: 1, duration: 0.8, ease: "power2.out" }, 16.6);
  call(() => (cells[3].dataset.d = "1"), 17.4);
  shake(cells[3], 17.4);
  shake(ins[2], 17.4);
  tl.to(n3, { autoAlpha: 1, scale: 1, duration: 0.3, ease: "back.out(3)" }, 17.45);
  setCell(1, "ok", 18.4);
  pop(cks[1], 18.4);
  leave(ag1, 18.55);
  setCell(2, "ok", 18.85);
  pop(cks[2], 18.85);
  leave(ag2, 19.0);
  call(() => (par.dataset.s = "ok"), 18.85);
  // step 3 opens: the refusal lifts and docs runs
  call(() => { cells[3].dataset.s = ""; cells[3].dataset.d = ""; slabs[2].dataset.s = "on"; }, 19.1);
  tl.to(n3, { autoAlpha: 0, duration: 0.25 }, 19.1);
  setCell(3, "run", 19.4);
  setCell(3, "ok", 20.5);
  pop(cks[3], 20.5);

  // --- 6. Wrap (21-25 s) -------------------------------------------------------------------------------------
  call(() => setRail(3), 21.0);
  railTo(3, 21.0);
  call(() => setRail(4, true), 22.2);
  railTo(4, 22.2);
  call(() => prs.forEach((p) => (p.dataset.s = "ok")), 22.2);
  leave(ag3, 22.4);
  tl.to(el, { autoAlpha: 0, duration: 0.6, ease: "power2.in" }, 23.9);
  tl.set({}, {}, 25.0); // hold the loop open until here

  // The beats after step 4 were timed for a dependency beat that was dropped; close the gap
  tl.shiftChildren(-1.85, true, 12.95);

  if (import.meta.env.DEV) (window as any).__tl = tl; // dev: scrub from the console, e.g. __tl.pause().seek(17)
  if (reduced) tl.seek("still", false).pause();
  else tl.play(0);

  return {
    play: () => { if (!reduced) { el.classList.remove("paused"); tl.resume(); } },
    pause: () => { tl.pause(); el.classList.add("paused"); },
    destroy: () => { tl.kill(); el.remove(); },
  };
};

export default make;
