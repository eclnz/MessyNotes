import type { ItemState } from "../core/derived";
import { objectIdOf } from "../core/layout";
import { type Project, type VaultObject, dateOf, titleOf } from "../core/objects";
import type { ArrowPolicy } from "../core/views";
import type { Scene } from "../scene/build";
import { type Camera, toScreen } from "./camera";
import { BACKDROP_ALPHA, T, WAITING_ALPHA, projectColor } from "./theme";

// SPEC 5, 16, 20.5 — drawing what the engine placed. Nothing here decides a position.

export interface DrawInput {
  scene: Scene;
  camera: Camera;
  byId: Map<string, VaultObject>;
  projects: Map<string, Project>;
  now: string;
  focus?: string;
  selected?: string;
  arrows: ArrowPolicy;
  /** SPEC 4.1 — link mode: sources pulse, chosen targets are numbered, nothing commits. */
  linking?: boolean;
  sources: string[];
  targets: string[];
}

/** Below this the plane reads as a graph: nodes collapse to dots (SPEC 5.2). */
const DOT_ZOOM = 0.42;
const DAY = 86_400_000;

export function draw(canvas: HTMLCanvasElement, input: DrawInput): void {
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

  const { scene, camera } = input;
  const sx = (x: number) => toScreen(camera, vw, vh, x, 0)[0];
  const sy = (y: number) => toScreen(camera, vw, vh, 0, y)[1];
  const z = camera.zoom;

  drawRegions(ctx, input, sx, sy, z);
  drawEdges(ctx, input, sx, sy, z);

  for (const node of scene.nodes) {
    const place = scene.layout.placements.get(node.id);
    const object = input.byId.get(objectIdOf(node.id));
    if (!place || !object) continue;
    const x = sx(place.x) - (node.width * z) / 2;
    const y = sy(place.y) - (node.height * z) / 2;
    drawObject(ctx, input, object, node.id, x, y, node.width * z, node.height * z, z);
  }
  if (input.linking) drawLinkPreview(ctx, input, sx, sy);
  ctx.globalAlpha = 1;
}

/** Dashed previews from every source to every chosen target. Nothing is committed. */
function drawLinkPreview(
  ctx: CanvasRenderingContext2D,
  input: DrawInput,
  sx: (x: number) => number,
  sy: (y: number) => number,
) {
  const at = (objectId: string) => {
    for (const node of input.scene.nodes) {
      if (objectIdOf(node.id) !== objectId) continue;
      const p = input.scene.layout.placements.get(node.id);
      if (p) return p;
    }
    return undefined;
  };
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = T.accent;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([5, 4]);
  for (const source of input.sources) {
    const a = at(source);
    if (!a) continue;
    for (const target of input.targets) {
      const b = at(target);
      if (!b) continue;
      ctx.beginPath();
      ctx.moveTo(sx(a.x), sy(a.y));
      ctx.lineTo(sx(b.x), sy(b.y));
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function alphaFor(input: DrawInput, objectId: string): number {
  const state = input.scene.derived.state.get(objectId);
  const base = input.scene.emphasised.has(objectId) ? 1 : BACKDROP_ALPHA;
  // SPEC 4.5 — waiting is dimmed and labelled, never prevented.
  if (state === "waiting") return base * WAITING_ALPHA;
  if (state === "done" || state === "passed" || state === "skipped") return base * 0.62;
  return base;
}

/** SPEC 5.5 — a region is a container drawn behind its members, nested regions inset. */
function drawRegions(
  ctx: CanvasRenderingContext2D,
  input: DrawInput,
  sx: (x: number) => number,
  sy: (y: number) => number,
  z: number,
) {
  for (const region of input.scene.regions) {
    const x = sx(region.x);
    const y = sy(region.y);
    const w = region.width * z;
    const h = region.height * z;
    const hue = projectColor(region.hue, 46, 40);
    ctx.globalAlpha = region.depth > 0 ? 0.5 : 0.34;
    ctx.fillStyle = T.region;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10 * z);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hue;
    ctx.lineWidth = (region.depth > 0 ? 0.8 : 1.2) * z;
    ctx.globalAlpha = region.depth > 0 ? 0.4 : 0.6;
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (z > 0.3) {
      ctx.fillStyle = hue;
      ctx.font = `600 ${11 * z}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(region.name, x + 12 * z, y + 13 * z);
      ctx.fillStyle = T.faint;
      ctx.font = `${10 * z}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillText(
        `${region.memberCount}`,
        x + 12 * z + ctx.measureText(region.name).width + 34 * z,
        y + 13 * z,
      );
    }
  }
}

function drawEdges(
  ctx: CanvasRenderingContext2D,
  input: DrawInput,
  sx: (x: number) => number,
  sy: (y: number) => number,
  z: number,
) {
  const { scene, arrows, focus } = input;
  const showConnections =
    arrows === "connections" ||
    arrows === "dependencies+connections" ||
    (arrows === "on-focus" && focus !== undefined);
  const showDependencies = arrows !== "connections";

  for (const edge of scene.edges) {
    const dependency = edge.rel === "dependency";
    if (dependency && !showDependencies) continue;
    if (!dependency && !showConnections && !touchesFocus(edge, focus)) continue;

    const a = scene.layout.placements.get(edge.from);
    const b = scene.layout.placements.get(edge.to);
    const na = scene.nodes.find((n) => n.id === edge.from);
    const nb = scene.nodes.find((n) => n.id === edge.to);
    if (!a || !b || !na || !nb) continue;

    const alpha = Math.min(
      alphaFor(input, objectIdOf(edge.from)),
      alphaFor(input, objectIdOf(edge.to)),
    );
    const x1 = sx(a.x);
    const y1 = sy(a.y);
    const x2 = sx(b.x);
    const y2 = sy(b.y);

    // SPEC 4.5, 19.6 — the warning compares dates, never screen positions.
    const conflict = dependency && prerequisiteLate(input, edge.from, edge.to);
    ctx.globalAlpha = alpha * (dependency ? 0.95 : 0.4);
    ctx.strokeStyle = conflict ? T.warning : dependency ? T.edge : T.faint;
    ctx.lineWidth = (dependency ? 1.4 : 1) * Math.max(z, 0.5);
    ctx.setLineDash(dependency ? [] : [2, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (dependency && z > 0.4) {
      // The arrow points from prerequisite to dependent: the direction work flows.
      const angle = Math.atan2(y1 - y2, x1 - x2);
      const head = 8 * z;
      ctx.fillStyle = conflict ? T.warning : T.edge;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(angle - 0.4), y1 - head * Math.sin(angle - 0.4));
      ctx.lineTo(x1 - head * Math.cos(angle + 0.4), y1 - head * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

const touchesFocus = (edge: { from: string; to: string }, focus?: string): boolean =>
  focus !== undefined && (objectIdOf(edge.from) === focus || objectIdOf(edge.to) === focus);

function prerequisiteLate(
  input: DrawInput,
  dependentNode: string,
  prerequisiteNode: string,
): boolean {
  const dependent = input.byId.get(objectIdOf(dependentNode));
  const prerequisite = input.byId.get(objectIdOf(prerequisiteNode));
  const a = dependent && dateOf(dependent);
  const b = prerequisite && dateOf(prerequisite);
  return Boolean(a && b && b > a);
}

function drawObject(
  ctx: CanvasRenderingContext2D,
  input: DrawInput,
  o: VaultObject,
  nodeId: string,
  x: number,
  y: number,
  w: number,
  h: number,
  z: number,
) {
  const { scene } = input;
  const state = scene.derived.state.get(o.id) ?? "clear";
  const alpha = alphaFor(input, o.id);
  const project = "project" in o && o.project ? input.projects.get(o.project) : undefined;
  const hue = project ? projectColor(project.hue) : T.faint;
  const pill = o.type === "person" || o.type === "location";

  if (z < DOT_ZOOM) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = project ? hue : T.faint;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, Math.max(2, 4 * z), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, pill ? h / 2 : 5 * z);
  ctx.fillStyle =
    o.type === "note" ? T.note : o.type === "event" ? T.event : pill ? T.pill : T.card;
  ctx.fill();
  ctx.strokeStyle = o.type === "event" ? T.accent : pill ? T.faint : T.border;
  ctx.lineWidth = (o.type === "event" ? 1.2 : 1) * z;
  ctx.stroke();

  if (project && !pill) {
    ctx.fillStyle = hue;
    ctx.fillRect(x, y, 3 * z, h);
  }

  let textX = x + 10 * z;
  if (o.type === "task") {
    const box = 10 * z;
    const bx = x + 9 * z;
    const by = y + 14 * z - box / 2;
    ctx.lineWidth = 1.2 * z;
    ctx.strokeStyle = state === "done" ? T.accent : T.faint;
    ctx.beginPath();
    ctx.roundRect(bx, by, box, box, 2 * z);
    if (state === "done") {
      ctx.fillStyle = T.accent;
      ctx.fill();
    } else {
      ctx.stroke();
    }
    textX = x + 24 * z;
  } else if (o.type === "event") {
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.arc(x + 15 * z, y + 14 * z, 3.4 * z, 0, Math.PI * 2);
    ctx.fill();
    textX = x + 24 * z;
  } else if (pill) {
    ctx.fillStyle = o.type === "person" ? T.muted : "transparent";
    ctx.strokeStyle = T.muted;
    ctx.lineWidth = 1.1 * z;
    ctx.beginPath();
    ctx.arc(x + 13 * z, y + h / 2, 3.2 * z, 0, Math.PI * 2);
    o.type === "person" ? ctx.fill() : ctx.stroke();
    textX = x + 22 * z;
  }

  // Title
  ctx.fillStyle = o.type === "note" ? T.muted : T.ink;
  ctx.font = `${o.type === "event" ? 600 : 400} ${11 * z}px ui-sans-serif, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  const label = titleOf(o);
  const room = Math.max(0, Math.floor((x + w - textX - 8 * z) / (5.5 * z)));
  const text = label.length > room ? `${label.slice(0, Math.max(0, room - 1))}…` : label;
  const titleY = pill ? y + h / 2 : y + 14 * z;
  ctx.fillText(text, textX, titleY);
  if (state === "done" || state === "didnt-happen") {
    ctx.strokeStyle = T.faint;
    ctx.lineWidth = 1 * z;
    ctx.beginPath();
    ctx.moveTo(textX, titleY);
    ctx.lineTo(textX + ctx.measureText(text).width, titleY);
    ctx.stroke();
  }

  drawFooter(ctx, input, o, state, x, y, w, h, textX, z);

  // SPEC 5.3 — a mirror says how many of it there are.
  const copies = scene.copies.get(o.id) ?? 1;
  if (copies > 1 && z > 0.5) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = T.faint;
    ctx.font = `${9 * z}px ui-monospace, SFMono-Regular, monospace`;
    ctx.fillText(`×${copies}`, x + w - 20 * z, y + h / 2);
  }

  const isSource = input.sources.includes(o.id);
  const targetIndex = input.targets.indexOf(o.id);
  const objectSelected = input.selected === o.id || input.sources.includes(o.id);
  const focused = input.focus === o.id;

  if (objectSelected || focused || isSource) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = T.accent;
    ctx.lineWidth = isSource ? 2.6 : focused ? 2.2 : 1.6;
    ctx.setLineDash(isSource && input.linking ? [6, 3] : []);
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, h + 6, (pill ? h / 2 : 7) * z + 3);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (targetIndex >= 0) {
    ctx.globalAlpha = 1;
    const r = 9;
    ctx.fillStyle = T.accent;
    ctx.beginPath();
    ctx.arc(x + w - 2, y - 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "600 10px ui-monospace, SFMono-Regular, monospace";
    ctx.textAlign = "center";
    ctx.fillText(String(targetIndex + 1), x + w - 2, y - 1);
    ctx.textAlign = "left";
  }
  ctx.globalAlpha = 1;
  void nodeId;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  input: DrawInput,
  o: VaultObject,
  state: ItemState,
  x: number,
  y: number,
  w: number,
  h: number,
  textX: number,
  z: number,
) {
  if (z < 0.55 || o.type === "person" || o.type === "location") return;
  const footY = y + h - 11 * z;
  ctx.font = `${9.5 * z}px ui-monospace, SFMono-Regular, monospace`;

  // SPEC 4.5 — "waiting on N", with the count of prerequisites not yet met.
  const waiting = input.scene.derived.waitingOn.get(o.id);
  if (waiting && waiting.length > 0) {
    ctx.fillStyle = T.muted;
    ctx.fillText(`waiting on ${waiting.length}`, textX, footY);
    return;
  }

  const when = dateOf(o);
  if (!when) {
    // SPEC 19.2 — an inferred position is not a date and must not look like one.
    if (o.type === "task") {
      ctx.fillStyle = T.faint;
      ctx.fillText("no date", textX, footY);
    }
    return;
  }

  const days = (Date.parse(when) - Date.parse(input.now)) / DAY;
  const overdue = input.scene.derived.overdue.has(o.id);
  // SPEC 16 — overdue red, today amber, within three days neutral-strong.
  ctx.fillStyle = overdue ? T.overdue : days < 1 ? T.today : days <= 3 ? T.ink : T.faint;
  const label = when.slice(5).replace("-", "/");
  const prefix =
    o.type === "event"
      ? state === "passed"
        ? "was"
        : "on"
      : overdue
        ? "overdue"
        : state === "done"
          ? "done"
          : "due";
  ctx.fillText(`${prefix} ${label}`, textX, footY);
  void w;
}
