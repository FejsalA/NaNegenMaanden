import { checkoutAttemptPattern } from "./checkout.ts";

export const scannerTitle = {
  accepted: "Ticket geldig — bezoeker ingecheckt",
  duplicate: "Dit ticket is al ingescand",
  invalid: "Ongeldig ticket",
} as const;

export const validationUnavailable = "Validatie is niet beschikbaar. Controleer je internetverbinding en probeer opnieuw.";

export type ScanResult =
  | { outcome: "accepted" | "duplicate"; attendee_name: string; ticket_number: number; checked_in_at: string }
  | { outcome: "invalid" };

export type ScanLookup = {
  ticket_id: string;
  ticket_number: number;
  attendee_name: string;
  admission_status: "valid" | "checked_in" | "invalid" | "cancelled";
  checked_in_at: string | null;
};

type ScannerRequest = { operation: "scan"; token: string } |
  { operation: "manual"; ticketId: string } | { operation: "lookup"; search: string };

export function parseScannerRequest(value: unknown): ScannerRequest | null {
  if (!value || typeof value !== "object") return null;
  const { operation, token, ticketId, search } = value as Record<string, unknown>;
  if (operation === "scan" && typeof token === "string" && token.length <= 2048) return { operation, token };
  if (operation === "manual" && typeof ticketId === "string" && checkoutAttemptPattern.test(ticketId)) return { operation, ticketId };
  if (operation === "lookup" && typeof search === "string" && search.trim() && search.trim().length <= 100) {
    return { operation, search: search.trim() };
  }
  return null;
}

export function parseCheckInCorrection(input: { ticketId: unknown; checkedInAt: unknown; reason: unknown; confirmed: unknown }) {
  const { ticketId, checkedInAt, reason, confirmed } = input;
  if (confirmed !== "yes" || typeof ticketId !== "string" || !checkoutAttemptPattern.test(ticketId) ||
      typeof checkedInAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(checkedInAt)
      || !Number.isFinite(Date.parse(checkedInAt)) || typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) return null;
  return { ticketId, checkedInAt, reason: reason.trim() };
}

export function validQrToken(token: string) {
  return /^NNM1\.[A-Za-z0-9_-]{43}$/.test(token);
}
