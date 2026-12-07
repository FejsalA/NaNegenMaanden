import type { Metadata } from "next";
import { premiere, premiereDate, premiereTime } from "@/lib/premiere";

export const metadata: Metadata = { title: "Testbetaalstatus" };

export default function CheckoutSuccessPage() {
  return (
    <>
      <h1>Betaling in verwerking</h1>
      <p className="booking-note">
        Voorbeeld van de wachtstatus. In deze test is geen betaling gestart en
        krijg je geen tickets of bevestigingsmail.
      </p>
      <section>
        <h2>Première</h2>
        <p>
          <time className="capitalize" dateTime={premiere.startsAt}>{premiereDate}</time>
          {" · "}{premiereTime}{" · "}{premiere.venue}, {premiere.room}, {premiere.city}
        </p>
      </section>
    </>
  );
}
