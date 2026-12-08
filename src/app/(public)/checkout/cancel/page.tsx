import type { Metadata } from "next";

export const metadata: Metadata = { title: "Testbestelling afgebroken" };

export default async function CheckoutCancelPage({ searchParams }: PageProps<"/checkout/cancel">) {
  const { stripe } = await searchParams;
  return (
    <>
      <h1>Testbestelling afgebroken</h1>
      <p className="booking-note">
        {stripe === "1"
          ? "Je bent teruggekeerd uit Stripe. Als je betaling nog niet is afgerond, blijft de reservering tijdelijk staan. Je kunt deze betaalpagina opnieuw openen zolang de Stripe-sessie geldig is."
          : "De test is gestopt. Er is niets besteld, gereserveerd of betaald. Je kunt het formulier opnieuw proberen."}
      </p>
    </>
  );
}
