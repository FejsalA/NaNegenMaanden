import "server-only";
import { checkoutEnabled, production } from "./sales";
import { createHmac, timingSafeEqual } from "node:crypto";
import Stripe from "stripe";
import { checkoutAttemptPattern, stripeCheckoutState } from "@/lib/checkout";
import { premiere } from "@/lib/premiere";
import { checkoutRpc, databaseConfigured, readAvailability, type CheckoutOrder } from "./checkout-db";
import { fulfillmentHashes, ticketFulfillmentConfigured } from "./tickets";

export const statusCookieLifetime = 48 * 60 * 60;
export const checkoutEventTypes = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
]);

export function stripeCheckoutConfig() {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const statusSecret = process.env.CHECKOUT_STATUS_SECRET;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!databaseConfigured() || !stripeKey || !(production ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(stripeKey) ||
      !webhookSecret?.startsWith("whsec_") || !statusSecret || statusSecret.length < 32 || !siteUrl) return null;

  try {
    const url = new URL(siteUrl);
    if (production && (url.protocol !== "https:" || process.env.VERCEL_ENV === "preview")) return null;
    if (url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) return null;
    return { live: production, stripeKey, webhookSecret, statusSecret, origin: url.origin, secureCookie: url.protocol === "https:" };
  } catch {
    return null;
  }
}

export type StripeCheckoutConfig = NonNullable<ReturnType<typeof stripeCheckoutConfig>>;

export function createStripe(config: StripeCheckoutConfig) {
  return new Stripe(config.stripeKey, { maxNetworkRetries: 0, timeout: 8000, telemetry: false });
}

export async function ticketingView() {
  if (!checkoutEnabled()) return production ? { mode: "closed" } as const : { mode: "demo" } as const;
  if (!stripeCheckoutConfig() || !ticketFulfillmentConfigured()) return { mode: "unavailable" } as const;
  try {
    const availability = await readAvailability();
    if (availability) return { mode: production ? "live" : "test", availability } as const;
  } catch {
    console.error("checkout_availability_unavailable");
  }
  return { mode: "unavailable" } as const;
}

export function signCheckoutValue(secret: string, value: string) {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function safeEqual(first: string, second: string) {
  const left = Buffer.from(first);
  const right = Buffer.from(second);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function statusCookieName(orderId: string) {
  return `nnm_checkout_${orderId}`;
}

export function createStatusCookie(config: StripeCheckoutConfig, orderId: string) {
  const expires = Math.floor(Date.now() / 1000) + statusCookieLifetime;
  return `${expires}.${signCheckoutValue(config.statusSecret, `status:${orderId}:${expires}`)}`;
}

export function validStatusCookie(config: StripeCheckoutConfig, orderId: string, value?: string) {
  if (!value || !checkoutAttemptPattern.test(orderId)) return false;
  const [expires, signature] = value.split(".");
  return /^\d{10}$/.test(expires) && Number(expires) > Date.now() / 1000 && Boolean(signature) &&
    safeEqual(value, `${expires}.${signCheckoutValue(config.statusSecret, `status:${orderId}:${expires}`)}`);
}

export function retrieveSession(stripe: Stripe, sessionId: string) {
  return stripe.checkout.sessions.retrieve(sessionId, { expand: ["line_items", "payment_intent"] });
}

export function checkoutOrderId(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (session.metadata?.integration !== premiere.slug || !orderId || !checkoutAttemptPattern.test(orderId)) {
    return null;
  }
  return orderId;
}

export type SessionEvent = { id: string; type: string };

export function syncStripeSession(session: Stripe.Checkout.Session, event?: SessionEvent) {
  const orderId = checkoutOrderId(session);
  const item = session.line_items?.data[0];
  if (!orderId || session.client_reference_id !== orderId || session.livemode !== production || session.mode !== "payment" ||
      session.line_items?.has_more || session.line_items?.data.length !== 1 || !item?.price ||
      item.price.currency !== session.currency || item.currency !== session.currency || item.amount_total !== session.amount_total) {
    throw new Error("unexpected_checkout_session");
  }

  const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const state = stripeCheckoutState(session.status, session.payment_status, intent?.status, Boolean(intent?.last_payment_error));
  if (state === "paid" && (intent?.status !== "succeeded" || intent.amount_received !== session.amount_total ||
      intent.currency !== session.currency)) {
    throw new Error("unexpected_payment_intent");
  }
  if (state === "expired" && intent && !["canceled", "requires_payment_method"].includes(intent.status)) {
    throw new Error("expired_checkout_has_active_payment");
  }
  return checkoutRpc<CheckoutOrder["payment_status"] | "unknown">("fulfill_stripe_checkout", {
    p_order_id: orderId,
    p_session_id: session.id,
    p_payment_intent_id: typeof session.payment_intent === "string" ? session.payment_intent : intent?.id ?? null,
    p_state: state,
    p_quantity: item.quantity,
    p_unit_price_cents: item.price.unit_amount,
    p_total_cents: session.amount_total,
    p_currency: session.currency?.toUpperCase(),
    p_expires_at: new Date(session.expires_at * 1000).toISOString(),
    p_event_id: event?.id ?? null,
    p_event_type: event?.type ?? null,
    p_ticket_hashes: state === "paid" ? fulfillmentHashes(orderId, item.quantity) : null,
  });
}

export function syncMissingSession(orderId: string, state: "not_created" | "creation_rejected") {
  return checkoutRpc<CheckoutOrder["payment_status"] | "unknown">("fulfill_stripe_checkout", {
    p_order_id: orderId, p_state: state,
    p_session_id: null, p_payment_intent_id: null, p_quantity: null,
    p_unit_price_cents: null, p_total_cents: null, p_currency: null, p_expires_at: null,
    p_event_id: null, p_event_type: null,
    p_ticket_hashes: null,
  });
}
