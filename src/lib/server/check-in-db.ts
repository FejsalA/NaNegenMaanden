import "server-only";
import { type ScanLookup, type ScanResult, validQrToken } from "@/lib/check-in";
import { premiere } from "@/lib/premiere";
import { ticketTokenHash } from "@/lib/ticket-token";
import { type StaffSession } from "./admin-auth";
import { checkoutRpc } from "./checkout-db";

type CheckInRequest = { operation: "scan"; token: string } | { operation: "manual"; ticketId: string } |
  { operation: "correction"; ticketId: string; checkedInAt: string; reason: string };
type CheckInOutcome = ScanResult | { outcome: "forbidden" | "rate_limited" | "stale" | "corrected" };

function scopedSession(member: StaffSession) {
  return { p_event_slug: premiere.slug, p_user_id: member.user_id, p_token_hash: member.tokenHash };
}

export function lookupCheckInTickets(member: StaffSession, search: string) {
  return checkoutRpc<ScanLookup[]>("check_in_lookup", { ...scopedSession(member), p_search: search });
}

export function changeCheckIn(member: StaffSession, request: CheckInRequest) {
  return checkoutRpc<CheckInOutcome>("change_check_in", {
    ...scopedSession(member),
    p_operation: request.operation === "manual" ? "manual_check_in" : request.operation,
    p_qr_hash: request.operation === "scan" && validQrToken(request.token) ? ticketTokenHash(request.token) : null,
    p_ticket_id: request.operation === "scan" ? null : request.ticketId,
    p_expected_at: request.operation === "correction" ? request.checkedInAt : null,
    p_reason: request.operation === "correction" ? request.reason : null,
  });
}
