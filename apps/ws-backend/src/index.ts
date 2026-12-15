import { WebSocketServer, WebSocket } from "ws";
import jwt, { JwtPayload } from "jsonwebtoken";
//@ts-ignore
import { prismaClient } from "@repo/db/db";
//@ts-ignore
import { JWT_SECRET } from "@repo/backend-common/config";

const port = Number(process.env.PORT) || 8080;
const secret = process.env.JWT_SECRET || JWT_SECRET;
const wss = new WebSocketServer({ port });

interface User {
  ws: WebSocket;
  rooms: string[];
  userId: string;
}

const users: User[] = [];

function checkUser(token: string): string | null {
  if (!token || !secret) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    if (typeof decoded === "string" || !decoded) {
      return null;
    }

    const id = decoded.userId ?? decoded.id ?? decoded.sub;
    return id ? String(id) : null;
  } catch (e) {
    console.error("JWT verification failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

wss.on("connection", function connection(ws, request) {
  const url = request.url ?? "/";
  const queryString = url.includes("?") ? url.split("?")[1] : "";
  const queryParams = new URLSearchParams(queryString);
  const rawToken = queryParams.get("token") || "";
  const token = rawToken.replace(/^Bearer\s+/i, "").trim();
  const userId = checkUser(token);

  if (!userId) {
    ws.close(1008, "Unauthorized");
    return;
  }

  const currentUser: User = {
    userId,
    rooms: [],
    ws,
  };
  users.push(currentUser);

  ws.on("close", () => {
    const idx = users.indexOf(currentUser);
    if (idx !== -1) {
      users.splice(idx, 1);
    }
  });

  ws.on("message", async function message(data) {
    let parsedData: any;
    try {
      const raw = typeof data === "string" ? data : data.toString();
      parsedData = JSON.parse(raw);
    } catch {
      ws.send(JSON.stringify({ type: "error", message: "Invalid JSON payload" }));
      return;
    }

    if (parsedData.type === "join_room") {
      const roomId = String(parsedData.roomId ?? "").trim();
      if (!roomId || roomId === "undefined" || roomId === "null") {
        ws.send(JSON.stringify({ type: "error", message: "Invalid roomId" }));
        return;
      }
      if (!currentUser.rooms.includes(roomId)) {
        currentUser.rooms.push(roomId);
      }
      ws.send(JSON.stringify({ type: "joined_room", roomId }));
      return;
    }

    if (parsedData.type === "leave_room") {
      const roomId = String(parsedData.roomId ?? "").trim();
      currentUser.rooms = currentUser.rooms.filter((x) => x !== roomId);
      ws.send(JSON.stringify({ type: "left_room", roomId }));
      return;
    }

    if (parsedData.type === "chat") {
      const roomIdStr = String(parsedData.roomId ?? "").trim();
      const numericRoomId = Number(roomIdStr);
      const chatMessage = parsedData.message;

      if (!roomIdStr || !Number.isFinite(numericRoomId) || typeof chatMessage !== "string") {
        ws.send(JSON.stringify({ type: "error", message: "Invalid roomId or message" }));
        return;
      }

      try {
        await prismaClient.chat.create({
          data: {
            roomId: numericRoomId,
            message: chatMessage,
            userId: currentUser.userId,
          },
        });

        const payload = JSON.stringify({
          type: "chat",
          message: chatMessage,
          roomId: roomIdStr,
          userId: currentUser.userId,
        });

        users.forEach((user) => {
          if (user.ws.readyState === WebSocket.OPEN && user.rooms.includes(roomIdStr)) {
            user.ws.send(payload);
          }
        });
      } catch (err) {
        console.error("Error saving/broadcasting chat:", err);
        ws.send(JSON.stringify({ type: "error", message: "Failed to send message" }));
      }
    }
  });
});

console.log(`WebSocket server listening on port ${port}`);