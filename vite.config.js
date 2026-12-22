import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: [".adcproxy.io"],
    proxy: {
      "/api": "http://localhost:8787",
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/livekit-client/")) return "livekit-client";
          if (id.includes("/node_modules/@livekit/") || id.includes("/node_modules/@bufbuild/")) return "livekit-protocol";
        },
      },
    },
  },
});
