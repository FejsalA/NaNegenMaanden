import type { Metadata } from "next";
import Link from "next/link";
import { contact, organizer, policiesReady, retention } from "@/lib/server/sales";

export const metadata: Metadata = {
  title: "Privacyverklaring",
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="site-width legal-page" id="inhoud" tabIndex={-1}>
      <Link className="back-link" href="/">← Naar de homepage</Link>
      <h1>Privacyverklaring</h1>
      {!policiesReady && <p className="legal-note">Concept. De definitieve verklaring wordt vóór de start van de ticketverkoop gepubliceerd.</p>}
      <section>
        <h2>Gegevens voor je bestelling</h2>
        <p>
          Bij een bestelling vragen we de naam en het e-mailadres van de
          koper en de namen van de bezoekers. Die gegevens zijn nodig om
          bestellingen te verwerken, tickets te versturen en de toegang te
          controleren. We vragen niet naar je gezondheid.
        </p>
      </section>
      <section>
        <h2>Betaling en e-mail</h2>
        <p>
          Stripe verwerkt de betaling. De website slaat geen betaalkaartgegevens
          op. We gebruiken Resend om de bevestiging met je ticketgegevens te
          versturen. Vercel host de website en Supabase bewaart de bestelling en de toegangsregistratie.
        </p>
      </section>
      <section>
        <h2>Bewaartermijnen en contact</h2>
        {policiesReady ? <>
          <p>{retention}</p>
          <p>{organizer} is verantwoordelijk voor je gegevens. Voor inzage, correctie, verwijdering
            of andere vragen kun je mailen naar <a href={`mailto:${contact}`}>{contact}</a>.</p>
        </> : <p>De bewaartermijnen en contactgegevens volgen vóór de verkoop.</p>}
      </section>
    </main>
  );
}
