import "server-only";
import { premiere } from "@/lib/premiere";
import { cache } from "react";
import { production } from "./sales";

export type PaymentStatus = "pending" | "processing" | "paid" | "failed" | "expired" | "cancelled" | "refunded";

export type CheckoutOrder = {
  id: string;
  order_number: number;
  quantity: number;
  unit_price_cents: number;
  total_amount_cents: number;
  currency: string;
  payment_status: PaymentStatus;
  stripe_checkout_session_id: string | null;
  stripe_creation_attempts: number;
  reservation_expires_at: string;
  created_at: string;
};

const orderFields = "id,order_number,quantity,unit_price_cents,total_amount_cents,currency,payment_status,stripe_checkout_session_id,stripe_creation_attempts,reservation_expires_at,created_at";

export class CheckoutDatabaseError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function databaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

const verifyProductionEvent = cache(async () => {
  const [event] = await requestData<{ stripe_live: boolean }[]>(
    `events?select=stripe_live&slug=eq.${premiere.slug}`,
  );
  if (!event?.stripe_live) throw new CheckoutDatabaseError("wrong_stripe_environment");
});

async function databaseRequest<T>(path: string, parameters?: Record<string, unknown>): Promise<T> {
  if (production) await verifyProductionEvent();
  return requestData<T>(path, parameters);
}

async function requestData<T>(path: string, parameters?: Record<string, unknown>): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new CheckoutDatabaseError("database_unconfigured");
  const response = await fetch(new URL(`/rest/v1/${path}`, url), {
    method: parameters ? "POST" : "GET",
    headers: {
      apikey: key,
      ...(parameters && { "Content-Type": "application/json" }),
    },
    body: parameters ? JSON.stringify(parameters) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    // Keep details and constraint values out of the web response and logs.
    const code = error?.code === "PT409" && ["sales_closed", "insufficient_inventory", "checkout_attempt_conflict"].includes(error.message)
      ? error.message
      : (typeof error?.code === "string" ? error.code : "database_request_failed");
    throw new CheckoutDatabaseError(code);
  }
  return response.json();
}

export function checkoutRpc<T>(name: string, parameters: Record<string, unknown>) {
  return databaseRequest<T>(`rpc/${name}`, parameters);
}

export async function readOrder(orderId: string) {
  const params = new URLSearchParams({ select: orderFields, id: `eq.${orderId}`, limit: "1" });
  const [order] = await databaseRequest<CheckoutOrder[]>(`orders?${params}`);
  return order;
}

export function readReconciliationOrders() {
  const before = new Date(Date.now() - 2 * 60_000).toISOString();
  const params = new URLSearchParams({
    select: orderFields,
    payment_status: "in.(pending,processing)",
    created_at: `lt.${before}`,
    or: `(checkout_checked_at.is.null,checkout_checked_at.lt.${before})`,
    order: "checkout_checked_at.asc.nullsfirst,created_at.asc",
    limit: String(premiere.capacity),
  });
  return databaseRequest<CheckoutOrder[]>(`orders?${params}`);
}

export type Availability = {
  available_tickets: number;
  sales_open: boolean;
  sold_out: boolean;
  unit_price_cents: number;
};

export async function readAvailability() {
  const [availability] = await checkoutRpc<Availability[]>("checkout_availability", { p_event_slug: premiere.slug });
  return availability;
}
