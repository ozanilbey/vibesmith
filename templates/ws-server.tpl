// Created by create-claude-app for decision pe.realtime=websocket. See DECISIONS.md.
// A separate WebSocket process (`npm run ws`), so hosting is a long-running container. Sockets
// authenticate with the same session cookie as HTTP; never trust a user id from the payload.
import { createServer, type IncomingMessage } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";

// Not read from lib/env.ts: this process runs outside Next. Change here and in the hosting config.
const PORT = 3001;
const SESSION_COOKIE = "better-auth.session_token";

interface Principal {
  userId: string;
}

/**
 * Resolve the session from the upgrade request's cookies. Stub: it only checks the cookie is
 * present. Replace the body with a call to auth.api.getSession({ headers }) from lib/auth.ts
 * (or a direct session-table lookup) before shipping.
 */
async function authenticate(request: IncomingMessage): Promise<Principal | null> {
  const cookie = request.headers.cookie ?? "";
  const token = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!token) return null;
  return { userId: "unverified" };
}

const clients = new Map<WebSocket, Principal>();

export function broadcast(message: unknown, except?: WebSocket): void {
  const payload = JSON.stringify(message);
  for (const [socket] of clients) {
    if (socket !== except && socket.readyState === socket.OPEN) socket.send(payload);
  }
}

const server = createServer((_, response) => {
  response.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
});
const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", async (request, socket, head) => {
  const principal = await authenticate(request);
  if (!principal) {
    socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(request, socket, head, (ws) => {
    clients.set(ws, principal);
    ws.on("message", (raw) => {
      broadcast({ from: principal.userId, data: raw.toString() }, ws);
    });
    ws.on("close", () => clients.delete(ws));
  });
});

server.listen(PORT, () => {
  // Written to stdout directly: logging through the console is a lint error when structured
  // logging is on, and this process runs outside Next without lib/log.ts.
  process.stdout.write(`ws server listening on :${PORT}\n`);
});
