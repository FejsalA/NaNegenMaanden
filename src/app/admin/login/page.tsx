import Link from "next/link";
import { redirect } from "next/navigation";
import { readStaffSession, staffHome } from "@/lib/server/admin-auth";
import { signInAdmin, signOutAdmin } from "../actions";

const errors: Record<string, string> = {
  denied: "Inloggen is niet gelukt. Controleer je gegevens of vraag de organisator om toegang.",
  limit: "Te veel pogingen of een ongeldige aanvraag. Probeer het over enkele minuten opnieuw.",
  unavailable: "Inloggen is tijdelijk niet beschikbaar.",
  logout: "Afmelden is tijdelijk niet beschikbaar. Probeer het opnieuw.",
};

export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const { error } = await searchParams;
  const logoutFailed = error === "logout";
  const member = logoutFailed ? null : await readStaffSession();
  if (member) redirect(staffHome(member.role));

  return (
    <main className="admin-access">
      <Link href="/" className="admin-access-brand">NaNegenMaanden</Link>
      <h1>Inloggen voor beheer</h1>
      <p>Gebruik het individuele account dat je van de organisator hebt gekregen.</p>
      {typeof error === "string" && Object.hasOwn(errors, error) && <p className="field-error" role="alert">{errors[error]}</p>}
      {logoutFailed ? (
        <form action={signOutAdmin}><button className="booking-button" type="submit">Opnieuw afmelden</button></form>
      ) : (
        <form className="admin-login-form" action={signInAdmin}>
          <div className="booking-field">
            <label htmlFor="admin-email">E-mailadres</label>
            <input id="admin-email" name="email" type="email" autoComplete="username" required maxLength={254} />
          </div>
          <div className="booking-field">
            <label htmlFor="admin-password">Wachtwoord</label>
            <input id="admin-password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
          </div>
          <button className="booking-button" type="submit">Inloggen</button>
        </form>
      )}
      <Link className="booking-secondary" href="/">Terug naar de website</Link>
    </main>
  );
}
