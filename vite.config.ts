import { defineConfig } from "vitest/config";

import { runRecorder } from "./scripts/recorder/plugin.ts";

export default defineConfig({
  // Relative paths, so dist/ can be served from any folder.
  base: "./",
  plugins: [runRecorder()],
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/runs/**"] } },
  build: { target: "es2023" },
  test: {
    // Node loads the tests itself. Vite's loader rewrites every import, which slows the sim's hot loops.
    experimental: { viteModuleRunner: false },
    setupFiles: ["./tests/setup-css.ts"],
  },
});
