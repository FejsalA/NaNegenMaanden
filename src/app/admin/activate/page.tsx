import Link from "next/link";
import ActivationForm from "./activation-form";

export default async function ActivateAdmin({ searchParams }: PageProps<"/admin/activate">) {
  const { error } = await searchParams;
  return (
    <main className="admin-access">
      <Link href="/" className="admin-access-brand">NaNegenMaanden</Link>
      <h1>Beheeraccount activeren</h1>
      {error === "denied" ? (
        <p role="alert" className="field-error">De uitnodiging kon niet worden gebruikt. Vraag de organisator om een nieuwe link.</p>
      ) : error === "unavailable" ? (
        <p role="alert" className="field-error">Activeren is tijdelijk niet beschikbaar. Probeer de uitnodiging opnieuw te openen.</p>
      ) : (
        <ActivationForm />
      )}
      <Link className="booking-secondary" href="/admin/login">Naar inloggen</Link>
    </main>
  );
}
