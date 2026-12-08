import Link from "next/link";
import { requireAdmin } from "@/lib/server/admin-auth";
import { signOutAdmin } from "../actions";

export default async function ProtectedAdminLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  return (
    <div className="admin-shell">
      <a className="skip-link" href="#beheer-inhoud">Naar de inhoud</a>
      <header className="admin-header">
        <div className="admin-width admin-header-inner">
          <Link className="site-name" href="/admin">NaNegenMaanden</Link>
          <nav aria-label="Beheer">
            <Link href="/admin">Overzicht</Link>
            <Link href="/admin/orders">Bestellingen</Link>
            <Link href="/admin/tickets">Bezoekers</Link>
          </nav>
          <form action={signOutAdmin}>
            <span>{admin.full_name}</span>
            <button type="submit">Afmelden</button>
          </form>
        </div>
      </header>
      <main className="admin-width admin-main" id="beheer-inhoud" tabIndex={-1}>{children}</main>
    </div>
  );
}
