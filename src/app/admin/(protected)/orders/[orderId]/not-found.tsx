import Link from "next/link";

export default function OrderNotFound() {
  return (
    <section>
      <h1>Bestelling niet gevonden</h1>
      <Link href="/admin/orders" className="back-link">← Alle bestellingen</Link>
    </section>
  );
}
