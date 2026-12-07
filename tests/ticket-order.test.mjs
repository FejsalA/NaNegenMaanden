import assert from "node:assert/strict";
import test from "node:test";
import { validateTicketDraft } from "../src/lib/ticket-order.ts";
import { formatTicketAmount, premiere } from "../src/lib/premiere.ts";

const draft = {
  quantity: 1,
  purchaserName: "  Alex Voorbeeld ",
  email: "alex@example.com ",
  emailConfirmation: "Alex@example.com",
  attendees: [" Sam Voorbeeld "],
};

test("validates and trims a one-ticket order", () => {
  assert.deepEqual(validateTicketDraft(draft, 56).order, {
    quantity: 1,
    purchaserName: "Alex Voorbeeld",
    email: "alex@example.com",
    attendees: ["Sam Voorbeeld"],
  });
});

test("accepts multiple tickets with one name each and formats the total", () => {
  const attendees = ["Sam Voorbeeld", "Sinéad Voorbeeld", "A. van den Berg"];
  const result = validateTicketDraft({ ...draft, quantity: 3, attendees }, 56);
  assert.deepEqual(result.order?.attendees, attendees);
  assert.equal(formatTicketAmount(3 * premiere.ticketPriceCents).replace(" ", " "), "€ 24,00");
});

test("requires a buyer name, a valid email and a matching confirmation", () => {
  const invalid = { ...draft, purchaserName: " ", email: "alex@", emailConfirmation: "other@example.com" };
  const result = validateTicketDraft(invalid, 56);
  assert.equal(result.order, null);
  assert.ok(result.errors.purchaserName);
  assert.ok(result.errors.email);
  assert.ok(result.errors.emailConfirmation);
});

test("rejects blank and missing attendee names", () => {
  const blank = validateTicketDraft({ ...draft, quantity: 2, attendees: ["Sam", " "] }, 56);
  assert.equal(blank.order, null);
  assert.ok(blank.attendeeErrors[1]);

  const missing = validateTicketDraft({ ...draft, quantity: 2 }, 56);
  assert.equal(missing.order, null);
  assert.ok(missing.errors.attendees);
});

test("accepts the full demo inventory and rejects out-of-range quantities", () => {
  const available = premiere.capacity;
  const attendees = Array.from({ length: available }, (_, index) => `Bezoeker ${index + 1}`);
  assert.equal(validateTicketDraft({ ...draft, quantity: available, attendees }, available).order?.quantity, available);
  for (const quantity of [0, 1.5, available + 1]) {
    const result = validateTicketDraft({ ...draft, quantity, attendees }, available);
    assert.equal(result.order, null);
    assert.ok(result.errors.quantity);
  }
});
