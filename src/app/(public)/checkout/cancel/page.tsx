import type { Metadata } from "next";

export const metadata: Metadata = { title: "Testbestelling afgebroken" };

export default function CheckoutCancelPage() {
  return (
    <>
      <h1>Testbestelling afgebroken</h1>
      <p className="booking-note">
        De test is gestopt. Er is niets besteld, gereserveerd of betaald.
        Je kunt het formulier opnieuw proberen.
      </p>
    </>
  );
}
