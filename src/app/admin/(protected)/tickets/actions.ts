"use server";

import { redirect } from "next/navigation";
import { adminFilters, adminListUrl } from "@/lib/admin";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { parseCheckInCorrection } from "@/lib/check-in";
import { requireAdmin } from "@/lib/server/admin-auth";
import { changeCheckIn } from "@/lib/server/check-in-db";

function returnToTickets(status: string | null, outcome: string): never {
  const filters = adminFilters("tickets", null, status, null);
  const path = adminListUrl("/admin/tickets", filters);
  redirect(`${path}${path.includes("?") ? "&" : "?"}check_in=${outcome}`);
}

export async function manualCheckIn(ticketId: string, status: string | null) {
  const admin = await requireAdmin();
  if (!checkoutAttemptPattern.test(ticketId)) returnToTickets(status, "invalid");

  let outcome: string;
  try {
    const result = await changeCheckIn(admin, { operation: "manual", ticketId });
    outcome = result.outcome;
  } catch {
    outcome = "unavailable";
  }
  returnToTickets(status, outcome);
}

export async function correctCheckIn(ticketId: string, checkedInAt: string, status: string | null, formData: FormData) {
  const admin = await requireAdmin();
  const correction = parseCheckInCorrection({
    ticketId, checkedInAt, reason: formData.get("reason"), confirmed: formData.get("confirmed"),
  });
  if (!correction) returnToTickets(status, "confirmation_required");

  let outcome: string;
  try {
    const result = await changeCheckIn(admin, { operation: "correction", ...correction });
    outcome = result.outcome;
  } catch {
    outcome = "unavailable";
  }
  returnToTickets(status, outcome);
}
