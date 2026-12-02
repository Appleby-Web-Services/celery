import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { visualizer } from "rollup-plugin-visualizer";
import { execFileSync } from "node:child_process";
import type { Plugin } from "vite";
import { taxYearsLabel } from "./src/data/tax/index";

const SITE = "https://celery.info";

/* Every indexable URL. The app is one page; add a path here when that
   changes. `bun run indexnow` reads the deployed sitemap, so it follows. */
const SITE_PATHS = ["/"];

/* The day the site last changed: the commit being built, or today when
   there is no git history to ask (a tarball, a shallow export). */
function lastModified(): string {
  try {
    return execFileSync("git", ["log", "-1", "--format=%cI"], {
      encoding: "utf8",
    }).trim();
  } catch {
    return new Date().toISOString();
  }
}

/* sitemap.xml is written at build time so its lastmod is real. A static
   file in public/ either carries no date or one that somebody forgets. */
function sitemap(): Plugin {
  return {
    name: "celery-sitemap",
    apply: "build",
    generateBundle() {
      const lastmod = lastModified();
      const urls = SITE_PATHS.map(
        (path) =>
          `  <url>\n    <loc>${SITE}${path}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
      ).join("\n");
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
    },
  };
}

/* index.html cannot import the tax data, so the years it names are
   written in at build time from the same place the app reads them. */
function taxYears(): Plugin {
  return {
    name: "celery-tax-years",
    transformIndexHtml: (html) =>
      html.replaceAll("%TAX_YEARS%", taxYearsLabel()),
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    visualizer({ filename: "bundle-stats.html", gzipSize: true }),
    sitemap(),
    taxYears(),
    VitePWA({
      registerType: "autoUpdate",
      /* Inline the registration snippet instead of emitting registerSW.js.
         As a separate file it was a render-blocking request for ~300 ms and
         all it does is call navigator.serviceWorker.register. */
      injectRegister: "inline",
      includeAssets: ["favicon.svg", "favicon.ico", "apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Celery",
        short_name: "Celery",
        lang: "en",
        categories: ["finance", "productivity"],
        description:
          "Take-home pay for contractors and employees in the US and Canada.",
        /* The app's own cream and green: cream behind the splash screen and
           the icons, green for the window chrome. */
        theme_color: "#0e6d2c",
        background_color: "#fbf9f5",
        display: "standalone",
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            /* Its own file: the mark is drawn smaller so a circular launcher
               mask cannot crop it. */
            src: "pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        /* Fonts are deliberately excluded from the precache. Every font here
           is declared with a unicode-range, so the browser downloads only the
           subset it actually needs; precaching the glob pulled all of them
           (latin-ext and vietnamese included) and pushed the precache to
           1296 KiB. They are picked up by the runtime cache below on first
           real use instead. */
        globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
        /* Not part of the app shell: the 404 page is only ever served by
           GitHub Pages, and the share image only to link previews. */
        globIgnores: ["404.html", "og-image.png"],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.frankfurter\.dev\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "exchange-rate-cache",
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24, // 24 hours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            /* Self-hosted fonts: same-origin, cached on first use. The
               google-fonts and gstatic rules that used to live here went out
               with the third-party font CDNs. */
            urlPattern: ({ request }) => request.destination === "font",
            handler: "CacheFirst",
            options: {
              cacheName: "font-cache",
              expiration: {
                maxEntries: 12,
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
  ],
  build: {
    /* Lighthouse best-practices flags first-party bundles with no source map,
       and finds the map via the //# sourceMappingURL comment — so this has to
       be `true`, not `hidden`. Browsers only fetch a .map when devtools is
       open, so the cost to a real visitor is the comment and nothing else. */
    sourcemap: true,
    /* Matches tsconfig's ES2022. The default ("modules") transpiles down far
       enough to ship ~8 KB of helpers for syntax every browser we support
       has had natively for years. */
    target: "es2022",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
