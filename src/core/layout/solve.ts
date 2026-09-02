import { findClusters } from "./clusters";
import { inferUndatedColumns } from "./inferred";
import { buildAxis } from "./timeaxis";
import {
  type Cluster,
  DEFAULTS,
  type LayoutEdge,
  type LayoutNode,
  type LayoutOptions,
  type LayoutResult,
  type Placement,
} from "./types";

// SPEC 5.6 — X is pinned by date, not by a force. Only Y is solved, which turns the
// everyday case into a one-dimensional problem per column: cheaper, and far more stable
// than a free 2-D solve.

export interface SolveInput {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  options?: Partial<LayoutOptions>;
  /** Seeds positions and, with `only`, is copied verbatim for untouched clusters. */
  previous?: LayoutResult;
  /** Re-solve just these clusters. Everything else keeps its previous placement exactly. */
  only?: ReadonlySet<string>;
}

export function solve(input: SolveInput): LayoutResult {
  const opts: LayoutOptions = { ...DEFAULTS, ...input.options };
  const { nodes, edges } = input;
  const inferred = inferUndatedColumns(nodes, edges);
  const axis = buildAxis(nodes, opts, inferred);
  const clusters = findClusters(nodes, edges);

  const n = nodes.length;
  const index = new Map<string, number>();
  nodes.forEach((node, i) => index.set(node.id, i));

  const col = new Array<number>(n);
  const x = new Array<number>(n);
  const y = new Array<number>(n);
  const vy = new Array<number>(n).fill(0);
  const h = new Array<number>(n);
  const pinned = new Array<boolean>(n).fill(false);
  const clusterOf = new Array<number>(n).fill(0);

  clusters.forEach((c, ci) => {
    for (const id of c.members) {
      const i = index.get(id);
      if (i !== undefined) clusterOf[i] = ci;
    }
  });

  nodes.forEach((node, i) => {
    const c = axis.columnOf(node);
    col[i] = c;
    x[i] = axis.xOf(c);
    h[i] = node.height;
  });

  const bands = seedPositions(nodes, edges, clusters, index, col, y, h, opts, input.previous);
  // Captured after seeding: every node's rest position if nothing else acts on it.
  const home = [...y];
  pinOverdue(nodes, axis, col, y, h, pinned, opts);

  let iterations = 0;
  let residual = 0;
  let settled = true;

  if (opts.mode === "time-grid") {
    layoutGrid(nodes, clusters, index, col, y, h, opts);
  } else {
    const frozen = frozenSet(input, clusters, index);
    const r = relax({
      nodes,
      edges,
      opts,
      index,
      x,
      y,
      vy,
      col,
      h,
      pinned,
      clusterOf,
      frozen,
      bands,
      home,
    });
    iterations = r.iterations;
    residual = r.residual;
    settled = r.settled;
  }

  collide(nodes, col, y, h, pinned, opts);

  const placements = new Map<string, Placement>();
  nodes.forEach((node, i) => {
    placements.set(node.id, {
      id: node.id,
      x: x[i] ?? 0,
      y: y[i] ?? 0,
      column: col[i] ?? 0,
    });
  });

  // Untouched clusters keep their previous placement byte for byte (SPEC 5.6, criterion 4).
  if (input.only && input.previous) {
    for (const c of clusters) {
      if (input.only.has(c.id)) continue;
      for (const id of c.members) {
        const prev = input.previous.placements.get(id);
        if (prev) placements.set(id, { ...prev });
      }
    }
  }

  return { placements, columns: axis.columns, clusters, stats: { iterations, settled, residual } };
}

function frozenSet(
  input: SolveInput,
  clusters: Cluster[],
  index: Map<string, number>,
): Set<number> {
  const frozen = new Set<number>();
  if (!input.only || !input.previous) return frozen;
  for (const c of clusters) {
    if (input.only.has(c.id)) continue;
    for (const id of c.members) {
      const i = index.get(id);
      if (i !== undefined) frozen.add(i);
    }
  }
  return frozen;
}

/**
 * Every cluster starts as a flat band. Springs then only have to resolve overlap rather
 * than discover the shape, which is what makes a chain settle into a band instead of a
 * staircase — and what keeps the result deterministic.
 */
function seedPositions(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  clusters: Cluster[],
  index: Map<string, number>,
  col: number[],
  y: number[],
  h: number[],
  opts: LayoutOptions,
  previous?: LayoutResult,
): (number | undefined)[] {
  const bands: (number | undefined)[] = new Array(clusters.length).fill(undefined);
  let band = 0;
  for (const [ci, c] of clusters.entries()) {
    const perColumn = new Map<number, number>();
    let tallest = 0;
    c.members.forEach((id, k) => {
      const i = index.get(id);
      if (i === undefined) return;
      const prev = previous?.placements.get(id);
      if (prev) {
        y[i] = prev.y;
        tallest = Math.max(tallest, h[i] ?? 0);
        return;
      }
      const cc = col[i] ?? 0;
      const stack = perColumn.get(cc) ?? 0;
      perColumn.set(cc, stack + 1);
      // A deterministic sub-pixel offset breaks ties so repulsion has a direction.
      y[i] = band + stack * ((h[i] ?? 0) + opts.gap) + ((k % 7) - 3) * 0.25;
      tallest = Math.max(tallest, (stack + 1) * ((h[i] ?? 0) + opts.gap));
    });
    // Only chains get a band. A lone node — a person, a loose note — has no shape of its
    // own to hold, so it floats on its connections instead of being pinned to empty space.
    if (c.members.length > 1) {
      bands[ci] = band + tallest / 2;
      band += Math.max(tallest, 80) + opts.gap * 3;
    }
  }

  // Second pass: park each unseeded singleton on the average of whatever it is connected
  // to, so the springs start near the answer rather than dragging it across the canvas.
  const neighbours = new Map<string, string[]>();
  for (const e of edges) {
    if (e.rel !== "connection") continue;
    neighbours.set(e.from, [...(neighbours.get(e.from) ?? []), e.to]);
    neighbours.set(e.to, [...(neighbours.get(e.to) ?? []), e.from]);
  }
  for (const [ci, c] of clusters.entries()) {
    if (bands[ci] !== undefined || c.members.length !== 1) continue;
    const id = c.members[0];
    const i = id === undefined ? undefined : index.get(id);
    if (i === undefined || previous?.placements.has(id ?? "")) continue;
    const near = (neighbours.get(id ?? "") ?? [])
      .map((other) => index.get(other))
      .filter((k): k is number => k !== undefined);
    if (near.length > 0) {
      y[i] = near.reduce((sum, k) => sum + (y[k] ?? 0), 0) / near.length;
    }
  }
  return bands;
}

/**
 * SPEC 19.5 — the Overdue column sorts oldest-first. That ordering is the layout for
 * that column, so its nodes are pinned in Y and act as anchors for the rest of their chain.
 */
function pinOverdue(
  nodes: LayoutNode[],
  axis: ReturnType<typeof buildAxis>,
  col: number[],
  y: number[],
  h: number[],
  pinned: boolean[],
  opts: LayoutOptions,
) {
  const overdue = axis.columns.find((c) => c.kind === "overdue");
  if (!overdue) return;
  const members: number[] = [];
  nodes.forEach((_, i) => {
    if (col[i] === overdue.index) members.push(i);
  });
  members.sort((a, b) => {
    const da = nodes[a]?.date ?? "";
    const db = nodes[b]?.date ?? "";
    if (da !== db) return da < db ? -1 : 1;
    return (nodes[a]?.id ?? "") < (nodes[b]?.id ?? "") ? -1 : 1;
  });
  let cursor = 0;
  for (const i of members) {
    y[i] = cursor;
    pinned[i] = true;
    cursor += (h[i] ?? 0) + opts.gap;
  }
}

interface RelaxArgs {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  opts: LayoutOptions;
  index: Map<string, number>;
  x: number[];
  y: number[];
  vy: number[];
  col: number[];
  h: number[];
  pinned: boolean[];
  clusterOf: number[];
  frozen: Set<number>;
  bands: (number | undefined)[];
  home: number[];
}

function relax(a: RelaxArgs): { iterations: number; residual: number; settled: boolean } {
  const { nodes, edges, opts, index, y, vy, col, h, pinned, clusterOf, frozen, bands, home } = a;
  const n = nodes.length;
  const force = new Array<number>(n).fill(0);

  // Repulsion is computed per column and against the next column only: anything further
  // apart in X cannot overlap, so it need not be considered at all (SPEC 5.6).
  const byColumn = new Map<number, number[]>();
  nodes.forEach((_, i) => {
    const c = col[i] ?? 0;
    const list = byColumn.get(c) ?? [];
    list.push(i);
    byColumn.set(c, list);
  });

  const projectOf = nodes.map((node) => node.project ?? "");
  const projects = [...new Set(projectOf.filter(Boolean))];

  let iterations = 0;
  let residual = Number.POSITIVE_INFINITY;

  for (; iterations < opts.maxIterations; iterations++) {
    force.fill(0);

    for (const e of edges) {
      const i = index.get(e.from);
      const j = index.get(e.to);
      if (i === undefined || j === undefined) continue;
      const k = e.rel === "dependency" ? opts.kDep : opts.kConn;
      const d = (y[j] ?? 0) - (y[i] ?? 0);
      force[i] = (force[i] ?? 0) + k * d;
      force[j] = (force[j] ?? 0) - k * d;
    }

    for (const [c, list] of byColumn) {
      pairwiseRepel(list, list, 1, y, h, force, opts);
      const next = byColumn.get(c + 1);
      if (next) pairwiseRepel(list, next, opts.adjacentRepel, y, h, force, opts);
    }

    // Each chain is anchored to the band it was allocated, rather than every cluster
    // repelling every other. Pairwise repulsion between clusters is O(clusters²) and,
    // because it does not decay with distance, it never stops nudging — the layout
    // jitters instead of settling. An anchor is O(n), stable, and says the same thing:
    // a chain keeps its own horizontal lane.
    for (let i = 0; i < n; i++) {
      const band = bands[clusterOf[i] ?? 0];
      if (band === undefined) continue;
      force[i] = (force[i] ?? 0) + opts.kCluster * (band - (y[i] ?? 0));
    }

    // Every node gets a weak pull back toward where it was seeded. Without it a node in
    // no chain — a loose note, an unlinked task — has no rest position at all: repulsion
    // pushes it and nothing pulls back, so a crowded column drifts apart indefinitely
    // and the solve never settles. Real vaults are mostly such nodes, which is why the
    // synthetic benchmark never showed this.
    for (let i = 0; i < n; i++) {
      force[i] = (force[i] ?? 0) + opts.kHome * ((home[i] ?? 0) - (y[i] ?? 0));
    }

    for (const p of projects) {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < n; i++) {
        if (projectOf[i] !== p) continue;
        sum += y[i] ?? 0;
        count++;
      }
      if (count < 2) continue;
      const centre = sum / count;
      for (let i = 0; i < n; i++) {
        if (projectOf[i] !== p) continue;
        force[i] = (force[i] ?? 0) + opts.kProject * (centre - (y[i] ?? 0));
      }
    }

    residual = 0;
    for (let i = 0; i < n; i++) {
      if (pinned[i] || frozen.has(i)) continue;
      const v = ((vy[i] ?? 0) + (force[i] ?? 0) * opts.dt) * opts.damping;
      vy[i] = v;
      const step = v * opts.dt;
      y[i] = (y[i] ?? 0) + step;
      residual = Math.max(residual, Math.abs(step));
    }
    if (residual < opts.epsilon) {
      iterations++;
      return { iterations, residual, settled: true };
    }
  }
  return { iterations, residual, settled: false };
}

function pairwiseRepel(
  as: number[],
  bs: number[],
  weight: number,
  y: number[],
  h: number[],
  force: number[],
  opts: LayoutOptions,
) {
  const same = as === bs;
  for (let ai = 0; ai < as.length; ai++) {
    const i = as[ai] as number;
    for (let bi = same ? ai + 1 : 0; bi < bs.length; bi++) {
      const j = bs[bi] as number;
      if (i === j) continue;
      const need = ((h[i] ?? 0) + (h[j] ?? 0)) / 2 + opts.gap;
      const d = (y[i] ?? 0) - (y[j] ?? 0);
      const dist = Math.max(Math.abs(d), 1);
      if (dist >= need) continue;
      // Clamped: two nodes that start almost coincident must not produce an impulse
      // large enough to fling one of them across the canvas.
      const push = Math.min(
        weight * opts.repel * 0.02,
        (weight * opts.repel * (need - dist)) / (need * dist),
      );
      const dir = d >= 0 ? 1 : -1;
      force[i] = (force[i] ?? 0) + push * dir;
      force[j] = (force[j] ?? 0) - push * dir;
    }
  }
}

/** SPEC 5.1 — Time grid: one row per chain, sorted by earliest due. No springs. */
function layoutGrid(
  nodes: LayoutNode[],
  clusters: Cluster[],
  index: Map<string, number>,
  col: number[],
  y: number[],
  h: number[],
  opts: LayoutOptions,
) {
  let top = 0;
  for (const c of clusters) {
    const perColumn = new Map<number, number>();
    let rowHeight = 0;
    for (const id of c.members) {
      const i = index.get(id);
      if (i === undefined) continue;
      const cc = col[i] ?? 0;
      const offset = perColumn.get(cc) ?? 0;
      y[i] = top + offset;
      const advance = (h[i] ?? 0) + opts.gap;
      perColumn.set(cc, offset + advance);
      rowHeight = Math.max(rowHeight, offset + advance);
    }
    top += rowHeight + opts.gap * 2;
  }
}

/**
 * SPEC 5.2 — a collision pass after the springs settle; cards never overlap at rest.
 * Within a column this is exact: sort, sweep, then re-centre so the pass does not drag
 * the whole column downward.
 */
function collide(
  nodes: LayoutNode[],
  col: number[],
  y: number[],
  h: number[],
  pinned: boolean[],
  opts: LayoutOptions,
) {
  const byColumn = new Map<number, number[]>();
  nodes.forEach((_, i) => {
    const c = col[i] ?? 0;
    const list = byColumn.get(c) ?? [];
    list.push(i);
    byColumn.set(c, list);
  });

  for (const list of byColumn.values()) {
    if (list.length < 2) continue;
    if (list.every((i) => pinned[i])) continue;
    const order = [...list].sort((a, b) => (y[a] ?? 0) - (y[b] ?? 0));

    let before = 0;
    for (const i of order) before += y[i] ?? 0;

    let cursor = Number.NEGATIVE_INFINITY;
    for (const i of order) {
      const top = (y[i] ?? 0) - (h[i] ?? 0) / 2;
      const placed = Math.max(top, cursor);
      y[i] = placed + (h[i] ?? 0) / 2;
      cursor = placed + (h[i] ?? 0) + opts.gap;
    }

    let after = 0;
    for (const i of order) after += y[i] ?? 0;
    const shift = (before - after) / order.length;
    // Pinned nodes define their column's position, so a column holding any of them
    // is not re-centred.
    if (shift !== 0 && !order.some((i) => pinned[i])) {
      for (const i of order) y[i] = (y[i] ?? 0) + shift;
    }
  }
}
