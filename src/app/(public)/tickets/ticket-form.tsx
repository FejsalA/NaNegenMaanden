"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { formatTicketAmount } from "@/lib/premiere";
import {
  ticketEmailLimit,
  ticketNameLimit,
  validateTicketDraft,
  type TicketDraft,
} from "@/lib/ticket-order";

type TextFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  type?: "text" | "email";
};

function TextField({ id, label, value, onChange, error, type = "text" }: TextFieldProps) {
  return (
    <div className="booking-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        required
        maxLength={type === "email" ? ticketEmailLimit : ticketNameLimit}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export default function TicketForm({
  inventory,
  unitPriceCents,
  demo,
  live,
}: {
  inventory: number;
  unitPriceCents: number;
  demo: boolean;
  live: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<TicketDraft>({
    quantity: 1,
    purchaserName: "",
    email: "",
    emailConfirmation: "",
    attendees: [""],
  });
  const [review, setReview] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyRead, setPrivacyRead] = useState(false);
  const [checkoutAttempted, setCheckoutAttempted] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const attemptId = useRef<string>(null);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLParagraphElement>(null);
  const reviewError = useRef<HTMLParagraphElement>(null);
  const { errors, attendeeErrors, order } = validateTicketDraft(draft, inventory);
  const total = formatTicketAmount(draft.quantity * unitPriceCents);

  function reviewOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);

    if (!order) {
      requestAnimationFrame(() => errorSummary.current?.focus());
      return;
    }

    setReview(true);
    requestAnimationFrame(() => reviewHeading.current?.focus());
  }

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCheckoutAttempted(true);

    if (!termsAccepted || !privacyRead) {
      requestAnimationFrame(() => reviewError.current?.focus());
      return;
    }

    if (demo) {
      router.push("/checkout/success");
      return;
    }

    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setCheckoutError("");
    try {
      attemptId.current ??= crypto.randomUUID();
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, attemptId: attemptId.current, termsAccepted, privacyRead }),
      });
      const data = await response.json();
      if (response.ok && typeof data.redirectUrl === "string") {
        window.location.assign(data.redirectUrl);
        return;
      }

      switch (data.error) {
        case "insufficient_inventory":
          setCheckoutError("Er zijn niet genoeg tickets beschikbaar. Kies minder tickets of kom later terug.");
          break;
        case "sales_closed":
          setCheckoutError("De ticketverkoop is gesloten.");
          break;
        case "rate_limited":
          setCheckoutError("Te veel pogingen. Wacht enkele minuten en probeer opnieuw.");
          break;
        case "checkout_ended":
          attemptId.current = null;
          setCheckoutError("Deze betaalpoging is beëindigd. Je kunt opnieuw proberen.");
          break;
        default:
          setCheckoutError("Stripe Checkout kan nu niet worden geopend. Probeer opnieuw met dezelfde gegevens.");
      }
    } catch {
      setCheckoutError("De verbinding is onderbroken. Probeer opnieuw met dezelfde gegevens.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  if (review && order) {
    return (
      <form className="booking-panel" onSubmit={submitCheckout} noValidate>
        <h2 tabIndex={-1} ref={reviewHeading}>Controleer je bestelling</h2>
        <dl className="booking-review">
          <div><dt>Koper</dt><dd>{order.purchaserName}</dd></div>
          <div><dt>E-mailadres</dt><dd>{order.email}</dd></div>
          <div>
            <dt>Bezoekers</dt>
            <dd>
              <ol className="booking-attendees">
                {order.attendees.map((name, index) => <li key={index}>{name}</li>)}
              </ol>
            </dd>
          </div>
          <div><dt>Aantal tickets</dt><dd>{order.quantity}</dd></div>
          <div><dt>{live ? "Totaal" : "Testtotaal"}</dt><dd><strong>{total}</strong></dd></div>
        </dl>
        {checkoutAttempted && (!termsAccepted || !privacyRead) && (
          <p ref={reviewError} tabIndex={-1} className="field-error" id="booking-agreements-error">
            Ga akkoord met de ticketvoorwaarden en bevestig dat je de privacyverklaring hebt gelezen.
          </p>
        )}
        <div className="booking-agreements">
          <div>
            <input
              id="ticket-terms"
              type="checkbox"
              required
              checked={termsAccepted}
              onChange={(event) => setTermsAccepted(event.target.checked)}
              aria-invalid={checkoutAttempted && !termsAccepted ? true : undefined}
              aria-describedby={checkoutAttempted && !termsAccepted ? "booking-agreements-error" : undefined}
            />
            <div>
              <label htmlFor="ticket-terms">Ik ga akkoord met de ticketvoorwaarden{!live && " voor deze test"}.</label>
              {" "}<Link href="/voorwaarden" target="_blank">Lees de voorwaarden (nieuw tabblad)</Link>
            </div>
          </div>
          <div>
            <input
              id="ticket-privacy"
              type="checkbox"
              required
              checked={privacyRead}
              onChange={(event) => setPrivacyRead(event.target.checked)}
              aria-invalid={checkoutAttempted && !privacyRead ? true : undefined}
              aria-describedby={checkoutAttempted && !privacyRead ? "booking-agreements-error" : undefined}
            />
            <div>
              <label htmlFor="ticket-privacy">Ik heb de privacyverklaring gelezen.</label>
              {" "}<Link href="/privacy" target="_blank">Lees de privacyverklaring (nieuw tabblad)</Link>
            </div>
          </div>
        </div>
        {checkoutError && <p className="field-error" role="alert">{checkoutError}</p>}
        <div className="booking-actions">
          <button type="submit" className="booking-button" disabled={sending}>
            {demo ? "Bekijk testbetaalstatus" : sending ? "Stripe wordt geopend…" : live ? "Naar betaling" : "Naar Stripe-testbetaling"}
          </button>
          <button
            type="button"
            className="booking-secondary"
            disabled={sending}
            onClick={() => {
              attemptId.current = null;
              setCheckoutError("");
              setReview(false);
              requestAnimationFrame(() => formHeading.current?.focus());
            }}
          >
            Gegevens wijzigen
          </button>
          {demo && <Link className="booking-secondary" href="/checkout/cancel">Test afbreken</Link>}
        </div>
      </form>
    );
  }

  return (
    <form className="booking-panel" onSubmit={reviewOrder} noValidate>
      <h2 tabIndex={-1} ref={formHeading}>Je ticketgegevens</h2>
      <noscript><p>Schakel JavaScript in om het formulier te gebruiken.</p></noscript>
      {submitted && !order && (
        <p ref={errorSummary} tabIndex={-1} className="field-error">
          Controleer de gemarkeerde velden.
        </p>
      )}
      <div className="booking-field booking-quantity">
        <label htmlFor="ticket-quantity">Aantal tickets</label>
        <select
          id="ticket-quantity"
          value={draft.quantity}
          aria-invalid={submitted && errors.quantity ? true : undefined}
          aria-describedby={submitted && errors.quantity ? "ticket-quantity-error" : undefined}
          onChange={(event) => {
            const quantity = Number(event.target.value);
            setDraft({
              ...draft,
              quantity,
              attendees: Array.from({ length: quantity }, (_, index) => draft.attendees[index] ?? ""),
            });
          }}
        >
          {Array.from({ length: inventory }, (_, index) => index + 1).map((quantity) => (
            <option value={quantity} key={quantity}>{quantity}</option>
          ))}
        </select>
        {submitted && errors.quantity && <p className="field-error" id="ticket-quantity-error">{errors.quantity}</p>}
      </div>
      <fieldset className="booking-fields">
        <legend>Gegevens van de koper</legend>
        <TextField
          id="purchaser-name"
          label="Volledige naam koper"
          value={draft.purchaserName}
          onChange={(purchaserName) => setDraft({ ...draft, purchaserName })}
          error={submitted ? errors.purchaserName : undefined}
        />
        <TextField
          id="purchaser-email"
          type="email"
          label="E-mailadres"
          value={draft.email}
          onChange={(email) => setDraft({ ...draft, email })}
          error={submitted ? errors.email : undefined}
        />
        <TextField
          id="purchaser-email-confirmation"
          type="email"
          label="Bevestig je e-mailadres"
          value={draft.emailConfirmation}
          onChange={(emailConfirmation) => setDraft({ ...draft, emailConfirmation })}
          error={submitted ? errors.emailConfirmation : undefined}
        />
      </fieldset>
      <fieldset className="booking-fields">
        <legend>Bezoekers</legend>
        {submitted && errors.attendees && <p className="field-error">{errors.attendees}</p>}
        {draft.attendees.map((name, index) => (
          <TextField
            id={`attendee-${index + 1}`}
            key={index}
            label={`Volledige naam bezoeker ${index + 1}`}
            value={name}
            onChange={(updatedName) => setDraft({
              ...draft,
              attendees: draft.attendees.map((attendee, position) => position === index ? updatedName : attendee),
            })}
            error={submitted ? attendeeErrors[index] : undefined}
          />
        ))}
      </fieldset>
      <div className="booking-actions booking-total">
        <p aria-live="polite">{live ? "Totaal" : "Testtotaal"} <strong>{total}</strong></p>
        <button type="submit" className="booking-button">Controleer bestelling</button>
      </div>
    </form>
  );
}
