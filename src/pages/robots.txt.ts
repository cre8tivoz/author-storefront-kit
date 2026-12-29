import type { APIRoute } from "astro";

export const prerender = true;

export const GET: APIRoute = (context) => {
  const site = context.site ?? "https://example.com";
  const sitemapUrl = new URL("/sitemap-index.xml", site).href;

  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /library",
    "Disallow: /download/",
    "Disallow: /login",
    "Disallow: /api/",
    "Disallow: /success",
    `Sitemap: ${sitemapUrl}`,
    ""
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8"
    }
  });
};
