import { findClusters } from "./clusters";
import {
  type Cluster,
  DEFAULTS,
  type LayoutEdge,
  type LayoutNode,
  type LayoutOptions,
  type LayoutResult,
  type Placement,
} from "./types";

// SPEC 5 — force-directed placement in both axes. With no time axis to carry reading
// order, a chain's left-to-right flow is held by a directional force instead: a
// prerequisite is pulled one step to the left of whatever depends on it.

export interface SolveInput {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  options?: Partial<LayoutOptions>;
  /** Seeds positions and, with `only`, is copied verbatim for untouched clusters. */
  previous?: LayoutResult;
  /** Re-solve just these clusters; everything else keeps its previous placement exactly. */
  only?: ReadonlySet<string>;
}

interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rest position: where this node was seeded. */
  hx: number;
  hy: number;
  w: number;
  h: number;
  cluster: number;
  project: string;
  frozen: boolean;
}

export function solve(input: SolveInput): LayoutResult {
  const opts: LayoutOptions = { ...DEFAULTS, ...input.options };
  const { nodes, edges } = input;
  const clusters = findClusters(nodes, edges);
  const index = new Map(nodes.map((n, i) => [n.id, i]));

  const depth = chainDepths(nodes, edges);
  const bodies = seed(nodes, clusters, depth, opts, input, index);

  const frozen = frozenIds(input, clusters);
  for (const [id, i] of index) {
    const body = bodies[i];
    if (body) body.frozen = frozen.has(id);
  }

  const stats = relax(bodies, edges, index, clusters, opts);
  separate(bodies, opts);

  const placements = new Map<string, Placement>();
  nodes.forEach((node, i) => {
    const b = bodies[i];
    if (!b) return;
    placements.set(node.id, { id: node.id, x: b.x, y: b.y, depth: depth.get(node.id) ?? 0 });
  });

  // SPEC 5.2 — only affected clusters re-solve; unaffected nodes do not move at all.
  if (input.only && input.previous) {
    for (const c of clusters) {
      if (input.only.has(c.id)) continue;
      for (const id of c.members) {
        const prev = input.previous.placements.get(id);
        if (prev) placements.set(id, { ...prev });
      }
    }
  }

  return { placements, clusters, stats };
}

function frozenIds(input: SolveInput, clusters: Cluster[]): Set<string> {
  const out = new Set<string>();
  if (!input.only || !input.previous) return out;
  for (const c of clusters) {
    if (input.only.has(c.id)) continue;
    for (const m of c.members) out.add(m);
  }
  return out;
}

/**
 * How far along its chain a node sits: 0 with no prerequisites, otherwise one past the
 * deepest of them. This is what replaces the date as the source of horizontal order.
 */
export function chainDepths(nodes: LayoutNode[], edges: LayoutEdge[]): Map<string, number> {
  const known = new Set(nodes.map((n) => n.id));
  const prerequisites = new Map<string, string[]>();
  for (const e of edges) {
    if (e.rel !== "dependency" || !known.has(e.from) || !known.has(e.to)) continue;
    prerequisites.set(e.from, [...(prerequisites.get(e.from) ?? []), e.to]);
  }

  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const of = (id: string): number => {
    const cached = depth.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0; // defensive: commands refuse cycles (SPEC 4.2)
    visiting.add(id);
    let best = 0;
    for (const p of prerequisites.get(id) ?? []) best = Math.max(best, of(p) + 1);
    visiting.delete(id);
    depth.set(id, best);
    return best;
  };
  for (const n of nodes) of(n.id);
  return depth;
}

/**
 * A deterministic starting arrangement: each chain laid out left to right by depth, and
 * chains packed onto shelves in cluster order. The solver then only refines, which keeps
 * the result stable and the iteration count low.
 */
function seed(
  nodes: LayoutNode[],
  clusters: Cluster[],
  depth: Map<string, number>,
  opts: LayoutOptions,
  input: SolveInput,
  index: Map<string, number>,
): Body[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const bodies: Body[] = nodes.map((n) => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hx: 0,
    hy: 0,
    w: n.width,
    h: n.height,
    cluster: 0,
    project: n.project ?? "",
    frozen: false,
  }));
  const position = new Map<string, { x: number; y: number }>();

  const SHELF_WIDTH = 2800;
  let shelfX = 0;
  let shelfY = 0;
  let shelfHeight = 0;

  clusters.forEach((cluster, ci) => {
    const lanes = new Map<number, number>();
    let width = 0;
    let height = 0;
    const local = new Map<string, { x: number; y: number }>();

    for (const id of cluster.members) {
      const node = byId.get(id);
      if (!node) continue;
      const d = depth.get(id) ?? 0;
      const lane = lanes.get(d) ?? 0;
      lanes.set(d, lane + 1);
      const x = d * opts.chainStep;
      const y = lane * (node.height + opts.gap + 14);
      local.set(id, { x, y });
      width = Math.max(width, x + node.width);
      height = Math.max(height, y + node.height);
      const i = index.get(id);
      const body = i === undefined ? undefined : bodies[i];
      if (body) body.cluster = ci;
    }

    if (shelfX > 0 && shelfX + width > SHELF_WIDTH) {
      shelfX = 0;
      shelfY += shelfHeight + opts.gap * 4;
      shelfHeight = 0;
    }
    for (const [id, p] of local) position.set(id, { x: shelfX + p.x, y: shelfY + p.y });
    shelfX += width + opts.gap * 4;
    shelfHeight = Math.max(shelfHeight, height);
  });

  // A node in no chain — a person, a location, a loose note — has no shape of its own to
  // seed, and its own shelf slot can be a long way from what it connects to. Left there,
  // the connection spring drags the chain head across the canvas to meet it. So park it
  // beside its neighbours before the solve begins.
  const connected = new Map<string, string[]>();
  for (const e of input.edges) {
    if (e.rel !== "connection") continue;
    connected.set(e.from, [...(connected.get(e.from) ?? []), e.to]);
    connected.set(e.to, [...(connected.get(e.to) ?? []), e.from]);
  }
  const singletons = new Set(
    clusters.filter((c) => c.members.length === 1).flatMap((c) => c.members),
  );
  for (const id of singletons) {
    const near = (connected.get(id) ?? []).filter((n) => !singletons.has(n));
    if (near.length === 0) continue;
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (const n of near) {
      const p = position.get(n);
      if (!p) continue;
      sx += p.x;
      sy += p.y;
      count += 1;
    }
    if (count > 0) position.set(id, { x: sx / count - opts.chainStep * 0.7, y: sy / count + 92 });
  }

  nodes.forEach((node, i) => {
    const body = bodies[i];
    if (!body) return;
    const prev = input.previous?.placements.get(node.id);
    const seeded = position.get(node.id) ?? { x: 0, y: 0 };
    body.x = prev?.x ?? seeded.x + node.width / 2;
    body.y = prev?.y ?? seeded.y + node.height / 2;
    body.hx = seeded.x + node.width / 2;
    body.hy = seeded.y + node.height / 2;
  });
  return bodies;
}

function relax(
  bodies: Body[],
  edges: LayoutEdge[],
  index: Map<string, number>,
  clusters: Cluster[],
  opts: LayoutOptions,
): LayoutResult["stats"] {
  const n = bodies.length;
  const fx = new Array<number>(n).fill(0);
  const fy = new Array<number>(n).fill(0);

  const anchors = clusters.map((c) => {
    let sx = 0;
    let sy = 0;
    let count = 0;
    for (const m of c.members) {
      const b = bodies[index.get(m) ?? -1];
      if (!b) continue;
      sx += b.hx;
      sy += b.hy;
      count += 1;
    }
    return count > 0 ? { x: sx / count, y: sy / count } : { x: 0, y: 0 };
  });

  let iterations = 0;
  let residual = Number.POSITIVE_INFINITY;
  let temperature = 1;

  for (; iterations < opts.maxIterations; iterations++) {
    fx.fill(0);
    fy.fill(0);

    for (const e of edges) {
      const i = index.get(e.from);
      const j = index.get(e.to);
      if (i === undefined || j === undefined) continue;
      const a = bodies[i];
      const b = bodies[j];
      if (!a || !b) continue;
      const k = e.rel === "dependency" ? opts.kDep : opts.kConn;

      // Both ends of a link want to sit on the same line.
      const dy = b.y - a.y;
      fy[i] = (fy[i] ?? 0) + k * dy;
      fy[j] = (fy[j] ?? 0) - k * dy;

      if (e.rel === "dependency") {
        // The prerequisite belongs one step to the left. This force is the only thing
        // keeping a chain readable now that the axis is gone.
        const error = a.x - b.x - opts.chainStep;
        fx[i] = (fx[i] ?? 0) - opts.kFlow * error;
        fx[j] = (fx[j] ?? 0) + opts.kFlow * error;
      } else {
        const dx = b.x - a.x;
        fx[i] = (fx[i] ?? 0) + k * dx;
        fx[j] = (fx[j] ?? 0) - k * dx;
      }
    }

    repel(bodies, fx, fy, opts);

    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (!b) continue;
      const anchor = anchors[b.cluster];
      if (anchor) {
        fx[i] = (fx[i] ?? 0) + opts.kCluster * (anchor.x - b.x) * 0.12;
        fy[i] = (fy[i] ?? 0) + opts.kCluster * (anchor.y - b.y) * 0.12;
      }
      // Every node has a rest position, so one in no chain cannot drift forever.
      fx[i] = (fx[i] ?? 0) + opts.kHome * (b.hx - b.x);
      fy[i] = (fy[i] ?? 0) + opts.kHome * (b.hy - b.y);
    }

    // SPEC 5.5 — containment stays structural, as it was with the axis: clusters are
    // ordered by project and seeded onto consecutive shelves, so a project's chains are
    // already neighbours. A centroid force on top of that only compresses them into
    // each other, which is what pulled chains out of shape when it was tried.

    // Cooling is what makes termination a property of the loop rather than a hope.
    // A 2-D solve has far more ways to trade one overlap for another than the old
    // one-dimensional one did, and without it the system trades them forever.
    temperature *= opts.cooling;

    residual = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (!b || b.frozen) continue;
      b.vx = (b.vx + (fx[i] ?? 0) * opts.dt) * opts.damping;
      b.vy = (b.vy + (fy[i] ?? 0) * opts.dt) * opts.damping;
      const cap = opts.maxStep * temperature;
      const sx = clamp(b.vx * opts.dt, cap);
      const sy = clamp(b.vy * opts.dt, cap);
      b.x += sx;
      b.y += sy;
      residual = Math.max(residual, Math.abs(sx), Math.abs(sy));
    }
    if (residual < opts.epsilon) return { iterations: iterations + 1, settled: true, residual };
  }
  return { iterations, settled: false, residual };
}

const clamp = (v: number, cap: number): number => Math.max(-cap, Math.min(cap, v));

/** Repulsion through a uniform grid, so only nearby pairs are ever considered. */
function repel(bodies: Body[], fx: number[], fy: number[], opts: LayoutOptions) {
  const cell = opts.repelRadius;
  const buckets = new Map<string, number[]>();
  bodies.forEach((b, i) => {
    const key = `${Math.floor(b.x / cell)},${Math.floor(b.y / cell)}`;
    buckets.set(key, [...(buckets.get(key) ?? []), i]);
  });

  bodies.forEach((a, i) => {
    const cx = Math.floor(a.x / cell);
    const cy = Math.floor(a.y / cell);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        for (const j of buckets.get(`${cx + ox},${cy + oy}`) ?? []) {
          if (j <= i) continue;
          const b = bodies[j];
          if (!b) continue;
          // Normalised by the space each pair actually needs, so a wide card and a small
          // pill repel by the right amount rather than the same amount.
          const nx = (a.x - b.x) / ((a.w + b.w) / 2 + opts.gap);
          const ny = (a.y - b.y) / ((a.h + b.h) / 2 + opts.gap);
          const dist = Math.hypot(nx, ny);
          if (dist >= 1.4) continue;
          const push = Math.min(
            opts.repel * 0.05,
            (opts.repel * (1.4 - dist)) / Math.max(dist, 0.12),
          );
          const ux = dist < 0.01 ? (i % 2 === 0 ? 1 : -1) : nx / dist;
          const uy = dist < 0.01 ? 0.4 : ny / dist;
          fx[i] = (fx[i] ?? 0) + push * ux;
          fy[i] = (fy[i] ?? 0) + push * uy;
          fx[j] = (fx[j] ?? 0) - push * ux;
          fy[j] = (fy[j] ?? 0) - push * uy;
        }
      }
    }
  });
}

/** SPEC 5.2 — a collision pass after the forces settle; cards never overlap at rest. */
function separate(bodies: Body[], opts: LayoutOptions) {
  const cell = opts.repelRadius;
  for (let pass = 0; pass < 16; pass++) {
    const buckets = new Map<string, number[]>();
    bodies.forEach((b, i) => {
      const key = `${Math.floor(b.x / cell)},${Math.floor(b.y / cell)}`;
      buckets.set(key, [...(buckets.get(key) ?? []), i]);
    });

    let moved = false;
    bodies.forEach((a, i) => {
      const cx = Math.floor(a.x / cell);
      const cy = Math.floor(a.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const j of buckets.get(`${cx + ox},${cy + oy}`) ?? []) {
            if (j <= i) continue;
            const b = bodies[j];
            if (!b) continue;
            const needX = (a.w + b.w) / 2 + opts.gap;
            const needY = (a.h + b.h) / 2 + opts.gap;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const overlapX = needX - Math.abs(dx);
            const overlapY = needY - Math.abs(dy);
            if (overlapX <= 0 || overlapY <= 0) continue;
            moved = true;
            // Push along whichever axis needs the least movement.
            if (overlapY <= overlapX) {
              const shift = (overlapY / 2 + 0.5) * (dy >= 0 ? 1 : -1);
              if (!a.frozen) a.y -= shift;
              if (!b.frozen) b.y += shift;
            } else {
              const shift = (overlapX / 2 + 0.5) * (dx >= 0 ? 1 : -1);
              if (!a.frozen) a.x -= shift;
              if (!b.frozen) b.x += shift;
            }
          }
        }
      }
    });
    if (!moved) return;
  }
}
