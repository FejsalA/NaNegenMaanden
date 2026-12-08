import Link from "next/link";
import { notFound } from "next/navigation";
import { admissionLabels, emailLabels, paymentLabels } from "@/lib/admin";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { formatTicketAmount } from "@/lib/premiere";
import { requireAdmin } from "@/lib/server/admin-auth";
import { adminDate, readAdminOrder } from "@/lib/server/admin-db";
import { ticketNumber } from "@/lib/server/tickets";
import { resendOrderEmail } from "./actions";

const notices: Record<string, string> = {
  queued: "De bevestigingsmail staat klaar voor herverzending.",
  already_queued: "Er loopt al een verzendpoging of de bevestiging is zojuist opnieuw aangevraagd.",
  unavailable: "Herverzending is alleen beschikbaar voor een betaalde bestelling met geldige tickets.",
  error: "De herverzending kon niet worden klaargezet. Probeer het opnieuw.",
};

export default async function AdminOrder({ params, searchParams }: PageProps<"/admin/orders/[orderId]">) {
  await requireAdmin();
  const [{ orderId }, { resend }] = await Promise.all([params, searchParams]);
  if (!checkoutAttemptPattern.test(orderId)) notFound();
  const order = await readAdminOrder(orderId);
  if (!order) notFound();

  return (
    <>
      <Link href="/admin/orders" className="back-link">← Alle bestellingen</Link>
      <div className="admin-heading"><h1>Bestelling #{order.order_number}</h1></div>
      <div className="admin-detail-grid">
        <section>
          <h2>Bestelgegevens</h2>
          <dl className="booking-review">
            <div><dt>Koper</dt><dd>{order.purchaser_name}</dd></div>
            <div><dt>E-mailadres</dt><dd>{order.purchaser_email}</dd></div>
            <div><dt>Betaalstatus</dt><dd>{paymentLabels[order.payment_status]}</dd></div>
            <div><dt>Besteld op</dt><dd>{adminDate(order.created_at)}</dd></div>
            <div><dt>Betaald op</dt><dd>{adminDate(order.paid_at)}</dd></div>
            <div><dt>Aantal</dt><dd>{order.quantity}</dd></div>
            <div><dt>Prijs per ticket</dt><dd>{formatTicketAmount(order.unit_price_cents)}</dd></div>
            <div><dt>Besteltotaal</dt><dd>{formatTicketAmount(order.total_amount_cents)}</dd></div>
          </dl>
        </section>
        <section>
          <h2>Bezoekers en tickets</h2>
          {order.attendees.length ? (
            <ul className="admin-item-list">
              {order.attendees.map((attendee, index) => (
                <li key={index}>
                  <strong>{attendee.name}</strong>
                  <span>{attendee.ticket_number ? `${ticketNumber(attendee.ticket_number)} · ${admissionLabels[attendee.status]}` : "Ticket nog niet uitgegeven"}</span>
                </li>
              ))}
            </ul>
          ) : <p>Er zijn geen bezoekers vastgelegd.</p>}
        </section>
      </div>
      <section>
        <div className="admin-section-heading">
          <h2>Bevestigingsmail</h2>
          {order.can_resend && (
            <form action={resendOrderEmail.bind(null, order.id)}>
              <button type="submit" className="booking-button">Opnieuw versturen</button>
            </form>
          )}
        </div>
        {typeof resend === "string" && Object.hasOwn(notices, resend) && <p className="booking-note" role="status">{notices[resend]}</p>}
        {order.mail.length ? (
          <ul className="admin-item-list">
            {order.mail.map((mail) => (
              <li key={mail.id}>
                <strong>{mail.message_kind === "resend" ? "Herverzending" : "Bevestiging"} · {emailLabels[mail.delivery_status]}</strong>
                <span>{adminDate(mail.updated_at)} · {mail.attempt_count} {mail.attempt_count === 1 ? "poging" : "pogingen"}
                  {mail.requested_by ? ` · ${mail.requested_by}` : ""}</span>
              </li>
            ))}
          </ul>
        ) : <p>Er is nog geen mailtaak voor deze bestelling.</p>}
      </section>
    </>
  );
}
