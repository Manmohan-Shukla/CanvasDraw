"use client";

import { Eraser } from "lucide-react";

interface ColorOption {
  swatchClass: string; // Tailwind bg-* class for the button swatch
  strokeColor: string; // Actual canvas/SVG stroke color value
  label: string;
}

const COLOR_OPTIONS: ColorOption[] = [
  { swatchClass: "bg-white", strokeColor: "#ffffff", label: "White" },
  { swatchClass: "bg-blue-500", strokeColor: "#3b82f6", label: "Blue" },
  { swatchClass: "bg-red-500", strokeColor: "#ef4444", label: "Red" },
  { swatchClass: "bg-green-500", strokeColor: "#22c55e", label: "Green" },
  { swatchClass: "bg-black", strokeColor: "#000000", label: "Black" },
];

interface ColorButtonProps {
  option: ColorOption;
  isSelected: boolean;
  onSelect: (strokeColor: string) => void;
}

function ColorButton({ option, isSelected, onSelect }: ColorButtonProps) {
  return (
    <button
      type="button"
      aria-label={`Select ${option.label} stroke color`}
      aria-pressed={isSelected}
      onClick={() => onSelect(option.strokeColor)}
      className={`rounded-full ${option.swatchClass} w-5 h-5 transition-transform cursor-pointer hover:scale-110 ${
        isSelected
          ? "ring-2 ring-amber-400 ring-offset-2 ring-offset-gray-800 scale-110"
          : ""
      }`}
    />
  );
}

interface ColorCarouselProps {
  selectedColor: string;
  onSelectColor: (color: string) => void;
  isEraserActive?: boolean;
  onToggleEraser?: () => void;
}

export default function ColorCarousel({
  selectedColor,
  onSelectColor,
  isEraserActive = false,
  onToggleEraser,
}: ColorCarouselProps) {
  const handleColorClick = (color: string) => {
    if (isEraserActive && onToggleEraser) {
      onToggleEraser();
    }
    onSelectColor(color);
  };

  return (
    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-gray-800">
      {COLOR_OPTIONS.map((option) => (
        <ColorButton
          key={option.strokeColor}
          option={option}
          isSelected={!isEraserActive && selectedColor === option.strokeColor}
          onSelect={handleColorClick}
        />
      ))}

      {onToggleEraser && (
        <>
          <div className="h-4 w-px bg-gray-600 mx-0.5" />
          <button
            type="button"
            aria-label="Toggle freehand eraser"
            aria-pressed={isEraserActive}
            onClick={onToggleEraser}
            title="Freehand Eraser"
            className={`flex items-center justify-center rounded-md p-1 transition-colors cursor-pointer ${
              isEraserActive
                ? "bg-amber-400 text-black ring-2 ring-amber-300"
                : "text-gray-200 hover:bg-gray-700 hover:text-white"
            }`}
          >
            <Eraser className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}
