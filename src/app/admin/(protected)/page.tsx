import Link from "next/link";
import { formatTicketAmount } from "@/lib/premiere";
import { requireAdmin } from "@/lib/server/admin-auth";
import { readAdminDashboard } from "@/lib/server/admin-db";
import OrdersTable from "./orders/orders-table";

export default async function AdminDashboard() {
  await requireAdmin();
  const { dashboard, recent } = await readAdminDashboard();

  return (
    <>
      <div className="admin-heading">
        <h1>Overzicht</h1>
      </div>
      {dashboard ? (
        <>
          <dl className="admin-metrics">
            <div><dt>Betaalde omzet</dt><dd>{formatTicketAmount(dashboard.revenue_cents)}</dd></div>
            <div><dt>Tickets verkocht</dt><dd>{dashboard.sold}</dd></div>
            <div><dt>Plaatsen beschikbaar</dt><dd>{dashboard.available}</dd></div>
            <div><dt>Gereserveerd</dt><dd>{dashboard.reserved}</dd></div>
            <div><dt>Bestellingen</dt><dd>{dashboard.order_count}</dd></div>
            <div><dt>Terugbetaalde tickets</dt><dd>{dashboard.refunded}</dd></div>
          </dl>
          <div className="admin-progress-grid">
            <section aria-labelledby="admin-sales-progress">
              <h2 id="admin-sales-progress">Verkoop</h2>
              <p>{dashboard.sold} van {dashboard.capacity} tickets verkocht</p>
              <progress max={dashboard.capacity} value={dashboard.sold} aria-labelledby="admin-sales-progress" />
            </section>
            <section aria-labelledby="admin-checkin-progress">
              <h2 id="admin-checkin-progress">Check-in</h2>
              <p>{dashboard.checked_in} ingescand · {dashboard.awaiting_check_in} nog verwacht</p>
              <progress max={Math.max(1, dashboard.checked_in + dashboard.awaiting_check_in)} value={dashboard.checked_in}
                aria-labelledby="admin-checkin-progress" />
            </section>
          </div>
        </>
      ) : <p className="admin-empty">Er is nog geen evenement ingesteld.</p>}
      <section>
        <div className="admin-section-heading">
          <h2>Recente aankopen</h2>
          <Link className="booking-secondary" href="/admin/orders?status=paid">Bekijk betaalde bestellingen</Link>
        </div>
        <OrdersTable orders={recent} />
      </section>
    </>
  );
}
