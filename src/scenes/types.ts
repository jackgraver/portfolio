// An animated scene for the project stage (src/components/ProjectStage.astro).
// A scene draws into `root`, which is SCENE_W x SCENE_H logical pixels (the stage scales it to fit).

export const SCENE_W = 480;
export const SCENE_H = 320;

export interface SceneHandle {
  /** Resume after pause() */
  play(): void;
  /** Freeze in place: the panel slid away or the tab is hidden */
  pause(): void;
  /** Stop for good and remove everything the scene added */
  destroy(): void;
}

/** What the stage lets a scene do beyond its own box */
export interface SceneHost {
  /** Narrow screen or touch: the stage sits in the list, so no page-wide effects */
  compact: boolean;
  /** While on, the stage stays open whatever the pointer does (the scene is moving the page) */
  lock(on: boolean): void;
  /** Close the stage at once, with no fade; if the pointer is still on the row, it reopens as a new hover */
  finish(): void;
}

export interface Shot { avif: string; webp: string }
// Display width: the stage, or full width under the row on narrow screens
const SIZES = "(max-width: 860px) 100vw, 520px";
export const picture = ({ avif, webp }: Shot) =>
  `<picture><source type="image/avif" srcset="${avif}" sizes="${SIZES}"><img srcset="${webp}" sizes="${SIZES}" alt="" decoding="async"></picture>`;

export interface SceneOpts {
  /** prefers-reduced-motion: show one meaningful still frame instead of the loop */
  reduced: boolean;
  /** The project's name */
  title: string;
  /** The project's screenshots, for scenes that show them */
  images: Shot[];
  host: SceneHost;
}

export type SceneFactory = (root: HTMLElement, opts: SceneOpts) => SceneHandle;

/** Parse a small HTML snippet into an element (scenes build their DOM from template strings). */
export function html(markup: string): HTMLElement {
  const t = document.createElement("template");
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as HTMLElement;
}

// Scene CSS is imported ?inline and added on first load, so it stays out of the page's <head>.
export function addStyles(id: string, css: string) {
  if (document.getElementById(`css-${id}`)) return;
  const el = document.createElement("style");
  el.id = `css-${id}`;
  el.textContent = css;
  document.head.append(el);
}
