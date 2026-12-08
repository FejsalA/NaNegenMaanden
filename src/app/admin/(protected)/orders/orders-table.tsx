import Link from "next/link";
import { emailLabels, paymentLabels } from "@/lib/admin";
import { formatTicketAmount } from "@/lib/premiere";
import { adminDate, type AdminOrder } from "@/lib/server/admin-db";

export default function OrdersTable({ orders }: { orders: AdminOrder[] }) {
  if (!orders.length) return <p className="admin-empty">Geen bestellingen gevonden.</p>;

  return (
    <div className="admin-table-scroll" tabIndex={0} role="region" aria-label="Bestellingen">
      <table className="admin-table">
        <thead>
          <tr>{["Bestelling", "Koper", "Tickets", "Betaald bedrag", "Betaalstatus", "Datum", "E-mailstatus"]
            .map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr>
        </thead>
        <tbody>
          {orders.map((order) => (
            <tr key={order.id}>
              <th scope="row"><Link href={`/admin/orders/${order.id}`}>#{order.order_number}</Link></th>
              <td>{order.purchaser_name}<small>{order.purchaser_email}</small></td>
              <td>{order.quantity}</td>
              <td>{order.paid_at ? formatTicketAmount(order.total_amount_cents) : "–"}</td>
              <td>{paymentLabels[order.payment_status]}</td>
              <td>{adminDate(order.paid_at ?? order.created_at)}</td>
              <td>{order.email_status ? emailLabels[order.email_status] : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
