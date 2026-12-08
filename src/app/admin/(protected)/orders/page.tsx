import { adminFilters, paymentLabels } from "@/lib/admin";
import { readAdminSearch, requireAdmin } from "@/lib/server/admin-auth";
import { adminPageSize, readAdminList } from "@/lib/server/admin-db";
import { ListControls, Pagination } from "../table-controls";
import OrdersTable from "./orders-table";

export default async function AdminOrders({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const query = await searchParams;
  const filters = adminFilters("orders", await readAdminSearch("orders"), query.status, query.page);
  const orders = await readAdminList("orders", filters);

  return (
    <>
      <div className="admin-heading"><h1>Bestellingen</h1></div>
      <ListControls dataset="orders" filters={filters} options={paymentLabels} placeholder="Bestelnummer, naam of e-mail" />
      <OrdersTable orders={orders.slice(0, adminPageSize)} />
      <Pagination path="/admin/orders" filters={filters} hasMore={orders.length > adminPageSize} />
    </>
  );
}
