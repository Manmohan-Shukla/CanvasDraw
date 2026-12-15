export type Shape =
  | {
      type: "rectangle" | "square";
      x: number;
      y: number;
      width: number;
      height: number;
      strokeWidth: number;
      color?: string;
    }
  | {
      type: "circle";
      centerX: number;
      centerY: number;
      radius: number;
      strokeWidth: number;
      color?: string;
    }
  | {
      type: "triangle";
      points: { x: number; y: number }[];
      strokeWidth: number;
      color?: string;
    }
  | {
      type: "text";
      id: string;
      x: number;
      y: number;
      text: string;
      fontSize: number;
      strokeWidth?: number;
      color?: string;
    };
