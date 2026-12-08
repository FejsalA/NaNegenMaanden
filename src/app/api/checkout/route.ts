import { isIP } from "node:net";
import { after, NextResponse } from "next/server";
import Stripe from "stripe";
import { parseCheckoutRequest } from "@/lib/checkout";
import { premiere } from "@/lib/premiere";
import { CheckoutDatabaseError, checkoutRpc, readOrder, type CheckoutOrder } from "@/lib/server/checkout-db";
import { sendTicketConfirmation } from "@/lib/server/ticket-email";
import { ticketFulfillmentConfigured } from "@/lib/server/tickets";
import {
  checkoutOrderId,
  createStatusCookie,
  createStripe,
  retrieveSession,
  signCheckoutValue,
  statusCookieLifetime,
  statusCookieName,
  stripeCheckoutConfig,
  syncMissingSession,
  syncStripeSession,
} from "@/lib/server/stripe-checkout";

const maxBodyBytes = 24 * 1024;
const policyVersions = { terms: "2026-12-08-test", privacy: "2026-12-08-test" };

function failure(reason: string, status: number) {
  return NextResponse.json({ error: reason }, { status, headers: { "Cache-Control": "no-store" } });
}

async function readPayload(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let length = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      length += value.byteLength;
      if (length > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  const config = stripeCheckoutConfig();
  if (!config || !ticketFulfillmentConfigured() || process.env.STRIPE_TEST_CHECKOUT_ENABLED !== "true") {
    return failure("checkout_unavailable", 503);
  }
  if (request.headers.get("origin") !== config.origin) return failure("invalid_origin", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return failure("invalid_request", 415);

  const input = parseCheckoutRequest(await readPayload(request), premiere.capacity);
  if (!input) return failure("invalid_request", 400);

  try {
    const forwarded = process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() : undefined;
    const address = forwarded && isIP(forwarded) ? forwarded : "shared";
    const allowed = await checkoutRpc<boolean>("take_checkout_rate_limit", {
      p_scope_hash: signCheckoutValue(config.statusSecret, `checkout-rate:${address}`),
    });
    if (!allowed) {
      const response = failure("rate_limited", 429);
      response.headers.set("Retry-After", "300");
      return response;
    }

    await checkoutRpc("reserve_tickets", {
      p_event_slug: premiere.slug,
      p_order_id: input.attemptId,
      p_quantity: input.quantity,
      p_purchaser_name: input.purchaserName,
      p_purchaser_email: input.email,
      p_attendee_names: input.attendees,
      p_terms_version: policyVersions.terms,
      p_privacy_version: policyVersions.privacy,
    });
    const order = await readOrder(input.attemptId);
    if (!order) throw new Error("reservation_missing");
    if (order.payment_status !== "pending") return failure("checkout_ended", 409);

    const stripe = createStripe(config);
    let session: Stripe.Checkout.Session;
    if (order.stripe_checkout_session_id) {
      session = await retrieveSession(stripe, order.stripe_checkout_session_id);
    } else {
      const attempt = await checkoutRpc<number | null>("claim_stripe_creation", { p_order_id: order.id });
      if (!attempt) return failure("checkout_unavailable", 503);

      let created: Stripe.Checkout.Session;
      try {
        created = await stripe.checkout.sessions.create({
          mode: "payment",
          locale: "nl",
          success_url: `${config.origin}/checkout/success?order=${order.id}`,
          cancel_url: `${config.origin}/checkout/cancel?stripe=1`,
          expires_at: Math.floor(Date.parse(order.reservation_expires_at) / 1000),
          client_reference_id: order.id,
          metadata: { integration: premiere.slug, order_id: order.id },
          customer_email: input.email,
          adaptive_pricing: { enabled: false },
          line_items: [{
            quantity: order.quantity,
            price_data: {
              currency: order.currency.toLowerCase(),
              unit_amount: order.unit_price_cents,
              product_data: { name: premiere.title },
            },
          }],
        }, { idempotencyKey: `nanegenmaanden-checkout-${order.id}` });
      } catch (error) {
        // A 400 on the initial creation may release the hold if no other create
        // attempt has started. Connection errors and retries stay reserved.
        if (attempt === 1 && error instanceof Stripe.errors.StripeInvalidRequestError &&
            error.statusCode === 400 && error.code !== "idempotency_key_in_use") {
          await syncMissingSession(order.id, "creation_rejected");
        }
        throw error;
      }
      session = await retrieveSession(stripe, created.id);
    }

    if (checkoutOrderId(session) !== order.id) throw new Error("checkout_order_mismatch");
    const status = await syncStripeSession(session);
    if (status === "paid") after(() => sendTicketConfirmation(order.id));
    if (session.status === "expired" || status === "expired" || status === "failed" || status === "cancelled") {
      return failure("checkout_ended", 409);
    }
    if (status === "unknown" || status === "refunded") throw new Error("unexpected_order_status");

    const redirectUrl = checkoutRedirect(order, session);
    const response = NextResponse.json({ redirectUrl }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(statusCookieName(order.id), createStatusCookie(config, order.id), {
      httpOnly: true, secure: config.secureCookie, sameSite: "lax", path: "/checkout/success", maxAge: statusCookieLifetime,
    });
    return response;
  } catch (error) {
    if (error instanceof CheckoutDatabaseError) {
      if (["sales_closed", "insufficient_inventory", "checkout_attempt_conflict"].includes(error.code)) {
        return failure(error.code, 409);
      }
      if (error.code === "22023") return failure("invalid_request", 400);
    }
    console.error("checkout_creation_failed");
    return failure("checkout_unavailable", 503);
  }
}

function checkoutRedirect(order: CheckoutOrder, session: Stripe.Checkout.Session) {
  if (session.status === "complete") return `/checkout/success?order=${order.id}`;
  if (!session.url) throw new Error("checkout_url_missing");
  const url = new URL(session.url);
  if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") throw new Error("unexpected_checkout_url");
  return url.href;
}
