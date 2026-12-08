import Link from "next/link";
import { adminFilters, admissionLabels, paymentLabels } from "@/lib/admin";
import { readAdminSearch, requireAdmin } from "@/lib/server/admin-auth";
import { adminDate, adminPageSize, readAdminList } from "@/lib/server/admin-db";
import { ticketNumber } from "@/lib/server/tickets";
import { ListControls, Pagination } from "../table-controls";

export default async function AdminTickets({ searchParams }: PageProps<"/admin/tickets">) {
  await requireAdmin();
  const query = await searchParams;
  const filters = adminFilters("tickets", await readAdminSearch("tickets"), query.status, query.page);
  const tickets = await readAdminList("tickets", filters);

  return (
    <>
      <div className="admin-heading"><h1>Bezoekers</h1></div>
      <ListControls dataset="tickets" filters={filters} options={admissionLabels} placeholder="Bezoeker, koper of ticketnummer" />
      {tickets.length ? (
        <div className="admin-table-scroll" role="region" aria-label="Bezoekers" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>{["Bezoeker", "Ticket", "Koper", "Bestelling", "Betaalstatus", "Check-instatus", "Ingescand op", "Medewerker"]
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
