// Projects panel: the row list and its preview stage (src/components/ProjectStage.astro).
// Desktop: hovering or focusing a row previews it, clicking follows its link.
// Mobile: tapping a row toggles its preview; only the row's "↗" or the stage's repo link opens it.
// Scenes (and GSAP) load once the panel opens, so the landing page doesn't pay for them.

import { track } from "./analytics";
import { SCENE_W, picture, type SceneFactory, type SceneHandle, type SceneHost, type Shot } from "../scenes/types";

const loaders: Record<string, () => Promise<{ default: SceneFactory }>> = {
  carousel: () => import("../scenes/carousel"),
  cicd: () => import("../scenes/cicd"),
  droste: () => import("../scenes/droste"),
  vpsm: () => import("../scenes/vpsm"),
  jtask: () => import("../scenes/jtask"),
};

const HOVER_DELAY = 110; // ms on a row before its stage opens, so a sweep down the list doesn't flash every scene
const HIDE_DELAY = 220; // ms the stage survives once the pointer is off the row, the stage and the safe triangle

const panel = document.getElementById("projects-panel")!;
const stage = document.getElementById("stage")!;
const stageCol = document.getElementById("stage-col")!;
const view = document.getElementById("st-view")!;
const root = document.getElementById("st-scene")!;
const repoEl = document.getElementById("st-repo") as HTMLAnchorElement;
const stackEl = document.getElementById("st-stack")!;
const descEl = document.getElementById("st-desc")!;
const rows = [...document.querySelectorAll<HTMLAnchorElement>(".row[data-scene]")];

const mobile = matchMedia("(max-width: 860px), (hover: none)");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const visible = () => !panel.inert && !document.hidden;

let current: HTMLAnchorElement | null = null; // the row the stage shows (or last showed)
let open = false;
let scene: SceneHandle | null = null;
let token = 0; // bumps on every mount/unmount, so a scene that finishes loading too late is dropped

// Scale the fixed-size scene to the stage's width
new ResizeObserver(([e]) => root.style.setProperty("--k", String(e.contentRect.width / SCENE_W))).observe(view);

function wipCard(row: HTMLAnchorElement): HTMLElement {
  const el = document.createElement("div");
  el.className = "sc-wip";
  el.innerHTML = `<strong>${row.dataset.title}</strong><span>work in progress</span>`;
  return el;
}

const shots = (row: HTMLAnchorElement): Shot[] => JSON.parse(row.dataset.images ?? "[]");

function unmount() {
  token++;
  scene?.destroy();
  scene = null;
  root.replaceChildren();
}

// For a scene that reaches past the stage (the portfolio scene zooms the whole page)
let locked = false; // the scene is moving the page: input is ignored and the stage stays open
const pointer = { x: -1, y: -1 }; // tracked on desktop only
const host: SceneHost = {
  get compact() { return mobile.matches; },
  lock(on) { locked = on; document.documentElement.classList.toggle("scene-lock", on); },
  finish() {
    const row = current;
    stage.classList.add("snap"); // no fade: the stage must be gone in the very frame the zoom ends
    hide(true);
    requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.remove("snap")));
    // Loop the dive while the row is still tapped open or hovered
    hoverTimer = window.setTimeout(() => {
      const under = document.elementFromPoint(pointer.x, pointer.y);
      if (!open && row && (mobile.matches || (under && row.contains(under)))) show(row);
    }, HOVER_DELAY);
  },
};

async function mount(row: HTMLAnchorElement) {
  unmount();
  const id = token;
  const load = loaders[row.dataset.scene!];
  if (!load) { root.append(wipCard(row)); return; }
  const { default: make } = await load();
  if (id !== token) return;
  scene = make(root, { reduced: reduced.matches, title: row.dataset.title!, images: shots(row), host });
  if (!visible()) scene.pause();
}

function place(row: HTMLAnchorElement) {
  if (mobile.matches) row.parentElement!.append(stage); // under the row, inside its <li>
  else if (stage.parentElement !== stageCol) stageCol.append(stage);
}

/** Open the stage on `row`, starting its scene from the top (unless it's already showing it). */
function show(row: HTMLAnchorElement) {
  clearTimeout(hideTimer); hideTimer = 0;
  if (open && row === current) return;
  current?.classList.remove("sel");
  current = row;
  row.classList.add("sel");
  resetStageRect();
  repoEl.textContent = `jackgraver/${row.dataset.title}`;
  repoEl.href = row.href;
  stackEl.textContent = row.dataset.stack ?? "";
  descEl.textContent = row.dataset.desc ?? "";
  place(row);
  mount(row);
  open = true;
  stage.classList.add("on");
  // "click:project-x" -> "view:project-x": this project's scene was shown
  if (row.dataset.track) track(row.dataset.track.replace(/^click:/, "view:"));
}

let hideTimer = 0;
function hide(now = false) {
  clearTimeout(hideTimer); hideTimer = 0;
  cancelAim();
  if (!open) return;
  open = false;
  stage.classList.remove("on");
  current?.classList.remove("sel");
  // Let the fade-out finish before the scene goes away
  const id = token;
  if (now) unmount();
  else setTimeout(() => { if (!open && id === token) unmount(); }, 200);
}
/** Hide after HIDE_DELAY, unless something keeps it open first. A pending hide isn't pushed back. */
const hideSoon = () => { if (!hideTimer && !locked) hideTimer = window.setTimeout(hide, HIDE_DELAY); };
const keep = () => { clearTimeout(hideTimer); hideTimer = 0; };

// Safe triangle: from where the pointer last was on the open row to the stage's near edge. While the
// pointer moves inside it, it's heading for the stage: rows it crosses don't take over and the stage
// doesn't close. Should it stop on a row there (AIM_IDLE), that row takes over after all.
const AIM_IDLE = 140; // ms
const AIM_PAD = 12; // px the triangle's base reaches past the stage's top and bottom
let apex: { x: number; y: number } | null = null;
let aimRow: HTMLAnchorElement | null = null;
let aimTimer = 0;
function cancelAim() { clearTimeout(aimTimer); aimTimer = 0; aimRow = null; }
// Cached: reading it on every mousemove would force a layout while the scene animates
let stageRect: DOMRect | null = null;
const resetStageRect = () => { stageRect = null; };
addEventListener("resize", resetStageRect, { passive: true });
panel.addEventListener("scroll", resetStageRect, { passive: true });
stage.addEventListener("transitionend", resetStageRect);
function inTriangle(x: number, y: number) {
  if (!apex) return false;
  const r = (stageRect ??= stage.getBoundingClientRect());
  const ax = apex.x, ay = apex.y, bx = r.left, by = r.top - AIM_PAD, cx = r.left, cy = r.bottom + AIM_PAD;
  if (x < ax || x > bx) return false;
  const side = (px: number, py: number, qx: number, qy: number) => (qx - px) * (y - py) - (qy - py) * (x - px);
  const d1 = side(ax, ay, bx, by), d2 = side(bx, by, cx, cy), d3 = side(cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

// Only the current mode's listeners are attached: a tap also fires mouse events (and on Android
// focuses the row), which the desktop listeners would act on.
let hoverTimer = 0;

function desktopInput(signal: AbortSignal) {
  const on = { signal };
  document.addEventListener("mousemove", (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (locked || !open) return;
    const t = e.target as Element;
    const row = t.closest?.<HTMLAnchorElement>(".row[data-scene]") ?? null;
    if (row && row === current) { apex ??= { x: 0, y: 0 }; apex.x = e.clientX; apex.y = e.clientY; cancelAim(); keep(); return; }
    if (stage.contains(t)) { cancelAim(); keep(); return; }
    if (inTriangle(e.clientX, e.clientY)) {
      keep();
      if (row) {
        aimRow = row;
        clearTimeout(aimTimer);
        aimTimer = window.setTimeout(() => { const r = aimRow; cancelAim(); if (r?.matches(":hover")) show(r); }, AIM_IDLE);
      } else cancelAim();
      return;
    }
    cancelAim();
    if (row) show(row);
    else hideSoon();
  }, on);
  rows.forEach((row) => {
    row.addEventListener("mouseenter", (e) => {
      if (locked || open) return;
      clearTimeout(hoverTimer);
      apex = { x: e.clientX, y: e.clientY };
      hoverTimer = window.setTimeout(() => show(row), HOVER_DELAY);
    }, on);
    row.addEventListener("mouseleave", () => { if (!open) clearTimeout(hoverTimer); }, on);
    row.addEventListener("focus", () => { if (!locked) show(row); }, on);
    row.addEventListener("blur", (e) => { if (!locked && !stage.contains(e.relatedTarget as Node)) hideSoon(); }, on);
  });
  document.documentElement.addEventListener("mouseleave", () => { clearTimeout(hoverTimer); hideSoon(); }, on);
  repoEl.addEventListener("blur", (e) => { if (!locked && !rows.includes(e.relatedTarget as HTMLAnchorElement)) hideSoon(); }, on);
}

function mobileInput(signal: AbortSignal) {
  const on = { signal };
  rows.forEach((row) => row.addEventListener("click", (e) => {
    if (e.detail === 0 || (e.target as Element).closest(".go")) return; // Enter, or the ↗ link
    e.preventDefault();
    if (open && row === current) hide();
    else show(row);
  }, on));
  document.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (open && !locked && !stage.contains(t) && !t.closest?.(".row[data-scene]")) hide();
  }, on);
}

let input = new AbortController();
function bindInput() {
  input.abort();
  input = new AbortController();
  (mobile.matches ? mobileInput : desktopInput)(input.signal);
}
bindInput();
mobile.addEventListener("change", () => { clearTimeout(hoverTimer); hide(); bindInput(); });

// Pause while the panel is slid away (go() in index.astro marks it inert) or the tab is hidden
function sync() {
  if (!visible()) scene?.pause();
  else scene?.play();
}
// Warmed in idle time once the panel is on screen, so a first hover is instant
let preloaded = false;
let warm: HTMLElement[] = []; // held so the loads aren't collected
function preload() {
  if (preloaded || panel.inert) return;
  preloaded = true;
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
  idle(() => {
    // Same <picture> markup as the carousel, so the browser picks the same format and width
    warm = rows.flatMap(shots).map((s) => Object.assign(document.createElement("div"), { innerHTML: picture(s) }));
    Object.values(loaders).forEach((load) => load().catch(() => {}));
  });
}
preload();
new MutationObserver(() => { if (panel.inert) hide(); else preload(); sync(); }).observe(panel, { attributes: true, attributeFilter: ["inert"] });
document.addEventListener("visibilitychange", sync);
