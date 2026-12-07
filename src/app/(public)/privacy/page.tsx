import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacyverklaring",
  robots: { index: false, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="site-width legal-page" id="inhoud" tabIndex={-1}>
      <Link className="back-link" href="/">← Naar de homepage</Link>
      <h1>Privacyverklaring</h1>
      <p className="legal-note">Concept. De definitieve verklaring wordt vóór de start van de ticketverkoop gepubliceerd.</p>
      <section>
        <h2>Gegevens voor je bestelling</h2>
        <p>
          Zodra de verkoop opent, vragen we de naam en het e-mailadres van de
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
          versturen.
        </p>
      </section>
      <section>
        <h2>Bewaartermijnen en contact</h2>
        <p>
          De definitieve verklaring vermeldt wie verantwoordelijk is voor de
          gegevens, hoelang gegevens worden bewaard en waar je terechtkunt met
          vragen of verzoeken over je gegevens.
        </p>
      </section>
    </main>
  );
}
