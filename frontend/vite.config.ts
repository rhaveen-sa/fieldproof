import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png", "pwa-192.png", "pwa-512.png", "pwa-icon.svg", "pwa-maskable.svg"],
      manifest: {
        name: "FieldProof AI",
        short_name: "FieldProof",
        description: "Offline Site-Visit Audit Agent for PV, Heat Pump, Battery & Wallbox",
        theme_color: "#0a0a0a",
        background_color: "#0a0a0a",
        display: "standalone",
        start_url: ".",
        scope: ".",
        icons: [
          {
            src: "pwa-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
          {
            src: "pwa-icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2,json,jpg,jpeg}"],
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/\/pitch\.html$/],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin &&
              (url.pathname.includes("/demo-pack/") ||
                url.pathname.startsWith("/images/") ||
                url.pathname.startsWith("/reonic-images/")),
            handler: "CacheFirst",
            options: {
              cacheName: "fieldproof-site-images",
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    host: true,
    // Allow importing the shared Reonic fixtures from ../data
    fs: { allow: [".."] },
  },
});
