import type { Metadata } from "next";
import { premiere, premiereDate, premiereTime, salesStatus, ticketPrice } from "@/lib/premiere";
import TicketForm from "./ticket-form";

export const metadata: Metadata = {
  title: "Tickets · Testomgeving",
  robots: { index: false, follow: true },
};

export default function TicketsPage() {
  const demoInventory = premiere.capacity;

  return (
    <main className="site-width booking-page" id="inhoud" tabIndex={-1}>
      <header className="booking-heading">
        <p className="eyebrow">Testomgeving</p>
        <h1>Tickets voor de première</h1>
        <p>
          <time className="capitalize" dateTime={premiere.startsAt}>{premiereDate}</time>
          {" · "}{premiereTime}{" · "}{premiere.venue}, {premiere.room}
        </p>
      </header>
      <p className="booking-note">
        <strong>{salesStatus}.</strong> Gebruik verzonnen namen en een testadres.
        Dit formulier bewaart of verstuurt je invoer niet. Er wordt niets gereserveerd of betaald.
      </p>
      <p className="booking-stock">
        {ticketPrice} per persoon · {demoInventory} tickets beschikbaar in de testvoorraad
      </p>
      <TicketForm testInventory={demoInventory} unitPriceCents={premiere.ticketPriceCents} />
    </main>
  );
}
