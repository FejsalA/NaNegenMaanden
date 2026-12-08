"use client";

import { useActionState } from "react";
import { activateAdmin } from "../actions";

export default function ActivationForm() {
  const [message, action, pending] = useActionState(async (_message: string, formData: FormData) => {
    const token = new URLSearchParams(location.hash.slice(1)).get("token_hash");
    if (!token) return "Open de persoonlijke link uit je uitnodiging.";
    formData.set("token_hash", token);
    const result = await activateAdmin(formData);
    return result.error;
  }, "");

  return (
    <form className="admin-login-form" action={action}>
      <div className="booking-field">
        <label htmlFor="new-password">Kies een wachtwoord (minimaal 12 tekens)</label>
        <input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
      </div>
      <div className="booking-field">
        <label htmlFor="confirm-password">Herhaal je wachtwoord</label>
        <input id="confirm-password" name="confirmation" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
      </div>
      {message && <p role="alert" className="field-error">{message}</p>}
      <button className="booking-button" type="submit" disabled={pending}>{pending ? "Activeren…" : "Account activeren"}</button>
    </form>
  );
}
