import type { Grid } from "./grid";
import { between } from "./math";
import { FOAM } from "./styles";
import { addFoam, colAt, flowAt, surfaceY, type World } from "./world";

// Foam floats on the surface and drifts with the flow: from waves steep enough to break, landing spray,
// breakers nearing the shore, and the boat's wake
export function update(w: World, dt: number) {
  const { eta, u, ch, cw } = w;
  for (let c = 1; c < w.cols - 1; c++)
    if (Math.abs(eta[c + 1] - eta[c - 1]) > ch * 1.8 && Math.abs(u[c]) > 30 && Math.random() < dt * 6) addFoam(w, (c + Math.random()) * cw, between([1.5, 3.5]));
  for (let k = w.foam.length - 1; k >= 0; k--) {
    const f = w.foam[k];
    f.life += dt; f.x += flowAt(w, colAt(w, f.x)) * 0.7 * dt;
    if (f.life > f.max || f.x < 0 || f.x > w.W) w.foam.splice(k, 1);
  }
}

export function paint(w: World, g: Grid) {
  for (const f of w.foam) {
    const age = f.life / f.max;
    g.set(Math.floor(f.x / w.cw), Math.floor((surfaceY(w, f.x) - w.ch * 0.5) / w.ch), f.wake ? (age < 0.5 ? "~" : "-") : age < 0.3 ? "*" : age < 0.7 ? "°" : "·", FOAM);
  }
}
