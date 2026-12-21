"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { checkoutAttemptPattern } from "@/lib/checkout";
import { requireAdmin } from "@/lib/server/admin-auth";
import { enqueueAdminResend } from "@/lib/server/admin-db";
import { sendTicketConfirmation } from "@/lib/server/ticket-email";
import { checkoutRpc } from "@/lib/server/checkout-db";
import { premiere } from "@/lib/premiere";
import { revalidatePath } from "next/cache";

export async function cancelTicket(orderId: string, number: number, form: FormData) {
  const admin = await requireAdmin();
  if (!checkoutAttemptPattern.test(orderId) || !Number.isSafeInteger(number) || number < 1) redirect("/admin/orders");
  const reason = form.get("reason");
  const path = "/admin/orders/" + orderId;
  if (typeof reason !== "string" || reason.trim().length < 3 || reason.length > 300 ||
      form.get("confirm") !== String(number)) redirect(path + "?cancel=invalid");
  let outcome: string;
  try {
    outcome = await checkoutRpc<string>("admin_cancel_ticket", {
      p_order_id: orderId, p_ticket_number: number, p_event_slug: premiere.slug,
      p_user_id: admin.user_id, p_token_hash: admin.tokenHash, p_reason: reason.trim(),
    });
  } catch {
    outcome = "error";
  }
  if (outcome === "forbidden") redirect("/admin/login");
  revalidatePath("/admin", "layout");
  redirect(path + "?cancel=" + encodeURIComponent(outcome));
}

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
