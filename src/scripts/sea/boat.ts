import type { Pen } from "./pen";
import type { Grid } from "./grid";
import { between, clamp } from "./math";
import { CREW, HULL, SAIL } from "./styles";
import { addFoam, colAt, flowAt, slope, splash, surfaceY, swell, type World } from "./world";

// A one-cell sail on the mast, over a hull with a railing
const BOAT = ["    |\\  ", "    |   ", "\\______/"];
// Drawn over the same cells: the sail's foot, closing it, and the railing above the hull's floor
const OVER = ["     _  ", "", " -+-+-+ "];
const MID = (BOAT[2].length - 1) / 2;
const DECK = [0.8, 6.2]; // the captain's walkable stretch, in boat columns
const OVERBOARD = 0.8; // rad: a surface this steep under the boat throws the captain off
const WASHED_OFF = 0.3; // chance each of a slide's big breakers throws the captain off

const boatW = (w: World) => BOAT[2].length * w.cw, boatH = (w: World) => BOAT.length * w.ch;

// Would a boat at x, riding at y, touch the text above?
function hitsText(w: World, x: number, y: number) {
  const half = boatW(w) / 2;
  for (let c = Math.max(0, Math.floor((x - half) / w.cw)); c <= Math.min(w.cols - 1, Math.floor((x + half) / w.cw)); c++)
    if (w.lidY[c] > y - boatH(w)) return true;
  return false;
}

export function reset(w: World, x: number) {
  Object.assign(w.boat, { x, y: w.H - w.depth, vx: 0, a: 0 });
  Object.assign(w.skipper, { state: "deck", mood: "", moodT: 0 });
}

function startle(w: World) {
  const s = w.skipper;
  if (s.state === "deck" && s.mood !== "duck") { s.mood = "duck"; s.moodT = 1.2; }
}

export function update(w: World, dt: number) {
  const { boat } = w, sl = slope(w, boat.x);
  boat.vx += (-sl * 900 + (flowAt(w, colAt(w, boat.x)) - boat.vx) * 1.5) * dt;
  let nx = boat.x + boat.vx * dt;
  const half = boatW(w) / 2, hard = Math.abs(boat.vx) > 40;
  if (nx < half || nx > w.W - half) { nx = clamp(nx, half, w.W - half); boat.vx *= -0.4; if (hard) startle(w); }
  if (hitsText(w, nx, surfaceY(w, nx)) && !hitsText(w, boat.x, surfaceY(w, boat.x))) { nx = boat.x; boat.vx *= -0.4; if (hard) startle(w); }
  boat.x = nx;
  boat.y += (surfaceY(w, boat.x) - boat.y) * Math.min(1, dt * 10);
  // Lists with the water across the hull, breakers included; never capsizes
  const tilt = sl + (swell(w, boat.x + half) - swell(w, boat.x - half)) / (2 * half);
  boat.a += (clamp(Math.atan(-tilt), -0.45, 0.45) - boat.a) * Math.min(1, dt * 6);
  if (Math.abs(boat.a) > 0.35) startle(w);
  if (Math.abs(boat.vx) > 30 && (boat.nextWake -= dt) <= 0) {
    addFoam(w, boat.x - Math.sign(boat.vx) * (half + w.cw * 0.5), 1.2, true);
    boat.nextWake = 0.08;
  }
  for (const b of w.breakers) {
    if (!b.big || b.passed || Math.abs(b.x - boat.x) > half) continue;
    b.passed = true;
    if (w.skipper.state === "deck" && Math.random() < WASHED_OFF) throwOff(w, b.dir);
  }
  captain(w, dt, sl);
}

function throwOff(w: World, dir: number) {
  const { boat, skipper: s, cw, ch } = w;
  Object.assign(s, { state: "air", x: boat.x + (s.pos - MID) * cw, y: boat.y - ch * 2, vx: boat.vx + dir * 160, vy: -260, mood: "" });
}

function captain(w: World, dt: number, sl: number) {
  const s = w.skipper, { boat, aim, cw, ch } = w;
  if ((s.moodT -= dt) <= 0) s.mood = "";
  if (s.state === "deck") {
    if (Math.abs(Math.atan(-sl)) > OVERBOARD) return throwOff(w, -Math.sign(sl)); // toward the low side
    if (aim && !s.mood && Math.abs(aim.x - boat.x) < boatW(w) / 2 + ch && aim.y > boat.y - boatH(w) - ch && aim.y < boat.y + ch) { s.mood = "wave"; s.moodT = 1.6; }
    if (s.mood || (s.wait -= dt) > 0) return;
    const d = s.target - s.pos;
    if (Math.abs(d) < 0.05) { s.target = between(DECK); s.wait = between([1, 4]); }
    else s.pos += Math.sign(d) * Math.min(Math.abs(d), 1.4 * dt);
  } else if (s.state === "air") {
    s.vy += 900 * dt; s.x = clamp(s.x + s.vx * dt, 0, w.W); s.y += s.vy * dt;
    if (s.vy > 0 && s.y > surfaceY(w, s.x)) { s.state = "swim"; splash(w, s.x, -8); }
  } else {
    s.y = surfaceY(w, s.x) + ch * 0.2;
    s.x += Math.sign(boat.x - s.x) * 70 * dt;
    if (Math.abs(s.x - boat.x) < boatW(w) / 2 - cw) // climbs back aboard where it reached the boat
      Object.assign(s, { state: "deck", pos: clamp((s.x - boat.x) / cw + MID, DECK[0], DECK[1]), mood: "drip", moodT: 1.5, wait: 1 });
  }
}

// Keep the waterline glyphs out from under the hull
export function paint(w: World, g: Grid) {
  const bc = Math.floor(w.boat.x / w.cw), br = Math.floor(w.boat.y / w.ch), hw = Math.ceil(BOAT[2].length / 2);
  for (let r = br - BOAT.length; r <= br + 1; r++) for (let c = bc - hw; c <= bc + hw; c++) g.clear(c, r);
}

// Drawn off the grid, so it can tilt and move smoothly
export function draw(w: World, pen: Pen) {
  const { boat, skipper: s, cw, ch } = w, { ctx } = pen;
  const rowY = (k: number) => (k - BOAT.length + 0.5) * ch;
  const onDeck = s.state === "deck", ducked = s.mood === "duck", flap = Math.floor(w.t * 4) % 2;
  ctx.save();
  ctx.translate(boat.x, boat.y + ch * 0.3); // hull sits a little under the waterline
  ctx.rotate(boat.a);
  for (let k = 0; k < BOAT.length; k++) {
    const reach = k === 0 && s.mood === "wave" ? 1.6 : 0.6; // waving arms cover the cells either side
    for (const line of [BOAT[k], OVER[k]])
      for (let j = 0; j < line.length; j++) {
        const g = line[j];
        if (g === " ") continue;
        if (onDeck && k < 2 && Math.abs(j - s.pos) < reach && (k === 1 || !ducked)) continue; // the captain stands in front
        pen.draw(g, k === 0 && g !== "|" ? SAIL : HULL, (j - MID) * cw, rowY(k));
      }
  }
  if (onDeck) {
    const x = (s.pos - MID) * cw;
    if (ducked) {
      pen.draw("o", CREW, x, rowY(1));
      if (s.moodT > 0.7) pen.draw("!", CREW, x, rowY(0));
    } else {
      const walking = Math.abs(s.target - s.pos) > 0.05 && s.wait <= 0 && !s.mood;
      pen.draw(s.mood === "wave" ? (flap ? "\\o/" : "_o/") : "o", CREW, x, rowY(0));
      pen.draw(walking ? (Math.floor(s.pos * 3) % 2 ? "/" : "\\") : "|", CREW, x, rowY(1));
      if (s.mood === "drip") pen.draw(flap ? "," : "'", CREW, x + cw, rowY(1));
    }
  }
  ctx.restore();
  pen.forget(); // restore() put back the style from before save()
  if (!onDeck) pen.draw(s.state === "air" ? "\\o/" : flap ? "~o" : "o~", CREW, s.x, s.y);
}
