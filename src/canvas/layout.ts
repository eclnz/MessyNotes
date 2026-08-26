import type { Item } from "../core/model";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  textX: number;
}

export const WIDTH: Record<Item["kind"], number> = { note: 206, task: 228, milestone: 252 };
export const FONT: Record<Item["kind"], string> = {
  note: "13px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  task: "13px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  milestone: "600 14px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
};
export const LINE_H = 18;
const PAD_X = 13;
const PAD_TOP = 12;
const PAD_BOTTOM = 12;

const cache = new Map<string, Box>();

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines.slice(0, 5) : [""];
}

export function layoutItem(ctx: CanvasRenderingContext2D, item: Item): Box {
  const key = `${item.id}|${item.kind}|${item.text}|${item.due ?? ""}|${item.pos[0]},${item.pos[1]}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const w = WIDTH[item.kind];
  const textX = item.kind === "note" ? PAD_X : PAD_X + 20;
  ctx.font = FONT[item.kind];
  const lines = wrap(ctx, item.text, w - textX - PAD_X);
  const h = Math.max(46, PAD_TOP + lines.length * LINE_H + PAD_BOTTOM + (item.due ? 16 : 0));

  const box: Box = { x: item.pos[0], y: item.pos[1], w, h, lines, textX };
  cache.set(key, box);
  return box;
}

export const clearLayoutCache = () => cache.clear();
