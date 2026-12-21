import { clamp } from "./math";

export type Pt = { x: number; y: number };
export type Fish = { x: number; y: number; vx: number; dir: number; ph: number; body: string; fleeing: boolean };
export type Bubble = { x: number; y: number; v: number; ph: number };
export type Foam = { x: number; life: number; max: number; wake: boolean };
export type Spray = { x: number; y: number; vx: number; vy: number };
// A breaker is drawn on top of the simulated surface: a crest `a` px tall at x, travelling dir
export type Breaker = { x: number; dir: number; a: number; big: boolean; passed?: boolean }; // big: from a slide's set
// Foam running up the island's end and back: from edge x, inward dir, reach in px
export type Wash = { x: number; dir: number; reach: number; t: number };
export type Nut = { state: "palm" | "fall" | "roll" | "float" | "sink" | "sand"; x: number; y: number; vx: number; vy: number; t: number };
// A cloud's cells, cols wide, row-major: glyph ("" = empty) and shade (0 = white). It sits at x0 when its
// sky starts (t0, ms on the clock) and drifts v px/s from there. A wrapping one is a deck of cloud as wide
// as the sky that comes back round. life 0–1: how much of it shows, filling in (or thinning out, when
// fading) from `since`.
export type Cloud = {
  x: number; x0: number; t0: number; since: number; row: number; v: number; cols: number;
  glyph: string[]; tone: Uint8Array; wrap: boolean; seed: number; life: number; fading: boolean;
};
export type Plant = { c: number; h: number; ph: number };
export type Skipper = {
  state: "deck" | "air" | "swim";
  // On deck, pos is a boat column and mood a short reaction; off it, x/y/vx/vy are panel coordinates
  pos: number; target: number; wait: number; mood: "" | "wave" | "duck" | "drip"; moodT: number;
  x: number; y: number; vx: number; vy: number;
};

const FOAM_MAX = 300;

export type World = ReturnType<typeof createWorld>;

// Everything the seascape knows, shared by its parts. Panel coordinates are CSS px from the landing panel's
// top left; columns are the grid's.
export function createWorld() {
  return {
    W: 0, H: 0, cw: 0, ch: 0, cols: 0, rows: 0, t: 0,

    // Linear shallow water on one row of columns: surface height eta per column, flow u between columns
    depth: 0, grav: 0,
    force: 1, // how hard swipes and stirring push this sea
    eta: new Float32Array(0), u: new Float32Array(0),
    // The text block: per column, the lowest text edge above it (lidY) and, when the sea sits below the
    // text, the surface height that reaches it (cap)
    lidY: new Float32Array(0), cap: new Float32Array(0), lidL: -1, lidR: -1,
    pierce: false, // the island stands in the sea (its columns are a wall) rather than above it
    seaFloorTop: 0, // the top of the open water under the island, where fish can swim the whole width
    island: { x: 0, y: 0, l: 0, r: 0, shake: 0 }, // palm base, and the name's left/right edges

    aim: null as Pt | null, // where the pointer is: drops fall there, fish and the captain notice it
    lastPt: null as Pt | null,
    lastInput: 0,

    boat: { x: 0, y: 0, vx: 0, a: 0, nextWake: 0 },
    skipper: { state: "deck", pos: 2, target: 2, wait: 2, mood: "", moodT: 0, x: 0, y: 0, vx: 0, vy: 0 } as Skipper,
    fish: [] as Fish[], nextFish: 0, lastDir: 1,
    bubbles: [] as Bubble[], nextBubble: 0,
    foam: [] as Foam[],
    spray: [] as Spray[], sprayWait: 0,
    breakers: [] as Breaker[], washes: [] as Wash[], nextSwell: 1,
    nuts: [] as Nut[],
    plants: [] as Plant[],
    nextDrop: 4,
    clouds: [] as Cloud[],
  };
}

export const colAt = (w: World, x: number) => clamp(Math.floor(x / w.cw), 0, w.cols - 1);
export const isIsland = (w: World, c: number) => w.pierce && w.lidY[c] > -Infinity;
export const flowAt = (w: World, c: number) => (w.u[c] + w.u[c + 1]) / 2;

export function swell(w: World, x: number) {
  let h = 0;
  for (const b of w.breakers) {
    const s = ((x - b.x) * b.dir) / (w.cw * 4);
    h += b.a * Math.exp(-((s > 0 ? s / 0.45 : s / 1.6) ** 2)); // steep on its front
  }
  return h;
}

export function surfaceY(w: World, x: number) {
  const c = colAt(w, x);
  return isIsland(w, c) ? w.lidY[c] : w.H - w.depth - w.eta[c] - swell(w, x);
}

export function slope(w: World, x: number) {
  const c = clamp(Math.round(x / w.cw), 1, w.cols - 2);
  return (w.eta[c + 1] - w.eta[c - 1]) / (2 * w.cw);
}

// A dip at x that spreads both ways; the water it moves goes back in everywhere, so the level holds
export function splash(w: World, x: number, s: number) {
  const c = x / w.cw;
  let sum = 0;
  for (let i = 0; i < w.cols; i++) { const d = s * Math.exp(-(((i - c) / 2.5) ** 2)); w.eta[i] += d; sum += d; }
  for (let i = 0; i < w.cols; i++) w.eta[i] -= sum / w.cols;
}

export function addFoam(w: World, x: number, max: number, wake = false) {
  if (w.foam.length < FOAM_MAX) w.foam.push({ x, life: 0, max, wake });
}

export function addBubble(w: World, x: number, y: number, v: number) {
  w.bubbles.push({ x, y, v, ph: Math.random() * 6 });
}
