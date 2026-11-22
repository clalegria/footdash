import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // The router plugin goes first: it writes `src/routeTree.gen.ts` from the
  // files in `src/routes/`, which React's transform then compiles like any other.
  plugins: [tanstackRouter({ target: "react" }), react(), tailwindcss()],
  // Vite answers only requests addressed to a host it knows; a Cloudflare quick tunnel
  // forwards ones addressed to a random `*.trycloudflare.com` name.
  server: { allowedHosts: [".trycloudflare.com"] },
});
