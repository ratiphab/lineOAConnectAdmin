import { verifySignature } from "../../../../server/chat-hub.ts";
import { getChatRuntime } from "../../../../server/chat-runtime.ts";

export const maxDuration = 300;

export async function POST(request: Request) {
  const { chat, instanceId } = getChatRuntime();
  const json = (status: number, body: unknown) => Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Chat-Instance": instanceId },
  });
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret) return json(503, { error: "LINE_CHANNEL_SECRET is not configured" });
  try {
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > 1024 * 1024) {
          await reader.cancel();
          return json(413, { error: "Payload too large" });
        }
        chunks.push(value);
      }
    }
    const raw = Buffer.concat(chunks);
    if (!verifySignature(raw, request.headers.get("x-line-signature") ?? undefined, secret))
      return json(401, { error: "Invalid signature" });
    let payload;
    try {
      payload = JSON.parse(raw.toString("utf8"));
    } catch {
      return json(400, { error: "Invalid JSON" });
    }
    if (!payload || !Array.isArray(payload.events))
      return json(400, { error: "Invalid events" });
    await chat.receiveBatch(payload.events);
    console.info(JSON.stringify({ event: "chat.webhook", instanceId, events: payload.events.length }));
    return json(200, { ok: true, instanceId });
  } catch {
    return json(500, { error: "Unable to process webhook" });
  }
}
