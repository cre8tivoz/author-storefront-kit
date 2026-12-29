import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

const isCloudflare = process.env.DEPLOY_TARGET === "cloudflare";

const adapter = isCloudflare
  ? (await import("@astrojs/cloudflare")).default({
      imageService: "compile"
    })
  : (await import("@astrojs/vercel")).default({
      imageService: true,
      skewProtection: true
    });

function resolveSiteUrl() {
  const candidate = process.env.SITE_URL?.trim();
  if (!candidate) {
    return "https://example.com";
  }

  try {
    return new URL(candidate).toString();
  } catch {
    return "https://example.com";
  }
}

const sitemapExcludedRoutes = [
  "/admin",
  "/library",
  "/download",
  "/login",
  "/api",
  "/success",
  "/cancel",
  "/interest-recorded"
];

export default defineConfig({
  output: "static",
  adapter,
  ...(isCloudflare
    ? { session: false }
    : {
        vite: {
          build: {
            rollupOptions: {
              external: ["cloudflare:workers"]
            }
          },
          ssr: {
            external: ["cloudflare:workers"]
          }
        }
      }),
  // Astro 7's new default ("jsx") also strips whitespace between text and
  // inline elements, which breaks the carefully spaced inline markup in this
  // kit. `true` keeps the Astro 6 whitespace handling so the rendered output
  // is unchanged across the upgrade.
  compressHTML: true,
  site: resolveSiteUrl(),
  integrations: [
    sitemap({
      filter: (page) => {
        const { pathname } = new URL(page);
        return !sitemapExcludedRoutes.some(
          (route) => pathname === route || pathname.startsWith(`${route}/`)
        );
      }
    })
  ]
});
