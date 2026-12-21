import "server-only";
import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { requireAdmin } from "./admin-auth";
import { checkoutRpc } from "./checkout-db";
import { arrivalMessage, premiere } from "@/lib/premiere";
import { testKey, sandboxState } from "@/lib/sandbox";
import { fulfillmentHashes } from "./tickets";
import { createTicketPdf } from "./ticket-pdf";

type Run = { id: string; session_id: string; recipient: string; sent_at: string | null };

export async function requireSandboxOwner() {
  const admin = await requireAdmin();
  if (admin.user_id !== process.env.SANDBOX_ADMIN_ID) notFound();
  return admin.user_id;
}

function testStripe() {
  const key = testKey(process.env.STRIPE_SANDBOX_SECRET_KEY);
  if (!key) throw new Error("sandbox_not_configured");
  return new Stripe(key, { maxNetworkRetries: 0, timeout: 8000, telemetry: false });
}

export async function startSandbox() {
  const owner = await requireSandboxOwner();
  const id = randomUUID();
  const origin = new URL(process.env.NEXT_PUBLIC_SITE_URL!).origin;
  const session = await testStripe().checkout.sessions.create({
    mode: "payment", locale: "nl", allowed_payment_method_types: ["card"],
    success_url: origin + "/admin/sandbox?run=" + id,
    cancel_url: origin + "/admin/sandbox?cancel=1",
    expires_at: Math.floor(Date.now()/1000) + 35 * 60,
    client_reference_id: id, metadata: { integration: "nnm-admin-sandbox" },
    adaptive_pricing: { enabled: false },
    line_items: [{ quantity: 1, price_data: {
      currency: "eur", unit_amount: premiere.ticketPriceCents,
      product_data: { name: "TEST • NaNegenMaanden • Geen toegang" },
    } }],
  });
  const run = { id, session_id: session.id };
  sandboxState(session, run, premiere.ticketPriceCents);
  if (!session.url || new URL(session.url).origin !== "https://checkout.stripe.com") throw new Error("sandbox_url");
  await checkoutRpc("register_sandbox_run", { p_owner: owner, p_id: id, p_session: session.id });
  return session.url;
}

export async function processSandbox(id: string | null) {
  const owner = process.env.SANDBOX_ADMIN_ID;
  if (!owner) return "missing";
  const runs = await checkoutRpc<Run[]>("read_sandbox_runs", { p_owner: owner, p_id: id });
  if (!runs.length) return "missing";
  const stripe = testStripe();
  for (const run of runs) {
    if (run.sent_at) return "sent";
    const session = await stripe.checkout.sessions.retrieve(run.session_id);
    const state = sandboxState(session, run, premiere.ticketPriceCents);
    if (state !== "paid") {
      if (id) return state;
      continue;
    }
    const key = process.env.RESEND_API_KEY;
    const sender = process.env.EMAIL_FROM;
    if (!key || !sender) throw new Error("missing_sender");
    const pdf = await createTicketPdf({
      order_id: run.id, order_number: parseInt(run.id.slice(0, 7), 16),
      purchaser_email: run.recipient, purchaser_name: "Testbezoeker", quantity: 1,
      unit_price_cents: premiere.ticketPriceCents, total_amount_cents: premiere.ticketPriceCents,
      email_status: null,
      event: { title: premiere.title, venue: premiere.venue, city: premiere.city, screening_room: premiere.room,
        starts_at: premiere.startsAt, ends_at: premiere.endsAt, time_zone: "Europe/Amsterdam" },
      tickets: [{ position: 1, ticket_number: 0, name: "Testbezoeker", hash: fulfillmentHashes(run.id, 1)[0] }],
    }, true);
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",
        "Idempotency-Key": "nnm-sandbox-" + run.id },
      body: JSON.stringify({ from: sender, to: [run.recipient], subject: "TEST • NaNegenMaanden",
        text: "De testbetaling is gelukt. Er is niets afgeschreven. Het testticket geeft geen toegang tot de première.\n\n" + arrivalMessage,
        attachments: [{ filename: "NaNegenMaanden-TEST.pdf", content: Buffer.from(pdf).toString("base64") }] }),
    });
    if (!result.ok || !(await result.json()).id) throw new Error("test_email_failed");
    await checkoutRpc("finish_sandbox_run", { p_owner: owner, p_id: run.id });
  }
  return "sent";
}
