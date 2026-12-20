import Stripe from "stripe";
import { after } from "next/server";
import { readReconciliationOrders } from "@/lib/server/checkout-db";
import { sendTicketConfirmation } from "@/lib/server/ticket-email";
import { backfillPaidOrders } from "@/lib/server/tickets";
import {
  checkoutOrderId, createStripe, retrieveSession, safeEqual, stripeCheckoutConfig, syncMissingSession, syncStripeSession,
} from "@/lib/server/stripe-checkout";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response(null, { status: 401 });
  }
  const config = stripeCheckoutConfig();
  if (!config) return new Response(null, { status: 503 });

  try {
    const stripe = createStripe(config);
    const orders = await readReconciliationOrders();
    const missing = orders.filter((order) => !order.stripe_checkout_session_id && order.stripe_creation_attempts > 0);
    const discovered = new Map<string, string>();
    const ambiguous = new Set<string>();
    const counts = { checked: orders.length, reconciled: 0, needsReview: 0, errors: 0 };

    if (missing.length) {
      const candidates = new Set(missing.map((order) => order.id));
      const earliest = Math.min(...missing.map((order) => Date.parse(order.created_at)));
      const latest = Math.max(...missing.map((order) => Date.parse(order.reservation_expires_at)));
      try {
        let startingAfter: string | undefined;
        for (let pageIndex = 0; pageIndex < 3; pageIndex++) {
          const page = await stripe.checkout.sessions.list({
            created: { gte: Math.floor(earliest / 1000) - 60, lte: Math.floor(latest / 1000) + 60 },
            limit: 100,
            starting_after: startingAfter,
          });
          for (const session of page.data) {
            const orderId = checkoutOrderId(session);
            if (orderId && candidates.has(orderId)) {
              if (discovered.has(orderId)) ambiguous.add(orderId);
              discovered.set(orderId, session.id);
            }
          }
          if (!page.has_more) break;
          startingAfter = page.data.at(-1)?.id;
          if (!startingAfter || pageIndex === 2) throw new Error("stripe_session_search_incomplete");
        }
      } catch {
        // A partial search may hide a second session for the same order.
        discovered.clear();
        ambiguous.clear();
        counts.errors++;
      }
    }

    for (let index = 0; index < orders.length; index += 8) {
      const results = await Promise.allSettled(orders.slice(index, index + 8).map(async (order) => {
        const sessionId = order.stripe_checkout_session_id ?? discovered.get(order.id);
        if (ambiguous.has(order.id)) return "needsReview";
        if (!sessionId) {
          if (order.stripe_creation_attempts === 0 && Date.parse(order.reservation_expires_at) <= Date.now()) {
            await syncMissingSession(order.id, "not_created");
            return "reconciled";
          }
          return Date.parse(order.reservation_expires_at) <= Date.now() ? "needsReview" : null;
        }
        let session = await retrieveSession(stripe, sessionId);
        if (checkoutOrderId(session) !== order.id) throw new Error("checkout_order_mismatch");
        if (session.status === "open" && session.expires_at * 1000 <= Date.now()) {
          try {
            await stripe.checkout.sessions.expire(session.id);
          } catch (error) {
            if (!(error instanceof Stripe.errors.StripeInvalidRequestError)) throw error;
          }
          session = await retrieveSession(stripe, sessionId);
          if (checkoutOrderId(session) !== order.id) throw new Error("checkout_order_mismatch");
        }
        const status = await syncStripeSession(session);
        if (status === "paid") after(() => sendTicketConfirmation(order.id));
        return "reconciled";
      }));
      for (const result of results) {
        if (result.status === "rejected") counts.errors++;
        else if (result.value) counts[result.value]++;
      }
    }
    const fulfillment = await backfillPaidOrders();
    counts.errors += fulfillment.failed;
    if (counts.errors || counts.needsReview) console.error("stripe_reconciliation_needs_review", counts);
    return Response.json({ ...counts, ticketsBackfilled: fulfillment.issued }, {
      status: counts.errors ? 503 : 200, headers: { "Cache-Control": "no-store" },
    });
  } catch {
    console.error("stripe_reconciliation_failed");
    return new Response(null, { status: 503 });
  }
}
