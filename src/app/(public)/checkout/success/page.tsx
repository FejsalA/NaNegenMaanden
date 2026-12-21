import type { Metadata } from "next";
import { production } from "@/lib/server/sales";
import Image from "next/image";
import { cookies } from "next/headers";
import QRCode from "qrcode";
import { arrivalMessage, premiere, premiereDate, premiereTime, ticketNumber } from "@/lib/premiere";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { readOrder, type CheckoutOrder } from "@/lib/server/checkout-db";
import { statusCookieName, stripeCheckoutConfig, validStatusCookie } from "@/lib/server/stripe-checkout";
import { bundleTickets, readTicketBundle, ticketEventDetails } from "@/lib/server/tickets";
import StatusRefresh from "./status-refresh";

export const metadata: Metadata = { title: "Betaalstatus" };

export default async function CheckoutSuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  const { order: orderId } = await searchParams;
  const demo = !production && orderId === undefined && process.env.STRIPE_TEST_CHECKOUT_ENABLED !== "true";
  let order: CheckoutOrder | undefined;
  let checkFailed = false;
  let cancelled = false;
  let emailStatus: string | null = null;
  let issued: { name: string; number: string; image: string }[] = [];
  let eventDetails = { date: premiereDate, time: premiereTime, place: `${premiere.venue}, ${premiere.room}, ${premiere.city}` };
  if (typeof orderId === "string" && checkoutAttemptPattern.test(orderId)) {
    const config = stripeCheckoutConfig();
    if (config && validStatusCookie(config, orderId, (await cookies()).get(statusCookieName(orderId))?.value)) {
      try {
        order = await readOrder(orderId);
        if (order?.payment_status === "paid") {
          const bundle = await readTicketBundle(orderId);
          if (bundle) {
            cancelled = bundle.tickets.length === 0;
            emailStatus = bundle.email_status;
            eventDetails = ticketEventDetails(bundle.event);
            issued = await Promise.all(bundleTickets(bundle).map(async (ticket) => ({
              name: ticket.name,
              number: ticketNumber(ticket.ticket_number),
              image: await QRCode.toDataURL(ticket.token, { errorCorrectionLevel: "M", margin: 4, width: 176 }),
            })));
          }
        }
      } catch {
        checkFailed = true;
      }
    }
  }

  const waiting = order?.payment_status === "pending" || order?.payment_status === "processing";
  const paid = order?.payment_status === "paid";
  const title = demo || waiting ? "Betaling in verwerking" :
    paid ? (production ? "Betaling bevestigd" : "Testbetaling bevestigd") :
    order?.payment_status === "refunded" ? "Betaling terugbetaald" :
    order ? "Betaling niet afgerond" : "Betaalstatus niet beschikbaar";

  return (
    <>
      <h1>{title}</h1>
      <p className="booking-note" aria-live="polite">
        {demo ? "Voorbeeld van de wachtstatus. In deze test is geen betaling gestart." :
          order?.payment_status === "paid" ? `Stripe heeft de betaling voor bestelling ${order.order_number} bevestigd.` :
          waiting ? "We wachten op bevestiging door Stripe." :
          order ? "Deze bestelling is niet langer betaalbaar." :
          checkFailed ? "We kunnen de status tijdelijk niet ophalen." :
          "Open de statuspagina in dezelfde browser waarin je de betaling bent gestart."}
      </p>
      {cancelled && <p>Alle tickets van deze bestelling zijn geannuleerd. Eerder verstuurde QR-codes zijn ongeldig.</p>}
      {(waiting || checkFailed || (paid && !cancelled && issued.length === 0)) && <StatusRefresh />}
      {paid && issued.length > 0 && (
        <section>
          <h2>Jouw tickets</h2>
          <p>{arrivalMessage}</p>
          <p>Download de tickets of print ze vanuit de PDF.</p>
          <p>
            {emailStatus === "failed" ? "De bevestigingsmail kon niet worden verzonden." :
              emailStatus === "sent" || emailStatus === "delivered" ? "Dezelfde tickets zijn per e-mail verstuurd." :
              "De bevestigingsmail met dezelfde tickets staat klaar voor verzending."}
          </p>
          <a className="back-link" href={`/checkout/success/tickets/${orderId}`}>Download tickets (PDF)</a>
          <ul className="issued-tickets">
            {issued.map((ticket) => (
              <li key={ticket.number}>
                <strong>{ticket.name}</strong>
                <p>{ticket.number}</p>
                <Image src={ticket.image} width={176} height={176} alt={`Toegangscode voor ticket ${ticket.number}`} unoptimized />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2>Première</h2>
        <p>
          <span className="capitalize">{eventDetails.date}</span>{" · "}{eventDetails.time}{" · "}{eventDetails.place}
        </p>
      </section>
    </>
  );
}
