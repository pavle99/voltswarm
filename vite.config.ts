import { defineConfig } from "vite";

import { runRecorder } from "./scripts/recorder/plugin.ts";

export default defineConfig({
  // Relative paths, so dist/ can be served from any folder.
  base: "./",
  plugins: [runRecorder()],
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/runs/**"] } },
  build: { target: "es2023" },
});
