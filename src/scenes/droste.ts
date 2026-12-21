// portfolio scene: the site within the site. The stage shows a live copy of the page as it stands
// (stage closed), and after a beat the whole page zooms into it. When the copy fills the screen it
// *is* the page: the zoom drops away and the stage closes in the same frame, so what's left is the
// real page, exactly where it was, and everything works as before. With the pointer still resting on
// the row, the stage opens again as for a fresh hover, so the dive repeats for as long as it stays.
//
// The copy is the page scaled by s into the stage, its corner at o. Scaling the page by 1/s about
// the fixed point of that map (o / (1 - s)) carries the copy exactly onto the screen. The zoom eases
// in log-scale, so it feels even at every size.
//
// Narrow screens, touch and reduced motion get the copy alone, no zoom.

import { gsap } from "gsap";
import { SCENE_H, SCENE_W, html, type SceneFactory, addStyles } from "./types";
import drosteCss from "./droste.css?inline";
addStyles("droste", drosteCss);

const HOLD = 0.9; // seconds the copy sits in the stage before the dive
const ZOOM = 1.5; // seconds the dive takes

/** A still copy of what's on screen: the main screen (both panels, the footer), ids stripped. */
function snapshot(): HTMLElement {
  const src = document.getElementById("main")!;
  const copy = src.cloneNode(true) as HTMLElement;
  // As it looked before this hover: stage closed, no row picked
  copy.querySelectorAll(".pstage.on").forEach((e) => e.classList.remove("on"));
  copy.querySelectorAll(".row.sel").forEach((e) => e.classList.remove("sel"));
  copy.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  copy.removeAttribute("id");
  copy.setAttribute("inert", "");
  return copy;
}

const make: SceneFactory = (root, { reduced, host }) => {
  const page = document.querySelector<HTMLElement>("body > .stage")!;
  const W = page.clientWidth, H = page.clientHeight;
  // Fit the screen into the scene's 480 x 320, centred
  const k = Math.min(SCENE_W / W, SCENE_H / H);
  const el = html(`<div class="mr"><div class="mr-screen"></div></div>`);
  const screen = el.firstElementChild as HTMLElement;
  Object.assign(screen.style, {
    width: `${W}px`, height: `${H}px`,
    transform: `translate(${(SCENE_W - W * k) / 2}px, ${(SCENE_H - H * k) / 2}px) scale(${k})`,
  });
  const copy = snapshot();
  screen.append(copy);
  root.append(el);
  // Scroll positions don't survive cloneNode: match the scrolling panels
  const real = document.getElementById("main")!.querySelectorAll<HTMLElement>(".scroll");
  copy.querySelectorAll<HTMLElement>(".scroll").forEach((e, i) => (e.scrollTop = real[i]?.scrollTop ?? 0));

  let tw: gsap.core.Tween | null = null;
  const reset = () => { page.style.transform = ""; page.style.transformOrigin = ""; };

  function dive() {
    // Measure now, with the stage fully open: where the copy sits on screen and how small it is
    const r = screen.getBoundingClientRect();
    const s = r.width / W;
    const fx = r.left / (1 - s), fy = r.top / (1 - s);
    host.lock(true);
    page.style.transformOrigin = `${fx}px ${fy}px`;
    const z = { v: 0 };
    tw = gsap.to(z, {
      v: 1, duration: ZOOM, ease: "power2.inOut",
      onUpdate: () => { page.style.transform = `scale(${Math.pow(1 / s, z.v)})`; },
      onComplete: () => { reset(); host.lock(false); host.finish(); },
    });
  }

  const still = reduced || host.compact;
  const wait = still ? null : gsap.delayedCall(HOLD, dive);

  return {
    play: () => { wait?.resume(); tw?.resume(); },
    pause: () => { wait?.pause(); tw?.pause(); },
    destroy: () => {
      wait?.kill();
      if (tw) { tw.kill(); reset(); host.lock(false); }
      el.remove();
    },
  };
};

export default make;
