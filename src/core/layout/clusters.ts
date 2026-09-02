import type { Cluster, LayoutEdge, LayoutNode } from "./types";

// SPEC 5.2 — clusters are defined by dependency chains only. Connections never merge
// clusters; that is what keeps a shared person from welding two unrelated chains together.

/** The project a cluster belongs to: the one most of its members are in. */
function dominantProject(members: string[], projectOf: Map<string, string | undefined>): string {
  const tally = new Map<string, number>();
  for (const m of members) {
    const p = projectOf.get(m);
    if (!p) continue;
    tally.set(p, (tally.get(p) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [p, count] of [...tally.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (count > bestCount) {
      best = p;
      bestCount = count;
    }
  }
  return best;
}

export function findClusters(nodes: LayoutNode[], edges: LayoutEdge[]): Cluster[] {
  const parent = new Map<string, string>();
  for (const n of nodes) parent.set(n.id, n.id);

  const find = (a: string): string => {
    let root = a;
    while (parent.get(root) !== root) root = parent.get(root) ?? root;
    let cur = a;
    while (parent.get(cur) !== root) {
      const next = parent.get(cur) ?? root;
      parent.set(cur, root);
      cur = next;
    }
    return root;
  };

  for (const e of edges) {
    if (e.rel !== "dependency") continue;
    if (!parent.has(e.from) || !parent.has(e.to)) continue;
    const ra = find(e.from);
    const rb = find(e.to);
    if (ra !== rb) parent.set(ra, rb);
  }

  const groups = new Map<string, string[]>();
  for (const n of nodes) {
    const root = find(n.id);
    const list = groups.get(root) ?? [];
    list.push(n.id);
    groups.set(root, list);
  }

  const projectOf = new Map(nodes.map((n) => [n.id, n.project]));
  const clusters: Cluster[] = [...groups.entries()].map(([root, members]) => {
    const sorted = [...members].sort();
    return { id: root, members: sorted, project: dominantProject(sorted, projectOf) };
  });

  // Order decides which patch of canvas each chain is seeded into, so it is where
  // project containment starts: a project's chains are seeded next to each other
  // (SPEC 5.5). Largest first, so big chains claim space before small ones fill in.
  clusters.sort((a, b) => {
    const ka = a.project ?? "";
    const kb = b.project ?? "";
    if (ka !== kb) return ka < kb ? -1 : 1;
    if (a.members.length !== b.members.length) return b.members.length - a.members.length;
    return a.id < b.id ? -1 : 1;
  });
  return clusters;
}
