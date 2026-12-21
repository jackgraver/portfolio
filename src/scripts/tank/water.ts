import type { Grid } from "./grid";
import { clamp, hash3, vnoise } from "./math";
import { CAUSTIC, SAND, SURFACE } from "./styles";
import { isIsland, splash, swell, type World } from "./world";

export const SPEED = 650; // wave speed, px/s
const THROW = 0.09; // flow speed per px/s of speed the panel gains while sliding
const DRAG = 0.22; // per second: how fast sloshing dies down
const VISC = 0.12; // keeps the surface rounded instead of forming sharp peaks
const STEP = 1 / 240; // physics step, s
const STIR_CAP = 2.5; // rows: a raised sea stirred higher (or lower) than this is slowed hard, so it can't pile up

let flow = new Float32Array(0);
// Surface height at each column edge, so a steep stretch is drawn as one unbroken slope
export let level = new Float32Array(0);
const fit = (cols: number) => {
  if (flow.length !== cols + 1) { flow = new Float32Array(cols + 1); level = new Float32Array(cols + 1); }
};

export function step(w: World, dt: number) {
  const { cols, cw, ch, eta, u, depth, grav, lidL, lidR, cap } = w;
  fit(cols);
  for (let k = Math.round(dt / STEP); k > 0; k--) {
    for (let i = 1; i < cols; i++) u[i] = (u[i] - (STEP * grav * (eta[i] - eta[i - 1])) / cw) * (1 - DRAG * STEP);
    for (let i = 1; i < cols; i++) flow[i] = u[i] + VISC * (u[i - 1] - 2 * u[i] + u[i + 1]);
    u.set(flow);
    if (w.pierce) {
      u.fill(0, lidL, lidR + 2);
      for (let i = 0; i < cols; i++) if (Math.abs(eta[i]) > STIR_CAP * ch) { u[i] *= 1 - 12 * STEP; u[i + 1] *= 1 - 12 * STEP; }
    }
    for (let i = 0; i < cols; i++) eta[i] = clamp(eta[i] - (STEP * depth * (u[i + 1] - u[i])) / cw, -depth * 0.95, w.H - depth - ch);
    if (lidL < 0 || w.pierce) continue;
    // The sea below the text: water pushed up into it is squeezed out past the side it was flowing toward
    let toL = 0, toR = 0;
    for (let i = lidL; i <= lidR; i++) {
      if (eta[i] <= cap[i]) continue;
      const ex = eta[i] - cap[i];
      eta[i] = cap[i];
      if (u[i] + u[i + 1] >= 0) toR += ex; else toL += ex;
    }
    if (lidL === 0) { toR += toL; toL = 0; }
    if (lidR === cols - 1) { toL += toR; toR = 0; }
    if (toL) eta[lidL - 1] += toL;
    if (toR) eta[lidR + 1] += toR;
  }
}

// Drops fall where the pointer rests
export function drops(w: World, dt: number) {
  if (w.aim && (w.nextDrop -= dt) <= 0) { splash(w, w.aim.x, -18); w.nextDrop = 5 + Math.random() * 4; }
}

// The panel sliding: the water is thrown the way it moves. Up/down is a bounce, heaping mid-tank.
export function shake(w: World, ax: number, ay: number, dt: number) {
  for (let i = 1; i < w.cols; i++) w.u[i] += (ax + ay * 0.6 * Math.sin((2 * Math.PI * i) / w.cols)) * dt * THROW * w.force;
}

export function stir(w: World, x: number, dx: number) {
  const c = x / w.cw, push = dx * 1.5 * w.force;
  for (let i = 1; i < w.cols; i++) w.u[i] += push * Math.exp(-(((i - c) / 3) ** 2));
}

// Caustics noise is the costliest part of a frame, and drifts slowly: refresh it every other frame
let noise = new Float32Array(0), frame = 0;

export function paint(w: World, g: Grid) {
  const { cols, rows, cw, ch, depth, eta, lidY, t } = w;
  g.tone.fill(0);
  fit(cols);
  for (let i = 0; i <= cols; i++) level[i] = w.H - depth - (eta[Math.max(0, i - 1)] + eta[Math.min(cols - 1, i)]) / 2 - swell(w, i * cw);
  let highest = Infinity;
  for (let i = 0; i <= cols; i++) highest = Math.min(highest, level[i]);
  const top = (g.top = Math.max(0, Math.floor(highest / ch)));
  const resized = noise.length !== cols * rows;
  if (resized) noise = new Float32Array(cols * rows);
  const fresh = frame++ % 2 === 0 || resized, sandRow = rows - 1;
  for (let c = 0; c < cols; c++) {
    const lo = Math.min(level[c], level[c + 1]), hi = Math.max(level[c], level[c + 1]);
    const steep = hi - lo > ch * 0.6, rising = level[c + 1] < level[c], island = isIsland(w, c);
    for (let r = top; r < rows; r++) {
      const i = r * cols + c, y0 = r * ch, y1 = y0 + ch;
      if (island ? y1 <= lidY[c] : y1 <= lo) continue; // air
      if (!island && y0 <= hi) { // the surface crosses this cell
        const f = ((lo + hi) / 2 - y0) / ch;
        g.glyph[i] = steep ? (rising ? "╱" : "╲") : f < 0.34 ? "¯" : f < 0.67 ? "~" : "_";
        g.tone[i] = SURFACE;
        continue;
      }
      if (r === sandRow) { g.glyph[i] = hash3(c, r, 5) > 0.5 ? "." : ","; g.tone[i] = SAND; continue; }
      if (!g.density[i]) continue;
      // Caustics: drifting light bands, densest near the surface
      if (fresh) noise[i] = vnoise((c * cw) / 55 + t * 0.25, (y0 + ch / 2) / 26 - t * 0.12, t * 0.3);
      const s = noise[i] - ((y0 - hi) / depth) * 0.12;
      if (s > 0.64) { g.glyph[i] = s > 0.74 ? "~" : s > 0.69 ? "-" : "."; g.tone[i] = CAUSTIC; }
    }
  }
}
