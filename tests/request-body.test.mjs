import assert from "node:assert/strict";
import test from "node:test";
import { readBoundedBody, readBoundedJson } from "../src/lib/server/read-body.ts";

const endpoint = "http://localhost/request";

test("keeps the original request bytes for webhook signature verification", async () => {
  const raw = Buffer.from(' { "summary": "ontvangen ✓" }\r\n');
  const request = new Request(endpoint, { method: "POST", body: raw });
  assert.deepEqual(Buffer.from(await readBoundedBody(request, raw.length)), raw);
});

test("honors both the declared and streaming body limits", async () => {
  const declared = new Request(endpoint, { method: "POST", body: "hello", headers: { "content-length": "10" } });
  assert.equal(await readBoundedBody(declared, 5), null);

  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(4));
      controller.enqueue(new Uint8Array(4));
    },
    cancel() { cancelled = true; },
  });
  const streamed = new Request(endpoint, { method: "POST", body, duplex: "half" });
  assert.equal(await readBoundedBody(streamed, 5), null);
  assert.ok(cancelled);
});

test("accepts bounded UTF-8 JSON and rejects incomplete or invalid input", async () => {
  const request = (body) => new Request(endpoint, { method: "POST", body });
  assert.deepEqual(await readBoundedJson(request('{"text":"Één"}'), 30), { text: "Één" });
  assert.equal(await readBoundedJson(request('{"text":'), 30), null);
  assert.equal(await readBoundedJson(request(new Uint8Array([0xc3])), 30), null);
});
