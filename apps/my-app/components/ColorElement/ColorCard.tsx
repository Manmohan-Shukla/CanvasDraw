"use client";

import ColorCarousel from "./ColorCarousel";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { GameClass } from "@/draw/GameClass";
import { useState } from "react";

export interface GameProps {
  game: GameClass;
}

type ErasableGame = GameClass & {
  setColor?: (color: string) => void;
  setStrokeColor?: (color: string) => void;
  setEraser?: (enabled: boolean) => void;
  setEraserMode?: (enabled: boolean) => void;
};

export default function ColorCard({ game }: GameProps) {
  const erasableGame = game as ErasableGame;
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [selectedColor, setSelectedColor] = useState("#ffffff");
  const [isEraserActive, setIsEraserActive] = useState(false);

  const handleChange = (value: number[]) => {
    const width = value[0];
    setStrokeWidth(width);
    game.strokeWidth(width);
  };

  const handleSelectColor = (color: string) => {
    setSelectedColor(color);
    setIsEraserActive(false);
    erasableGame.setEraser?.(false);
    erasableGame.setEraserMode?.(false);
    erasableGame.setColor?.(color);
    erasableGame.setStrokeColor?.(color);
  };

  const handleToggleEraser = () => {
    setIsEraserActive((prev) => {
      const next = !prev;
      erasableGame.setEraser?.(next);
      erasableGame.setEraserMode?.(next);
      return next;
    });
  };

  return (
    <div className="absolute w-48 left-10 top-80">
      <Card className="bg-gray-800 border-none text-white rounded-xl">
        <CardContent className="pt-4">
          <Slider
            id="strokeWidth"
            min={1}
            max={20}
            value={[strokeWidth]}
            onValueChange={handleChange}
          />
        </CardContent>
        <CardFooter>
          <ColorCarousel
            selectedColor={selectedColor}
            onSelectColor={handleSelectColor}
            isEraserActive={isEraserActive}
            onToggleEraser={handleToggleEraser}
          />
        </CardFooter>
      </Card>
    </div>
  );
}
