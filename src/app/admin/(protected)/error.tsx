"use client";

export default function AdministrationError({ reset }: { reset: () => void }) {
  return (
    <section>
      <h1>Beheer tijdelijk niet beschikbaar</h1>
      <p className="booking-note" role="alert">De gegevens konden niet worden opgehaald.</p>
      <button className="booking-button" type="button" onClick={reset}>Opnieuw proberen</button>
    </section>
  );
}
