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

// SPEC 5 — a constructed arrangement, in four steps:
//
//   1. a chain becomes a row of layers, left to right by depth
//   2. a person, place or reference note attaches under the card it belongs to
//   3. chains stack into their project's block
//   4. blocks pack into rows, and nothing overlaps because nothing is placed twice
//
// Every step is deterministic, so the same graph always draws the same way, and a
// rearrangement is something the user caused rather than something the layout drifted into.

export interface SolveInput {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  options?: Partial<LayoutOptions>;
  previous?: LayoutResult;
  /** Re-lay just these clusters; everything else keeps its previous placement exactly. */
  only?: ReadonlySet<string>;
}

interface Box {
  width: number;
  height: number;
}

/** A laid-out chain, positioned relative to its own top-left corner. */
interface Block extends Box {
  cluster: Cluster;
  local: Map<string, { x: number; y: number }>;
}

export function solve(input: SolveInput): LayoutResult {
  const opts: LayoutOptions = { ...DEFAULTS, ...input.options };
  const { nodes, edges } = input;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const clusters = findClusters(nodes, edges);
  const depth = chainDepths(nodes, edges);
  const satellites = findSatellites(nodes, edges, clusters);

  // A satellite is placed inside its host's block, so its own singleton cluster ends up
  // empty. Those are dropped rather than left to reserve space for nothing.
  const blocks = clusters
    .map((c) => layoutChain(c, byId, edges, depth, satellites, opts))
    .filter((b) => b.local.size > 0);
  const placements = packBlocks(blocks, opts, depth, byId);

  if (input.only && input.previous) {
    for (const c of clusters) {
      if (input.only.has(c.id)) continue;
      for (const id of c.members) {
        const prev = input.previous.placements.get(id);
        if (prev) placements.set(id, { ...prev });
      }
    }
  }

  return { placements, clusters, stats: { iterations: 1, settled: true, residual: 0 } };
}

/**
 * How far along its chain a node sits: 0 with no prerequisites, otherwise one past the
 * deepest of them. This is what carries reading order now that there is no time axis.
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
 * SPEC 5.3, 13 — a person, place or reference note is not a peer of the work; it is
 * something the work involves. Rather than floating loose and dragging a line across the
 * canvas, it is parked directly under the card it belongs to.
 */
function findSatellites(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
  clusters: Cluster[],
): Map<string, string> {
  const ATTACHABLE = new Set(["person", "location", "note"]);
  const hasDependency = new Set<string>();
  for (const e of edges) {
    if (e.rel !== "dependency") continue;
    hasDependency.add(e.from);
    hasDependency.add(e.to);
  }
  const clusterOf = new Map<string, string>();
  for (const c of clusters) for (const m of c.members) clusterOf.set(m, c.id);

  const connections = new Map<string, string[]>();
  for (const e of edges) {
    if (e.rel !== "connection") continue;
    connections.set(e.from, [...(connections.get(e.from) ?? []), e.to]);
    connections.set(e.to, [...(connections.get(e.to) ?? []), e.from]);
  }

  const hostOf = new Map<string, string>();
  for (const node of nodes) {
    if (!ATTACHABLE.has(node.kind) || hasDependency.has(node.id)) continue;
    // Deterministic: the first host by id, so the same graph attaches the same way.
    const hosts = (connections.get(node.id) ?? [])
      .filter((h) => hasDependency.has(h) || clusterOf.get(h) !== clusterOf.get(node.id))
      .sort();
    const host = hosts[0];
    if (host) hostOf.set(node.id, host);
  }
  return hostOf;
}

/** One chain, laid out left to right by depth with its satellites tucked underneath. */
function layoutChain(
  cluster: Cluster,
  byId: Map<string, LayoutNode>,
  edges: LayoutEdge[],
  depth: Map<string, number>,
  satellites: Map<string, string>,
  opts: LayoutOptions,
): Block {
  // Satellites belong to whichever block holds their host, not to their own cluster —
  // a connection never merges clusters (SPEC 5.2), so they always start out elsewhere.
  const members = new Set(cluster.members);
  const attached = new Map<string, string[]>();
  for (const [satellite, host] of [...satellites].sort()) {
    if (!members.has(host)) continue;
    attached.set(host, [...(attached.get(host) ?? []), satellite]);
  }

  const primary = cluster.members.filter((id) => !satellites.has(id) && byId.has(id));
  const layers = new Map<number, string[]>();
  for (const id of primary) {
    const d = depth.get(id) ?? 0;
    layers.set(d, [...(layers.get(d) ?? []), id]);
  }

  orderLayers(layers, edges, opts);

  // Column widths, then x for each layer.
  const layerKeys = [...layers.keys()].sort((a, b) => a - b);
  const layerX = new Map<number, number>();
  let cursorX = 0;
  for (const key of layerKeys) {
    layerX.set(key, cursorX);
    const widest = Math.max(...(layers.get(key) ?? []).map((id) => byId.get(id)?.width ?? 0), 0);
    cursorX += widest + opts.columnGap;
  }

  /** A card plus whatever hangs beneath it occupies one row slot. */
  const slotHeight = (id: string): number => {
    const own = byId.get(id)?.height ?? 0;
    const extra = (attached.get(id) ?? []).reduce(
      (sum, s) => sum + (byId.get(s)?.height ?? 0) + opts.satelliteGap,
      0,
    );
    return own + extra;
  };

  const local = new Map<string, { x: number; y: number }>();
  let height = 0;
  for (const key of layerKeys) {
    let y = 0;
    for (const id of layers.get(key) ?? []) {
      const node = byId.get(id);
      if (!node) continue;
      const x = layerX.get(key) ?? 0;
      local.set(id, { x, y });
      let below = y + node.height + opts.satelliteGap;
      for (const s of attached.get(id) ?? []) {
        const sat = byId.get(s);
        if (!sat) continue;
        local.set(s, { x: x + 14, y: below });
        below += sat.height + opts.satelliteGap;
      }
      y += slotHeight(id) + opts.rowGap;
      height = Math.max(height, y - opts.rowGap);
    }
  }

  return {
    cluster,
    local,
    width: Math.max(0, cursorX - opts.columnGap),
    height,
  };
}

/**
 * Two barycentre passes: put each node near the average position of what it links to, so
 * arrows cross as little as possible. Cheap, deterministic, and enough at these sizes.
 */
function orderLayers(layers: Map<number, string[]>, edges: LayoutEdge[], _opts: LayoutOptions) {
  const prerequisites = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  for (const e of edges) {
    if (e.rel !== "dependency") continue;
    prerequisites.set(e.from, [...(prerequisites.get(e.from) ?? []), e.to]);
    dependents.set(e.to, [...(dependents.get(e.to) ?? []), e.from]);
  }

  const keys = [...layers.keys()].sort((a, b) => a - b);
  const rank = new Map<string, number>();
  for (const key of keys) (layers.get(key) ?? []).forEach((id, i) => rank.set(id, i));

  const sweep = (order: number[], relation: Map<string, string[]>) => {
    for (const key of order) {
      const layer = layers.get(key);
      if (!layer) continue;
      const scored = layer.map((id) => {
        const neighbours = (relation.get(id) ?? [])
          .map((n) => rank.get(n))
          .filter((v) => v !== undefined);
        const bary =
          neighbours.length > 0
            ? neighbours.reduce((a, b) => a + b, 0) / neighbours.length
            : (rank.get(id) ?? 0);
        return { id, bary };
      });
      scored.sort((a, b) => (a.bary === b.bary ? (a.id < b.id ? -1 : 1) : a.bary - b.bary));
      const sorted = scored.map((s) => s.id);
      layers.set(key, sorted);
      sorted.forEach((id, i) => rank.set(id, i));
    }
  };

  sweep(keys, prerequisites);
  sweep([...keys].reverse(), dependents);
}

/**
 * Chains stack inside their project's block; blocks pack into rows. Because every block
 * is measured before it is placed, nothing can overlap anything else.
 */
function packBlocks(
  blocks: Block[],
  opts: LayoutOptions,
  depth: Map<string, number>,
  byId: Map<string, LayoutNode>,
): Map<string, Placement> {
  const groups = new Map<string, Block[]>();
  for (const block of blocks) {
    const key = block.cluster.project ?? "";
    groups.set(key, [...(groups.get(key) ?? []), block]);
  }

  // Projects first, in name order; unprojected work last, so the canvas reads
  // project by project rather than in whatever order the graph happened to arrive.
  const keys = [...groups.keys()].sort((a, b) => {
    if (a === "") return 1;
    if (b === "") return -1;
    return a < b ? -1 : 1;
  });

  interface Placed extends Box {
    key: string;
    /** Each chain with its offset inside the group. */
    laid: { block: Block; x: number; y: number }[];
  }

  /**
   * Chains wrap into rows inside their group rather than stacking in one tall column.
   * A project of twenty one-card chores is otherwise a two-thousand-pixel ribbon that
   * forces the whole canvas to zoom out past readability.
   */
  const measured: Placed[] = keys.map((key) => {
    const list = groups.get(key) ?? [];
    const widest = Math.max(...list.map((b) => b.width), 0);
    const limit = Math.max(widest, opts.groupWidth);
    const laid: { block: Block; x: number; y: number }[] = [];
    let x = 0;
    let y = 0;
    let rowHeight = 0;
    let width = 0;
    for (const block of list) {
      if (x > 0 && x + block.width > limit) {
        x = 0;
        y += rowHeight + opts.chainGap;
        rowHeight = 0;
      }
      laid.push({ block, x, y });
      x += block.width + opts.chainGap;
      rowHeight = Math.max(rowHeight, block.height);
      width = Math.max(width, x - opts.chainGap);
    }
    const pad = key === "" ? 0 : opts.regionPad * 2;
    return { key, laid, width: width + pad, height: y + rowHeight + pad };
  });

  const placements = new Map<string, Placement>();
  let rowX = 0;
  let rowY = 0;
  let rowHeight = 0;

  for (const group of measured) {
    if (rowX > 0 && rowX + group.width > opts.canvasWidth) {
      rowX = 0;
      rowY += rowHeight + opts.blockGap;
      rowHeight = 0;
    }
    const pad = group.key === "" ? 0 : opts.regionPad;
    for (const { block, x, y } of group.laid) {
      for (const [id, p] of block.local) {
        const node = byId.get(id);
        if (!node) continue;
        // Placements are centres, which is what both the renderer and hit-testing want.
        placements.set(id, {
          id,
          x: rowX + pad + x + p.x + node.width / 2,
          y: rowY + pad + y + p.y + node.height / 2,
          depth: depth.get(id) ?? 0,
        });
      }
    }
    rowX += group.width + opts.blockGap;
    rowHeight = Math.max(rowHeight, group.height);
  }

  return placements;
}
