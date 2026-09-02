import type { LayoutEdge, LayoutNode } from "./types";

// SPEC 19.2 — an undated item joined by dependency to a dated one is placed relative to
// that neighbour rather than banished to the "No date" column, which would otherwise tear
// a chain across the whole axis. An undated item with no dated neighbour is a loose
// thought and still belongs in "No date".

export interface Inferred {
  /** The dated node this position is derived from. */
  anchor: string;
  /** Columns to the right of the anchor; negative means to its left. */
  offset: number;
}

interface Step {
  id: string;
  /** +1 if this neighbour comes after the node, -1 if before. */
  side: number;
}

export function inferUndatedColumns(
  nodes: LayoutNode[],
  edges: LayoutEdge[],
): Map<string, Inferred> {
  const dated = new Map<string, string>();
  const known = new Set<string>();
  for (const n of nodes) {
    known.add(n.id);
    if (n.date) dated.set(n.id, n.date);
  }

  // `from depends on to`, so `to` is the prerequisite and comes earlier.
  const adjacency = new Map<string, Step[]>();
  const link = (a: string, b: string, side: number) => {
    const list = adjacency.get(a) ?? [];
    list.push({ id: b, side });
    adjacency.set(a, list);
  };
  for (const e of edges) {
    if (e.rel !== "dependency") continue;
    if (!known.has(e.from) || !known.has(e.to)) continue;
    link(e.from, e.to, -1);
    link(e.to, e.from, +1);
  }

  const out = new Map<string, Inferred>();
  for (const node of nodes) {
    if (node.date) continue;
    const found = nearestDated(node.id, adjacency, dated);
    if (found) out.set(node.id, found);
  }
  return out;
}

/**
 * Breadth-first, so the nearest dated node wins. `acc` accumulates which side of the
 * walk we are on: reaching an anchor with acc = +1 means the anchor sits one column
 * after us, so we belong one column before it.
 */
function nearestDated(
  start: string,
  adjacency: Map<string, Step[]>,
  dated: Map<string, string>,
): Inferred | undefined {
  const seen = new Set([start]);
  let frontier: { id: string; acc: number }[] = [{ id: start, acc: 0 }];

  while (frontier.length > 0) {
    // Ties resolve by id so the result never depends on input order.
    const hits = frontier.filter((f) => dated.has(f.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const hit = hits[0];
    if (hit) return { anchor: hit.id, offset: -hit.acc };

    const next: { id: string; acc: number }[] = [];
    for (const { id, acc } of frontier) {
      for (const step of adjacency.get(id) ?? []) {
        if (seen.has(step.id)) continue;
        seen.add(step.id);
        next.push({ id: step.id, acc: acc + step.side });
      }
    }
    frontier = next;
  }
  return undefined;
}
