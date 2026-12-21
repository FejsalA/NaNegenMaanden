import type { Metadata } from "next";
import Link from "next/link";
import { contact, organizer, policiesReady } from "@/lib/server/sales";
import { premiere, premiereDate, premiereTime, ticketPrice } from "@/lib/premiere";

export const metadata: Metadata = {
  title: "Ticketvoorwaarden",
  robots: { index: false, follow: true },
};

export default function TermsPage() {
  return (
    <main className="site-width legal-page" id="inhoud" tabIndex={-1}>
      <Link className="back-link" href="/">← Naar de homepage</Link>
      <h1>Ticketvoorwaarden</h1>
      {!policiesReady && <p className="legal-note">Concept. De definitieve voorwaarden worden vóór de start van de ticketverkoop gepubliceerd.</p>}
      <section>
        <h2>Première en prijs</h2>
        <p>
          Je ticket is bedoeld voor de première van {premiere.title} op {premiereDate} van{" "}
          {premiereTime}, bij {premiere.venue} in zaal {premiere.room} in {premiere.city}.
          De prijs is {ticketPrice} per persoon.
        </p>
      </section>
      <section>
        <h2>Toegang</h2>
        <p>
          Een bestelling wordt bevestigd zodra de betaling is verwerkt. Elk
          ticket staat op naam van een bezoeker en heeft een eigen QR-code die
          je bij de ingang laat zien.
        </p>
      </section>
      <section>
        <h2>Annulering en wijzigingen</h2>
        <p>
          Het team biedt geen vrijwillige annulering of terugbetaling op verzoek
          van de koper. Je wettelijke rechten blijven gelden, ook bij annulering
          of een wezenlijke wijziging van de première.
        </p>
        {policiesReady && <p>Organisator: {organizer}. Voor vragen kun je mailen naar <a href={`mailto:${contact}`}>{contact}</a>.</p>}
      </section>
    </main>
  );
}
