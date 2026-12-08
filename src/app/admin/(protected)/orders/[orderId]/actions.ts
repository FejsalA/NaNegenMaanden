"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { requireAdmin } from "@/lib/server/admin-auth";
import { enqueueAdminResend } from "@/lib/server/admin-db";
import { sendTicketConfirmation } from "@/lib/server/ticket-email";

export async function resendOrderEmail(orderId: string) {
  const admin = await requireAdmin();
  if (!checkoutAttemptPattern.test(orderId)) redirect("/admin/orders");
  let outcome: string;
  try {
    outcome = await enqueueAdminResend(orderId, admin.user_id, admin.tokenHash);
    if (outcome === "queued") after(() => sendTicketConfirmation(orderId));
  } catch {
    console.error("admin_resend_unavailable");
    outcome = "error";
  }
  if (outcome === "forbidden") redirect("/admin/login");
  redirect(`/admin/orders/${orderId}?resend=${outcome}`);
}
