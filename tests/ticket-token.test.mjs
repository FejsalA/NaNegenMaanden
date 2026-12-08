import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { decryptTicketEmail, encryptTicketEmail, parseTicketSecret, ticketToken, ticketTokenHash } from "../src/lib/ticket-token.ts";

test("rebuilds the same opaque token per ticket and hashes unique QR values", () => {
  const key = randomBytes(32);
  const orderId = randomUUID();
  const token = ticketToken(key, orderId, 1);
  assert.equal(token, ticketToken(key, orderId, 1));
  assert.match(token, /^NNM1\.[A-Za-z0-9_-]{43}$/);
  assert.ok(!token.includes(orderId));
  assert.notEqual(token, ticketToken(key, orderId, 2));
  assert.notEqual(token, ticketToken(key, randomUUID(), 1));
  assert.match(ticketTokenHash(token), /^[0-9a-f]{64}$/);
  assert.deepEqual(parseTicketSecret(key.toString("base64url")), key);
  assert.equal(parseTicketSecret("weak-key"), null);
});

test("authenticates a stored email payload and binds it to its job", () => {
  const key = randomBytes(32);
  const jobId = randomUUID();
  const payload = JSON.stringify({ text: "Jouw tickets" });
  const encrypted = encryptTicketEmail(key, jobId, payload);
  assert.equal(decryptTicketEmail(key, jobId, encrypted), payload);
  assert.throws(() => decryptTicketEmail(key, randomUUID(), encrypted));
  assert.throws(() => decryptTicketEmail(randomBytes(32), jobId, encrypted));
  assert.notEqual(encryptTicketEmail(key, jobId, payload), encrypted);
});
