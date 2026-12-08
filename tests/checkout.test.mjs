import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { parseCheckoutRequest, stripeCheckoutState } from "../src/lib/checkout.ts";

const request = {
  attemptId: randomUUID(),
  quantity: 1,
  purchaserName: " Test Koper ",
  email: "test@example.com",
  emailConfirmation: "test@example.com",
  attendees: [" Test Bezoeker "],
  termsAccepted: true,
  privacyRead: true,
};

test("validates checkout input without taking price from the buyer", () => {
  assert.deepEqual(parseCheckoutRequest({ ...request, unitPriceCents: 1 }, 56), {
    attemptId: request.attemptId, quantity: 1, purchaserName: "Test Koper",
    email: "test@example.com", attendees: ["Test Bezoeker"],
  });
  for (const invalid of [
    { attemptId: "order-1" }, { quantity: "1" }, { quantity: 57 }, { attendees: [] },
    { attendees: [null] }, { termsAccepted: 1 }, { privacyRead: false }, { emailConfirmation: "other@example.com" },
  ]) {
    assert.equal(parseCheckoutRequest({ ...request, ...invalid }, 56), null);
  }
});

test("leaves a completed but delayed payment processing and distinguishes final results", () => {
  assert.equal(stripeCheckoutState("open", "unpaid", "requires_payment_method", true), "open");
  assert.equal(stripeCheckoutState("complete", "unpaid", "processing", true), "processing");
  assert.equal(stripeCheckoutState("complete", "unpaid", "requires_payment_method", false), "processing");
  assert.equal(stripeCheckoutState("complete", "unpaid", "requires_payment_method", true), "failed");
  assert.equal(stripeCheckoutState("complete", "paid", "succeeded", false), "paid");
  assert.equal(stripeCheckoutState("expired", "unpaid", "canceled", false), "expired");
  assert.throws(() => stripeCheckoutState("expired", "paid", "succeeded", false));
});
