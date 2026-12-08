import { validateTicketDraft } from "./ticket-order.ts";

export const checkoutAttemptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseCheckoutRequest(input: unknown, capacity: number) {
  if (!input || typeof input !== "object") return null;

  const { attemptId, quantity, purchaserName, email, emailConfirmation, attendees, termsAccepted, privacyRead } =
    input as Record<string, unknown>;

  if (
    typeof attemptId !== "string" || !checkoutAttemptPattern.test(attemptId) ||
    typeof quantity !== "number" || typeof purchaserName !== "string" ||
    typeof email !== "string" || typeof emailConfirmation !== "string" ||
    !Array.isArray(attendees) || attendees.length > capacity ||
    !attendees.every((name): name is string => typeof name === "string") ||
    termsAccepted !== true || privacyRead !== true
  ) return null;

  const { order } = validateTicketDraft({ quantity, purchaserName, email, emailConfirmation, attendees }, capacity);
  return order ? { attemptId: attemptId.toLowerCase(), ...order } : null;
}

export type CheckoutRequest = NonNullable<ReturnType<typeof parseCheckoutRequest>>;

export function stripeCheckoutState(
  status: string | null,
  paymentStatus: string,
  intentStatus: string | undefined,
  hasPaymentError: boolean,
) {
  if (status === "complete") {
    if (paymentStatus === "paid") return "paid";
    if (intentStatus === "canceled" || (intentStatus === "requires_payment_method" && hasPaymentError)) {
      return "failed";
    }
    return "processing";
  }
  if (status === "expired" && paymentStatus === "unpaid") return "expired";
  if (status === "open" && paymentStatus === "unpaid") return "open";
  throw new Error("unexpected_checkout_state");
}
