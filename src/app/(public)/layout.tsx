import Link from "next/link";
import { premiere } from "@/lib/premiere";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a className="skip-link" href="#inhoud">
        Naar de inhoud
      </a>
      <header className="site-header">
        <div className="site-width header-inner">
          <Link className="site-name" href="/">
            {premiere.title}
          </Link>
          <nav className="header-nav" aria-label="Hoofdnavigatie">
            <Link href="/#documentaire">Documentaire</Link>
            <Link href="/#premiere">Première</Link>
            <Link href="/#vragen">Vragen</Link>
          </nav>
          <Link className="header-tickets" href="/#tickets">
            Tickets <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </header>
      {children}
      <footer className="site-footer">
        <div className="site-width footer-inner">
          <Link className="site-name" href="/">
            {premiere.title}
          </Link>
          <nav className="footer-nav" aria-label="Voettekst">
            <Link href="/privacy">Privacy</Link>
            <Link href="/voorwaarden">Ticketvoorwaarden</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
