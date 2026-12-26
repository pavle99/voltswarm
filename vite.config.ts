import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths, so dist/ can be served from any folder.
  base: "./",
  server: { port: 5173, strictPort: true },
  build: { target: "es2023" },
});
