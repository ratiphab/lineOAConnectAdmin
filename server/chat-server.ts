import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";
import { ChatHub, verifySignature } from "./chat-hub.ts";
import type { ServerEvent } from "../app/lib/chat-types.ts";

export function createChatServer(options: {
  secret?: string;
  token?: string;
  fetch?: typeof fetch;
}) {
  const clients = new Set<WebSocket>();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 24 * 1024 });
  const send = (socket: WebSocket, event: ServerEvent) => {
    if (socket.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify(event));
  };
  const hub = new ChatHub({
    ...options,
    onChange: () => {
      for (const socket of clients)
        send(socket, { type: "snapshot", conversations: hub.list() });
    },
  });
  let webhookQueue: Promise<void> = Promise.resolve();

  function receiveBatch(events: Parameters<ChatHub["receive"]>[0][]) {
    const task = webhookQueue.then(async () => {
      for (const event of events) {
        if (event && typeof event.type === "string") await hub.receive(event);
      }
    });
    webhookQueue = task.catch(() => {});
    return task;
  }

  function connect(socket: WebSocket) {
    clients.add(socket);
    socket.once("close", () => clients.delete(socket));
    socket.on("error", () => {});
    send(socket, { type: "snapshot", conversations: hub.list() });
    socket.on("message", (data) => {
      void (async () => {
        let requestId: string | undefined;
        try {
          const command = JSON.parse(data.toString());
          requestId =
            typeof command.requestId === "string"
              ? command.requestId
              : undefined;
          if (command.type === "read" && typeof command.userId === "string")
            hub.markRead(command.userId);
          else if (
            command.type === "send" &&
            typeof command.userId === "string" &&
            typeof command.text === "string" &&
            requestId
          ) {
            await hub.send(command.userId, command.text, requestId);
            send(socket, { type: "sent", requestId });
          } else throw new Error("รูปแบบคำสั่งไม่ถูกต้อง");
        } catch (error) {
          send(socket, {
            type: "error",
            requestId,
            message:
              error instanceof SyntaxError
                ? "รูปแบบคำสั่งไม่ถูกต้อง"
                : error instanceof Error
                  ? error.message
                  : "ไม่สามารถทำรายการได้",
          });
        }
      })();
    });
  }
  wss.on("connection", connect);

  function upgrade(request: IncomingMessage, socket: Duplex, head: Buffer) {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    if (path !== "/api/ws") return false;
    // Browser-only, same-origin admin socket; reject cross-site socket connections.
    let allowed = false;
    try {
      allowed =
        new URL(request.headers.origin ?? "").host === request.headers.host;
    } catch {
      /* reject */
    }
    if (!allowed) {
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return true;
    }
    wss.handleUpgrade(request, socket, head, (client) =>
      wss.emit("connection", client, request),
    );
    return true;
  }

  function json(response: ServerResponse, status: number, body: unknown) {
    response.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    response.end(JSON.stringify(body));
  }

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    if (path === "/api/conversations") {
      if (request.method !== "GET") {
        json(response, 405, { error: "Method not allowed" });
        return true;
      }
      const conversations = hub.list();
      json(response, 200, {
        mode: "live",
        conversations,
        total: conversations.length,
      });
      return true;
    }
    if (path !== "/api/line/webhook") return false;
    if (request.method !== "POST") {
      json(response, 405, { error: "Method not allowed" });
      return true;
    }
    if (!options.secret) {
      json(response, 503, { error: "LINE_CHANNEL_SECRET is not configured" });
      return true;
    }
    try {
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of request) {
        length += chunk.length;
        if (length > 1024 * 1024) {
          json(response, 413, { error: "Payload too large" });
          return true;
        }
        chunks.push(Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks);
      const header = request.headers["x-line-signature"];
      if (
        !verifySignature(
          raw,
          typeof header === "string" ? header : undefined,
          options.secret,
        )
      ) {
        json(response, 401, { error: "Invalid signature" });
        return true;
      }
      let payload;
      try {
        payload = JSON.parse(raw.toString("utf8"));
      } catch {
        json(response, 400, { error: "Invalid JSON" });
        return true;
      }
      if (!payload || !Array.isArray(payload.events)) {
        json(response, 400, { error: "Invalid events" });
        return true;
      }
      // Serialize webhook batches to keep one-process message state consistent.
      await receiveBatch(payload.events);
      json(response, 200, { ok: true });
    } catch {
      json(response, 500, { error: "Unable to process webhook" });
    }
    return true;
  }

  function close() {
    for (const socket of clients) socket.terminate();
    wss.close();
  }
  return { handle, upgrade, close, hub, connect, receiveBatch };
}
