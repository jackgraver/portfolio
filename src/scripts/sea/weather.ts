import type { Grid } from "./grid";
import { clamp, hash3, lerp, vnoise } from "./math";
import { CLOUD_1 } from "./styles";
import type { Cloud, World } from "./world";

// The seascape's own weather: how cloudy it is changes by the hour, the same for every visitor. Clouds are
// placed by the clock, not by how long the seascape has run, so a refresh or a return to the tab shows them
// where they'd be by now. A change of hour mid-visit thins the old clouds out as the new ones fill in.

const HOUR = 3600e3;
const SPELL = 3; // hours between independent draws of cloud cover; hours between blend, so spells last
const GROUP_GAP = 520; // px of width per group of clouds at full cover
const OVERCAST = 0.85; // cloud cover from which the sky is one deck of cloud
const PALM_ROOM = 7.5; // rows above the island's beach the palm takes
const CLEAR_PAD = 10; // px kept clear around the theme toggle
const CHANGE = 25; // s for one hour's clouds to thin out and the next hour's to fill in
const RAMP = " .:-="; // inside shading, light to dense; the index is also the cell's shade of white to gray
const SHADES = 5; // styles CLOUD_1 (white) to CLOUD_1 + 4 (dark gray)

let shown = -1; // the hour whose sky is up
let home: HTMLElement | null = null, keepClear = new Uint8Array(0);

// A small seeded generator, so an hour's clouds come out the same on every load
function rng(seed: number) {
  let a = seed >>> 0;
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}
type Rand = ReturnType<typeof rng>;

function currentSky() {
  const hour = Math.floor(Date.now() / HOUR);
  return { hour, seed: hash3(hour, 1, 1), t0: hour * HOUR, ...skyFor(hour) };
}
type Sky = ReturnType<typeof currentSky>;

// Cover 0–1 and darkness for an hour: about 30% of hours clear, 45% scattered cloud, 25% overcast
function skyFor(hour: number) {
  const k = hour / SPELL, i = Math.floor(k), t = k - i;
  const n = lerp(hash3(i, 7, 31), hash3(i + 1, 7, 31), t * t * (3 - 2 * t));
  const cover = n < 0.3 ? (n / 0.3) * 0.1 : n < 0.75 ? 0.2 + ((n - 0.3) / 0.45) * 0.6 : 0.88 + ((n - 0.75) / 0.25) * 0.12;
  const dark = cover > 0.95 && hash3(hour, 3, 17) < 0.3 ? 0.3 + hash3(hour, 5, 17) * 0.4 : 0;
  return { cover, dark };
}

export function reset(w: World, panel: HTMLElement) {
  home = panel;
  measureClear(w);
  w.clouds.length = 0;
  const sky = currentSky();
  shown = sky.hour;
  addSky(w, sky, -Infinity);
  update(w);
}

// The sky's clouds, filling in from `since` (ms on the clock)
function addSky(w: World, sky: Sky, since: number) {
  const { cover, dark } = sky;
  if (cover < 0.02) return;
  const rand = rng(sky.seed * 4294967296);
  const wind = (rand() < 0.5 ? -1 : 1) * rand(5, 22); // px/s
  const skyRows = Math.max(4, Math.floor(w.island.y / w.ch - PALM_ROOM));
  const first = w.clouds.length;
  let lowest = 0;
  if (cover > OVERCAST) {
    const deck = makeDeck(w, rand, dark, Math.max(4, Math.round(skyRows * (0.3 + (0.1 * (cover - OVERCAST)) / (1 - OVERCAST)))));
    deck.v = wind * 0.4;
    w.clouds.push(deck);
    lowest = deck.glyph.length / deck.cols - 1;
  }
  // Groups: a big cloud with smaller ones beside it, some overlapping
  const groups = Math.max(1, Math.round((cover * w.W) / GROUP_GAP));
  for (let i = 0; i < groups; i++) {
    const gx = ((i + rand(0, 0.7)) / groups) * w.W;
    const n = 1 + Math.floor(rand(0, 3.5));
    for (let k = 0; k < n; k++) {
      const big = k === 0, cols = Math.round(big ? rand(18, 34) : rand(7, 15)), tall = Math.round(big ? rand(4, 7) : rand(2, 4));
      const h = Math.min(tall, skyRows - 1);
      const lo = lowest ? lowest - 1 : 0, hi = Math.max(lo, skyRows - h);
      const c = makeCloud(w, rand, dark, cols, h);
      c.x0 = gx + (big ? 0 : rand(-1, 1) * (cols + 12) * w.cw);
      c.row = Math.round(rand(lo, hi));
      c.v = wind * rand(0.85, 1.15) * (big ? 1 : 1.2);
      w.clouds.push(c);
    }
  }
  for (const c of w.clouds.slice(first)) Object.assign(c, { t0: sky.t0, since });
}

// Where each cloud is now. They go round: off one side, back in on the other.
function place(w: World) {
  const t = Date.now();
  for (const c of w.clouds) {
    const width = c.cols * w.cw, x = c.x0 + (c.v * (t - c.t0)) / 1000;
    if (c.wrap) c.x = ((x % width) + width) % width;
    else c.x = ((((x + width) % (w.W + width)) + w.W + width) % (w.W + width)) - width;
  }
}

// Cells to leave empty: the theme toggle sits over the sky
function measureClear(w: World) {
  keepClear = new Uint8Array(w.cols * w.rows);
  const el = home?.querySelector("[data-theme-toggle]");
  if (!home || !el) return;
  const h = home.getBoundingClientRect(), b = el.getBoundingClientRect();
  const c0 = Math.floor((b.left - h.left - CLEAR_PAD) / w.cw), c1 = Math.ceil((b.right - h.left + CLEAR_PAD) / w.cw);
  const r0 = Math.floor((b.top - h.top - CLEAR_PAD) / w.ch), r1 = Math.ceil((b.bottom - h.top + CLEAR_PAD) / w.ch);
  for (let r = Math.max(0, r0); r < Math.min(w.rows, r1); r++) keepClear.fill(1, r * w.cols + Math.max(0, c0), r * w.cols + Math.min(w.cols, c1));
}

// A cumulus: puffs on a flat base, tallest mid-cloud
function makeCloud(w: World, rand: Rand, dark: number, cols: number, rows: number): Cloud {
  const aspect = w.ch / w.cw, n = Math.max(2, Math.round(cols / 6) + 1);
  const puffs = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, mid = Math.abs(t - 0.5) < 0.2;
    return { x: t * cols + rand(-1, 1), r: rows * (mid ? rand(0.9, 1.05) : rand(0.4, 0.95)) * (1 - Math.abs(t - 0.5) * 0.8) };
  });
  return shade(rand, dark, cols, rows, false, (c, r) => {
    const y = (rows - r - 0.5) * aspect; // height above the base, in column widths
    return puffs.some((p) => Math.hypot(c + 0.5 - p.x, y) < p.r * aspect);
  });
}

// Overcast: one sheet across the whole sky from the top, its underside lumpy, wrapping as it drifts
function makeDeck(w: World, rand: Rand, dark: number, rows: number): Cloud {
  const cols = w.cols + 24, aspect = w.ch / w.cw;
  const puffs = Array.from({ length: Math.round(cols / 9) }, (_, i) => ({ x: i * 9 + rand(0, 5), r: rand(1.5, 2.5) }));
  const base = rows - 2;
  return shade(rand, dark, cols, rows, true, (c, r) => {
    let bottom = base;
    for (const p of puffs) {
      const dx = Math.min(Math.abs(c + 0.5 - p.x), cols - Math.abs(c + 0.5 - p.x)) / aspect; // wraps
      if (dx < p.r) bottom = Math.max(bottom, base + Math.sqrt(p.r * p.r - dx * dx));
    }
    return r < bottom;
  });
}

// An outline of ( ) _ - . round the cells inside, shaded within as if lit from above: nearly empty at the
// top, denser toward the base, denser still on a dark day. A deck is open above and wraps sideways.
function shade(rand: Rand, dark: number, cols: number, rows: number, deck: boolean, inside: (c: number, r: number) => boolean): Cloud {
  const In = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) In[r * cols + c] = +inside(c, r);
  const at = (c: number, r: number) => {
    if (deck) { if (r < 0) return true; c = (c + cols) % cols; }
    return c >= 0 && c < cols && r >= 0 && r < rows && In[r * cols + c] === 1;
  };
  const seed = Math.floor(rand(0, 1e6));
  const glyph: string[] = new Array(cols * rows).fill(""), tone = new Uint8Array(cols * rows);
  const darker = Math.round(dark * 1.5);
  for (let c = 0; c < cols; c++) {
    let top = 0;
    while (top < rows && !at(c, top)) top++;
    let bottom = rows - 1;
    while (bottom > top && !at(c, bottom)) bottom--;
    for (let r = top; r <= bottom; r++) {
      if (!at(c, r)) continue;
      const up = at(c, r - 1), dn = at(c, r + 1), lf = at(c - 1, r), rt = at(c + 1, r);
      // The outline: a sunlit top, shadowed sides and base
      let g = "", shade = 0;
      if (!up) g = !lf || !rt ? "." : "-";
      else if (!lf) [g, shade] = ["(", 2];
      else if (!rt) [g, shade] = [")", 2];
      else if (!dn) [g, shade] = ["_", 3];
      else {
        const depth = (r - top) / Math.max(1, bottom - top), n = vnoise(c / 3 + seed, r / 1.5, seed);
        const d = clamp(depth * 0.85 + (n - 0.5) * 0.4 + dark * 0.3);
        shade = Math.min(RAMP.length - 1, Math.floor(d * RAMP.length));
        if (hash3(c, r, seed) < 0.35 + d) g = RAMP[shade];
      }
      if (!g.trim()) continue;
      glyph[r * cols + c] = g;
      tone[r * cols + c] = Math.min(SHADES - 1, shade + darker);
    }
  }
  return { x: 0, x0: 0, t0: 0, since: 0, row: 0, v: 0, cols, glyph, tone, wrap: deck, seed, life: 1, fading: false };
}

export function update(w: World) {
  const sky = currentSky();
  if (sky.hour !== shown) {
    shown = sky.hour;
    // The change dates from the hour, so a tab left in the background comes back with it done
    for (const c of w.clouds) if (!c.fading) Object.assign(c, { fading: true, since: sky.t0 });
    addSky(w, sky, sky.t0);
  }
  const t = Date.now(), change = CHANGE * 1000;
  for (let i = w.clouds.length - 1; i >= 0; i--) {
    const c = w.clouds[i], k = clamp((t - c.since) / change);
    c.life = c.fading ? 1 - k : k;
    if (c.fading && k === 1) w.clouds.splice(i, 1);
  }
  place(w);
}

export function paint(w: World, g: Grid) {
  let top = g.top;
  for (const c of w.clouds) {
    const c0 = Math.round(c.x / w.cw), rows = c.glyph.length / c.cols;
    for (let r = 0; r < rows; r++) {
      const row = c.row + r;
      if (row < 0 || row >= w.rows) continue;
      for (let k = 0; k < c.cols; k++) {
        const gl = c.glyph[r * c.cols + k];
        // Thinning out or filling in: a cell shows once its own threshold is under the cloud's life
        if (!gl || (c.life < 1 && hash3(k, r, c.seed) >= c.life)) continue;
        let col = c0 + k;
        if (c.wrap) col %= c.cols;
        if (col < 0 || col >= w.cols || keepClear[row * w.cols + col]) continue;
        g.set(col, row, gl, CLOUD_1 + c.tone[r * c.cols + k]);
      }
      top = Math.min(top, row);
    }
  }
  g.top = Math.max(0, top);
}
