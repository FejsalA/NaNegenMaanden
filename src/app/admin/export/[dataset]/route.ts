import { adminCsv, adminFilters, admissionLabels, emailLabels, paymentLabels } from "@/lib/admin";
import { readAdminSearch, readAdminSession } from "@/lib/server/admin-auth";
import { adminDate, readAdminExport } from "@/lib/server/admin-db";
import { ticketNumber } from "@/lib/server/tickets";

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export async function GET(request: Request, { params }: RouteContext<"/admin/export/[dataset]">) {
  if (!await readAdminSession()) return new Response(null, { status: 401, headers: privateHeaders });
  const { dataset } = await params;
  if (dataset !== "orders" && dataset !== "tickets") return new Response(null, { status: 404, headers: privateHeaders });

  const query = new URL(request.url).searchParams;
  const filters = adminFilters(dataset, await readAdminSearch(dataset), query.get("status"), null);
  try {
    const records = dataset === "orders" ? [
      ["Bestelnummer", "Koper", "E-mailadres", "Aantal", "Betaald bedrag (EUR)", "Betaalstatus", "Datum", "E-mailstatus"],
      ...(await readAdminExport("orders", filters)).map((row) => [
        row.order_number, row.purchaser_name, row.purchaser_email, row.quantity,
        row.paid_at ? (row.total_amount_cents / 100).toFixed(2).replace(".", ",") : null,
        paymentLabels[row.payment_status], adminDate(row.paid_at ?? row.created_at),
        row.email_status ? emailLabels[row.email_status] : null,
      ]),
    ] : [
      ["Bezoeker", "Ticketnummer", "Koper", "Bestelnummer", "Betaalstatus", "Check-instatus", "Ingescand op", "Medewerker"],
      ...(await readAdminExport("tickets", filters)).map((row) => [
        row.attendee_name, ticketNumber(row.ticket_number), row.purchaser_name,
        row.order_number, paymentLabels[row.payment_status], admissionLabels[row.admission_status],
        row.checked_in_at ? adminDate(row.checked_in_at) : null, row.checked_in_by,
      ]),
    ];
    const filename = dataset === "orders" ? "bestellingen" : "bezoekers";
    return new Response(adminCsv(records), {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="NaNegenMaanden-${filename}.csv"`,
      },
    });
  } catch {
    console.error("admin_export_failed");
    return new Response(null, { status: 503, headers: privateHeaders });
  }
}
