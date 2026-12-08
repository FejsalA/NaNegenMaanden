export const paymentLabels = {
  pending: "In afwachting",
  processing: "In verwerking",
  paid: "Betaald",
  failed: "Mislukt",
  expired: "Verlopen",
  cancelled: "Geannuleerd",
  refunded: "Terugbetaald",
};

export const admissionLabels = {
  valid: "Niet ingescand",
  checked_in: "Ingescand",
  invalid: "Ongeldig",
  cancelled: "Geannuleerd",
};

export const emailLabels = {
  queued: "In wachtrij",
  sending: "Wordt verstuurd",
  sent: "Verstuurd",
  delivered: "Bezorgd",
  failed: "Mislukt",
};

export type AdminDataset = "orders" | "tickets";
type Value = string | string[] | null | undefined;

export function adminFilters(dataset: AdminDataset, search: Value, status: Value, page: Value) {
  const statuses = dataset === "orders" ? paymentLabels : admissionLabels;
  const pageNumber = typeof page === "string" && /^\d{1,5}$/.test(page) ? Number(page) : 1;
  return {
    search: typeof search === "string" ? search.trim().slice(0, 100) : "",
    status: typeof status === "string" && Object.hasOwn(statuses, status) ? status : null,
    page: Math.max(1, pageNumber),
  };
}

export type AdminFilters = ReturnType<typeof adminFilters>;

export function adminListUrl(path: string, filters: AdminFilters, page = 1) {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (page > 1) query.set("page", String(page));
  return query.size ? `${path}?${query}` : path;
}

export function adminCsv(rows: (string | number | null)[][]) {
  return "\ufeff" + rows.map((row) => row.map((value) => {
    let text = String(value ?? "");
    if (typeof value === "string" && /^(?:[\t\r\n]|[\s\uFEFF]*[=+\-@＝＋－＠])/u.test(text)) text = "'" + text;
    return `"${text.replaceAll('"', '""')}"`;
  }).join(";")).join("\r\n") + "\r\n";
}
