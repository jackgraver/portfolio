import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://jackgraver.ca",
  // One page: inlined CSS saves a render-blocking round trip.
  build: { inlineStylesheets: "always" },
  // Fonts stay files, even small ones, so a face is only fetched when its text appears.
  vite: { build: { assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) } },
});
