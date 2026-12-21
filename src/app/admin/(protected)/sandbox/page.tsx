import Link from "next/link";
import { requireSandboxOwner } from "@/lib/server/admin-sandbox";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { ticketPrice } from "@/lib/premiere";
import TestControls from "./test-controls";

export default async function Sandbox({ searchParams }: PageProps<"/admin/sandbox">) {
  await requireSandboxOwner();
  const { run, cancel } = await searchParams;
  const id = typeof run === "string" && checkoutAttemptPattern.test(run) ? run : null;
  return <>
    <Link href="/admin" className="back-link">← Overzicht</Link>
    <div className="admin-heading"><h1>Persoonlijke testbetaling</h1></div>
    <div className="admin-progress-grid admin-sandbox">
      <section>
        <h2>Stripe Sandbox</h2>
        <p>Stripe toont {ticketPrice} als testbedrag. Je betaalt niets en er wordt geen plaats gereserveerd.</p>
        <p>Gebruik alleen de testkaart <strong>4242 4242 4242 4242</strong>, een toekomstige vervaldatum en drie willekeurige cijfers als CVC.</p>
        <p>Na de test ontvangt je beheerdersadres een PDF. De QR-code geeft geen toegang tot de première.</p>
      </section>
      <section>
        <h2>Testticket</h2>
        {cancel === "1" && <p>Je hebt het betaalscherm verlaten.</p>}
        <TestControls key={id ?? "start"} id={id} />
      </section>
    </div>
  </>;
}
