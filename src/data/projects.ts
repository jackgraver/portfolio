// The projects panel: one row per project, in the order they're pinned on GitHub.
// Hovering (or tapping) a row plays its scene in the stage beside the list (src/scripts/projects.ts).
//
// scene:
//   "carousel"  screenshots that take turns (set `images`: imported from src/assets, so the build resizes
//               them and converts them to WebP); each is shown whole, so 3:2 fills the stage; striped
//               placeholders until set
//   "wip"    a quiet work-in-progress card
//   "droste"  the page itself, which the whole page then zooms into (src/scenes/droste.ts)
//   other    an animated scene in src/scenes/<scene>.ts

import stDiet from "../assets/previews/simple-track/Diet_Home.png";
import stGym from "../assets/previews/simple-track/Gym_Home.png";
import stMedia from "../assets/previews/simple-track/Media_Home.png";
import stWeight from "../assets/previews/simple-track/Weight_Log.png";

export type SceneId = "carousel" | "wip" | "droste" | "cicd" | "vpsm" | "jtask";

export interface Project {
  name: string;
  /** One line in the list */
  short: string;
  /** Under the stage: the repo's GitHub description (copied here; keep in step with GitHub) */
  desc: string;
  stack: string[];
  href: string;
  linkLabel: string;
  scene: SceneId;
  /** Screenshots, imported from src/assets (see PREVIEW in index.astro for the size they're built at) */
  images?: ImageMetadata[];
}

export const projects: Project[] = [
  {
    name: "simple-track",
    short: "Personal tracker, built for as few clicks as possible",
    desc: "A streamlined personal tracker, built so logging takes as few clicks as possible and is clean and pleasant to use. Go, Vue 3, Postgres.",
    stack: ["Go", "Vue 3", "Postgres"],
    href: "https://github.com/jackgraver/simple-track",
    linkLabel: "github",
    scene: "carousel",
    images: [stGym, stDiet, stMedia, stWeight],
  },
  {
    name: "portfolio",
    short: "This site, and the Worker that counts its visits",
    desc: "My portfolio and resume as a website, at jackgraver.ca. Built with Astro, with a Cloudflare Worker that counts page visits.",
    stack: ["Astro", "Cloudflare Workers", "D1"],
    href: "https://github.com/jackgraver/portfolio",
    linkLabel: "github",
    scene: "droste",
  },
  {
    name: "j-cicd",
    short: "Self-hosted CI/CD for agent-driven work",
    desc: "Self-hosted CI/CD for agent-driven work: tests each PR before it merges, then builds and ships every project. Hardened by design: health checks, atomic installs and automatic rollback on any failure.",
    stack: ["Go"],
    href: "https://github.com/jackgraver/j-cicd",
    linkLabel: "github",
    scene: "cicd",
  },
  {
    name: "vpsm",
    short: "Monitoring for my VPS and the apps on it",
    desc: "A simple, fast way to monitor my VPS and the apps deployed on them: a tiny Rust agent, a Go collector that pulls host metrics over SSH, and a TUI for reading and filtering logs.",
    stack: ["Go", "Rust"],
    href: "https://github.com/jackgraver/vpsm",
    linkLabel: "github",
    scene: "vpsm",
  },
  {
    name: "j-task",
    short: "CLI-first ticket tracker that keeps agents on task",
    desc: "A local, CLI-first ticket tracker, built to streamline agents' work. Tickets span projects and carry subtasks, dependencies and linked PRs that keep agents in check and streamline work.",
    stack: ["Go"],
    href: "https://github.com/jackgraver/j-task",
    linkLabel: "github",
    scene: "jtask",
  },
  {
    name: "rendering",
    short: "Learning OpenGL and graphics programming",
    desc: "Exploring OpenGL and graphics programming in C++ as a personal learning project.",
    stack: ["C++", "OpenGL", "GLSL"],
    href: "https://github.com/jackgraver/rendering",
    linkLabel: "github",
    scene: "wip",
  },
];
