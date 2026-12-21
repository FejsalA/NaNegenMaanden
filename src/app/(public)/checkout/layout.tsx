import type { Metadata } from "next";
import { production } from "@/lib/server/sales";
import Link from "next/link";

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  referrer: "no-referrer",
};

export default function CheckoutLayout({ children }: LayoutProps<"/checkout">) {
  return (
    <main className="site-width legal-page" id="inhoud" tabIndex={-1}>
      {!production && <p className="eyebrow">Testomgeving</p>}
      {children}
      <div className="booking-actions">
        <Link className="booking-button" href="/tickets">Terug naar tickets</Link>
        <Link className="booking-secondary" href="/">Naar de homepage</Link>
      </div>
    </main>
  );
}
