import type { Pen } from "./pen";
import { clamp } from "./math";
import { FROND, HULL, TRUNK } from "./styles";
import { colAt, flowAt, isIsland, splash, surfaceY, type Nut, type World } from "./world";

// A windswept palm on the name; a big crash knocks its coconuts off to roll off the name, fall in, float
// and sink
const PALM = [
  "  _.--.__    ",
  " /.-'|'--.\\  ",
  " '  o)o    ' ",
  "     (       ",
  "    _)_      ",
];
// Each cell's colour: f frond, t trunk, n coconut or sand
const PALM_STYLE = [
  "  fffffff    ",
  " fffftfffff  ",
  " f  ntn    f ",
  "     t       ",
  "    ntn      ",
];
const PALM_MID = 5; // the trunk's column
const NUTS = [[2, 4], [2, 6]]; // the coconuts' row and column in PALM
const FLOAT_TIME = 18, REGROW = 40; // s

const palmCell = (w: World, r: number, c: number) => ({ x: w.island.x + (c - PALM_MID) * w.cw, y: w.island.y - (PALM.length - r - 0.5) * w.ch });

export function reset(w: World) {
  w.nuts = NUTS.map(() => ({ state: "palm", x: 0, y: 0, vx: 0, vy: 0, t: 0 }) as Nut);
}

export function knockCoconut(w: World) {
  const k = w.nuts.findIndex((n) => n.state === "palm");
  if (k >= 0) Object.assign(w.nuts[k], { state: "fall", ...palmCell(w, NUTS[k][0], NUTS[k][1]), vx: 0, vy: -60 });
}

export function update(w: World, dt: number) {
  const { island } = w;
  island.shake = Math.max(0, island.shake - dt * 1.5);
  for (const n of w.nuts) {
    n.t += dt;
    if (n.state === "fall" || n.state === "roll") {
      n.vy += 900 * dt; n.x += n.vx * dt; n.y += n.vy * dt;
      const onName = n.x > island.l && n.x < island.r;
      if (n.state === "fall" && onName && n.vy > 0 && n.y > island.y) // lands on the name and rolls off its nearer end
        Object.assign(n, { state: "roll", y: island.y, vy: 0, vx: (n.x - island.l < island.r - n.x ? -1 : 1) * 110 });
      else if (n.state === "roll" && onName) { n.y = island.y; n.vy = 0; }
      if (n.vy > 0 && n.y > surfaceY(w, n.x)) { Object.assign(n, { state: "float", t: 0, vx: 0 }); splash(w, n.x, -10); }
    } else if (n.state === "float") {
      n.x = clamp(n.x + flowAt(w, colAt(w, n.x)) * 0.8 * dt, w.cw, w.W - w.cw);
      if (isIsland(w, colAt(w, n.x))) // washed against the island
        n.x = n.x < ((w.lidL + w.lidR + 1) * w.cw) / 2 ? w.lidL * w.cw - w.cw / 2 : (w.lidR + 1.5) * w.cw;
      n.y = surfaceY(w, n.x) + w.ch * 0.1;
      if (n.t > FLOAT_TIME) Object.assign(n, { state: "sink", t: 0 });
    } else if (n.state === "sink") {
      n.y = Math.min(n.y + 18 * dt, w.H - w.ch * 1.5);
      if (n.y >= w.H - w.ch * 1.5) Object.assign(n, { state: "sand", t: 0 });
    } else if (n.state === "sand" && n.t > REGROW) n.state = "palm";
  }
}

export function draw(w: World, pen: Pen, density: Float32Array) {
  // The palm leans with the shake of a crash; the fronds sway most
  const sway = Math.sin(w.t * 1.1) * 0.25 + Math.sin(w.t * 17) * w.island.shake * 0.5;
  for (let k = 0; k < PALM.length; k++) {
    const line = PALM[k], lean = (PALM.length - 1 - k) / (PALM.length - 1), dx = sway * w.cw * lean;
    for (let j = 0; j < line.length; j++) {
      const g = line[j];
      if (g === " ") continue;
      if (g === "o" && w.nuts[NUTS.findIndex(([r, c]) => r === k && c === j)]?.state !== "palm") continue;
      const style = { f: FROND, t: TRUNK }[PALM_STYLE[k][j]] ?? HULL;
      const p = palmCell(w, k, j);
      pen.draw(g, style, p.x + dx, p.y);
    }
  }
  for (const n of w.nuts) {
    if (n.state === "palm") continue;
    const c = colAt(w, n.x), r = clamp(Math.floor(n.y / w.ch), 0, w.rows - 1);
    if (n.state === "fall" && n.y > w.island.y + w.ch && density[r * w.cols + c] < 0.3) continue; // behind the text on the way down
    pen.draw("o", HULL, n.x, n.y);
  }
}
