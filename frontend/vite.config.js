import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  build: { rollupOptions: { input: { main: fileURLToPath(new URL("./index.html", import.meta.url)), redirect: fileURLToPath(new URL("./msal-redirect.html", import.meta.url)) } } },
  plugins: [react()],

  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,

    allowedHosts: [
      "crm.klebs-hartmann.de"
    ],

    proxy: {
      "/api": {
        target: "http://127.0.0.1:3050",
        changeOrigin: true
      }
    }
  }
});
