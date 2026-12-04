import { upgradeWebSocket } from "@vercel/functions";
import { getChatRuntime } from "../../../server/chat-runtime";

export const maxDuration = 300;

export async function GET(request: Request) {
  try {
    if (new URL(request.headers.get("origin") ?? "").host !== new URL(request.url).host)
      return new Response("Forbidden", { status: 403 });
  } catch {
    return new Response("Forbidden", { status: 403 });
  }
  const { chat, instanceId } = getChatRuntime();
  console.info(JSON.stringify({ event: "chat.socket.open", instanceId }));
  return upgradeWebSocket((socket) => {
    chat.connect(socket);
    socket.send(JSON.stringify({ type: "instance", instanceId }));
  }, { maxPayload: 24 * 1024 });
}
