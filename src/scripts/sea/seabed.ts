import type { Grid } from "./grid";
import { clamp, hash3 } from "./math";
import { PLANT, SURFACE } from "./styles";
import { addBubble, surfaceY, type World } from "./world";
import { level } from "./water";

const PLANTS = [0.6, 0.97]; // the seaweed's stretch of the floor, as fractions of the width

// Clumps of seaweed: a stalk where the hash says, often next to another. Fixed per layout, so a reload
// grows the same garden.
export function reset(w: World) {
  w.plants = [];
  w.bubbles.length = 0;
  for (let c = Math.floor(w.cols * PLANTS[0]); c < w.cols * PLANTS[1]; c++)
    if (hash3(c, 0, 77) > (w.plants.at(-1)?.c === c - 1 ? 0.45 : 0.82)) w.plants.push({ c, h: 2 + Math.floor(hash3(c, 1, 77) * 4), ph: hash3(c, 2, 77) * 6 });
}

export function update(w: World, dt: number) {
  if ((w.nextBubble -= dt) <= 0) {
    addBubble(w, Math.random() * w.W, w.H - w.ch, 35 + Math.random() * 45);
    w.nextBubble = 0.25 + Math.random() * 0.6;
  }
  for (let k = w.bubbles.length - 1; k >= 0; k--) {
    const b = w.bubbles[k];
    b.y -= b.v * dt; b.ph += dt * 3;
    if (b.y < surfaceY(w, b.x)) w.bubbles.splice(k, 1);
  }
}

// Seaweed sways in the flow over it
export function paintPlants(w: World, g: Grid) {
  for (const p of w.plants) {
    const bend = clamp((w.u[p.c] + w.u[p.c + 1]) * 0.01, -1, 1);
    for (let k = 0; k < p.h; k++) {
      const r = w.rows - 2 - k;
      if (r < g.top || r * w.ch < level[p.c] + w.ch) break;
      const sway = Math.sin(w.t * 0.9 + p.ph + k * 0.7) * 0.6 + (bend * (k + 1)) / p.h;
      g.set(p.c, r, sway > 0.3 ? ")" : sway < -0.3 ? "(" : "|", PLANT);
    }
  }
}

export function paintBubbles(w: World, g: Grid) {
  for (const b of w.bubbles)
    g.set(Math.floor((b.x + Math.sin(b.ph) * 6) / w.cw), Math.floor(b.y / w.ch), b.y - surfaceY(w, b.x) < w.ch * 3 ? "°" : b.v > 60 ? "o" : "·", SURFACE);
}
