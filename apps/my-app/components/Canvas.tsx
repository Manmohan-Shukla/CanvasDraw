"use client";

import { useEffect, useRef, useState } from "react";
import TopBar from "./LandingPage/TopBar";
import ColorCard from "./ColorElement/ColorCard";
import { Tool } from "@/@types/ToolType";
import { GameClass } from "@/draw/GameClass";

export function Canvas({
  roomId,
  socket,
}: {
  roomId: string;
  socket: WebSocket;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selected, setSelected] = useState<Tool>("circle");
  const [game, setGame] = useState<GameClass | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const g = new GameClass(canvas, roomId, socket);
    setGame(g);

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      g.onResize?.();
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      g.destroy();
      setGame(null);
    };
  }, [roomId, socket]);

  useEffect(() => {
    if (!game) return;
    game.setTool(selected);
  }, [selected, game]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-900">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <TopBar selected={selected} setSelected={setSelected} />
      {game && <ColorCard game={game} />}
    </div>
  );
}
