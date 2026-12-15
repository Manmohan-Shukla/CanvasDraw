import type { IncomingMessage } from "http";
import { WebSocketServer, WebSocket } from "ws";
import jwt, { JwtPayload } from "jsonwebtoken";
// @ts-ignore
import { prismaClient } from "@repo/db/db";
// @ts-ignore
import { JWT_SECRET } from "@repo/backend-common/config";

process.on("uncaughtException", (err) => {
  console.error("[fatal] uncaughtException:", err);
});

process.on("unhandledRejection", (reason) => {
  console.error("[fatal] unhandledRejection:", reason);
});

const port = Number(process.env.PORT) || 8080;
const secret = (process.env.JWT_SECRET || JWT_SECRET || "").trim();

if (!secret) {
  console.warn("[warn] JWT_SECRET is not set; all token checks will fail.");
}
if (!process.env.DATABASE_URL) {
  console.warn("[warn] DATABASE_URL is not set; database writes will fail.");
}

interface User {
  ws: WebSocket;
  rooms: Set<string>;
  userId: string;
}

const users = new Set<User>();

function removeUser(user: User): void {
  users.delete(user);
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }
  try {
    ws.send(JSON.stringify(payload));
  } catch (err) {
    console.error("[ws] send failed:", err);
  }
}

function extractToken(request: IncomingMessage): string {
  const requestUrl = request.url || "";
  const queryIndex = requestUrl.indexOf("?");
  let rawToken = "";

  if (queryIndex !== -1) {
    const params = new URLSearchParams(requestUrl.slice(queryIndex + 1));
    rawToken = params.get("token") || "";
  }

  if (!rawToken) {
    const headerToken = request.headers["token"];
    if (typeof headerToken === "string") {
      rawToken = headerToken;
    } else if (typeof request.headers["authorization"] === "string") {
      rawToken = request.headers["authorization"];
    }
  }

  return rawToken.replace(/^Bearer\s+/i, "").trim();
}

function checkUser(token: string): string | null {
  if (!token || !secret) {
    return null;
  }
  try {
    const decoded = jwt.verify(token, secret) as JwtPayload | string;
    if (!decoded || typeof decoded === "string") {
      return null;
    }
    const rawId = decoded.userId ?? decoded.id ?? decoded.sub;
    const id = rawId !== undefined && rawId !== null ? String(rawId).trim() : "";
    return id || null;
  } catch (err) {
    console.error(
      "[auth] JWT verification failed:",
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

function normalizeRoomId(rawRoomId: unknown): string | null {
  if (rawRoomId === undefined || rawRoomId === null) {
    return null;
  }
  const roomId = String(rawRoomId).trim();
  if (!roomId || roomId === "undefined" || roomId === "null") {
    return null;
  }
  return roomId;
}

function broadcastToRoom(roomId: string, payload: Record<string, unknown>): void {
  const serialized = JSON.stringify(payload);
  for (const user of users) {
    if (user.ws.readyState === WebSocket.OPEN && user.rooms.has(roomId)) {
      try {
        user.ws.send(serialized);
      } catch (err) {
        console.error("[broadcast] failed for user:", user.userId, err);
      }
    }
  }
}

const wss = new WebSocketServer({ port });

const heartbeat = setInterval(() => {
  for (const user of users) {
    if (user.ws.readyState !== WebSocket.OPEN) {
      user.rooms.clear();
      removeUser(user);
      continue;
    }
    try {
      user.ws.ping();
    } catch {
      user.rooms.clear();
      user.ws.terminate();
      removeUser(user);
    }
  }
}, 25000);

wss.on("close", () => {
  clearInterval(heartbeat);
});

wss.on("error", (err) => {
  console.error("[wss] server error:", err);
});

wss.on("connection", function onConnection(ws: WebSocket, request: IncomingMessage) {
  const token = extractToken(request);
  const userId = checkUser(token);

  if (!userId) {
    try {
      ws.close(1008, "Unauthorized");
    } catch {
      ws.terminate();
    }
    return;
  }

  const currentUser: User = {
    ws,
    rooms: new Set<string>(),
    userId,
  };
  users.add(currentUser);

  const cleanup = () => {
    currentUser.rooms.clear();
    removeUser(currentUser);
  };

  ws.on("close", cleanup);
  ws.on("error", (err) => {
    console.error("[ws] client socket error:", err);
    cleanup();
  });

  ws.on("message", async function onMessage(rawData) {
    let parsed: Record<string, unknown>;
    try {
      const text = typeof rawData === "string" ? rawData : rawData.toString("utf8");
      const value = JSON.parse(text);
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        safeSend(ws, { type: "error", message: "Payload must be a JSON object" });
        return;
      }
      parsed = value as Record<string, unknown>;
    } catch {
      safeSend(ws, { type: "error", message: "Invalid JSON payload" });
      return;
    }

    const eventType = typeof parsed.type === "string" ? parsed.type.trim() : "";

    if (!eventType) {
      safeSend(ws, { type: "error", message: "Missing message type" });
      return;
    }

    try {
      if (eventType === "join_room") {
        const roomId = normalizeRoomId(parsed.roomId);
        if (!roomId) {
          safeSend(ws, { type: "error", message: "Invalid roomId" });
          return;
        }
        currentUser.rooms.add(roomId);
        safeSend(ws, { type: "joined_room", roomId });
        return;
      }

      if (eventType === "leave_room") {
        const roomId = normalizeRoomId(parsed.roomId);
        if (!roomId) {
          safeSend(ws, { type: "error", message: "Invalid roomId" });
          return;
        }
        currentUser.rooms.delete(roomId);
        safeSend(ws, { type: "left_room", roomId });
        return;
      }

      if (eventType === "chat") {
        const roomId = normalizeRoomId(parsed.roomId);
        const numericRoomId = roomId ? Number(roomId) : NaN;
        const chatMessage = parsed.message;

        if (
          !roomId ||
          !Number.isInteger(numericRoomId) ||
          numericRoomId <= 0 ||
          typeof chatMessage !== "string" ||
          !chatMessage.trim()
        ) {
          safeSend(ws, { type: "error", message: "Invalid roomId, message, or user" });
          return;
        }

        const numericUserId = Number(currentUser.userId);
        const dbUserId =
          Number.isSafeInteger(numericUserId) && String(numericUserId) === currentUser.userId
            ? numericUserId
            : currentUser.userId;

        await prismaClient.chat.create({
          data: {
            roomId: numericRoomId,
            message: chatMessage,
            userId: dbUserId as never,
          },
        });

        broadcastToRoom(roomId, {
          type: "chat",
          message: chatMessage,
          roomId,
          userId: currentUser.userId,
        });
        return;
      }

      safeSend(ws, { type: "error", message: `Unsupported message type: ${eventType}` });
    } catch (err) {
      console.error(`[ws] error handling "${eventType}":`, err);
      safeSend(ws, { type: "error", message: `Failed to process ${eventType}` });
    }
  });
});

console.log(`WebSocket server listening on port ${port}`);
