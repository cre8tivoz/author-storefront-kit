import { getDb } from "@/lib/db/client";

export type PersistedOrderInput = {
  publicReference: string;
  stripeCheckoutSessionId: string;
  stripePaymentIntentId?: string | null;
  stripeCustomerId?: string | null;
  customerEmail: string;
  customerName?: string | null;
  currency: string;
  amountSubtotal: number;
  amountTotal: number;
  amountTax?: number | null;
  amountShipping?: number | null;
  paymentStatus: string;
  fulfilmentStatus: string;
  orderKind: string;
  shipping?: {
    name?: string | null;
    line1?: string | null;
    line2?: string | null;
    city?: string | null;
    state?: string | null;
    postcode?: string | null;
    country?: string | null;
  } | null;
  rawCheckoutPayload: unknown;
  items: Array<{
    productSlug: string;
    sku: string;
    title: string;
    productType: string;
    quantity: number;
    unitAmount: number;
    totalAmount: number;
    metadata?: Record<string, unknown>;
  }>;
};

export async function persistOrder(input: PersistedOrderInput) {
  const sql = getDb();
  const [order] = await sql<[{ id: string }]>`
    insert into orders (
      public_reference,
      stripe_checkout_session_id,
      stripe_payment_intent_id,
      stripe_customer_id,
      customer_email,
      customer_name,
      currency,
      amount_subtotal,
      amount_total,
      amount_tax,
      amount_shipping,
      payment_status,
      fulfilment_status,
      order_kind,
      shipping_name,
      shipping_line1,
      shipping_line2,
      shipping_city,
      shipping_state,
      shipping_postcode,
      shipping_country,
      raw_checkout_payload
    ) values (
      ${input.publicReference},
      ${input.stripeCheckoutSessionId},
      ${input.stripePaymentIntentId ?? null},
      ${input.stripeCustomerId ?? null},
      ${input.customerEmail},
      ${input.customerName ?? null},
      ${input.currency},
      ${input.amountSubtotal},
      ${input.amountTotal},
      ${input.amountTax ?? null},
      ${input.amountShipping ?? null},
      ${input.paymentStatus},
      ${input.fulfilmentStatus},
      ${input.orderKind},
      ${input.shipping?.name ?? null},
      ${input.shipping?.line1 ?? null},
      ${input.shipping?.line2 ?? null},
      ${input.shipping?.city ?? null},
      ${input.shipping?.state ?? null},
      ${input.shipping?.postcode ?? null},
      ${input.shipping?.country ?? null},
      ${JSON.stringify(input.rawCheckoutPayload)}
    )
    on conflict (stripe_checkout_session_id) do update set
      -- Stripe does not guarantee delivery order, so a delayed unpaid
      -- checkout.session.completed snapshot must not replace a final
      -- paid/payment_failed outcome already recorded by an async event.
      -- Deciding in SQL keeps the guard atomic with the write and still
      -- returns the row id for the order-item upsert below.
      payment_status = case
        when orders.fulfilment_status <> 'awaiting_payment'
          and excluded.fulfilment_status = 'awaiting_payment'
        then orders.payment_status
        else excluded.payment_status
      end,
      fulfilment_status = case
        when orders.fulfilment_status <> 'awaiting_payment'
          and excluded.fulfilment_status = 'awaiting_payment'
        then orders.fulfilment_status
        else excluded.fulfilment_status
      end,
      updated_at = now()
    returning id
  `;

  if (input.items.length === 0) {
    return {
      id: order.id,
      items: []
    };
  }

  // Bolt Optimization: Batch insert order items in a single query rather than
  // executing sequential SQL queries in a loop. This reduces N database network
  // round-trips down to 1 during checkout session completion.
  const rowsToInsert = input.items.map((item) => ({
    order_id: order.id,
    product_slug: item.productSlug,
    sku: item.sku,
    title: item.title,
    product_type: item.productType,
    quantity: item.quantity,
    unit_amount: item.unitAmount,
    total_amount: item.totalAmount,
    metadata: JSON.stringify(item.metadata ?? {})
  }));

  const insertedItems = await sql<
    Array<{ id: string; product_slug: string }>
  >`
    insert into order_items ${sql(rowsToInsert)}
    on conflict (order_id, product_slug) do update set
      quantity = excluded.quantity,
      unit_amount = excluded.unit_amount,
      total_amount = excluded.total_amount
    returning id, product_slug
  `;

  return {
    id: order.id,
    items: insertedItems.map((row) => ({
      id: row.id,
      productSlug: row.product_slug
    }))
  };
}
