import type { Pen } from "./pen";
import { knockCoconut } from "./island";
import { between, clamp } from "./math";
import { FOAM } from "./styles";
import { addFoam, surfaceY, type World } from "./world";

// The island's ends: breakers roll in and wash up them as foam, and water hitting them fast crashes into spray
const SWELL = [2.5, 5]; // s between the breakers that roll in toward the island
const BREAKER = 110; // px/s
const CRASH = 60; // flow speed, px/s, into the island's side that throws spray
const WASH_TIME = 1.6; // s for foam to run up the beach and back

// A breaker from the far wall of one side, toward the island; the wider side more often
export function sendBreaker(w: World, a: number, delay = 0, big = false) {
  if (w.lidL < 0) return;
  const openL = w.lidL * w.cw, openR = w.W - (w.lidR + 1) * w.cw, side = Math.random() * (openL + openR) < openL ? -1 : 1;
  w.breakers.push({ x: side < 0 ? -w.cw * 4 - delay : w.W + w.cw * 4 + delay, dir: -side, a, big });
}

// A swipe sends in a set of bigger ones
export function sendSet(w: World) {
  for (let k = 0; k < 3; k++) sendBreaker(w, between([1.6, 2.2]) * w.ch, k * w.cw * 14, true);
}

export function reset(w: World) {
  w.spray.length = w.washes.length = w.breakers.length = 0;
  if (!w.pierce) return;
  sendBreaker(w, 1.4 * w.ch); // one already on its way in
  const b = w.breakers[0];
  if (b) b.x += b.dir * (b.dir < 0 ? w.W - (w.lidR + 1) * w.cw : w.lidL * w.cw) * 0.6;
}

export function update(w: World, dt: number) {
  const { cw, ch, lidL, lidR } = w;
  if (lidL < 0) return;
  if (w.pierce && (w.nextSwell -= dt) <= 0) { sendBreaker(w, between([0.9, 1.8]) * ch); w.nextSwell = between(SWELL); }

  for (const [e, dir, inflow] of [[lidL - 1, -1, w.u[Math.max(0, lidL - 1)]], [lidR + 1, 1, -w.u[Math.min(w.cols, lidR + 2)]]]) {
    if (e < 0 || e >= w.cols) continue;
    if (!w.pierce && surfaceY(w, e * cw) > w.lidY[dir < 0 ? lidL : lidR] + ch) continue; // the sea is below the text: nothing to hit
    if (inflow <= CRASH * w.force || (w.sprayWait -= dt) > 0) continue;
    w.sprayWait = 0.15;
    const x = (dir < 0 ? lidL : lidR + 1) * cw, k = clamp(inflow / w.force / 250, 0.3, 1);
    for (let n = Math.round(3 + k * 6); n > 0 && w.spray.length < 120; n--)
      w.spray.push({ x: x + dir * Math.random() * cw, y: surfaceY(w, x + dir * cw), vx: dir * between([10, 90]) * k, vy: -between([160, 340]) * k });
    w.island.shake = Math.max(w.island.shake, k);
    if (k > 0.9) knockCoconut(w);
  }

  for (let k = w.breakers.length - 1; k >= 0; k--) {
    const b = w.breakers[k], shore = b.dir > 0 ? lidL * cw : (lidR + 1) * cw, left = (shore - b.x) * b.dir;
    b.x += b.dir * BREAKER * dt;
    if (left < cw * 6 && Math.random() < dt * 10) addFoam(w, b.x + b.dir * cw * 0.5, between([0.4, 0.9])); // whitecaps near the shore
    if (left > 0) continue;
    w.washes.push({ x: shore, dir: b.dir, reach: (b.a / ch) * cw * 4, t: 0 });
    for (let n = Math.round((b.a / ch) * 3); n > 0; n--)
      w.spray.push({ x: shore - b.dir * Math.random() * cw, y: surfaceY(w, shore - b.dir * cw), vx: -b.dir * between([10, 50]), vy: -between([80, 160]) * (b.a / ch) });
    if (b.a > ch * 1.6) w.island.shake = Math.max(w.island.shake, 0.4);
    w.breakers.splice(k, 1);
  }
  for (let k = w.washes.length - 1; k >= 0; k--) if ((w.washes[k].t += dt) > WASH_TIME) w.washes.splice(k, 1);

  for (let k = w.spray.length - 1; k >= 0; k--) {
    const p = w.spray[k];
    p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.vy > 0 && p.y > surfaceY(w, p.x)) { // lands as foam
      if (Math.random() < 0.4) addFoam(w, p.x, between([1, 2.5]));
      w.spray.splice(k, 1);
    }
  }
}

export function draw(w: World, pen: Pen) {
  for (const p of w.spray) pen.draw(p.vy < 0 ? "'" : ".", FOAM, p.x, p.y);
  for (const wash of w.washes) { // up the beach and back, leaving a thinning trail
    const run = wash.reach * Math.sin((Math.PI * wash.t) / WASH_TIME), y = w.island.y - w.ch * 0.5;
    for (let d = 0; d <= run; d += w.cw) pen.draw(d + w.cw > run ? "°" : wash.t < WASH_TIME / 2 ? "~" : "-", FOAM, wash.x + wash.dir * (d + w.cw * 0.5), y);
  }
}
