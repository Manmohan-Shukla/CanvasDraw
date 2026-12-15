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

export interface TextShape {
  kind: "text";
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  fontSize: number;
}

type ColoredShape = Shape & {
  color?: string;
};

type CanvasItem = ColoredShape | EraseStroke | TextShape;

function isEraseStroke(item: CanvasItem): item is EraseStroke {
  return (item as EraseStroke).kind === "erase";
}

function isTextShape(item: CanvasItem): item is TextShape {
  return (item as TextShape).kind === "text";
}

export class GameClass {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private items: CanvasItem[] = [];
  private currentEraseStroke: EraseStroke | null = null;
  private roomId: string;
  private socket: WebSocket;

  private clicked = false;
  private isPanning = false;
  private panStartScreenX = 0;
  private panStartScreenY = 0;

  // World coordinates for shape creation
  private startX = 0;
  private startY = 0;

  // Camera state (world -> screen: screen = world * scale + pan)
  private panX = 0;
  private panY = 0;
  private scale = 1;
  private readonly minScale = 0.05;
  private readonly maxScale = 25;

  private width = 5;
  private color = "#ffffff";
  private isEraser = false;
  private selected: Tool = "rectangle";

  // Active floating text input overlay
  private activeTextInput: HTMLInputElement | null = null;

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
    this.removeActiveTextInput();
    this.canvas.removeEventListener("mousedown", this.mouseDownHandler);
    this.canvas.removeEventListener("mouseup", this.mouseUpHandler);
    this.canvas.removeEventListener("mousemove", this.mouseMoveHandler);
    this.canvas.removeEventListener("wheel", this.wheelHandler);
    this.canvas.removeEventListener("auxclick", this.preventMiddleClickDefault);
  }

  public onResize() {
    this.positionActiveTextInput();
    this.clearCanvas();
  }

  private screenToWorld(clientX: number, clientY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.panX) / this.scale,
      y: (sy - this.panY) / this.scale,
    };
  }

  private worldToScreen(worldX: number, worldY: number): Point {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + worldX * this.scale + this.panX,
      y: rect.top + worldY * this.scale + this.panY,
    };
  }

  public setZoom(nextScale: number, anchorClientX?: number, anchorClientY?: number) {
    const clamped = Math.max(this.minScale, Math.min(this.maxScale, nextScale));
    if (clamped === this.scale) return;

    const rect = this.canvas.getBoundingClientRect();
    const ax = anchorClientX !== undefined ? anchorClientX - rect.left : rect.width / 2;
    const ay = anchorClientY !== undefined ? anchorClientY - rect.top : rect.height / 2;

    const worldX = (ax - this.panX) / this.scale;
    const worldY = (ay - this.panY) / this.scale;

    this.scale = clamped;
    this.panX = ax - worldX * this.scale;
    this.panY = ay - worldY * this.scale;

    this.positionActiveTextInput();
    this.clearCanvas();
  }

  public zoomBy(factor: number) {
    this.setZoom(this.scale * factor);
  }

  public resetView() {
    this.panX = 0;
    this.panY = 0;
    this.scale = 1;
    this.positionActiveTextInput();
    this.clearCanvas();
  }

  private drawGrid() {
    const baseGridSize = 40;
    const scaledGrid = baseGridSize * this.scale;
    if (scaledGrid < 10) return;

    const startX = ((this.panX % scaledGrid) + scaledGrid) % scaledGrid;
    const startY = ((this.panY % scaledGrid) + scaledGrid) % scaledGrid;

    this.ctx.save();
    this.ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    this.ctx.lineWidth = 1;

    this.ctx.beginPath();
    for (let x = startX; x < this.canvas.width; x += scaledGrid) {
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.canvas.height);
    }
    for (let y = startY; y < this.canvas.height; y += scaledGrid) {
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.canvas.width, y);
    }
    this.ctx.stroke();
    this.ctx.restore();
  }

  private drawShape(shape: ColoredShape) {
    this.ctx.save();
    this.ctx.lineWidth = shape.strokeWidth ?? this.width ?? 5;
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
    this.ctx.globalCompositeOperation = "source-over";
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.lineWidth = Math.max(8, stroke.strokeWidth * 2);
    this.ctx.strokeStyle = "#000000";
    this.ctx.fillStyle = "#000000";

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

  private drawTextShape(textItem: TextShape) {
    this.ctx.save();
    this.ctx.font = `${textItem.fontSize}px sans-serif`;
    this.ctx.fillStyle = textItem.color || "#ffffff";
    this.ctx.textBaseline = "top";
    this.ctx.fillText(textItem.text, textItem.x, textItem.y);
    this.ctx.restore();
  }

  private openTextInputAt(worldX: number, worldY: number) {
    this.removeActiveTextInput();

    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Type and press Enter...";
    input.style.position = "fixed";
    input.style.zIndex = "50";
    input.style.background = "rgba(17, 24, 39, 0.92)";
    input.style.color = this.color;
    input.style.border = "1px solid #fbbf24";
    input.style.borderRadius = "4px";
    input.style.padding = "2px 6px";
    input.style.outline = "none";
    input.dataset.worldX = String(worldX);
    input.dataset.worldY = String(worldY);

    const fontSize = Math.max(14, this.width * 4);
    input.dataset.fontSize = String(fontSize);

    document.body.appendChild(input);
    this.activeTextInput = input;
    this.positionActiveTextInput();
    input.focus();

    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;

      const value = input.value.trim();
      const wx = Number(input.dataset.worldX);
      const wy = Number(input.dataset.worldY);
      const fs = Number(input.dataset.fontSize) || 20;

      this.removeActiveTextInput();

      if (!value) return;

      const textShape: TextShape = {
        kind: "text",
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        x: wx,
        y: wy,
        text: value,
        color: this.color,
        fontSize: fs,
      };

      this.items.push(textShape);
      this.socket.send(
        JSON.stringify({
          type: "chat",
          message: JSON.stringify({ textShape }),
          roomId: this.roomId,
        })
      );
      this.clearCanvas();
    };

    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        commit();
      } else if (ev.key === "Escape") {
        committed = true;
        this.removeActiveTextInput();
      }
    });

    input.addEventListener("blur", commit);
  }

  private positionActiveTextInput() {
    if (!this.activeTextInput) return;
    const wx = Number(this.activeTextInput.dataset.worldX);
    const wy = Number(this.activeTextInput.dataset.worldY);
    const fs = Number(this.activeTextInput.dataset.fontSize) || 20;
    const screenPos = this.worldToScreen(wx, wy);

    this.activeTextInput.style.left = `${screenPos.x}px`;
    this.activeTextInput.style.top = `${screenPos.y}px`;
    this.activeTextInput.style.fontSize = `${Math.max(10, fs * this.scale)}px`;
  }

  private removeActiveTextInput() {
    if (this.activeTextInput && this.activeTextInput.parentNode) {
      this.activeTextInput.parentNode.removeChild(this.activeTextInput);
    }
    this.activeTextInput = null;
  }

  private wheelHandler = (e: WheelEvent) => {
    e.preventDefault();

    const zoomIntensity = 0.0015;
    const zoomFactor = Math.exp(-e.deltaY * zoomIntensity);
    this.setZoom(this.scale * zoomFactor, e.clientX, e.clientY);
  };

  private preventMiddleClickDefault = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault();
  };

  private mouseDownHandler = (e: MouseEvent) => {
    if (e.button === 1) {
      this.isPanning = true;
      this.panStartScreenX = e.clientX - this.panX;
      this.panStartScreenY = e.clientY - this.panY;
      return;
    }

    if (e.button !== 0) return;

    const worldPt = this.screenToWorld(e.clientX, e.clientY);

    if (this.selected === "text" && !this.isEraser) {
      this.openTextInputAt(worldPt.x, worldPt.y);
      return;
    }

    this.clicked = true;
    this.startX = worldPt.x;
    this.startY = worldPt.y;

    if (this.isEraser) {
      this.currentEraseStroke = {
        kind: "erase",
        points: [worldPt],
        strokeWidth: this.width,
      };
    }
  };

  private mouseMoveHandler = (e: MouseEvent) => {
    if (this.isPanning) {
      this.panX = e.clientX - this.panStartScreenX;
      this.panY = e.clientY - this.panStartScreenY;
      this.positionActiveTextInput();
      this.clearCanvas();
      return;
    }

    if (!this.clicked) return;

    const worldPt = this.screenToWorld(e.clientX, e.clientY);

    if (this.isEraser && this.currentEraseStroke) {
      this.currentEraseStroke.points.push(worldPt);
      this.clearCanvas();
      this.drawEraseStroke(this.currentEraseStroke);
      return;
    }

    if (this.selected === "text") return;

    const shapeTool: "rectangle" | "circle" | "triangle" =
      this.selected === "square" ? "rectangle" : this.selected;

    this.clearCanvas();
    const shape = createShape(
      this.startX,
      this.startY,
      worldPt.x,
      worldPt.y,
      shapeTool,
      this.width
    ) as ColoredShape | null;

    if (shape) {
      shape.color = this.color;
      this.drawShape(shape);
    }
  };

  private mouseUpHandler = (e: MouseEvent) => {
    if (this.isPanning && e.button === 1) {
      this.isPanning = false;
      return;
    }

    if (!this.clicked) return;
    this.clicked = false;

    const worldPt = this.screenToWorld(e.clientX, e.clientY);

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

    if (this.selected === "text") return;

    const shapeTool: "rectangle" | "circle" | "triangle" =
      this.selected === "square" ? "rectangle" : this.selected;

    const shape = createShape(
      this.startX,
      this.startY,
      worldPt.x,
      worldPt.y,
      shapeTool,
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
        } else if (parsed.textShape) {
          this.items.push(parsed.textShape);
          this.clearCanvas();
        }
      }
    };
  }

  public setTool(tool: Tool) {
    this.selected = tool;
    if (tool === "text") {
      this.isEraser = false;
    }
  }

  public setColor(color: string) {
    this.color = color;
    this.isEraser = false;
  }

  public setEraser(enabled: boolean) {
    this.isEraser = enabled;
    if (!enabled) {
      this.currentEraseStroke = null;
    }
  }

  private clearCanvas() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.fillStyle = "#000000";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this.drawGrid();

    this.ctx.setTransform(this.scale, 0, 0, this.scale, this.panX, this.panY);

    for (const item of this.items) {
      if (isEraseStroke(item)) {
        this.drawEraseStroke(item);
      } else if (isTextShape(item)) {
        this.drawTextShape(item);
      } else {
        this.drawShape(item);
      }
    }
  }

  private initMouseHandler() {
    this.canvas.addEventListener("mousedown", this.mouseDownHandler);
    this.canvas.addEventListener("mouseup", this.mouseUpHandler);
    this.canvas.addEventListener("mousemove", this.mouseMoveHandler);
    this.canvas.addEventListener("wheel", this.wheelHandler, { passive: false });
    this.canvas.addEventListener("auxclick", this.preventMiddleClickDefault);
  }

  public strokeWidth(e: number) {
    this.width = Number(e);
    this.ctx.lineWidth = this.width;
  }
}
