// Landing-page background: an ASCII seascape seen from the side, drawn on a canvas behind the intro, with a
// boat and its captain on top and fish, bubbles and seaweed below. The panel's own slides and the pointer move
// the water. The intro's text is an island. Where there's room beside it, sea level is the top of the name
// and the text block is a wall the water can't cross: breakers roll in and wash up its ends, a swipe sends
// in a bigger set, and stirring hard crashes into spray. On narrow screens the sea sits below the text, which
// is a ceiling the water can't rise through, and a swipe throws the water instead.
import * as boat from "./boat";
import * as fish from "./fish";
import * as foam from "./foam";
import { Grid } from "./grid";
import { Pen } from "./pen";
import * as island from "./island";
import { CELL_SCALE, layout } from "./layout";
import * as seabed from "./seabed";
import * as shore from "./shore";
import { readStyles } from "./styles";
import * as water from "./water";
import * as weather from "./weather";
import { createWorld, splash, surfaceY } from "./world";

const FPS_ACTIVE = 30, FPS_CALM = 12; // redraw rates while things move / while only the caustics drift
const SLIDE_GRACE = 1100; // ms: keep running this long after a slide starts (the slide is 0.9s)

const home = document.getElementById("home");
const mainScreen = document.getElementById("main");
const intro = document.querySelector<HTMLElement>(".intro");
if (home && mainScreen && intro) start(home, mainScreen, intro);

function start(home: HTMLElement, mainScreen: HTMLElement, intro: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "sea";
  canvas.setAttribute("aria-hidden", "true");
  home.prepend(canvas);
  const ctx = canvas.getContext("2d")!;
  const w = createWorld(), grid = new Grid();
  let pen = new Pen(ctx, []);
  const restyle = () => (pen = new Pen(ctx, readStyles(home)));
  fish.reset(w, true);

  function measure() {
    if (!home.getBoundingClientRect().width) return false;
    const font = `${parseFloat(getComputedStyle(intro.querySelector("h1")!).fontSize) * CELL_SCALE}px ${getComputedStyle(home).fontFamily}`;
    ctx.font = font;
    layout(w, grid, home, intro, ctx.measureText("M").width, parseFloat(ctx.font));
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(w.W * dpr); canvas.height = Math.round(w.H * dpr); // resets the context's state
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Object.assign(ctx, { font, textAlign: "center", textBaseline: "middle" });
    restyle();
    return true;
  }

  function physics(dt: number) {
    water.step(w, dt);
    water.drops(w, dt);
    shore.update(w, dt);
    island.update(w, dt);
    boat.update(w, dt);
    foam.update(w, dt);
    seabed.update(w, dt);
    fish.update(w, dt);
    weather.update(w);
  }

  function render() {
    water.paint(w, grid);
    foam.paint(w, grid);
    boat.paint(w, grid);
    seabed.paintPlants(w, grid);
    fish.paint(w, grid);
    seabed.paintBubbles(w, grid);
    weather.paint(w, grid);
    ctx.clearRect(0, 0, w.W, w.H);
    grid.flush(pen);
    shore.draw(w, pen);
    island.draw(w, pen, grid.density);
    boat.draw(w, pen);
    fish.draw(w, pen);
  }

  // Pointer input in panel coordinates. Touch goes through touch events: pointer events stop once the
  // browser claims the gesture, and a swipe between panels should still stir the water.
  function pointer(cx: number, cy: number, kind: "move" | "down") {
    const h = home.getBoundingClientRect(), x = cx - h.left, y = cy - h.top;
    w.aim = { x, y }; w.lastInput = performance.now();
    if (kind === "down") { if (y > surfaceY(w, x) - w.ch) splash(w, x, -12); }
    else if (w.lastPt && y > surfaceY(w, x)) water.stir(w, x, x - w.lastPt.x);
    w.lastPt = { x, y };
    wake();
  }
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && timer) pointer(e.clientX, e.clientY, "move"); });
  addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && timer) pointer(e.clientX, e.clientY, "down"); });
  addEventListener("touchstart", (e) => { if (timer) pointer(e.touches[0].clientX, e.touches[0].clientY, "down"); }, { passive: true });
  addEventListener("touchmove", (e) => { if (timer) pointer(e.touches[0].clientX, e.touches[0].clientY, "move"); }, { passive: true });
  addEventListener("touchend", () => (w.lastPt = null));
  document.addEventListener("mouseleave", () => (w.aim = w.lastPt = null));

  // Loop. Draws on a timer at the rate it needs (not on every animation frame), and only while the panel
  // is on screen: the landing panel or the whole main screen going inert means a slide away has started,
  // and the water keeps moving until the slide is over.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 720px)"); // phones get no seascape (index.astro)
  const off = () => document.documentElement.dataset.sea === "off" || narrow.matches; // or switched off in the footer
  let timer = 0, nextAt = 0, prev = 0, graceUntil = 0;
  let px = 0, py = 0, vx = 0, vy = 0, ax = 0, ay = 0; // the panel's on-screen motion
  const onScreen = () => (!home.inert && !mainScreen.inert) || performance.now() < graceUntil;
  const calm = () =>
    performance.now() > graceUntil && performance.now() - w.lastInput > 1500 && !w.fish.length && !w.breakers.length && !w.washes.length &&
    Math.abs(w.boat.vx) < 5 && w.u.every((v) => Math.abs(v) < 8);

  function frame() {
    const now = performance.now(), dt = Math.min(now - prev, 100) / 1000;
    prev = now; w.t += dt;
    // The panel only moves in a slide, so only then is its position read (a layout read each frame)
    const sliding = now < graceUntil;
    if (!sliding && !onScreen()) { timer = 0; return; } // slid away
    const r = sliding ? home.getBoundingClientRect() : null;
    if (r && dt > 0) {
      const nvx = (r.left - px) / dt, nvy = (r.top - py) / dt;
      ax += ((nvx - vx) / dt - ax) * 0.5; ay += ((nvy - vy) / dt - ay) * 0.5; // frame differences of a transition are jittery
      // Only while the slide speeds up: that throws the water, and its braking doesn't take the throw back
      if (!w.pierce && ax * nvx + ay * nvy > 0) water.shake(w, ax, ay, dt);
      vx = nvx; vy = nvy;
    }
    if (r) { px = r.left; py = r.top; } else vx = vy = ax = ay = 0;
    physics(dt);
    render();
    schedule(1000 / (calm() ? FPS_CALM : FPS_ACTIVE));
  }
  function schedule(ms: number) {
    nextAt = performance.now() + ms;
    timer = setTimeout(frame, ms);
  }
  function update() {
    const run = !off() && onScreen() && !document.hidden && !reduced.matches;
    if (run && !timer) {
      prev = performance.now();
      const r = home.getBoundingClientRect();
      px = r.left; py = r.top; vx = vy = ax = ay = 0;
      schedule(0);
    } else if (!run && timer) {
      clearTimeout(timer);
      timer = 0;
    }
  }
  // Input while calm: don't wait out the rest of a long calm-rate gap
  function wake() {
    if (!timer || nextAt - performance.now() <= 1000 / FPS_ACTIVE) return;
    clearTimeout(timer);
    schedule(1000 / FPS_ACTIVE);
  }

  const relayout = () => { if (!off() && measure()) render(); };
  relayout();
  const ro = new ResizeObserver(relayout);
  ro.observe(home); ro.observe(intro);
  document.fonts?.ready.then(relayout);
  new MutationObserver(() => { relayout(); update(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-sea"] });
  const slide = new MutationObserver(() => {
    graceUntil = performance.now() + SLIDE_GRACE;
    fish.scatter(w);
    if (w.pierce && timer) shore.sendSet(w);
    update();
  });
  slide.observe(home, { attributes: true, attributeFilter: ["inert"] });
  slide.observe(mainScreen, { attributes: true, attributeFilter: ["inert"] });
  document.addEventListener("visibilitychange", update);
  reduced.addEventListener("change", update);
  narrow.addEventListener("change", () => { relayout(); update(); });
  update();
}
