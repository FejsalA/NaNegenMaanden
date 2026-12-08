import { cookies } from "next/headers";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { statusCookieName, stripeCheckoutConfig, validStatusCookie } from "@/lib/server/stripe-checkout";
import { createTicketPdf } from "@/lib/server/ticket-pdf";
import { readTicketBundle } from "@/lib/server/tickets";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export async function GET(_request: Request, { params }: RouteContext<"/checkout/success/tickets/[orderId]">) {
  const { orderId } = await params;
  const config = stripeCheckoutConfig();
  if (!checkoutAttemptPattern.test(orderId) || !config ||
    !validStatusCookie(config, orderId, (await cookies()).get(statusCookieName(orderId))?.value)) {
    return new Response("Tickets niet gevonden.", { status: 404, headers: privateHeaders });
  }

  try {
    const bundle = await readTicketBundle(orderId);
    if (!bundle?.tickets.length) return new Response("Tickets niet gevonden.", { status: 404, headers: privateHeaders });
    const pdf = await createTicketPdf(bundle);
    return new Response(Uint8Array.from(pdf), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="NaNegenMaanden-${bundle.order_number}.pdf"`,
      },
    });
  } catch {
    console.error("ticket_pdf_unavailable");
    return new Response("De tickets zijn tijdelijk niet beschikbaar.", { status: 503, headers: privateHeaders });
  }
}
