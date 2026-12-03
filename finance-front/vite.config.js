import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Installable app (PWA). The service worker caches only the build (JS, CSS,
 * fonts, icons) and serves index.html for the React Router routes. Nothing
 * from /api is ever cached: those answers are private money data tied to the
 * session cookie, so they always go to the network (NetworkOnly).
 */
const pwa = VitePWA({
  registerType: "autoUpdate",
  injectRegister: false, // registered in src/lib/pwa.js (shows "Atualizado")
  devOptions: { enabled: false }, // no service worker in npm run dev
  includeAssets: ["favicon.ico", "favicon.svg", "apple-touch-icon.png"],
  manifest: {
    name: "Cacau",
    short_name: "Cacau",
    description: "Gestão financeira pessoal",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#222222",
    background_color: "#222222",
    icons: [
      { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
      { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
      { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  },
  workbox: {
    globPatterns: ["**/*.{js,css,html,woff2,svg,png,ico}"],
    // The link preview image is for crawlers: not precached, and opening it goes to the network, not index.html.
    globIgnores: ["**/og-image.png"],
    navigateFallback: "/index.html",
    navigateFallbackDenylist: [/^\/api(?:\/|$)/, /^\/og-image\.png$/],
    cleanupOutdatedCaches: true,
    runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith("/api/"), handler: "NetworkOnly" }],
  },
});

const API_TARGET = process.env.FINANCE_API_URL ?? "http://localhost:3333";

export default defineConfig({
  plugins: [react(), tailwindcss(), pwa],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    // The browser only talks to the Vite origin; /api is forwarded to finance-back.
    // Same origin => the HttpOnly session cookie works without CORS.
    proxy: { "/api": { target: API_TARGET, changeOrigin: false } },
  },
  preview: {
    port: 4173,
    proxy: { "/api": { target: API_TARGET, changeOrigin: false } },
  },
  test: {
    include: ["src/**/*.test.js"],
    environment: "node",
  },
});
