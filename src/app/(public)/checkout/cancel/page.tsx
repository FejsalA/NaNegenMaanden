import type { Metadata } from "next";

export const metadata: Metadata = { title: "Bestelling afgebroken" };

export default async function CheckoutCancelPage({ searchParams }: PageProps<"/checkout/cancel">) {
  const { stripe } = await searchParams;
  return (
    <>
      <h1>Bestelling afgebroken</h1>
      <p className="booking-note">
        {stripe === "1"
          ? "Je bent teruggekeerd uit Stripe. Als je betaling nog niet is afgerond, blijft de reservering tijdelijk staan. Je kunt deze betaalpagina opnieuw openen zolang de Stripe-sessie geldig is."
          : "Je kunt terug naar het ticketformulier."}
      </p>
    </>
  );
}
