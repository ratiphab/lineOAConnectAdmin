import { connection } from "next/server";
import { getChatRuntime } from "../../../server/chat-runtime";


export async function GET() {
  await connection();
  const { chat, instanceId, startedAt } = getChatRuntime();
  const conversations = chat.hub.list();
  return Response.json(
    { mode: "live", instanceId, startedAt, conversations, total: conversations.length },
    { headers: { "Cache-Control": "no-store", "X-Chat-Instance": instanceId } },
  );
}
