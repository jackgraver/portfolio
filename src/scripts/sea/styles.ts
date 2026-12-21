// Every glyph is drawn in one of these styles; grid cells store the id (0 = blank)
export const SAND = 1, CAUSTIC = 2, SURFACE = 3, PLANT = 4, FOAM = 5, HULL = 6, SAIL = 7, CREW = 8, FISH = 9, FROND = 10, TRUNK = 11, CLOUD_1 = 12; // CLOUD_1 to CLOUD_1 + 4: white to dark gray

export type Style = { color: string; alpha: number; outline?: string };

export function readStyles(el: Element): Style[] {
  const cs = getComputedStyle(el), v = (name: string) => cs.getPropertyValue(name).trim();
  const ink = v("--ink"), water = v("--water"), accent = v("--accent"), plant = v("--plant");
  const a = (parseFloat(v("--water-a")) || 28) / 100;
  const styles: Style[] = [];
  styles[SAND] = { color: ink, alpha: a };
  styles[CAUSTIC] = { color: water, alpha: Math.min(1, a * 1.5) };
  styles[SURFACE] = { color: water, alpha: Math.min(1, a * 3) };
  styles[PLANT] = { color: plant, alpha: Math.min(1, a * 3) };
  styles[FOAM] = { color: v("--foam"), alpha: 0.95, outline: water }; // outlined so white still reads on the light theme
  styles[HULL] = { color: ink, alpha: 0.75 };
  styles[SAIL] = { color: accent, alpha: 0.85 };
  styles[CREW] = { color: ink, alpha: 0.9 };
  styles[FISH] = { color: v("--fish"), alpha: 0.9 };
  styles[FROND] = { color: plant, alpha: 0.85 };
  styles[TRUNK] = { color: accent, alpha: 0.75 };
  for (let i = 0; i < 5; i++) styles[CLOUD_1 + i] = { color: v(`--cloud-${i + 1}`), alpha: 0.9 };
  return styles;
}
