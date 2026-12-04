import { randomUUID } from "node:crypto";
import { createChatServer } from "./chat-server.ts";

function createRuntime() {
  return {
    instanceId: randomUUID(),
    startedAt: new Date().toISOString(),
    chat: createChatServer({
      secret: process.env.LINE_CHANNEL_SECRET,
      token: process.env.LINE_CHANNEL_ACCESS_TOKEN,
    }),
  };
}

const state = globalThis as typeof globalThis & {
  lineChatRuntime?: ReturnType<typeof createRuntime>;
};

export function getChatRuntime() {
  return (state.lineChatRuntime ??= createRuntime());
}
