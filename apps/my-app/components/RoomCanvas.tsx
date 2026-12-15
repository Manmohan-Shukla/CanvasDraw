"use client";

import { WS_URL } from "@/config";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Canvas } from "./Canvas";
import LoadingSpinner from "./LoadingSpinner";

function buildSocketUrl(baseUrl: string, token: string): string {
  const trimmed = (baseUrl || "").trim();
  if (!trimmed) {
    throw new Error("WS_URL is not configured");
  }

  // Supports both "wss://host" and "wss://host/?token="
  if (/[?&]token=$/i.test(trimmed)) {
    return `${trimmed}${encodeURIComponent(token)}`;
  }

  const normalizedBase = trimmed.replace(/\/+$/, "").replace(/\?.*$/, "");
  return `${normalizedBase}/?token=${encodeURIComponent(token)}`;
}

export function RoomCanvas({ roomId }: { roomId: string }) {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;

    setSocket(null);

    const token = localStorage.getItem("token");
    if (!token) {
      router.push("/login");
      return;
    }

    let ws: WebSocket;
    try {
      const socketUrl = buildSocketUrl(WS_URL, token);
      ws = new WebSocket(socketUrl);
    } catch (err) {
      console.error("[ws] invalid socket URL:", err);
      return;
    }

    ws.onopen = () => {
      setSocket(ws);
      ws.send(
        JSON.stringify({
          type: "join_room",
          roomId,
        })
      );
    };

    ws.onerror = (err) => {
      console.error("[ws] connection error:", err);
    };

    ws.onclose = (event) => {
      console.warn("[ws] closed:", event.code, event.reason);
      setSocket((prev) => (prev === ws ? null : prev));
    };

    return () => {
      ws.onopen = null;
      ws.onerror = null;
      ws.onclose = null;
      ws.close();
      setSocket((prev) => (prev === ws ? null : prev));
    };
  }, [roomId, router]);

  if (!socket) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-900">
        <LoadingSpinner variant="room" />
      </div>
    );
  }

  return (
    <div>
      <Canvas roomId={roomId} socket={socket} />
    </div>
  );
}
