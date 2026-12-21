import "server-only";
import { contact, production } from "./sales";
import { arrivalMessage, formatTicketAmount, premiere, ticketNumber } from "@/lib/premiere";
import { decryptTicketEmail, encryptTicketEmail } from "@/lib/ticket-token";
import { checkoutRpc } from "./checkout-db";
import { createTicketPdf } from "./ticket-pdf";
import { readTicketBundle, ticketEventDetails, ticketSecret, type TicketBundle } from "./tickets";

type TicketEmailJob = {
  job_id: string;
  order_id: string;
  lease_id: string;
  encrypted_payload: string | null;
};

async function buildEmail(bundle: TicketBundle, sender: string) {
  const details = ticketEventDetails(bundle.event);
  const list = bundle.tickets.map((ticket) => `- ${ticket.name} (${ticketNumber(ticket.ticket_number)})`).join("\n");
  return JSON.stringify({
    from: sender,
    reply_to: production ? contact : undefined,
    to: [bundle.purchaser_email],
    subject: `Jouw tickets voor ${premiere.title}${production ? "" : " (test)"}`,
    text: [
      `Beste ${bundle.purchaser_name},`,
      `Je ${production ? "betaling" : "testbetaling"} voor bestelling ${bundle.order_number} is bevestigd. Je bestelde ${bundle.quantity} ${bundle.quantity === 1 ? "ticket" : "tickets"} voor ${premiere.title}.`,
      `Totaal betaald${production ? "" : " in testmodus"}: ${formatTicketAmount(bundle.total_amount_cents)}.`,
      ...(bundle.tickets.length < bundle.quantity ? [`Na annulering zijn er nog ${bundle.tickets.length} geldige tickets bijgevoegd.`] : []),
      list,
      `${details.date}, ${details.time}\n${details.place}`,
      arrivalMessage,
      "De PDF in de bijlage bevat een QR-code per bezoeker. Bij de première laat iedere bezoeker de eigen QR-code zien bij de ingang.",
      ...(production ? [] : ["Dit zijn testtickets."]),
    ].join("\n\n"),
    attachments: [{
      filename: `NaNegenMaanden-${bundle.order_number}.pdf`,
      content: Buffer.from(await createTicketPdf(bundle)).toString("base64"),
    }],
  });
}

function finishEmail(job: TicketEmailJob, providerId: string | null, errorCode: string | null, retry: boolean) {
  return checkoutRpc<boolean>("finish_ticket_email", {
    p_job_id: job.job_id, p_lease_id: job.lease_id,
    p_provider_reference: providerId, p_error_code: errorCode, p_retry: retry,
  });
}

export async function sendNextTicketEmail(orderId: string | null = null) {
  const apiKey = process.env.RESEND_API_KEY;
  const sender = process.env.EMAIL_FROM;
  if (!apiKey || !sender) return "unconfigured";
  const key = ticketSecret();
  const [job] = await checkoutRpc<TicketEmailJob[]>("claim_ticket_email", { p_order_id: orderId });
  if (!job) return "empty";

  let response: Response;
  try {
    const bundle = await readTicketBundle(job.order_id);
    if (!bundle?.tickets.length) {
      await finishEmail(job, null, "tickets_unavailable", false);
      return "failed";
    }
    let payload: string;
    if (job.encrypted_payload) {
      payload = decryptTicketEmail(key, job.job_id, job.encrypted_payload);
    } else {
      payload = await buildEmail(bundle, sender);
      const saved = await checkoutRpc<boolean>("store_ticket_email_payload", {
        p_job_id: job.job_id, p_lease_id: job.lease_id,
        p_payload: encryptTicketEmail(key, job.job_id, payload),
      });
      if (!saved) return "stale";
    }
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `nanegenmaanden-ticket-email-${job.job_id}`,
      },
      body: payload,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    await finishEmail(job, null, "email_attempt_incomplete", true);
    return "queued";
  }

  if (!response.ok) {
    const retry = [408, 409, 425, 429].includes(response.status) || response.status >= 500;
    await finishEmail(job, null, `resend_http_${response.status}`, retry);
    return retry ? "queued" : "failed";
  }

  const result = await response.json().catch(() => null);
  if (typeof result?.id !== "string" || !/^[0-9a-f-]{36}$/i.test(result.id)) {
    await finishEmail(job, null, "provider_response_uncertain", true);
    return "queued";
  }
  const finished = await finishEmail(job, result.id, null, false);
  return finished ? "sent" : "stale";
}

export async function sendTicketConfirmation(orderId: string) {
  try {
    const result = await sendNextTicketEmail(orderId);
    if (result === "queued" || result === "failed") console.error("ticket_email_needs_follow_up", result);
  } catch {
    console.error("ticket_email_worker_failed");
  }
}
