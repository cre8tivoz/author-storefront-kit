import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "zod";

const authors = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/authors" }),
  schema: z.object({
    name: z.string(),
    slug: z.string(),
    shortBio: z.string().max(220),
    fullBio: z.string(),
    headshot: z.string(),
    heroImage: z.string().optional(),
    socialLinks: z
      .object({
        instagram: z.url().optional(),
        x: z.url().optional(),
        facebook: z.url().optional(),
        youtube: z.url().optional(),
        website: z.url().optional()
      })
      .partial(),
    contactEmail: z.email(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional()
  })
});

const books = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/books" }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    subtitle: z.string().optional(),
    authorSlug: z.string(),
    format: z.enum(["paperback", "hardcover", "ebook", "audiobook"]),
    isbn: z.string().optional(),
    publicationDate: z.string(),
    pageCount: z.number().int().positive().optional(),
    trimSize: z.string().optional(),
    language: z.string().default("en-AU"),
    blurb: z.string(),
    longDescription: z.string(),
    coverImage: z.string(),
    gallery: z.array(z.string()).default([]),
    badges: z.array(z.string()).default([]),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional()
  })
});

const products = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/products" }),
  schema: z
    .object({
      sku: z.string(),
      slug: z.string(),
      title: z.string(),
      linkedBookSlug: z.string(),
      productType: z.enum(["physical", "digital", "bundle"]),
      editionLabel: z.string().optional(),
      isSigned: z.boolean().default(false),
      isPreorder: z.boolean().default(false),
      comingSoonLabel: z.string().optional(),
      active: z.boolean().default(true),
      currency: z.enum(["AUD"]).default("AUD"),
      price: z.number().nonnegative(),
      compareAtPrice: z.number().nonnegative().optional(),
      stripePriceId: z.string(),
      shippingClass: z.enum(["none", "standard-book", "signed-book"]).default("none"),
      stockMode: z.enum(["unlimited", "manual-stock", "preorder"]).default("unlimited"),
      stockCount: z.number().int().nonnegative().optional(),
      ebookFileKey: z.string().optional(),
      bundleItems: z.array(z.string()).default([]),
      purchaseNotes: z.array(z.string()).default([]),
      seoTitle: z.string().optional(),
      seoDescription: z.string().optional()
    })
    .superRefine((data, ctx) => {
      if (data.productType === "digital" && !data.ebookFileKey) {
        ctx.addIssue({
          code: "custom",
          message: "Digital products must include ebookFileKey",
          path: ["ebookFileKey"]
        });
      }

      if (data.productType === "physical" && data.shippingClass === "none") {
        ctx.addIssue({
          code: "custom",
          message: "Physical products must include a shipping class",
          path: ["shippingClass"]
        });
      }

      if (data.stockMode === "manual-stock" && data.stockCount === undefined) {
        ctx.addIssue({
          code: "custom",
          message: "Manual stock products must include stockCount",
          path: ["stockCount"]
        });
      }

      if (data.stockMode !== "manual-stock" && data.stockCount !== undefined) {
        ctx.addIssue({
          code: "custom",
          message: "stockCount is only used when stockMode is manual-stock",
          path: ["stockCount"]
        });
      }

      if (data.stockMode === "manual-stock" && data.productType === "digital") {
        ctx.addIssue({
          code: "custom",
          message: "Digital products do not use manual stock",
          path: ["stockMode"]
        });
      }

      if (data.compareAtPrice !== undefined && data.compareAtPrice <= data.price) {
        ctx.addIssue({
          code: "custom",
          message: "compareAtPrice must be higher than price",
          path: ["compareAtPrice"]
        });
      }

      if (data.productType === "bundle" && data.bundleItems.length === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Bundles must include at least one bundle item",
          path: ["bundleItems"]
        });
      }

      if (data.productType !== "bundle" && data.bundleItems.length > 0) {
        ctx.addIssue({
          code: "custom",
          message: "bundleItems are only used by bundles",
          path: ["bundleItems"]
        });
      }

      if (new Set(data.bundleItems).size !== data.bundleItems.length) {
        ctx.addIssue({
          code: "custom",
          message: "bundleItems must not contain duplicates",
          path: ["bundleItems"]
        });
      }
    })
});

const posts = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/posts" }),
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    excerpt: z.string(),
    publishedAt: z.string(),
    authorSlug: z.string(),
    coverImage: z.string().optional(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional()
  })
});

export const collections = { authors, books, products, posts };
