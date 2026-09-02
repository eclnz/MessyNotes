import { useEffect, useMemo, useRef, useState } from "react";
import { T, projectColor } from "../canvas/theme";
import { type Granularity, type LayoutMode, type LayoutResult, solve } from "../core/layout";
import { NOW, loadSeed } from "../ui/seed";
import { adapt } from "./adapt";

// A harness for SPEC 5.6, not a product surface: it renders exactly what the engine
// returns, over the real example vault, so the four acceptance criteria can be seen
// and not only measured.

const MODES: LayoutMode[] = ["time-spring", "time-grid", "spring"];
const GRAINS: Granularity[] = ["day", "week", "month"];

export function LayoutLab() {
  const seed = useMemo(() => loadSeed(), []);
  const graph = useMemo(() => adapt(seed.items), [seed]);
  const projects = useMemo(() => new Map(seed.projects.map((p) => [p.id, p])), [seed]);

  const [mode, setMode] = useState<LayoutMode>("time-spring");
  const [granularity, setGranularity] = useState<Granularity>("day");
  const ref = useRef<HTMLCanvasElement>(null);

  const { result, elapsed } = useMemo((): { result: LayoutResult; elapsed: number } => {
    const start = performance.now();
    const r = solve({
      nodes: graph.nodes,
      edges: graph.edges,
      options: { now: NOW, mode, granularity },
    });
    return { result: r, elapsed: performance.now() - start };
  }, [graph, mode, granularity]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    draw(canvas, graph, result, projects);
  }, [graph, result, projects]);

  return (
    <div className="lab">
      <header className="lab-bar">
        <span className="lab-title">layout lab</span>
        {MODES.map((m) => (
          <button
            type="button"
            key={m}
            className={mode === m ? "on" : ""}
            onClick={() => setMode(m)}
          >
            {m}
          </button>
        ))}
        <span className="lab-sep" />
        {GRAINS.map((g) => (
          <button
            type="button"
            key={g}
            className={granularity === g ? "on" : ""}
            onClick={() => setGranularity(g)}
          >
            {g}
          </button>
        ))}
        <span className="lab-stats">
          {graph.nodes.length} nodes · {result.clusters.length} clusters · {result.columns.length}{" "}
          columns · {result.stats.iterations} iters ·{" "}
          {result.stats.settled ? "settled" : "UNSETTLED"} · {elapsed.toFixed(1)} ms
        </span>
      </header>
      <canvas ref={ref} className="lab-canvas" />
    </div>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  graph: ReturnType<typeof adapt>,
  result: LayoutResult,
  projects: Map<string, { hue: number; name: string }>,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const vw = canvas.clientWidth;
  const vh = canvas.clientHeight;
  canvas.width = vw * dpr;
  canvas.height = vh * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, vw, vh);

  const places = [...result.placements.values()];
  if (places.length === 0) return;
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of places) {
    const n = byId.get(p.id);
    if (!n) continue;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x + n.width);
    minY = Math.min(minY, p.y - n.height / 2);
    maxY = Math.max(maxY, p.y + n.height / 2);
  }
  const pad = 40;
  const zoom = Math.min((vw - pad * 2) / (maxX - minX), (vh - pad * 2) / (maxY - minY), 1);
  const ox = pad - minX * zoom + (vw - pad * 2 - (maxX - minX) * zoom) / 2;
  const oy = pad - minY * zoom + (vh - pad * 2 - (maxY - minY) * zoom) / 2;
  const sx = (x: number) => x * zoom + ox;
  const sy = (y: number) => y * zoom + oy;

  // Column guides, so the date axis is visible as an axis.
  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 1;
  for (const c of result.columns) {
    ctx.beginPath();
    ctx.moveTo(sx(c.x) - 6 * zoom, 0);
    ctx.lineTo(sx(c.x) - 6 * zoom, vh);
    ctx.stroke();
    if (c.kind !== "date") {
      ctx.fillStyle = T.faint;
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(c.kind, sx(c.x) + 2, 14);
    }
  }

  for (const e of graph.edges) {
    const a = result.placements.get(e.from);
    const b = result.placements.get(e.to);
    const na = byId.get(e.from);
    const nb = byId.get(e.to);
    if (!a || !b || !na || !nb) continue;
    ctx.strokeStyle = e.rel === "dependency" ? T.edge : T.faint;
    ctx.globalAlpha = e.rel === "dependency" ? 0.9 : 0.35;
    ctx.lineWidth = e.rel === "dependency" ? 1.3 : 1;
    ctx.setLineDash(e.rel === "dependency" ? [] : [2, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(a.x + na.width / 2), sy(a.y));
    ctx.lineTo(sx(b.x + nb.width / 2), sy(b.y));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  for (const p of places) {
    const n = byId.get(p.id);
    if (!n) continue;
    const w = n.width * zoom;
    const h = n.height * zoom;
    const x = sx(p.x);
    const y = sy(p.y) - h / 2;
    const hue = n.project ? projects.get(n.project)?.hue : undefined;
    ctx.fillStyle = n.kind === "note" ? "#FBFCFC" : T.card;
    ctx.strokeStyle = T.cardBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4 * zoom);
    ctx.fill();
    ctx.stroke();
    if (hue !== undefined) {
      ctx.fillStyle = projectColor(hue);
      ctx.fillRect(x, y, 3 * zoom, h);
    }

    const label = graph.labels.get(p.id);
    if (label && zoom > 0.28) {
      ctx.fillStyle = n.kind === "note" ? T.muted : T.ink;
      ctx.font = `${11 * zoom}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      const room = Math.floor((w - 16 * zoom) / (5.6 * zoom));
      const text = label.length > room ? `${label.slice(0, Math.max(0, room - 1))}…` : label;
      ctx.fillText(text, x + 9 * zoom, y + h / 2);
    }
  }
}
