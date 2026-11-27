import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Only PORT is read from the root .env; nothing from it is exposed to the browser.
  const { PORT } = loadEnv(mode, "..", "PORT");
  const target = `http://localhost:${PORT || 8787}`;
  return {
    plugins: [react()],
    server: {
      // Not Vite's default 5173: a service worker left by another local project on that port
      // would serve its own cached page shell here.
      port: 5180,
      proxy: {
        "/api": { target, changeOrigin: true },
        "/files": { target, changeOrigin: true },
      },
    },
  };
});
