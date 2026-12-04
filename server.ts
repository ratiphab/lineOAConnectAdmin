import { createServer } from "node:http";
import next from "next";
import nextEnv from "@next/env";
import { getChatRuntime } from "./server/chat-runtime.ts";

const dev = !process.argv.includes("--production");
// The running server loads env; credentials are never printed or sent to the browser.
nextEnv.loadEnvConfig(process.cwd(), dev);
const port = Number(process.env.PORT ?? 3100);
const hostname = process.env.HOSTNAME_BIND ?? "127.0.0.1";
const { chat } = getChatRuntime();
const server = createServer(async (request, response) => {
  try {
    if (!(await chat.handle(request, response)))
      await handleNext(request, response);
  } catch {
    if (!response.headersSent) response.writeHead(500);
    response.end("Internal server error");
  }
});
// Isolate Next.js hot-reload upgrade listeners from the chat WebSocket handler.
const nextUpgradeServer = createServer();
const app = next({ dev, hostname, port, httpServer: nextUpgradeServer });
const handleNext = app.getRequestHandler();
await app.prepare();
server.on("upgrade", (request, socket, head) => {
  if (!chat.upgrade(request, socket, head))
    nextUpgradeServer.emit("upgrade", request, socket, head);
});
server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(
    error.code === "EADDRINUSE"
      ? `Port ${port} is already in use. Set PORT to another port.`
      : "Unable to start server.",
  );
  process.exit(1);
});
server.listen(port, hostname, () =>
  console.log(`LINE OA chat: http://${hostname}:${port}`),
);
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, () => {
    chat.close();
    server.close();
    void app.close().finally(() => process.exit(0));
  });
}
