import { findClusters } from "./clusters";
import type { LayoutEdge, LayoutNode } from "./types";

// SPEC 5.3 — a Person, Location or reference Note linked into several clusters renders
// as a mirror in each, so there are no long cross-canvas lines by default. Mirrors are
// one object: the renderer resolves a mirror id back to the object behind it.

export interface Mirrored {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  /** Mirror node id → the id of the object it stands for. */
  mirrorOf: Map<string, string>;
  /** Object id → how many mirrors of it exist. 1 means it was not mirrored. */
  copies: Map<string, number>;
}

export const MIRROR_SEPARATOR = "#";
export const objectIdOf = (nodeId: string): string => nodeId.split(MIRROR_SEPARATOR)[0] ?? nodeId;

/**
 * SPEC 5.3 and 13 — mirroring is for People, Locations and reference Notes. A task or
 * event never mirrors: it is one piece of work at one moment, and showing two of it
 * would be a lie rather than a convenience.
 */
const MIRRORS: ReadonlySet<LayoutNode["kind"]> = new Set(["person", "location", "note"]);

export function expandMirrors(nodes: LayoutNode[], edges: LayoutEdge[]): Mirrored {
  const hasDependency = new Set<string>();
  for (const e of edges) {
    if (e.rel !== "dependency") continue;
    hasDependency.add(e.from);
    hasDependency.add(e.to);
  }

  // Clusters are dependency chains, so they are computed before mirroring — a shared
  // person must never merge two chains (SPEC 5.2).
  const clusters = findClusters(nodes, edges);
  const clusterOf = new Map<string, string>();
  for (const c of clusters) for (const m of c.members) clusterOf.set(m, c.id);
  const projectOf = new Map(nodes.map((n) => [n.id, n.project]));

  const neighbours = new Map<string, string[]>();
  for (const e of edges) {
    if (e.rel !== "connection") continue;
    neighbours.set(e.from, [...(neighbours.get(e.from) ?? []), e.to]);
    neighbours.set(e.to, [...(neighbours.get(e.to) ?? []), e.from]);
  }

  /**
   * SPEC 5.3 — inside a project region a person appears once per project, not once per
   * cluster, so the grouping key is the project where there is one.
   */
  const groupKey = (neighbourId: string): string =>
    projectOf.get(neighbourId) ?? clusterOf.get(neighbourId) ?? neighbourId;

  const groupsFor = new Map<string, string[]>();
  for (const node of nodes) {
    if (!MIRRORS.has(node.kind) || hasDependency.has(node.id)) continue;
    const groups = [...new Set((neighbours.get(node.id) ?? []).map(groupKey))].sort();
    if (groups.length > 1) groupsFor.set(node.id, groups);
  }

  const out: LayoutNode[] = [];
  const mirrorOf = new Map<string, string>();
  const copies = new Map<string, number>();
  for (const node of nodes) {
    const groups = groupsFor.get(node.id);
    if (!groups) {
      out.push(node);
      mirrorOf.set(node.id, node.id);
      copies.set(node.id, 1);
      continue;
    }
    for (const g of groups) {
      const id = `${node.id}${MIRROR_SEPARATOR}${g}`;
      out.push({ ...node, id });
      mirrorOf.set(id, node.id);
    }
    copies.set(node.id, groups.length);
  }

  const pick = (objectId: string, otherId: string): string => {
    const groups = groupsFor.get(objectId);
    if (!groups) return objectId;
    const wanted = groupKey(otherId);
    const chosen = groups.includes(wanted) ? wanted : groups[0];
    return `${objectId}${MIRROR_SEPARATOR}${chosen}`;
  };

  const outEdges: LayoutEdge[] = edges.map((e) => ({
    ...e,
    from: pick(e.from, e.to),
    to: pick(e.to, e.from),
  }));

  return { nodes: out, edges: outEdges, mirrorOf, copies };
}
