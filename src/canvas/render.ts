import type { Item, Project } from "../core/model";
import type { Tier } from "../core/settle";
import { type Camera, toScreen } from "./camera";
import { type Box, FONT, LINE_H } from "./layout";
import type { Scene } from "./scene";
import { T, projectColor } from "./theme";

export interface DrawState {
  items: Item[];
  scene: Scene;
  cam: Camera;
  matched: Set<string> | null;
  selected: string | null;
  projects: Map<string, Project>;
  tier: (id: string) => Tier;
  weightOf: (id: string) => number;
  now: string;
}

const DOT_ZOOM = 0.42;

export function draw(canvas: HTMLCanvasElement, s: DrawState): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const vw = canvas.clientWidth;
  const vh = canvas.clientHeight;
  if (canvas.width !== vw * dpr || canvas.height !== vh * dpr) {
    canvas.width = vw * dpr;
    canvas.height = vh * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, vw, vh);
  drawGrid(ctx, s.cam, vw, vh);

  const visible = s.items.filter((i) => s.tier(i.id) !== "settled" || matches(s, i.id));
  const alphaOf = (id: string) => (s.matched === null || s.matched.has(id) ? 1 : 0.3);

  drawEdges(ctx, s, visible, vw, vh, alphaOf);

  if (s.cam.zoom < DOT_ZOOM) {
    for (const item of visible) drawDot(ctx, s, item, vw, vh, alphaOf(item.id));
  } else {
    for (const item of visible) {
      const box = s.scene.boxes.get(item.id);
      if (box) drawCard(ctx, s, item, box, vw, vh, alphaOf(item.id));
    }
  }
  ctx.globalAlpha = 1;
}

const matches = (s: DrawState, id: string) => s.matched === null || s.matched.has(id);

function drawGrid(ctx: CanvasRenderingContext2D, cam: Camera, vw: number, vh: number) {
  const step = 44 * cam.zoom;
  if (step < 14) return;
  const ox = (((vw / 2 - cam.x * cam.zoom) % step) + step) % step;
  const oy = (((vh / 2 - cam.y * cam.zoom) % step) + step) % step;
  ctx.fillStyle = T.grid;
  for (let x = ox; x < vw; x += step) {
    for (let y = oy; y < vh; y += step) ctx.fillRect(x, y, 1.4, 1.4);
  }
}

function centre(box: Box, cam: Camera, vw: number, vh: number): [number, number] {
  return toScreen(cam, vw, vh, box.x + box.w / 2, box.y + box.h / 2);
}

function drawEdges(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  items: Item[],
  vw: number,
  vh: number,
  alphaOf: (id: string) => number,
) {
  const ids = new Set(items.map((i) => i.id));
  ctx.lineCap = "round";
  for (const item of items) {
    const from = s.scene.boxes.get(item.id);
    if (!from) continue;
    for (const link of item.links) {
      if (!ids.has(link.to)) continue;
      const to = s.scene.boxes.get(link.to);
      if (!to) continue;
      const [x1, y1] = centre(from, s.cam, vw, vh);
      const [x2, y2] = centre(to, s.cam, vw, vh);

      ctx.globalAlpha = Math.min(alphaOf(item.id), alphaOf(link.to)) * 0.95;
      ctx.setLineDash([]);
      ctx.strokeStyle = T.edge;
      ctx.lineWidth = 1.4;
      if (link.type === "blocks") {
        ctx.strokeStyle = T.edgeBlocks;
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.6;
      } else if (link.type === "evidence-for") {
        ctx.setLineDash([2, 4]);
        ctx.lineWidth = 1.2;
      } else if (link.type === "relates-to") {
        ctx.globalAlpha *= 0.5;
        ctx.setLineDash([2, 6]);
      }

      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const bend = Math.min(38, Math.hypot(x2 - x1, y2 - y1) * 0.16);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx + bend * 0.3, my - bend, x2, y2);
      ctx.stroke();

      if (link.type === "blocks") {
        ctx.setLineDash([]);
        const a = Math.atan2(y2 - my, x2 - mx);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 9 * Math.cos(a - 0.4), y2 - 9 * Math.sin(a - 0.4));
        ctx.lineTo(x2 - 9 * Math.cos(a + 0.4), y2 - 9 * Math.sin(a + 0.4));
        ctx.closePath();
        ctx.fillStyle = T.edgeBlocks;
        ctx.fill();
      }
    }
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  item: Item,
  vw: number,
  vh: number,
  alpha: number,
) {
  const box = s.scene.boxes.get(item.id);
  if (!box) return;
  const [x, y] = centre(box, s.cam, vw, vh);
  const w = s.weightOf(item.id);
  const r = Math.max(2.2, Math.min(7, 2 + w * 0.7));
  const p = item.project ? s.projects.get(item.project) : undefined;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p ? projectColor(p.hue) : T.faint;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (item.kind === "milestone") {
    ctx.strokeStyle = p ? projectColor(p.hue, 32) : T.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r + 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  s: DrawState,
  item: Item,
  box: Box,
  vw: number,
  vh: number,
  alpha: number,
) {
  const [x, y] = toScreen(s.cam, vw, vh, box.x, box.y);
  const z = s.cam.zoom;
  const w = box.w * z;
  const h = box.h * z;
  const done = item.status === "done";
  const parked = item.status === "parked";
  const settled = s.tier(item.id) === "settled";
  const project = item.project ? s.projects.get(item.project) : undefined;
  const hue = project ? projectColor(project.hue) : T.faint;

  ctx.globalAlpha = alpha * (done || parked || settled ? 0.62 : 1);

  ctx.save();
  ctx.shadowColor = T.shadow;
  ctx.shadowBlur = 10 * z;
  ctx.shadowOffsetY = 2 * z;
  ctx.fillStyle = item.kind === "note" ? "#FBFCFC" : T.card;
  roundRect(ctx, x, y, w, h, 6 * z);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = item.kind === "milestone" ? hue : T.cardBorder;
  ctx.lineWidth = (item.kind === "milestone" ? 1.6 : 1) * z;
  roundRect(ctx, x, y, w, h, 6 * z);
  ctx.stroke();

  // project stripe
  if (project) {
    ctx.save();
    roundRect(ctx, x, y, w, h, 6 * z);
    ctx.clip();
    ctx.fillStyle = hue;
    ctx.globalAlpha = ctx.globalAlpha * (item.kind === "note" ? 0.55 : 1);
    ctx.fillRect(x, y, 3.2 * z, h);
    ctx.restore();
  }

  const px = 13 * z;
  const markY = y + 16 * z;

  if (item.kind === "task") {
    const size = 11 * z;
    const bx = x + px + 1 * z;
    const by = markY - size / 2;
    ctx.lineWidth = 1.3 * z;
    ctx.strokeStyle = done ? T.accent : T.faint;
    roundRect(ctx, bx, by, size, size, 2.5 * z);
    if (done) {
      ctx.fillStyle = T.accent;
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.7 * z;
      ctx.beginPath();
      ctx.moveTo(bx + size * 0.24, by + size * 0.52);
      ctx.lineTo(bx + size * 0.44, by + size * 0.72);
      ctx.lineTo(bx + size * 0.78, by + size * 0.28);
      ctx.stroke();
    } else {
      ctx.stroke();
    }
  } else if (item.kind === "milestone") {
    const r = 5.5 * z;
    const cx = x + px + 6 * z;
    ctx.fillStyle = hue;
    ctx.beginPath();
    ctx.moveTo(cx, markY - r);
    ctx.lineTo(cx + r, markY);
    ctx.lineTo(cx, markY + r);
    ctx.lineTo(cx - r, markY);
    ctx.closePath();
    ctx.fill();
  }

  ctx.font = FONT[item.kind].replace(/\d+px/, (m) => `${Number.parseFloat(m) * z}px`);
  ctx.fillStyle = item.kind === "note" ? T.muted : T.ink;
  ctx.textBaseline = "middle";
  let ty = y + 20 * z;
  for (const line of box.lines) {
    ctx.fillText(line, x + box.textX * z, ty);
    if (done) {
      const tw = ctx.measureText(line).width;
      ctx.strokeStyle = T.faint;
      ctx.lineWidth = 1 * z;
      ctx.beginPath();
      ctx.moveTo(x + box.textX * z, ty);
      ctx.lineTo(x + box.textX * z + tw, ty);
      ctx.stroke();
    }
    ty += LINE_H * z;
  }

  if (item.due) {
    const overdue = !done && Date.parse(item.due) < Date.parse(s.now);
    ctx.font = `${10.5 * z}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = overdue ? T.overdue : T.faint;
    const label = item.due.slice(5).replace("-", "/");
    ctx.fillText(overdue ? `overdue ${label}` : `due ${label}`, x + box.textX * z, y + h - 14 * z);
  }

  if (parked) {
    ctx.font = `${10 * z}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = T.faint;
    ctx.fillText("parked", x + w - 46 * z, y + h - 14 * z);
  }

  if (item.pinned) {
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.arc(x + w - 10 * z, y + 10 * z, 3 * z, 0, Math.PI * 2);
    ctx.fill();
  }

  if (s.selected === item.id) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 8 * z);
    ctx.stroke();
  }
}
