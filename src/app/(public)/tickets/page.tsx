import type { Metadata } from "next";
import { arrivalMessage, formatTicketAmount, premiere, premiereDate, premiereTime, salesStatus } from "@/lib/premiere";
import { ticketingView } from "@/lib/server/stripe-checkout";
import TicketForm from "./ticket-form";

export const metadata: Metadata = {
  title: "Tickets",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const view = await ticketingView();
  const availability = "availability" in view ? view.availability : null;
  const demo = view.mode === "demo";
  const inventory = demo ? premiere.capacity : availability?.available_tickets ?? 0;
  const price = availability?.unit_price_cents ?? premiere.ticketPriceCents;
  const canBook = demo || Boolean(availability?.sales_open && inventory > 0);

  return (
    <main className="site-width booking-page" id="inhoud" tabIndex={-1}>
      <header className="booking-heading">
        {(demo || view.mode === "test") && <p className="eyebrow">Testomgeving</p>}
        <h1>Tickets voor de première</h1>
        <p>
          <time className="capitalize" dateTime={premiere.startsAt}>{premiereDate}</time>
          {" · "}{premiereTime}{" · "}{premiere.venue}, {premiere.room}
        </p>
        <p>{arrivalMessage}</p>
      </header>
      {(demo || view.mode === "test") && <p className="booking-note">
        {demo ? (
          <><strong>{salesStatus}.</strong> Gebruik verzonnen namen en een testadres. Je invoer blijft in het demoformulier.</>
        ) : (
          <><strong>Stripe-testmodus.</strong> Gebruik verzonnen namen en een testadres. Je betaalt met testgegevens.</>
        )}
      </p>}
      <p className="booking-stock">
        {formatTicketAmount(price)} per persoon
        {canBook && <> · {inventory} {inventory === 1 ? "ticket" : "tickets"} beschikbaar{view.mode !== "live" && " in de testvoorraad"}</>}
      </p>
      {canBook ? <TicketForm inventory={inventory} live={view.mode === "live"} unitPriceCents={price} demo={demo} /> : (
        <p className="booking-note">
          {view.mode === "unavailable" ? "De ticketvoorraad is tijdelijk niet beschikbaar." :
            availability?.sold_out ? "Uitverkocht" :
            availability?.sales_open ? "Alle resterende tickets zijn tijdelijk gereserveerd. Probeer het later opnieuw." : salesStatus}
        </p>
      )}
    </main>
  );
}
