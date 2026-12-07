export type TicketDraft = {
  quantity: number;
  purchaserName: string;
  email: string;
  emailConfirmation: string;
  attendees: string[];
};

type FieldErrors = Partial<
  Record<"quantity" | "purchaserName" | "email" | "emailConfirmation" | "attendees", string>
>;

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const ticketNameLimit = 120;
export const ticketEmailLimit = 254;

export function validateTicketDraft(draft: TicketDraft, availableTickets: number) {
  const errors: FieldErrors = {};
  const purchaserName = draft.purchaserName.trim();
  const email = draft.email.trim();
  const emailConfirmation = draft.emailConfirmation.trim();
  const attendees = draft.attendees.map((name) => name.trim());

  if (!Number.isInteger(draft.quantity) || draft.quantity < 1 || draft.quantity > availableTickets) {
    errors.quantity = "Kies een aantal binnen de beschikbare testvoorraad.";
  }

  if (!purchaserName || purchaserName.length > ticketNameLimit) {
    errors.purchaserName = `Vul je volledige naam in (maximaal ${ticketNameLimit} tekens).`;
  }

  if (email.length > ticketEmailLimit || !emailPattern.test(email)) {
    errors.email = "Vul een geldig e-mailadres in.";
  }

  if (emailConfirmation.toLowerCase() !== email.toLowerCase() || !emailConfirmation) {
    errors.emailConfirmation = "Vul hetzelfde e-mailadres nogmaals in.";
  }

  const attendeeErrors = attendees.map((name) =>
    !name || name.length > ticketNameLimit
      ? `Vul de volledige naam in (maximaal ${ticketNameLimit} tekens).`
      : undefined,
  );

  if (attendees.length !== draft.quantity) {
    errors.attendees = "Vul één naam per ticket in.";
  }

  const valid = Object.keys(errors).length === 0 && !attendeeErrors.some(Boolean);
  const order = valid ? { quantity: draft.quantity, purchaserName, email, attendees } : null;

  return { errors, attendeeErrors, order };
}
