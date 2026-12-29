# Content and data schema

## Astro content collections

Use content collections for structured content and compile-time validation.

## Collections

### `authors`
One entry per author.

```ts
import { defineCollection, z } from 'astro:content';

const authors = defineCollection({
  schema: z.object({
    name: z.string(),
    slug: z.string(),
    shortBio: z.string().max(220),
    fullBio: z.string(),
    headshot: z.string(),
    heroImage: z.string().optional(),
    socialLinks: z.object({
      instagram: z.url().optional(),
      x: z.url().optional(),
      facebook: z.url().optional(),
      youtube: z.url().optional(),
      website: z.url().optional(),
    }).partial(),
    contactEmail: z.email(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
  }),
});
```

### `books`
Editorial and bibliographic information.

```ts
const books = defineCollection({
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    subtitle: z.string().optional(),
    authorSlug: z.string(),
    format: z.enum(['paperback', 'hardcover', 'ebook', 'audiobook']),
    isbn: z.string().optional(),
    publicationDate: z.string(),
    pageCount: z.number().int().positive().optional(),
    trimSize: z.string().optional(),
    language: z.string().default('en-AU'),
    blurb: z.string(),
    longDescription: z.string(),
    coverImage: z.string(),
    gallery: z.array(z.string()).default([]),
    badges: z.array(z.string()).default([]),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
  }),
});
```

### `products`
Commercial sellable units. This is the commerce layer, separate from book content.

```ts
const products = defineCollection({
  schema: z.object({
    sku: z.string(),
    slug: z.string(),
    title: z.string(),
    linkedBookSlug: z.string(),
    productType: z.enum(['physical', 'digital', 'bundle']),
    editionLabel: z.string().optional(),
    isSigned: z.boolean().default(false),
    isPreorder: z.boolean().default(false),
    comingSoonLabel: z.string().optional(),
    active: z.boolean().default(true),
    currency: z.enum(['AUD']).default('AUD'),
    price: z.number().nonnegative(),
    compareAtPrice: z.number().nonnegative().optional(),
    stripePriceId: z.string(),
    shippingClass: z.enum(['none', 'standard-book', 'signed-book']).default('none'),
    stockMode: z.enum(['unlimited', 'manual-stock', 'preorder']).default('unlimited'),
    stockCount: z.number().int().nonnegative().optional(),
    ebookFileKey: z.string().optional(),
    bundleItems: z.array(z.string()).default([]),
    purchaseNotes: z.array(z.string()).default([]),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
  }).superRefine((data, ctx) => {
    if (data.productType === 'digital' && !data.ebookFileKey) {
      ctx.addIssue({
        code: 'custom',
        message: 'Digital products must include ebookFileKey',
        path: ['ebookFileKey'],
      });
    }
    if (data.productType === 'physical' && data.shippingClass === 'none') {
      ctx.addIssue({
        code: 'custom',
        message: 'Physical products must include a shipping class',
        path: ['shippingClass'],
      });
    }
    if (data.stockMode === 'manual-stock' && data.stockCount === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Manual stock products must include stockCount',
        path: ['stockCount'],
      });
    }
    if (data.stockMode !== 'manual-stock' && data.stockCount !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'stockCount is only used when stockMode is manual-stock',
        path: ['stockCount'],
      });
    }
    if (data.stockMode === 'manual-stock' && data.productType === 'digital') {
      ctx.addIssue({
        code: 'custom',
        message: 'Digital products do not use manual stock',
        path: ['stockMode'],
      });
    }
    if (data.compareAtPrice !== undefined && data.compareAtPrice <= data.price) {
      ctx.addIssue({
        code: 'custom',
        message: 'compareAtPrice must be higher than price',
        path: ['compareAtPrice'],
      });
    }
    if (data.productType === 'bundle' && data.bundleItems.length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Bundles must include at least one bundle item',
        path: ['bundleItems'],
      });
    }
    if (data.productType !== 'bundle' && data.bundleItems.length > 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'bundleItems are only used by bundles',
        path: ['bundleItems'],
      });
    }
    if (new Set(data.bundleItems).size !== data.bundleItems.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'bundleItems must not contain duplicates',
        path: ['bundleItems'],
      });
    }
  }),
});
```

### `posts`
Optional blog/news collection.

```ts
const posts = defineCollection({
  schema: z.object({
    title: z.string(),
    slug: z.string(),
    excerpt: z.string(),
    publishedAt: z.string(),
    authorSlug: z.string(),
    coverImage: z.string().optional(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
  }),
});
```

## Database schema

## `orders`

```sql
create table orders (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique,
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  stripe_customer_id text,
  customer_email text not null,
  customer_name text,
  currency text not null default 'AUD',
  amount_subtotal integer not null,
  amount_total integer not null,
  amount_tax integer,
  amount_shipping integer,
  payment_status text not null,
  fulfilment_status text not null default 'pending',
  order_kind text not null,
  shipping_name text,
  shipping_line1 text,
  shipping_line2 text,
  shipping_city text,
  shipping_state text,
  shipping_postcode text,
  shipping_country text,
  raw_checkout_payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

## `order_items`

```sql
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_slug text not null,
  sku text not null,
  title text not null,
  product_type text not null,
  quantity integer not null default 1,
  unit_amount integer not null,
  total_amount integer not null,
  metadata jsonb,
  created_at timestamptz not null default now()
);
```

## `download_entitlements`

```sql
create table download_entitlements (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  order_item_id uuid not null references order_items(id) on delete cascade,
  customer_email text not null,
  file_key text not null,
  status text not null default 'active',
  max_downloads integer not null default 5,
  download_count integer not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

## `download_tokens`

```sql
create table download_tokens (
  id uuid primary key default gen_random_uuid(),
  entitlement_id uuid not null references download_entitlements(id) on delete cascade,
  token_hash text not null unique,
  status text not null default 'active',
  expires_at timestamptz not null,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
```

## `fulfilment_events`

```sql
create table fulfilment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  event_type text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);
```

## Business logic rules

### Product validation
- never accept price from the browser
- only accept known product slugs or skus
- resolve Stripe price id from trusted server-side catalogue data

### Stock, compare-at and bundles
- `stockMode: unlimited` has no stock limit.
- `stockMode: manual-stock` requires `stockCount`. Checkout caps the line quantity at that count, and a count of `0` blocks the sale with a sold-out state in the UI.
- `stockCount` is catalogue data, not a live reservation. Lower it after a sale, or set it to `0` to sell out. The kit does not decrement it automatically.
- `stockMode: preorder` and `isPreorder: true` sell without stock.
- Digital products and bundles are one per order. Each digital file has one entitlement, not one per copy.
- `compareAtPrice` must be higher than `price`. The UI shows it as a struck-through price and hides it when it is not a real saving.
- `bundleItems` lists the slugs inside a bundle. A bundle is not for sale if a listed product is missing, inactive, coming soon or sold out.
- An order is rejected when its lines and bundles together ask for more copies of a limited edition than `stockCount`.
- A bundle with any physical item collects a shipping address. A bundle delivers one entitlement for each digital file in `bundleItems`.
- Bundles must list at least one item, must not list duplicates, and only bundles may use `bundleItems`.
- A bundle may not contain itself, directly or through another bundle. The build checks every product, active or not, and fails on a cycle.

### Download entitlement rules
- any product with an `ebookFileKey` grants that file (digital products must have one; a physical edition may include one)
- a bundle creates one entitlement for each digital file in `bundleItems`; entitlements are unique per order item and file
- tokens must be hashed at rest
- tokens expire
- download count must be tracked
- revoked entitlements must fail closed

### Fulfilment status enum
Recommended values:
- `pending`
- `paid`
- `processing`
- `fulfilled`
- `partially_fulfilled`
- `cancelled`
- `refunded`

### Payment status enum
Recommended values:
- `paid`
- `unpaid`
- `pending`
- `refunded`
- `partially_refunded`
- `failed`

## Example product entries

### Physical book
```yaml
sku: BOOK-001-PB
slug: the-long-way-home-paperback
title: The Long Way Home — paperback
linkedBookSlug: the-long-way-home
productType: physical
editionLabel: First edition
isSigned: false
active: true
currency: AUD
price: 29.99
stripePriceId: price_123
shippingClass: standard-book
stockMode: manual-stock
stockCount: 18
bundleItems: []
purchaseNotes:
  - Ships from Melbourne
  - Packed in recyclable mailer
```

### Ebook
```yaml
sku: BOOK-001-EPUB
slug: the-long-way-home-ebook
title: The Long Way Home — ebook
linkedBookSlug: the-long-way-home
productType: digital
active: true
currency: AUD
price: 12.99
stripePriceId: price_456
ebookFileKey: ebooks/the-long-way-home.epub
shippingClass: none
stockMode: unlimited
bundleItems: []
```

### Bundle
```yaml
sku: BOOK-001-BUNDLE
slug: the-long-way-home-bundle
title: The Long Way Home — paperback + ebook bundle
linkedBookSlug: the-long-way-home
productType: bundle
active: true
currency: AUD
price: 36.99
stripePriceId: price_789
shippingClass: standard-book
stockMode: manual-stock
stockCount: 6
bundleItems:
  - the-long-way-home-paperback
  - the-long-way-home-ebook
```
