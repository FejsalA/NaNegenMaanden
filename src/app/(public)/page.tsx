import Link from "next/link";
import {
  formatTicketAmount,
  premiere,
  premiereDate,
  premiereTime,
  salesStatus,
} from "@/lib/premiere";
import { ticketingView } from "@/lib/server/stripe-checkout";

export const dynamic = "force-dynamic";

function premiereQuestions(ticketPrice: string) {
  return [
  {
    question: "Wanneer en waar is de première?",
    answer: `Op ${premiereDate} van ${premiereTime}, bij ${premiere.venue} in zaal ${premiere.room} in ${premiere.city}.`,
  },
  {
    question: "Hoeveel kost een ticket?",
    answer: `Een ticket kost ${ticketPrice} per persoon. De actuele verkoopstatus staat bij Tickets.`,
  },
  {
    question: "Heb ik een account nodig om tickets te bestellen?",
    answer: "Je kunt tickets bestellen zonder account.",
  },
  ];
}

export default async function Home() {
  const view = await ticketingView();
  const availability = "availability" in view ? view.availability : null;
  const ticketPrice = formatTicketAmount(availability?.unit_price_cents ?? premiere.ticketPriceCents);
  const status = view.mode === "unavailable" ? "Ticketvoorraad tijdelijk niet beschikbaar" :
    availability?.sold_out ? "Uitverkocht" :
    !availability?.sales_open ? salesStatus :
    availability.available_tickets === 0 ? "Alle resterende tickets zijn tijdelijk gereserveerd" :
    view.mode === "live" ? `Nog ${availability.available_tickets} beschikbaar` :
    `Beschikbaar in testmodus: ${availability.available_tickets}`;

  return (
    <main id="inhoud" tabIndex={-1}>
      <section className="hero" aria-labelledby="documentaire-titel">
        <div className="site-width hero-inner">
          <div className="hero-copy">
            <p className="eyebrow hero-label">Een documentaire over postnatale depressie</p>
            <h1 id="documentaire-titel">{premiere.title}</h1>
            <p className="hero-intro">
              Persoonlijke verhalen over mentale gezondheid na de bevalling, voor
              meer begrip, herkenning en openheid.
            </p>
            <a className="primary-link" href="#tickets">
              Bekijk tickets <span aria-hidden="true">↓</span>
            </a>
          </div>
          <figure className="poster">
            <div className="poster-shape" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <figcaption>NaNegenMaanden · Documentairepremière</figcaption>
          </figure>
        </div>
      </section>

      <section className="event-strip" id="premiere" aria-labelledby="premiere-titel">
        <div className="site-width event-inner">
          <h2 className="eyebrow" id="premiere-titel">Documentairepremière</h2>
          <dl className="event-facts">
            <div>
              <dt>Datum</dt>
              <dd><time dateTime={premiere.startsAt} className="capitalize">{premiereDate}</time></dd>
            </div>
            <div>
              <dt>Tijd</dt>
              <dd>{premiereTime}</dd>
            </div>
            <div>
              <dt>Locatie</dt>
              <dd>{premiere.venue} · {premiere.room}, {premiere.city}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="site-width editorial" id="documentaire">
        <div>
          <p className="eyebrow">Over de documentaire</p>
          <h2>Ruimte voor het <em>gesprek.</em></h2>
        </div>
        <div className="reading-copy">
          <p>{premiere.description}</p>
          <p>
            Zes studenten van de Hogeschool van Amsterdam maakten de film binnen de
            minor Managen van Creativiteit en Innovatie. Ze willen het onderwerp
            bespreekbaar maken en ruimte geven aan de ervaringen van moeders,
            partners en naasten.
          </p>
        </div>
      </section>

      <section className="ticket-section" id="tickets" aria-labelledby="tickets-titel">
        <div className="site-width ticket-inner">
          <div>
            <p className="eyebrow">Première in {premiere.venue}</p>
            <h2 id="tickets-titel">Tickets</h2>
            <p className="ticket-date"><time dateTime={premiere.startsAt} className="capitalize">{premiereDate}</time></p>
            <p className="ticket-details">{premiereTime} · Zaal {premiere.room}</p>
          </div>
          <div className="ticket-info">
            <p className="ticket-price">{ticketPrice}<span> per persoon</span></p>
            <p className="sale-status">{status}</p>
            <p className="ticket-details">Voor de première zijn maximaal {premiere.capacity} tickets.</p>
            <Link className="ticket-demo-link" href="/tickets">
              {view.mode === "demo" ? "Probeer het testformulier" : view.mode === "test" ? "Bekijk testtickets" : "Bekijk tickets"} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="site-width editorial faq" id="vragen">
        <div>
          <h2>Veelgestelde vragen</h2>
        </div>
        <div className="question-list">
          {premiereQuestions(ticketPrice).map(({ question, answer }) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
          <details>
            <summary>Kan ik mijn ticket annuleren?</summary>
            <p>
              Het team biedt geen vrijwillige annulering of terugbetaling. Lees
              meer in de <Link href="/voorwaarden">ticketvoorwaarden</Link>.
            </p>
          </details>
        </div>
      </section>
    </main>
  );
}
