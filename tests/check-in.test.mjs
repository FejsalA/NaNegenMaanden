import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import QRCode from "qrcode";
import { PNG } from "pngjs";
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from "@zxing/library";
import { parseCheckInCorrection, parseScannerRequest, validQrToken } from "../src/lib/check-in.ts";
import { ticketToken } from "../src/lib/ticket-token.ts";

test("validates the check-in API request and strips lookup whitespace", () => {
  const ticketId = randomUUID();
  assert.deepEqual(parseScannerRequest({ operation: "lookup", search: "  NNM-0123 " }), { operation: "lookup", search: "NNM-0123" });
  assert.deepEqual(parseScannerRequest({ operation: "manual", ticketId }), { operation: "manual", ticketId });
  assert.equal(parseScannerRequest({ operation: "manual", ticketId: "123" }), null);
  assert.equal(parseScannerRequest({ operation: "scan", token: "x".repeat(4096) }), null);
  assert.equal(parseScannerRequest({ operation: "correction", ticketId }), null);
});

test("requires explicit confirmation, a reason and the exact original check-in timestamp", () => {
  const input = {
    ticketId: randomUUID(), checkedInAt: "2027-01-06T16:30:07.123456+00:00", reason: " Verkeerd ticket ", confirmed: "yes",
  };
  assert.deepEqual(parseCheckInCorrection(input), {
    ticketId: input.ticketId, checkedInAt: input.checkedInAt, reason: "Verkeerd ticket",
  });
  assert.equal(parseCheckInCorrection({ ...input, confirmed: null }), null);
  assert.equal(parseCheckInCorrection({ ...input, reason: " " }), null);
  assert.equal(parseCheckInCorrection({ ...input, checkedInAt: "2027-01-06" }), null);
});

test("the ZXing decoder reads the exact QR token produced by the ticket generator", async () => {
  const token = ticketToken(randomBytes(32), randomUUID(), 1);
  const qr = PNG.sync.read(await QRCode.toBuffer(token, { errorCorrectionLevel: "M", margin: 4, width: 176 }));
  const luminance = Uint8ClampedArray.from({ length: qr.width * qr.height }, (_, index) => qr.data[index * 4]);
  const source = new RGBLuminanceSource(luminance, qr.width, qr.height);
  const result = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source)));
  assert.equal(result.getText(), token);
  assert.ok(validQrToken(result.getText()));
  assert.equal(validQrToken("https://example.com/qr"), false);
});
