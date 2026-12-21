import type { Style } from "./styles";

// Draws glyphs in the seascape's styles, setting the canvas state only when the style changes
export class Pen {
  private current = -1;

  constructor(readonly ctx: CanvasRenderingContext2D, private styles: Style[]) {}

  // A glyph (or string) centred on x, y
  draw(g: string, style: number, x: number, y: number) {
    const ctx = this.ctx, st = this.styles[style];
    if (style !== this.current) {
      this.current = style;
      ctx.fillStyle = st.color;
      ctx.globalAlpha = st.alpha;
      if (st.outline) { ctx.strokeStyle = st.outline; ctx.lineWidth = 2; ctx.lineJoin = "round"; }
    }
    if (st.outline) { ctx.globalAlpha = 0.45; ctx.strokeText(g, x, y); ctx.globalAlpha = st.alpha; }
    ctx.fillText(g, x, y);
  }

  // After the canvas transform or state was reset
  forget() {
    this.current = -1;
  }
}
