import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync, writeFileSync, existsSync } from "fs";
import type { Plugin } from "vite";
import { readSiteUrl } from "./scripts/site-url";

// Public address from wrangler.toml (the one place it is set). `%SITE_URL%` in index.html and in the
// public text files below is replaced with it; app code imports SITE_URL from src/lib/site.ts.
const SITE_URL = readSiteUrl();
const SITE_URL_FILES = ["robots.txt", "llms.txt"];

function siteUrl(): Plugin {
  return {
    name: "site-url",
    transformIndexHtml: { order: "pre", handler: (html) => html.replaceAll("%SITE_URL%", SITE_URL) },
    writeBundle(opts) {
      for (const f of SITE_URL_FILES) {
        const p = path.resolve(opts.dir || "dist", f);
        if (existsSync(p)) writeFileSync(p, readFileSync(p, "utf8").replaceAll("%SITE_URL%", SITE_URL));
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(() => ({
  server: {
    host: "::",
    port: 8080,
  },
  define: {
    __SITE_URL__: JSON.stringify(SITE_URL),
  },
  plugins: [
    siteUrl(),
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.ico", "robots.txt"],
      manifest: {
        name: ".Place — Próspera Marketplace",
        short_name: ".Place",
        description: "Goods, services, events, jobs & forum in Próspera",
        theme_color: "#faf8f4",
        background_color: "#faf8f4",
        display: "standalone",
        scope: "/",
        start_url: "/",
        icons: [
          {
            src: "/pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // /api (login links), /uploads and /media are served by Pages, never by the SPA shell.
        navigateFallbackDenylist: [/^\/~oauth/, /^\/api\//, /^\/uploads\//, /^\/media\//],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "gstatic-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
