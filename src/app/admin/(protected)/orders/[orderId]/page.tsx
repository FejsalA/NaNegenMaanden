import Link from "next/link";
import { notFound } from "next/navigation";
import { admissionLabels, emailLabels, paymentLabels } from "@/lib/admin";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { formatTicketAmount, ticketNumber } from "@/lib/premiere";
import { requireAdmin } from "@/lib/server/admin-auth";
import { adminDate, readAdminOrder } from "@/lib/server/admin-db";
import { cancelTicket, resendOrderEmail } from "./actions";

const cancellation: Record<string, string> = {
  cancelled: "Ticket geannuleerd. De QR-code is geblokkeerd en de plaats is vrijgegeven. De betaling is ongewijzigd.",
  busy: "Er staat nog een ticketmail klaar. Wacht tot de verzending is afgerond.",
  unavailable: "Dit ticket is niet meer beschikbaar voor annulering. Controleer de actuele status.",
  invalid: "Geef een reden en bevestig de annulering.",
  error: "Controleer de ticketstatus. De annulering kon niet worden bevestigd.",
};

const notices: Record<string, string> = {
  queued: "De bevestigingsmail staat klaar voor herverzending.",
  already_queued: "Er loopt al een verzendpoging of de bevestiging is zojuist opnieuw aangevraagd.",
  unavailable: "Herverzending is alleen beschikbaar voor een betaalde bestelling met geldige tickets.",
  error: "De herverzending kon niet worden klaargezet. Probeer het opnieuw.",
};

export default async function AdminOrder({ params, searchParams }: PageProps<"/admin/orders/[orderId]">) {
  await requireAdmin();
  const [{ orderId }, { resend, cancel }] = await Promise.all([params, searchParams]);
  if (!checkoutAttemptPattern.test(orderId)) notFound();
  const order = await readAdminOrder(orderId);
  if (!order) notFound();

  return (
    <>
      <Link href="/admin/orders" className="back-link">← Alle bestellingen</Link>
      <div className="admin-heading"><h1>Bestelling #{order.order_number}</h1></div>
      {typeof cancel === "string" && Object.hasOwn(cancellation, cancel) &&
        <p role="status" className="admin-empty">{cancellation[cancel]}</p>}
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
                  {order.payment_status === "paid" && attendee.status === "valid" && attendee.ticket_number &&
                    <details className="check-in-correction">
                      <summary>Ticket annuleren</summary>
                      <form action={cancelTicket.bind(null, order.id, attendee.ticket_number)}>
                        <p>Je blokkeert deze QR-code definitief en geeft één plaats vrij. Er volgt geen automatische terugbetaling of e-mail aan de koper.</p>
                        <label>Reden voor intern gebruik
                          <textarea name="reason" required minLength={3} maxLength={300} rows={2} />
                        </label>
                        <label><input type="checkbox" required name="confirm" value={attendee.ticket_number} /> Ik wil {ticketNumber(attendee.ticket_number)} annuleren.</label>
                        <button className="booking-button" type="submit">Definitief annuleren</button>
                      </form>
                    </details>}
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
