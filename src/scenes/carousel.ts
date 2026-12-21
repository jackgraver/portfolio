// simple-track scene: its screenshots take turns, crossfading, each shown whole (letterboxed if it
// isn't 3:2); the dots under it show where you are, and hovering the stage holds the current one
// (prev/next arrows and the dots switch by hand). Without screenshots it cycles striped placeholders.

import { html, picture, type SceneFactory, addStyles } from "./types";
import carouselCss from "./carousel.css?inline";
addStyles("carousel", carouselCss);

const HOLD = 3600; // ms each screenshot stays up
const PLACEHOLDERS = 3;

const make: SceneFactory = (root, { reduced, title, images }) => {
  const shots = images.length ? images : null;
  const n = shots ? shots.length : PLACEHOLDERS;
  const el = html(`
    <div class="cr${reduced ? " still" : ""}">
      ${Array.from({ length: n }, (_, i) => shots
        ? `<div class="cr-slide">${picture(shots[i])}</div>`
        : `<div class="cr-slide ph"><div>${title}<small>screenshot ${i + 1} of ${n} · soon</small></div></div>`).join("")}
      ${n > 1 ? `
        <button class="cr-arrow prev" tabindex="-1" aria-hidden="true"></button>
        <button class="cr-arrow next" tabindex="-1" aria-hidden="true"></button>
        <div class="cr-dots">${"<button tabindex='-1' aria-hidden='true'><i></i></button>".repeat(n)}</div>` : ""}
    </div>`);
  root.append(el);
  const slides = [...el.querySelectorAll<HTMLElement>(".cr-slide")];
  const dots = [...el.querySelectorAll<HTMLElement>(".cr-dots button")];

  let cur = -1;
  let timer = 0;
  let running = false; // play() / pause() from the stage
  let held = false; // the pointer is over the scene

  function go(i: number) {
    i = (i + n) % n;
    if (i === cur) return;
    slides[cur]?.classList.remove("on");
    dots[cur]?.classList.remove("on");
    cur = i;
    // Restart the slide's settle-in and the dot's fill from the top
    for (const e of [slides[i], dots[i]]) { if (!e) continue; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); }
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    el.classList.toggle("held", held || !running);
    if (running && !held && !reduced && n > 1) timer = window.setTimeout(() => go(cur + 1), HOLD);
  }

  el.querySelector(".prev")?.addEventListener("click", () => go(cur - 1));
  el.querySelector(".next")?.addEventListener("click", () => go(cur + 1));
  dots.forEach((d, i) => d.addEventListener("click", () => go(i)));
  el.addEventListener("mouseenter", () => { held = true; schedule(); });
  el.addEventListener("mouseleave", () => { held = false; schedule(); });

  running = true;
  go(0);

  return {
    play: () => { running = true; schedule(); },
    pause: () => { running = false; schedule(); },
    destroy: () => { clearTimeout(timer); el.remove(); },
  };
};

export default make;
