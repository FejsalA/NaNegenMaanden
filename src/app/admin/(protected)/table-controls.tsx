import Link from "next/link";
import { adminListUrl, type AdminDataset, type AdminFilters } from "@/lib/admin";
import { applyAdminFilters } from "../actions";

export function ListControls({
  dataset, filters, options, placeholder,
}: {
  dataset: AdminDataset;
  filters: AdminFilters;
  options: Record<string, string>;
  placeholder: string;
}) {
  return (
    <div className="admin-controls">
      <form action={applyAdminFilters.bind(null, dataset)} className="admin-search">
        <div className="booking-field">
          <label htmlFor="admin-search">Zoeken</label>
          <input id="admin-search" type="search" name="q" defaultValue={filters.search} placeholder={placeholder} maxLength={100} />
        </div>
        <div className="booking-field">
          <label htmlFor="admin-filter">Status</label>
          <select id="admin-filter" name="status" defaultValue={filters.status ?? ""}>
            <option value="">Alle statussen</option>
            {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <button type="submit" className="booking-button">Toepassen</button>
        {(filters.search || filters.status) && <button className="booking-secondary" type="submit" name="intent" value="reset">Wissen</button>}
      </form>
      <a className="booking-secondary" href={adminListUrl(`/admin/export/${dataset}`, filters)}>Download CSV</a>
    </div>
  );
}

export function Pagination({ path, filters, hasMore }: { path: string; filters: AdminFilters; hasMore: boolean }) {
  if (filters.page <= 1 && !hasMore) return null;
  return (
    <nav className="admin-pagination" aria-label="Paginering">
      {filters.page > 1 && <Link href={adminListUrl(path, filters, filters.page - 1)}>Vorige</Link>}
      <span>Pagina {filters.page}</span>
      {hasMore && <Link href={adminListUrl(path, filters, filters.page + 1)}>Volgende</Link>}
    </nav>
  );
}
