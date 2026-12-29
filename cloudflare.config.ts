import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "author-storefront-kit",
    entrypoint: "@astrojs/cloudflare/entrypoints/server",
    compatibilityDate: "2026-12-29",
    compatibilityFlags: ["global_fetch_strictly_public"],
    env: {
      ASSETS: bindings.assets(),
      // Uncomment and configure your Cloudflare resources for live commerce:
      // EBOOKS_BUCKET: bindings.r2({ name: "your-ebooks-bucket" }),
      // HYPERDRIVE: bindings.hyperdrive({ id: "your-hyperdrive-config-id" }),
    },
    observability: {
      enabled: true,
      traces: {
        enabled: true
      }
    }
  }
});
