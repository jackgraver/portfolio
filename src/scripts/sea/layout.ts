import * as boat from "./boat";
import * as fish from "./fish";
import type { Grid } from "./grid";
import * as island from "./island";
import { clamp, hash3 } from "./math";
import * as seabed from "./seabed";
import * as shore from "./shore";
import { SPEED } from "./water";
import * as weather from "./weather";
import type { World } from "./world";

const TEXT_PAD = 6, TEXT_BAND = 36; // art is cleared within TEXT_PAD px of the text, then thins out over TEXT_BAND
export const CELL_SCALE = 0.144; // grid cell size relative to the name's font size, so the art scales with it
const LID_PAD = 4; // gap between the text and the highest the water can reach under it
const LOW_FILL = 0.21; // sea depth, fraction of the panel height, when the sea sits below the text
const OPEN_SEA = 0.3; // the widest open water beside the text, fraction of the width, that raises the sea to the name

type Box = { l: number; r: number; t: number; b: number };

// Measure the page and size everything to it. cw/ch are the measured cell size; the rest follows.
export function layout(w: World, g: Grid, home: HTMLElement, intro: HTMLElement, cw: number, ch: number) {
  const h = home.getBoundingClientRect();
  const W = (w.W = h.width), H = (w.H = h.height);
  const cols = (w.cols = Math.ceil(W / cw)), rows = (w.rows = Math.ceil(H / ch));
  w.cw = cw; w.ch = ch;
  g.resize(cols, rows, cw, ch);

  const box = (b: DOMRect): Box => ({ l: b.left - h.left, r: b.right - h.left, t: b.top - h.top, b: b.bottom - h.top });
  const range = (el: Element) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  const name = intro.querySelector("h1")!;
  const text = [
    range(name), range(intro.querySelector(".now")!), range(intro.querySelector(".meta")!),
    ...[...intro.querySelectorAll(".tag, .links > *")].map((e) => e.getBoundingClientRect()),
  ].map(box);
  const arrow = home.querySelector("#next"); // in the water, but not part of the island
  const clearOf = arrow ? [...text, box(arrow.getBoundingClientRect())] : text;

  for (let i = 0; i < cols * rows; i++) {
    const x = ((i % cols) + 0.5) * cw, y = (Math.floor(i / cols) + 0.5) * ch;
    let d = Infinity;
    for (const b of clearOf) d = Math.min(d, Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)));
    const k = clamp((d - TEXT_PAD) / TEXT_BAND);
    g.density[i] = k * k * (3 - 2 * k);
    g.rnd[i] = hash3(i % cols, Math.floor(i / cols), 911);
  }

  const nameBox = box(range(name)), fsName = ch / CELL_SCALE;
  Object.assign(w.island, { x: nameBox.l + fsName * 0.12, y: nameBox.t + fsName * 0.27, l: nameBox.l, r: nameBox.r });

  w.eta = new Float32Array(cols); w.u = new Float32Array(cols + 1);
  w.lidY = new Float32Array(cols).fill(-Infinity); w.cap = new Float32Array(cols).fill(Infinity); w.lidL = w.lidR = -1;
  for (let c = 0; c < cols; c++) {
    const l = c * cw, r = l + cw;
    for (const b of text) if (b.r + LID_PAD > l && b.l - LID_PAD < r) w.lidY[c] = Math.max(w.lidY[c], b.b + LID_PAD);
    if (w.lidY[c] > -Infinity) { if (w.lidL < 0) w.lidL = c; w.lidR = c; }
  }
  const { lidL, lidR } = w;
  w.pierce = lidL >= 0 && Math.max(lidL, cols - 1 - lidR) * cw >= W * OPEN_SEA;
  if (w.pierce) w.lidY.fill(Math.max(...w.lidY.slice(lidL, lidR + 1)), lidL, lidR + 1); // one solid block, no water in its gaps
  w.depth = w.pierce ? H - w.island.y : H * LOW_FILL;
  w.grav = (SPEED * SPEED) / w.depth;
  // The same flow raises deeper water higher, so push a deep sea less; and less again, as there's less
  // screen above a raised sea for it to slosh into
  w.force = ((H * LOW_FILL) / w.depth) * (w.pierce ? 0.5 : 1);
  for (let c = lidL; c >= 0 && c <= lidR; c++) w.cap[c] = H - w.depth - w.lidY[c];
  w.seaFloorTop = Math.max(...w.lidY.filter(isFinite), H - w.depth);

  w.foam.length = 0;
  fish.reset(w);
  island.reset(w);
  seabed.reset(w);
  shore.reset(w);
  weather.reset(w, home);
  const openL = lidL * cw, openR = W - (lidR + 1) * cw; // the boat starts in the middle of the wider side
  boat.reset(w, !w.pierce ? W * 0.72 : openR >= openL ? W - openR / 2 : openL / 2);
}
