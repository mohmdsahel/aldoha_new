import { createServerFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { z } from "zod";
import { buildCheckoutLines, CheckoutError, totalLines } from "./checkout-core";
import { assessOrderRisk } from "./fraud";
import type { OrderStatus } from "./orders.server";
import type { CataloguePage } from "./catalog.server";
import type { CategorySummary, Product } from "./shop-data";

/**
 * Checkout server functions.
 *
 * Everything money-related is computed on the server from the authoritative
 * catalogue and persisted before the customer is sent to the payment provider.
 * Orders only become "paid" via a verified provider webhook (or, for local
 * development, an explicit PAYMENTS_DEMO=true simulation).
 */

const customerSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(3).max(40),
  address: z.string().trim().min(3).max(300),
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().min(1).max(80),
  notes: z.string().trim().max(500).default(""),
});

const checkoutItemSchema = z.object({
  productId: z.string().min(1).max(160),
  quantity: z.number().int().min(1).max(99),
});

const startCheckoutSchema = z.object({
  items: z.array(checkoutItemSchema).min(1).max(50),
  customer: customerSchema,
  promoCode: z.string().trim().max(40).optional(),
  redeemPoints: z.boolean().optional(),
});

export type StartCheckoutInput = z.input<typeof startCheckoutSchema>;

export type StartCheckoutResult =
  | { mode: "stripe"; url: string; orderId: string; reference: string }
  | {
      mode: "demo";
      orderId: string;
      reference: string;
      subtotal: number;
      discount: number;
      total: number;
      currency: string;
      promotions: string[];
    };

const resolveAppOrigin = (): string => {
  const configured = process.env["APP_ORIGIN"]?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      console.error("APP_ORIGIN is not a valid URL; falling back to request origin");
    }
  }
  return new URL(getRequestUrl()).origin;
};

export const startCheckout = createServerFn({ method: "POST" })
  .validator((data: unknown) => startCheckoutSchema.parse(data))
  .handler(async ({ data }): Promise<StartCheckoutResult> => {
    const [catalog, orders, payments, promotions, auth] = await Promise.all([
      import("./catalog.server"),
      import("./orders.server"),
      import("./payments.server"),
      import("./promotions.server"),
      import("./auth.server"),
    ]);

    const stripeReady = payments.isStripeConfigured();
    const demoReady = payments.isDemoPaymentsEnabled();
    if (!stripeReady && !demoReady) {
      throw new Error("Online payment is not configured yet. Please contact us to place your order.");
    }

    const user = auth.getSessionUser();
    const { products } = await catalog.loadCatalogue();

    let lines;
    try {
      lines = buildCheckoutLines(products, data.items);
    } catch (error) {
      if (error instanceof CheckoutError) throw new Error(error.message);
      throw error;
    }
    const subtotal = totalLines(lines);
    const currency = "AED";
    const customer = { ...data.customer, notes: data.customer.notes ?? "" };
    const categoryById = new Map(products.map((product) => [product.id, product.category]));

    const promo = promotions.evaluateForCheckout({
      lines: lines.map((line) => ({
        productId: line.productId,
        category: categoryById.get(line.productId),
        unitAmount: line.unitAmount,
        quantity: line.quantity,
      })),
      subtotal,
      promoCode: data.promoCode ?? null,
      userId: user?.id ?? null,
      customerEmail: customer.email,
      redeemPoints: data.redeemPoints === true,
    });
    if (data.promoCode && promo.rejectedCode) {
      throw new Error(promo.rejectionReason ?? "This discount code cannot be applied.");
    }
    const discount = Math.min(promo.discount, subtotal);
    const total = Math.max(0, subtotal - discount);
    const promoName =
      promo.applied.map((item) => item.name).join(", ") ||
      (promo.pointsRedeemed > 0 ? "Loyalty points" : null);

    const ip = auth.clientIp();
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const risk = assessOrderRisk({
      email: customer.email,
      ip,
      recentOrdersByEmail: orders.countRecentOrdersByEmail(customer.email, tenMinutesAgo),
      recentOrdersByIp: orders.countRecentOrdersByIp(ip, tenMinutesAgo),
      subtotal: total,
    });
    if (risk.decision === "block") {
      orders.recordFraudFlag({
        email: customer.email,
        ip,
        score: risk.score,
        decision: risk.decision,
        reasons: risk.reasons,
      });
      throw new Error(
        "We could not place this order online. Please contact our team to complete your purchase.",
      );
    }

    const order = orders.createOrder({
      customer,
      lines,
      subtotal,
      discount,
      promoCode: data.promoCode?.trim().toUpperCase() || null,
      promoName,
      userId: user?.id ?? null,
      ip: ip || null,
      currency,
      paymentMode: stripeReady ? "stripe" : "demo",
    });

    if (promo.applied.length > 0 || promo.pointsRedeemed > 0) {
      promotions.recordPromotionUsage({
        orderId: order.id,
        customerEmail: customer.email,
        applied: promo.applied,
        userId: user?.id ?? null,
        pointsRedeemed: promo.pointsRedeemed,
      });
    }

    if (risk.decision === "review") {
      orders.recordFraudFlag({
        orderId: order.id,
        email: customer.email,
        ip,
        score: risk.score,
        decision: risk.decision,
        reasons: risk.reasons,
      });
      orders.recordAudit({
        actor: "system",
        action: "fraud.review_flagged",
        entity: "order",
        entityId: order.id,
        details: { score: risk.score, reasons: risk.reasons },
      });
    }

    if (!stripeReady) {
      orders.markOrderPaid({
        orderId: order.id,
        provider: "demo",
        providerRef: `demo_${order.id}`,
        amount: total,
        currency,
      });
      return {
        mode: "demo",
        orderId: order.id,
        reference: order.reference,
        subtotal,
        discount,
        total,
        currency,
        promotions: promo.applied.map((item) => item.name),
      };
    }

    try {
      let customerId: string | undefined;
      if (user) {
        customerId = user.stripeCustomerId ?? undefined;
        if (!customerId) {
          const stripeCustomer = await payments.createStripeCustomer({
            email: user.email,
            name: user.name,
            metadata: { user_id: user.id },
          });
          customerId = stripeCustomer.id;
          const { getDb, nowIso } = await import("./db.server");
          getDb()
            .prepare("UPDATE users SET stripe_customer_id = ?, updated_at = ? WHERE id = ?")
            .run(customerId, nowIso(), user.id);
        }
      }

      let couponId: string | undefined;
      if (discount > 0) {
        const coupon = await payments.createStripeCoupon({
          amountOff: discount,
          currency: "aed",
          name: promoName ?? "Discount",
          idempotencyKey: `coupon_${order.id}`,
        });
        couponId = coupon.id;
      }

      const session = await payments.createStripeCheckoutSession({
        orderId: order.id,
        reference: order.reference,
        customerEmail: customer.email,
        ...(customerId ? { customerId } : {}),
        ...(couponId ? { couponId } : {}),
        origin: resolveAppOrigin(),
        idempotencyKey: `checkout_${order.id}`,
        lines: lines.map((line) => ({
          name: line.name,
          description: line.sku,
          unitAmount: line.unitAmount,
          quantity: line.quantity,
          currency: "aed",
        })),
      });

      if (!session.url) throw new Error("Stripe did not return a checkout URL");
      orders.setOrderPaymentRef(order.id, session.id);
      return { mode: "stripe", url: session.url, orderId: order.id, reference: order.reference };
    } catch (error) {
      console.error("Failed to create Stripe checkout session", error);
      orders.setOrderStatus(order.id, "failed", "checkout_session_failed");
      throw new Error("Payment could not be started. Please try again.");
    }
  });

export type CheckoutStatusResult = {
  reference: string;
  status: OrderStatus;
  currency: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: boolean;
};

const paymentRefSchema = z.object({
  sessionId: z.string().min(8).max(200),
});

const SETTLED_STATUSES: OrderStatus[] = [
  "paid",
  "fulfilled",
  "partially_refunded",
  "refunded",
  "disputed",
];

/**
 * Returns the minimal status of the order behind a Checkout Session. When the
 * webhook has not arrived yet it reconciles directly with Stripe server-side so
 * the customer sees the confirmation without waiting.
 */
export const getCheckoutStatus = createServerFn({ method: "POST" })
  .validator((data: unknown) => paymentRefSchema.parse(data))
  .handler(async ({ data }): Promise<CheckoutStatusResult | null> => {
    const orders = await import("./orders.server");
    const payments = await import("./payments.server");

    let order = orders.getOrderByPaymentRef(data.sessionId);
    if (!order) return null;

    if (
      order.status === "pending" &&
      order.paymentMode === "stripe" &&
      payments.isStripeConfigured()
    ) {
      try {
        const session = await payments.retrieveStripeSession(data.sessionId);
        const sessionOrderId = session.metadata?.["order_id"] ?? session.client_reference_id;
        if (
          session.status === "complete" &&
          session.payment_status === "paid" &&
          sessionOrderId === order.id
        ) {
          const updated = orders.markOrderPaid({
            orderId: order.id,
            provider: "stripe",
            providerRef: session.id,
            paymentIntentId:
              typeof session.payment_intent === "string" ? session.payment_intent : null,
            ...(typeof session.amount_total === "number" ? { amount: session.amount_total } : {}),
            ...(typeof session.currency === "string" ? { currency: session.currency } : {}),
          });
          if (updated) order = updated;
        }
      } catch (error) {
        console.error("Stripe session reconciliation failed", error);
      }
    }

    return {
      reference: order.reference,
      status: order.status,
      currency: order.currency,
      subtotal: order.subtotal,
      discount: order.discount,
      total: orders.orderTotal(order),
      paid: SETTLED_STATUSES.includes(order.status),
    };
  });

/**
 * Paginated, filtered catalogue for the shop listing. All filtering happens on
 * the server so the browser never downloads the full 4,000-product catalogue.
 */
const catalogueQuerySchema = z.object({
  category: z.string().max(120).optional(),
  q: z.string().max(160).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  perPage: z.number().int().min(1).max(60).optional(),
});

export const getCataloguePage = createServerFn({ method: "POST" })
  .validator((data: unknown) => catalogueQuerySchema.parse(data ?? {}))
  .handler(async ({ data }): Promise<CataloguePage> => {
    const { queryCatalogue } = await import("./catalog.server");
    return queryCatalogue(data);
  });

export type CatalogueSummary = {
  categories: CategorySummary[];
  featured: Product[];
  total: number;
};

/** Categories, a few featured products and the catalogue size for the homepage. */
export const getCatalogueSummary = createServerFn({ method: "GET" }).handler(
  async (): Promise<CatalogueSummary> => {
    const [{ catalogueCategories, catalogueProducts }, { featuredCatalogue }] = await Promise.all([
      import("./catalogue.server"),
      import("./catalog.server"),
    ]);
    return {
      categories: catalogueCategories(),
      featured: await featuredCatalogue(8),
      total: catalogueProducts().length,
    };
  },
);

export const getCatalogueProduct = createServerFn({ method: "POST" })
  .validator((data: unknown) => z.object({ sku: z.string().min(1).max(160) }).parse(data))
  .handler(async ({ data }): Promise<Product | null> => {
    const { findCatalogueProduct } = await import("./catalog.server");
    return (await findCatalogueProduct(data.sku)) ?? null;
  });

export const searchCatalogueProducts = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z
      .object({ q: z.string().max(160), limit: z.number().int().min(1).max(20).optional() })
      .parse(data),
  )
  .handler(async ({ data }): Promise<Product[]> => {
    const { searchCatalogue } = await import("./catalog.server");
    return searchCatalogue(data.q, data.limit ?? 8);
  });

export const getProductsBySkus = createServerFn({ method: "POST" })
  .validator((data: unknown) =>
    z.object({ skus: z.array(z.string().min(1).max(160)).max(200) }).parse(data),
  )
  .handler(async ({ data }): Promise<Product[]> => {
    const { findCatalogueProducts } = await import("./catalog.server");
    return findCatalogueProducts(data.skus);
  });
