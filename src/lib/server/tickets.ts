import "server-only";
import { parseTicketSecret, ticketToken, ticketTokenHash } from "@/lib/ticket-token";
import { checkoutRpc } from "./checkout-db";

export type TicketBundle = {
  order_id: string;
  order_number: number;
  purchaser_name: string;
  purchaser_email: string;
  quantity: number;
  unit_price_cents: number;
  total_amount_cents: number;
  email_status: string | null;
  event: {
    title: string;
    venue: string;
    screening_room: string;
    city: string;
    starts_at: string;
    ends_at: string;
    time_zone: string;
  };
  tickets: { position: number; name: string; ticket_number: number; hash: string }[];
};

export function ticketFulfillmentConfigured() {
  return Boolean(parseTicketSecret(process.env.TICKET_TOKEN_SECRET));
}

export function ticketSecret() {
  const secret = parseTicketSecret(process.env.TICKET_TOKEN_SECRET);
  if (!secret) throw new Error("ticket_secret_unavailable");
  return secret;
}

export function fulfillmentHashes(orderId: string, quantity: number | null) {
  if (!Number.isInteger(quantity) || quantity === null || quantity < 1 || quantity > 56) {
    throw new Error("invalid_ticket_quantity");
  }
  const key = ticketSecret();
  return Array.from({ length: quantity }, (_, index) => ticketTokenHash(ticketToken(key, orderId, index + 1)));
}

export async function backfillPaidOrders() {
  const orders = await checkoutRpc<{ order_id: string; quantity: number }[]>("paid_orders_needing_tickets", {});
  const results = await Promise.allSettled(orders.map((order) => checkoutRpc("issue_paid_tickets", {
    p_order_id: order.order_id, p_hashes: fulfillmentHashes(order.order_id, order.quantity),
  })));
  const failed = results.filter(({ status }) => status === "rejected").length;
  return { issued: orders.length - failed, failed };
}

export function readTicketBundle(orderId: string) {
  return checkoutRpc<TicketBundle | null>("read_ticket_bundle", { p_order_id: orderId });
}

export function bundleTickets(bundle: TicketBundle) {
  const key = ticketSecret();
  return bundle.tickets.map((ticket) => {
    const token = ticketToken(key, bundle.order_id, ticket.position);
    if (ticketTokenHash(token) !== ticket.hash) throw new Error("ticket_token_mismatch");
    return { ...ticket, token };
  });
}

export function ticketNumber(number: number) {
  return `NNM-${String(number).padStart(4, "0")}`;
}

export function ticketEventDetails(event: TicketBundle["event"]) {
  const date = new Intl.DateTimeFormat("nl-NL", { dateStyle: "long", timeZone: event.time_zone });
  const time = new Intl.DateTimeFormat("nl-NL", {
    hour: "2-digit", minute: "2-digit", timeZone: event.time_zone,
  });
  const start = new Date(event.starts_at);
  return {
    date: date.format(start),
    time: `${time.format(start)}-${time.format(new Date(event.ends_at))} uur`,
    place: `${event.venue} · ${event.screening_room}, ${event.city}`,
  };
}
