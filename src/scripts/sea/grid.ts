import type { Pen } from "./pen";

// The character grid the water, sand, plants, foam and bubbles are drawn into; it's flushed to the
// canvas once a frame. Off-grid things (boat, fish, palm) draw with the pen directly.
export class Grid {
  cols = 0;
  rows = 0;
  cw = 0;
  ch = 0;
  top = 0; // the first row with anything in it
  glyph: string[] = [];
  tone = new Uint8Array(0); // a style id per cell, 0 = blank
  // Stipple near the text: a cell shows only if rnd < density
  density = new Float32Array(0);
  rnd = new Float32Array(0);

  resize(cols: number, rows: number, cw: number, ch: number) {
    Object.assign(this, { cols, rows, cw, ch, top: 0 });
    const n = cols * rows;
    this.glyph = new Array(n).fill(" ");
    this.tone = new Uint8Array(n);
    this.density = new Float32Array(n);
    this.rnd = new Float32Array(n);
  }

  set(c: number, r: number, g: string, style: number) {
    if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) return;
    const i = r * this.cols + c;
    this.glyph[i] = g;
    this.tone[i] = style;
  }

  clear(c: number, r: number) {
    if (c >= 0 && c < this.cols && r >= 0 && r < this.rows) this.tone[r * this.cols + c] = 0;
  }

  // Neighbouring cells in the same style go out as one string: far fewer draw calls. The font is monospaced,
  // so a run lands where its cells would; box-drawing slopes may come from a fallback font with another
  // width, so they're drawn alone.
  flush(pen: Pen) {
    const { cols, cw, ch, tone, glyph, rnd, density } = this;
    const shows = (i: number) => tone[i] !== 0 && rnd[i] < density[i];
    const joins = (i: number) => glyph[i].charCodeAt(0) < 256;
    for (let r = this.top; r < this.rows; r++) {
      const row = r * cols, y = (r + 0.5) * ch;
      for (let c = 0; c < cols; ) {
        const i = row + c;
        if (!shows(i)) { c++; continue; }
        let run = glyph[i], e = c + 1;
        if (joins(i)) for (; e < cols && tone[row + e] === tone[i] && shows(row + e) && joins(row + e); e++) run += glyph[row + e];
        pen.draw(run, tone[i], (c + (e - c) / 2) * cw, y);
        c = e;
      }
    }
  }
}
