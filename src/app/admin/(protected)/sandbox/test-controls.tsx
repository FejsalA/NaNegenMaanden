"use client";

import { useEffect, useState, useTransition } from "react";
import { beginTest, verifyTest } from "./actions";

const messages = {
  pending: "Stripe heeft de testbetaling nog niet bevestigd.",
  sent: "Testbetaling gelukt. Resend heeft de testmail geaccepteerd. Controleer je inbox.",
  expired: "Deze testsessie is verlopen.",
  missing: "Deze testsessie is niet beschikbaar.",
  failed: "De controle of verzending is niet gelukt. Probeer de controle opnieuw.",
  checking: "Testbetaling en verzending controleren…",
  start: "Er wordt alleen naar je eigen beheerdersadres gemaild.",
  error: "Het openen van Stripe is mislukt. Probeer het opnieuw.",
};

export default function TestControls({ id }: { id: string | null }) {
  const [status, setStatus] = useState<keyof typeof messages>(id ? "checking" : "start");
  const [busy, transition] = useTransition();
  useEffect(() => {
    if (!id) return;
    let active = true;
    verifyTest(id).then(result => { if (active) setStatus(result); })
      .catch(() => { if (active) setStatus("failed"); });
    return () => { active = false; };
  }, [id]);

  const retry = id && (status === "pending" || status === "failed");
  return <>
    <p role="status">{messages[status]}</p>
    <button className="booking-button" disabled={busy || status === "checking"} onClick={() => transition(async () => {
      try {
        if (retry) { setStatus(await verifyTest(id)); return; }
        const url = await beginTest();
        if (url) window.location.assign(url);
        else setStatus("error");
      } catch { setStatus(retry ? "failed" : "error"); }
    })}>{busy ? "Even geduld…" : retry ? "Opnieuw controleren" : "Start testbetaling"}</button>
  </>;
}
