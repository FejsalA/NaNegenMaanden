import Link from "next/link";
import type { ReactNode } from "react";
import { staffHome, type StaffSession } from "@/lib/server/admin-auth";
import { signOutAdmin } from "./actions";

export default function StaffShell({ member, children }: { member: StaffSession; children: ReactNode }) {
  return (
    <div className="admin-shell">
      <a className="skip-link" href="#beheer-inhoud">Naar de inhoud</a>
      <header className="admin-header">
        <div className="admin-width admin-header-inner">
          <Link className="site-name" href={staffHome(member.role)}>NaNegenMaanden</Link>
          <nav aria-label="Beheer">
            {member.role === "admin" && (
              <>
                <Link href="/admin">Overzicht</Link>
                <Link href="/admin/orders">Bestellingen</Link>
                <Link href="/admin/tickets">Bezoekers</Link>
              </>
            )}
            <Link href="/admin/scanner">Scanner</Link>
          </nav>
          <form action={signOutAdmin}>
            <span>{member.full_name}</span>
            <button type="submit">Afmelden</button>
          </form>
        </div>
      </header>
      <main className="admin-width admin-main" id="beheer-inhoud" tabIndex={-1}>{children}</main>
    </div>
  );
}
