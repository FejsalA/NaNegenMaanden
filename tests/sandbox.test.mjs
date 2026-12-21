import test from "node:test";
import assert from "node:assert/strict";
import { testKey, sandboxState } from "../src/lib/sandbox.ts";
import { validQrToken } from "../src/lib/check-in.ts";

const run = { id: "746d7376-8fbb-4a2d-b897-38dfc36c14a4", session_id: "cs_test_example" };
const session = {
  id: run.session_id, livemode: false, status: "complete", payment_status: "paid",
  client_reference_id: run.id, currency: "eur", amount_total: 800, metadata: { integration: "nnm-admin-sandbox" },
};

test("sandbox accepts only Stripe test keys and rejects live QR admission", () => {
  for (const key of ["sk_live_x", "rk_live_x", undefined, ""]) assert.equal(testKey(key), null);
  assert.equal(testKey("sk_test_example"), "sk_test_example");
  assert.equal(validQrToken("TEST." + run.id), false);
});

test("only a completed matching sandbox payment can send a test ticket", () => {
  assert.equal(sandboxState(session, run, 800), "paid");
  assert.equal(sandboxState({ ...session, payment_status: "unpaid" }, run, 800), "pending");
  assert.equal(sandboxState({ ...session, status: "expired" }, run, 800), "expired");
  for (const override of [{ livemode: true }, { id: "cs_live_example" }, { id: "cs_test_other" },
    { amount_total: 1 }, { currency: "usd" }, { client_reference_id: "other" }, { metadata: null }]) {
    assert.throws(() => sandboxState({ ...session, ...override }, run, 800));
  }
});
