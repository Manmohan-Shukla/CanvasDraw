import { Tool } from "@/@types/ToolType";
import getExistingShapes from "./http";
import { Shape } from "@/@types/ShapeType";
import createShape from "@/components/Shape/Shape";

interface Point {
  x: number;
  y: number;
}

interface EraseStroke {
  kind: "erase";
  points: Point[];
  strokeWidth: number;
}

type ColoredShape = Shape & {
  color?: string;
};

type CanvasItem = ColoredShape | EraseStroke;

function isEraseStroke(item: CanvasItem): item is EraseStroke {
  return (item as EraseStroke).kind === "erase";
}

export class GameClass {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private items: CanvasItem[] = [];
  private currentEraseStroke: EraseStroke | null = null;
  private roomId: string;
  private socket: WebSocket;
  private clicked = false;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private width = 5;
  private color = "#ffffff";
  private isEraser = false;
  private selected: Tool = "rectangle";

  constructor(canvas: HTMLCanvasElement, roomId: string, socket: WebSocket) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.roomId = roomId;
    this.socket = socket;

    this.init();
    this.initHandler();
    this.initMouseHandler();
  }

  async init() {
    const existingShapes = await getExistingShapes(this.roomId);
    this.items = existingShapes;
    this.clearCanvas();
  }

  destroy() {
    this.canvas.removeEventListener("mousedown", this.mouseDownHandler);
    this.canvas.removeEventListener("mouseup", this.mouseUpHandler);
    this.canvas.removeEventListener("mousemove", this.mouseMoveHandler);
  }

  private drawShape(shape: ColoredShape) {
    this.ctx.save();
    this.ctx.lineWidth = shape.strokeWidth;
    this.ctx.strokeStyle = shape.color || this.color || "#ffffff";

    if (shape.type === "rectangle" || shape.type === "square") {
      this.ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
    } else if (shape.type === "circle") {
      this.ctx.beginPath();
      this.ctx.arc(shape.centerX, shape.centerY, shape.radius, 0, Math.PI * 2);
      this.ctx.stroke();
      this.ctx.closePath();
    } else if (shape.type === "triangle") {
      const [p1, p2, p3] = shape.points;
      this.ctx.beginPath();
      this.ctx.moveTo(p1.x, p1.y);
      this.ctx.lineTo(p2.x, p2.y);
      this.ctx.lineTo(p3.x, p3.y);
      this.ctx.closePath();
      this.ctx.stroke();
    }

    this.ctx.restore();
  }

  private drawEraseStroke(stroke: EraseStroke) {
    if (stroke.points.length === 0) return;

    this.ctx.save();
    this.ctx.globalCompositeOperation = "destination-out";
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.lineWidth = Math.max(8, stroke.strokeWidth * 2);
    this.ctx.strokeStyle = "rgba(0,0,0,1)";
    this.ctx.fillStyle = "rgba(0,0,0,1)";

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, this.ctx.lineWidth / 2, 0, Math.PI * 2);
      this.ctx.fill();
    } else {
      this.ctx.beginPath();
      this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        this.ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      this.ctx.stroke();
    }

    this.ctx.restore();
  }

  private mouseDownHandler = (e: MouseEvent) => {
    this.clicked = true;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (this.isEraser) {
      this.currentEraseStroke = {
        kind: "erase",
        points: [{ x: e.clientX, y: e.clientY }],
        strokeWidth: this.width,
      };
    }
  };

  private mouseMoveHandler = (e: MouseEvent) => {
    if (!this.clicked) return;

    if (this.isEraser && this.currentEraseStroke) {
      this.currentEraseStroke.points.push({ x: e.clientX, y: e.clientY });
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.clearCanvas();
      this.drawEraseStroke(this.currentEraseStroke);
      return;
    }

    this.clearCanvas();
    const shape = createShape(
      this.startX,
      this.startY,
      e.clientX,
      e.clientY,
      this.selected,
      this.width
    ) as ColoredShape | null;

    if (shape) {
      shape.color = this.color;
      this.drawShape(shape);
    }
  };

  private mouseUpHandler = (e: MouseEvent) => {
    if (!this.clicked) return;
    this.clicked = false;

    if (this.isEraser) {
      const finishedErase = this.currentEraseStroke;
      this.currentEraseStroke = null;

      if (finishedErase && finishedErase.points.length > 0) {
        this.items.push(finishedErase);
        this.socket.send(
          JSON.stringify({
            type: "chat",
            message: JSON.stringify({ eraseStroke: finishedErase }),
            roomId: this.roomId,
          })
        );
      }

      this.clearCanvas();
      return;
    }

    const shape = createShape(
      this.startX,
      this.startY,
      e.clientX,
      e.clientY,
      this.selected,
      this.width
    ) as ColoredShape | null;

    if (!shape) {
      this.clearCanvas();
      return;
    }

    shape.color = this.color;
    this.items.push(shape);

    this.socket.send(
      JSON.stringify({
        type: "chat",
        message: JSON.stringify({ shape }),
        roomId: this.roomId,
      })
    );

    this.clearCanvas();
  };

  private initHandler() {
    this.socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === "chat") {
        const parsed = JSON.parse(message.message);
        if (parsed.shape) {
          this.items.push(parsed.shape);
          this.clearCanvas();
        } else if (parsed.eraseStroke) {
          this.items.push(parsed.eraseStroke);
          this.clearCanvas();
        }
      }
    };
  }

  setTool(tool: Tool) {
    this.selected = tool;
  }

  setColor(color: string) {
    this.color = color;
    this.isEraser = false;
  }

  setEraser(enabled: boolean) {
    this.isEraser = enabled;
    if (!enabled) {
      this.currentEraseStroke = null;
    }
  }

  private clearCanvas() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.fillStyle = "rgba(0,0,0)";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    for (const item of this.items) {
      if (isEraseStroke(item)) {
        this.drawEraseStroke(item);
      } else {
        this.drawShape(item);
      }
    }
  }

  private initMouseHandler() {
    this.canvas.addEventListener("mousedown", this.mouseDownHandler);
    this.canvas.addEventListener("mouseup", this.mouseUpHandler);
    this.canvas.addEventListener("mousemove", this.mouseMoveHandler);
  }

  public strokeWidth(e: number) {
    this.width = Number(e);
    this.ctx.lineWidth = this.width;
  }
}
