import type { Pen } from "./pen";
import type { Grid } from "./grid";
import { between, clamp, lerp } from "./math";
import { FISH as FISH_STYLE } from "./styles";
import { addBubble, surfaceY, type Fish, type World } from "./world";

const FISH = ["><>", "><(°>", "><((°>"]; // facing right; mirrored when swimming left
const FIRST_FISH = [1, 4], FISH_GAP = [5, 10]; // s: the first fish's delay after load, then the gap between fish
const SWIM = [35, 60], FLEE = 520; // px/s
const SAME_SIDE = 0.25; // odds the next fish come from the side the last ones did
const SCARE = 12; // cells: a fleeing fish spooks the fish this close to it

const MIRROR: Record<string, string> = { ">": "<", "<": ">", "(": ")", ")": "(" };
const mirrored = new Map(FISH.map((f) => [f, [...f].reverse().map((g) => MIRROR[g] ?? g).join("")]));
const groupSize = () => { const r = Math.random(); return r < 0.5 ? 1 : r < 0.75 ? 2 : 3 + Math.floor(Math.random() * 3); };

export function reset(w: World, first = false) {
  w.fish.length = 0;
  if (first) { w.nextFish = between(FIRST_FISH); w.lastDir = Math.random() < 0.5 ? 1 : -1; }
}

export function flee(w: World, f: Fish) {
  f.fleeing = true;
  f.dir = f.x < w.W / 2 ? -1 : 1; // out the nearer side
  for (let b = 0; b < 3; b++) addBubble(w, f.x + (Math.random() - 0.5) * f.body.length * w.cw, f.y, 50 + Math.random() * 30);
}

export function scatter(w: World) {
  for (const f of w.fish) if (!f.fleeing) flee(w, f);
}

function spawn(w: World) {
  const { cw, ch } = w;
  const dir = (w.lastDir = Math.random() < SAME_SIDE ? w.lastDir : -w.lastDir), speed = between(SWIM), n = groupSize();
  const top = w.seaFloorTop + ch * 2, bottom = w.H - ch * 2, y0 = lerp(top, bottom, Math.random());
  for (let k = 0; k < n; k++) { // a group swims together: same way and pace, staggered behind the leader
    const body = FISH[Math.floor(Math.random() * FISH.length)], back = k * (5 + Math.random() * 4) * cw;
    w.fish.push({
      x: dir > 0 ? -body.length * cw - back : w.W + body.length * cw + back,
      y: clamp(y0 + (k ? (Math.random() - 0.5) * ch * 6 : 0), top, bottom),
      vx: dir * speed * (0.95 + Math.random() * 0.1), dir, ph: Math.random() * 6, body, fleeing: false,
    });
  }
}

export function update(w: World, dt: number) {
  if ((w.nextFish -= dt) <= 0) { spawn(w); w.nextFish = between(FISH_GAP); }
  const { aim, ch, cw } = w;
  for (let k = w.fish.length - 1; k >= 0; k--) {
    const f = w.fish[k], half = (f.body.length * cw) / 2;
    if (!f.fleeing && aim && Math.abs(aim.x - f.x) < half + ch && Math.abs(aim.y - f.y) < ch * 1.5) {
      flee(w, f);
      for (const o of w.fish) if (!o.fleeing && Math.hypot(o.x - f.x, o.y - f.y) < SCARE * cw) flee(w, o);
    }
    f.vx += ((f.fleeing ? FLEE * f.dir : f.vx) - f.vx) * Math.min(1, dt * 5);
    f.x += f.vx * dt; f.ph += dt * (f.fleeing ? 14 : 3);
    if (!f.fleeing && surfaceY(w, f.x) > f.y - ch * 1.5) flee(w, f); // the water dropping onto it
    if (f.fleeing) f.y = Math.max(f.y, surfaceY(w, f.x) + ch); // and on its way out, stays under the surface
    if ((f.vx < 0 && f.x < -half * 3) || (f.vx > 0 && f.x > w.W + half * 3)) w.fish.splice(k, 1); // gone out the way it swims
  }
}

// Clear the light bands behind each fish so it reads
export function paint(w: World, g: Grid) {
  for (const f of w.fish) {
    const r = Math.floor(f.y / w.ch), c0 = Math.floor(f.x / w.cw), hw = Math.ceil(f.body.length / 2);
    for (let c = c0 - hw; c <= c0 + hw; c++) g.clear(c, r);
  }
}

export function draw(w: World, pen: Pen) {
  for (const f of w.fish) {
    const body = f.dir > 0 ? f.body : mirrored.get(f.body)!, n = body.length;
    for (let j = 0; j < n; j++) {
      const fromTail = f.dir > 0 ? j : n - 1 - j, wag = Math.sin(f.ph - fromTail) * w.ch * 0.12 * (1 - fromTail / n);
      pen.draw(body[j], FISH_STYLE, f.x + (j - (n - 1) / 2) * w.cw, f.y + wag);
    }
  }
}
