import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import legacy from "@vitejs/plugin-legacy";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { unwrapCssLayers } from "./scripts/build/unwrapCssLayers.js";

// Chrome before 99 ignores whole `@layer` blocks, which would drop all of Tailwind's CSS,
// so the built stylesheet gets its layers unwrapped (the rules stay in the same order).
const unwrapLayersPlugin: Plugin = {
  name: "unwrap-css-layers",
  apply: "build",
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (
        file.type === "asset" &&
        file.fileName.endsWith(".css") &&
        typeof file.source === "string"
      ) {
        file.source = unwrapCssLayers(file.source);
      }
    }
  },
};

export default defineConfig({
  // The router plugin goes first: it writes `src/routeTree.gen.ts` from the
  // files in `src/routes/`, which React's transform then compiles like any other.
  // The legacy plugin adds a second, transpiled and polyfilled bundle that older
  // browsers load instead, such as Chrome 87 in an LG webOS 22 TV.
  plugins: [
    tanstackRouter({ target: "react" }),
    react(),
    tailwindcss(),
    legacy({ targets: ["chrome >= 87"] }),
    unwrapLayersPlugin,
  ],
  // Both bundles share one stylesheet, so it is lowered for the oldest browser.
  build: { cssTarget: "chrome87" },
  // Vite answers only requests addressed to a host it knows; a Cloudflare quick tunnel
  // forwards ones addressed to a random `*.trycloudflare.com` name.
  server: { allowedHosts: [".trycloudflare.com"] },
});
