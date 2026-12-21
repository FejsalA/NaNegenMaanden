export function testKey(value?: string) {
  return value && /^(sk|rk)_test_[a-zA-Z0-9_]+$/.test(value) ? value : null;
}

type Payment = {
  id: string;
  livemode: boolean;
  status: string | null;
  payment_status: string;
  amount_total: number | null;
  currency: string | null;
  client_reference_id: string | null;
  metadata: Record<string, string> | null;
};

export function sandboxState(session: Payment, run: { id: string; session_id: string }, amount: number) {
  if (session.livemode !== false || !session.id.startsWith("cs_test_") || session.id !== run.session_id ||
      session.client_reference_id !== run.id || session.metadata?.integration !== "nnm-admin-sandbox" ||
      session.currency !== "eur" || session.amount_total !== amount) throw new Error("sandbox_mismatch");
  if (session.status === "expired") return "expired";
  return session.status === "complete" && session.payment_status === "paid" ? "paid" : "pending";
}
