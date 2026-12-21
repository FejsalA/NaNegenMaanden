import Link from "next/link";
import { adminFilters, admissionLabels, paymentLabels } from "@/lib/admin";
import { scannerTitle, validationUnavailable } from "@/lib/check-in";
import { readAdminSearch, requireAdmin } from "@/lib/server/admin-auth";
import { adminDate, adminPageSize, readAdminList } from "@/lib/server/admin-db";
import { ticketNumber } from "@/lib/premiere";
import { ListControls, Pagination } from "../table-controls";
import { correctCheckIn, manualCheckIn } from "./actions";

const feedback: Record<string, string> = {
  ...scannerTitle,
  corrected: "De check-in is gecorrigeerd. De bezoeker kan opnieuw worden ingecheckt.",
  stale: "De check-in is intussen gewijzigd. Vernieuw de lijst en controleer de status.",
  confirmation_required: "Vul een reden in en bevestig de correctie.",
  unavailable: validationUnavailable,
  forbidden: "Je hebt geen toegang meer tot deze check-inhandeling.",
  rate_limited: "Te veel check-inverzoeken. Wacht even en probeer het opnieuw.",
};

export default async function AdminTickets({ searchParams }: PageProps<"/admin/tickets">) {
  await requireAdmin();
  const query = await searchParams;
  const filters = adminFilters("tickets", await readAdminSearch("tickets"), query.status, query.page);
  const tickets = await readAdminList("tickets", filters);

  return (
    <>
      <div className="admin-heading"><h1>Bezoekers</h1></div>
      <ListControls dataset="tickets" filters={filters} options={admissionLabels} placeholder="Bezoeker, koper of ticketnummer" />
      {typeof query.check_in === "string" && Object.hasOwn(feedback, query.check_in) && (
        <p className="booking-note" role="status">{feedback[query.check_in]}</p>
      )}
      {tickets.length ? (
        <div className="admin-table-scroll" role="region" aria-label="Bezoekers" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>{["Bezoeker", "Ticket", "Koper", "Bestelling", "Betaalstatus", "Check-instatus", "Ingescand op", "Medewerker", "Actie"]
                .map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr>
            </thead>
            <tbody>
              {tickets.slice(0, adminPageSize).map((ticket) => (
                <tr key={ticket.id}>
                  <th scope="row">{ticket.attendee_name}</th>
                  <td>{ticketNumber(ticket.ticket_number)}</td>
                  <td>{ticket.purchaser_name}</td>
                  <td><Link href={`/admin/orders/${ticket.order_id}`}>#{ticket.order_number}</Link></td>
                  <td>{paymentLabels[ticket.payment_status]}</td>
                  <td>{admissionLabels[ticket.admission_status]}</td>
                  <td>{adminDate(ticket.checked_in_at)}</td>
                  <td>{ticket.checked_in_by ?? "–"}</td>
                  <td>
                    {ticket.admission_status === "valid" ? (
                      <form action={manualCheckIn.bind(null, ticket.id, filters.status)}>
                        <button className="booking-button" type="submit">Check in</button>
                          <Link className="back-link" href={`/admin/orders/${ticket.order_id}`}>Ticket beheren</Link>
                      </form>
                    ) : ticket.admission_status === "checked_in" && ticket.checked_in_at ? (
                      <details className="check-in-correction">
                        <summary>Corrigeren</summary>
                        <form action={correctCheckIn.bind(null, ticket.id, ticket.checked_in_at, filters.status)}>
                          <label>Reden<textarea name="reason" required maxLength={500} rows={2} /></label>
                          <label className="check-in-confirm"><input type="checkbox" name="confirmed" value="yes" required /> Check-in ongedaan maken</label>
                          <button className="booking-button" type="submit">Bevestig correctie</button>
                        </form>
                      </details>
                    ) : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="admin-empty">Geen tickets gevonden.</p>}
      <Pagination path="/admin/tickets" filters={filters} hasMore={tickets.length > adminPageSize} />
    </>
  );
}
