import { safeEqual } from "@/lib/server/stripe-checkout";
import { sendNextTicketEmail } from "@/lib/server/ticket-email";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !safeEqual(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return new Response(null, { status: 401 });
  }

  const counts = { sent: 0, queued: 0, failed: 0, stale: 0 };
  try {
    for (let index = 0; index < 3; index++) {
      const result = await sendNextTicketEmail();
      if (result === "unconfigured") return new Response(null, { status: 503 });
      if (result === "empty") break;
      counts[result]++;
    }
    return Response.json(counts, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("ticket_email_worker_failed");
    return new Response(null, { status: 503 });
  }
}
