import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { POST } from "../app/api/line/webhook/route.ts";
import { getChatRuntime } from "./chat-runtime.ts";

const secret = "test-webhook-secret";
function request(body: string, signature?: string) {
  return new Request("https://example.test/api/line/webhook", {
    method: "POST",
    headers: { "x-line-signature": signature ?? createHmac("sha256", secret).update(body).digest("base64") },
    body,
  });
}

test("Vercel webhook validates requests and updates process-local state", async (t) => {
  process.env.LINE_CHANNEL_SECRET = secret;
  delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const runtime = getChatRuntime();
  t.after(() => runtime.chat.close());

  await t.test("accepts LINE verification requests", async () => {
    const response = await POST(request('{"events":[]}'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-chat-instance"), runtime.instanceId);
  });
  await t.test("rejects invalid signatures without updating state", async () => {
    assert.equal((await POST(request('{"events":[]}', "invalid"))).status, 401);
    assert.deepEqual(runtime.chat.hub.list(), []);
  });
  await t.test("rejects malformed signed payloads", async () => {
    assert.equal((await POST(request("{"))).status, 400);
    assert.equal((await POST(request('{"events":{}}'))).status, 400);
  });
  await t.test("rejects oversized bodies", async () => {
    assert.equal((await POST(request("x".repeat(1024 * 1024 + 1)))).status, 413);
  });
  await t.test("retains a message and deduplicates repeated deliveries", async () => {
    const body = JSON.stringify({ events: [{
      type: "message", webhookEventId: "event-1", timestamp: 1700000000000,
      source: { type: "user", userId: "test-user" },
      message: { id: "message-1", type: "text", text: "hello" },
    }] });
    assert.equal((await POST(request(body))).status, 200);
    assert.equal((await POST(request(body))).status, 200);
    const conversations = runtime.chat.hub.list();
    assert.equal(conversations.length, 1);
    assert.equal(conversations[0].messages.length, 1);
    assert.equal(conversations[0].messages[0].text, "hello");
    assert.equal(getChatRuntime(), runtime);
  });
  await t.test("returns 503 when secret is missing", async () => {
    delete process.env.LINE_CHANNEL_SECRET;
    assert.equal((await POST(request('{"events":[]}'))).status, 503);
  });
});
