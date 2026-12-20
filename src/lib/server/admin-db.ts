import "server-only";
import { type AdminDataset, type AdminFilters, type admissionLabels, type emailLabels, type paymentLabels } from "@/lib/admin";
import { premiere } from "@/lib/premiere";
import { checkoutRpc } from "./checkout-db";

type Payment = keyof typeof paymentLabels;
type Admission = keyof typeof admissionLabels;
type EmailStatus = keyof typeof emailLabels;

export type AdminOrder = {
  id: string;
  order_number: number;
  purchaser_name: string;
  purchaser_email: string;
  quantity: number;
  total_amount_cents: number;
  payment_status: Payment;
  created_at: string;
  paid_at: string | null;
  email_status: EmailStatus | null;
};

export type AdminTicket = {
  id: string;
  order_id: string;
  ticket_number: number;
  attendee_name: string;
  purchaser_name: string;
  order_number: number;
  payment_status: Payment;
  admission_status: Admission;
  checked_in_at: string | null;
  checked_in_by: string | null;
};

type AdminOrderDetail = Omit<AdminOrder, "email_status"> & {
  unit_price_cents: number;
  attendees: { name: string; ticket_number: number | null; status: Admission }[];
  mail: {
    id: string; message_kind: "confirmation" | "resend"; delivery_status: EmailStatus;
    attempt_count: number; created_at: string; updated_at: string; requested_by: string | null;
  }[];
  can_resend: boolean;
};

export const adminPageSize = 25;

const dateFormat = new Intl.DateTimeFormat("nl-NL", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Amsterdam",
});

export function adminDate(value: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? dateFormat.format(timestamp) : "–";
}

const eventScope = { p_event_slug: premiere.slug };

export async function readAdminDashboard() {
  const [dashboard] = await checkoutRpc<{
    capacity: number; revenue_cents: number; sold: number; reserved: number; available: number;
    refunded: number; order_count: number; checked_in: number; awaiting_check_in: number;
  }[]>("admin_dashboard", eventScope);
  const recent = await readAdminList("orders", { page: 1, search: "", status: "paid" }, 5);
  return { dashboard, recent };
}

export function readAdminList(dataset: "orders", filters: AdminFilters, limit?: number): Promise<AdminOrder[]>;
export function readAdminList(dataset: "tickets", filters: AdminFilters, limit?: number): Promise<AdminTicket[]>;
export function readAdminList(dataset: AdminDataset, filters: AdminFilters, limit = adminPageSize + 1) {
  return checkoutRpc<AdminOrder[] | AdminTicket[]>(`admin_list_${dataset}`, {
    ...eventScope, p_search: filters.search, p_status: filters.status,
    p_limit: limit, p_offset: (filters.page - 1) * adminPageSize,
  });
}

export function readAdminOrder(orderId: string) {
  return checkoutRpc<AdminOrderDetail | null>("admin_order_detail", { ...eventScope, p_order_id: orderId });
}

export function readAdminExport(dataset: "orders", filters: AdminFilters): Promise<AdminOrder[]>;
export function readAdminExport(dataset: "tickets", filters: AdminFilters): Promise<AdminTicket[]>;
export function readAdminExport(dataset: AdminDataset, filters: AdminFilters) {
  return checkoutRpc<AdminOrder[] | AdminTicket[]>("admin_export_rows", {
    ...eventScope, p_dataset: dataset, p_search: filters.search, p_status: filters.status,
  });
}

export function enqueueAdminResend(orderId: string, userId: string, tokenHash: string) {
  return checkoutRpc<"forbidden" | "unavailable" | "already_queued" | "queued">("enqueue_admin_resend", {
    ...eventScope, p_order_id: orderId, p_user_id: userId, p_token_hash: tokenHash,
  });
}
