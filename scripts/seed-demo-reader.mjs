import postgres from "postgres";
import { loadEnvFiles } from "./load-env.mjs";

const DEMO_READER_EMAIL = "reader@kit.demo";
const DEMO_REFERENCE = "DEMO-READER-001";
const DEMO_CHECKOUT = "demo_checkout_reader_001";

loadEnvFiles();

const url =
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.POSTGRES_URL ??
  process.env.POSTGRES_PRISMA_URL;

if (!url) {
  console.error("Missing Postgres URL.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, prepare: false });

try {
  const [existingEntitlement] = await sql`
    select id from download_entitlements where lower(customer_email) = ${DEMO_READER_EMAIL} limit 1
  `;

  if (existingEntitlement) {
    console.log(`Demo reader already seeded (${DEMO_READER_EMAIL}).`);
    process.exit(0);
  }

  let order = await sql`
    select id from orders where public_reference = ${DEMO_REFERENCE} limit 1
  `.then((rows) => rows[0]);

  if (!order) {
    [order] = await sql`
      insert into orders (
        public_reference,
        stripe_checkout_session_id,
        customer_email,
        customer_name,
        currency,
        amount_subtotal,
        amount_total,
        payment_status,
        fulfilment_status,
        order_kind,
        raw_checkout_payload
      ) values (
        ${DEMO_REFERENCE},
        ${DEMO_CHECKOUT},
        ${DEMO_READER_EMAIL},
        'Kit demo reader',
        'AUD',
        1600,
        1600,
        'paid',
        'fulfilled',
        'digital',
        ${JSON.stringify({ demo: true, source: "seed-demo-reader" })}::jsonb
      )
      returning id
    `;
  }

  let item = await sql`
    select id from order_items where order_id = ${order.id} limit 1
  `.then((rows) => rows[0]);

  if (!item) {
    [item] = await sql`
      insert into order_items (
        order_id,
        product_slug,
        sku,
        title,
        product_type,
        quantity,
        unit_amount,
        total_amount
      ) values (
        ${order.id},
        'harbour-letters-ebook',
        'HL-EB-001',
        'Harbour Letters Ebook',
        'digital',
        1,
        1600,
        1600
      )
      returning id
    `;
  }

  await sql`
    insert into download_entitlements (
      order_id,
      order_item_id,
      customer_email,
      file_key,
      status,
      max_downloads,
      download_count
    ) values (
      ${order.id},
      ${item.id},
      ${DEMO_READER_EMAIL},
      'ebooks/harbour-letters.epub',
      'active',
      5,
      0
    )
  `;

  console.log(`Seeded demo reader ${DEMO_READER_EMAIL} with Harbour Letters ebook entitlement.`);
} finally {
  await sql.end();
}
