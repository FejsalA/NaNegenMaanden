import type Stripe from "stripe";
import { after } from "next/server";
import { readBoundedBody } from "@/lib/server/read-body";
import { sendTicketConfirmation } from "@/lib/server/ticket-email";
import {
  checkoutEventTypes, checkoutOrderId, createStripe, retrieveSession, stripeCheckoutConfig, syncStripeSession,
} from "@/lib/server/stripe-checkout";

export async function POST(request: Request) {
  const config = stripeCheckoutConfig();
  if (!config) return new Response(null, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response(null, { status: 400 });

  const body = await readBoundedBody(request, 512 * 1024);
  if (!body) return new Response(null, { status: 413 });
  const stripe = createStripe(config);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(Buffer.from(body), signature, config.webhookSecret);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!event || typeof event.type !== "string") return new Response(null, { status: 400 });
  if (event.livemode !== config.live || !checkoutEventTypes.has(event.type)) return new Response(null, { status: 204 });

  const snapshot = event.data?.object as Stripe.Checkout.Session | undefined;
  if (snapshot?.object !== "checkout.session" || typeof snapshot.id !== "string") {
    return new Response(null, { status: 400 });
  }
  const orderId = checkoutOrderId(snapshot);
  if (!orderId) return new Response(null, { status: 204 });

  try {
    const session = await retrieveSession(stripe, snapshot.id);
    if (checkoutOrderId(session) !== orderId) throw new Error("checkout_order_mismatch");
    const paymentStatus = await syncStripeSession(session, event);
    if (paymentStatus === "unknown") throw new Error("stripe_order_missing");
    if (paymentStatus === "paid") after(() => sendTicketConfirmation(orderId));
    return new Response(null, { status: 204 });
  } catch {
    console.error("stripe_webhook_processing_failed");
    return new Response(null, { status: 503 });
  }
}
