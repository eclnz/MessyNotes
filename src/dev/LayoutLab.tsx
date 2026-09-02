import { useEffect, useMemo, useRef, useState } from "react";
import { T, projectColor } from "../canvas/theme";
import { type Granularity, type LayoutMode, type LayoutResult, solve } from "../core/layout";
import { type Project, type VaultObject, titleOf } from "../core/objects";
import { NOW } from "../ui/seed";
import { loadVault, toLayout } from "./vault";

// A harness for SPEC 5.6, not a product surface: it renders exactly what the engine
// returns, over the example vault, so the acceptance criteria can be seen and not only
// measured. Every object type in SPEC 2 draws differently so the mix is legible.

const MODES: LayoutMode[] = ["time-spring", "time-grid", "spring"];
const GRAINS: Granularity[] = ["day", "week", "month"];

export function LayoutLab() {
  const vault = useMemo(() => loadVault(), []);
  const graph = useMemo(() => toLayout(vault), [vault]);
  const projects = useMemo(
    () =>
      new Map(
        vault.objects.filter((o): o is Project => o.type === "project").map((p) => [p.id, p]),
      ),
    [vault],
  );

  const [mode, setMode] = useState<LayoutMode>("time-spring");
  const [granularity, setGranularity] = useState<Granularity>("week");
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
    if (canvas) draw(canvas, graph, result, projects);
  }, [graph, result, projects]);

  const counts = useMemo(() => {
    const tally = new Map<string, number>();
    for (const o of vault.objects) tally.set(o.type, (tally.get(o.type) ?? 0) + 1);
    return [...tally.entries()]
      .sort()
      .map(([k, v]) => `${v} ${k}`)
      .join(" · ");
  }, [vault]);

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
          {counts} · {result.clusters.length} clusters · {result.stats.iterations} iters ·{" "}
          {result.stats.settled ? "settled" : "UNSETTLED"} · {elapsed.toFixed(1)} ms
        </span>
      </header>
      <canvas ref={ref} className="lab-canvas" />
    </div>
  );
}

function draw(
  canvas: HTMLCanvasElement,
  graph: ReturnType<typeof toLayout>,
  result: LayoutResult,
  projects: Map<string, Project>,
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
  const sizes = new Map(graph.nodes.map((n) => [n.id, n]));

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of places) {
    const n = sizes.get(p.id);
    if (!n) continue;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x + n.width);
    minY = Math.min(minY, p.y - n.height / 2);
    maxY = Math.max(maxY, p.y + n.height / 2);
  }
  const pad = 44;
  const zoom = Math.min((vw - pad * 2) / (maxX - minX), (vh - pad * 2) / (maxY - minY), 1);
  const ox = pad - minX * zoom + (vw - pad * 2 - (maxX - minX) * zoom) / 2;
  const oy = pad - minY * zoom + (vh - pad * 2 - (maxY - minY) * zoom) / 2;
  const sx = (x: number) => x * zoom + ox;
  const sy = (y: number) => y * zoom + oy;

  ctx.strokeStyle = T.grid;
  ctx.lineWidth = 1;
  for (const c of result.columns) {
    ctx.beginPath();
    ctx.moveTo(sx(c.x) - 7 * zoom, 0);
    ctx.lineTo(sx(c.x) - 7 * zoom, vh);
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
    const na = sizes.get(e.from);
    const nb = sizes.get(e.to);
    if (!a || !b || !na || !nb) continue;
    const dependency = e.rel === "dependency";
    ctx.strokeStyle = dependency ? T.edge : T.faint;
    ctx.globalAlpha = dependency ? 0.95 : 0.3;
    ctx.lineWidth = dependency ? 1.4 : 1;
    ctx.setLineDash(dependency ? [] : [2, 4]);
    ctx.beginPath();
    ctx.moveTo(sx(a.x + na.width / 2), sy(a.y));
    ctx.lineTo(sx(b.x + nb.width / 2), sy(b.y));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  for (const p of places) {
    const n = sizes.get(p.id);
    const o = graph.byId.get(p.id);
    if (!n || !o) continue;
    drawObject(
      ctx,
      o,
      sx(p.x),
      sy(p.y) - (n.height * zoom) / 2,
      n.width * zoom,
      n.height * zoom,
      zoom,
      projects,
    );
  }
}

function drawObject(
  ctx: CanvasRenderingContext2D,
  o: VaultObject,
  x: number,
  y: number,
  w: number,
  h: number,
  zoom: number,
  projects: Map<string, Project>,
) {
  const project = "project" in o && o.project ? projects.get(o.project) : undefined;
  const hue = project ? projectColor(project.hue) : T.faint;
  const done = o.type === "task" && o.status === "done";
  const pill = o.type === "person" || o.type === "location";

  ctx.globalAlpha = done ? 0.55 : 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, (pill ? h / 2 : 4) * (pill ? 1 : zoom));
  ctx.fillStyle =
    o.type === "note" ? "#FBFCFC" : o.type === "event" ? "#F2F6F6" : pill ? "#EEF3F2" : T.card;
  ctx.fill();
  ctx.strokeStyle = o.type === "event" ? T.accent : pill ? T.faint : T.cardBorder;
  ctx.lineWidth = (o.type === "event" ? 1.3 : 1) * zoom;
  ctx.setLineDash(o.type === "event" && "durationDays" in o && o.durationDays ? [4, 3] : []);
  ctx.stroke();
  ctx.setLineDash([]);

  if (project && !pill) {
    ctx.fillStyle = hue;
    ctx.fillRect(x, y, 3 * zoom, h);
  }

  let textX = x + 9 * zoom;
  if (o.type === "task") {
    const s = 9 * zoom;
    ctx.strokeStyle = done ? T.accent : T.faint;
    ctx.lineWidth = 1.1 * zoom;
    ctx.strokeRect(x + 8 * zoom, y + h / 2 - s / 2, s, s);
    if (done) {
      ctx.fillStyle = T.accent;
      ctx.fillRect(x + 8 * zoom, y + h / 2 - s / 2, s, s);
    }
    textX = x + 21 * zoom;
  } else if (o.type === "event" || pill) {
    ctx.fillStyle = o.type === "event" ? T.accent : T.muted;
    ctx.beginPath();
    ctx.arc(x + 12 * zoom, y + h / 2, 3.2 * zoom, 0, Math.PI * 2);
    o.type === "location" ? ctx.stroke() : ctx.fill();
    textX = x + 21 * zoom;
  }

  if (zoom < 0.3) {
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = o.type === "note" ? T.muted : T.ink;
  ctx.font = `${o.type === "event" ? 600 : 400} ${10.5 * zoom}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const label = titleOf(o);
  const room = Math.floor((x + w - textX - 6 * zoom) / (5.4 * zoom));
  ctx.fillText(
    label.length > room ? `${label.slice(0, Math.max(0, room - 1))}…` : label,
    textX,
    y + h / 2,
  );
  ctx.globalAlpha = 1;
}
