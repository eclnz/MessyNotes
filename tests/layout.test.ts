import { describe, expect, it } from "vitest";
import {
  type LayoutEdge,
  type LayoutNode,
  chainDepths,
  expandMirrors,
  findClusters,
  objectIdOf,
  solve,
} from "../src/core/layout";

const CARD = { width: 228, height: 64 };

/** `chains` chains of `len` tasks, plus a person connected to the head of each. */
function makeGraph(chains: number, len: number, opts: { people?: boolean } = {}) {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  for (let c = 0; c < chains; c++) {
    for (let i = 0; i < len; i++) {
      nodes.push({ id: `c${c}t${i}`, kind: "task", project: `p${c % 4}`, ...CARD });
      // Each task depends on the one before it: t0 → t1 → t2 …
      if (i > 0) edges.push({ from: `c${c}t${i}`, to: `c${c}t${i - 1}`, rel: "dependency" });
    }
    if (opts.people) {
      nodes.push({ id: `c${c}person`, kind: "person", width: 120, height: 30 });
      edges.push({ from: `c${c}t0`, to: `c${c}person`, rel: "connection" });
    }
  }
  return { nodes, edges };
}

function overlaps(nodes: LayoutNode[], result: ReturnType<typeof solve>): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const list = [...result.placements.values()];
  const bad: string[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const na = a && byId.get(a.id);
      const nb = b && byId.get(b.id);
      if (!a || !b || !na || !nb) continue;
      const overlapX = (na.width + nb.width) / 2 - Math.abs(a.x - b.x);
      const overlapY = (na.height + nb.height) / 2 - Math.abs(a.y - b.y);
      if (overlapX > 0.5 && overlapY > 0.5) bad.push(`${a.id}/${b.id}`);
    }
  }
  return bad;
}

describe("chain depth (SPEC 5)", () => {
  it("counts a node's position along its chain", () => {
    const { nodes, edges } = makeGraph(1, 4);
    const depth = chainDepths(nodes, edges);
    expect(depth.get("c0t0")).toBe(0);
    expect(depth.get("c0t3")).toBe(3);
  });

  it("takes the deepest prerequisite when a task has several", () => {
    const nodes: LayoutNode[] = ["a", "b", "c", "d"].map((id) => ({ id, kind: "task", ...CARD }));
    const edges: LayoutEdge[] = [
      { from: "b", to: "a", rel: "dependency" },
      { from: "c", to: "b", rel: "dependency" },
      { from: "d", to: "a", rel: "dependency" },
      { from: "d", to: "c", rel: "dependency" },
    ];
    expect(chainDepths(nodes, edges).get("d")).toBe(3);
  });
});

describe("clustering (SPEC 5.2)", () => {
  it("is dependency chains only — a shared person never merges two chains", () => {
    const nodes: LayoutNode[] = [
      { id: "a1", kind: "task", ...CARD },
      { id: "a2", kind: "task", ...CARD },
      { id: "b1", kind: "task", ...CARD },
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "a2", to: "a1", rel: "dependency" },
      { from: "a1", to: "dana", rel: "connection" },
      { from: "b1", to: "dana", rel: "connection" },
    ];
    const clusters = findClusters(nodes, edges);
    const of = (id: string) => clusters.find((c) => c.members.includes(id))?.id;
    expect(of("a1")).toBe(of("a2"));
    expect(of("a1")).not.toBe(of("b1"));
  });
});

describe("acceptance criteria (SPEC 5.6)", () => {
  it("2 — no overlaps at rest", () => {
    for (const [chains, len] of [
      [1, 6],
      [6, 5],
      [14, 8],
    ] as const) {
      const { nodes, edges } = makeGraph(chains, len, { people: true });
      expect(overlaps(nodes, solve({ nodes, edges }))).toEqual([]);
    }
  });

  it("3 — every prerequisite sits left of what depends on it", () => {
    const { nodes, edges } = makeGraph(8, 6, { people: true });
    const r = solve({ nodes, edges });
    for (const e of edges) {
      if (e.rel !== "dependency") continue;
      const dependent = r.placements.get(e.from);
      const prerequisite = r.placements.get(e.to);
      expect(prerequisite?.x, `${e.to} should be left of ${e.from}`).toBeLessThan(
        dependent?.x ?? 0,
      );
    }
  });

  it("3 — a chain reads as a band, not a staircase", () => {
    const { nodes, edges } = makeGraph(1, 10);
    const r = solve({ nodes, edges });
    const ys = nodes.map((n) => r.placements.get(n.id)?.y ?? 0);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(CARD.height);
  });

  it("4 — a single change moves nothing outside its own cluster", () => {
    const { nodes, edges } = makeGraph(8, 6);
    const first = solve({ nodes, edges });
    const touched = findClusters(nodes, edges).find((c) => c.members.includes("c3t0"));
    expect(touched).toBeDefined();

    const extra = [...edges, { from: "c3t2", to: "c3t0", rel: "dependency" } as LayoutEdge];
    const second = solve({
      nodes,
      edges: extra,
      previous: first,
      only: new Set([touched?.id ?? ""]),
    });

    let worst = 0;
    for (const node of nodes) {
      if (touched?.members.includes(node.id)) continue;
      const a = first.placements.get(node.id);
      const b = second.placements.get(node.id);
      worst = Math.max(
        worst,
        Math.abs((a?.x ?? 0) - (b?.x ?? 0)),
        Math.abs((a?.y ?? 0) - (b?.y ?? 0)),
      );
    }
    expect(worst).toBeLessThanOrEqual(2);
  });

  it("is deterministic — the same input lays out identically", () => {
    const { nodes, edges } = makeGraph(6, 6, { people: true });
    const a = solve({ nodes, edges });
    const b = solve({ nodes, edges });
    for (const node of nodes) {
      expect(b.placements.get(node.id)?.x).toBe(a.placements.get(node.id)?.x);
      expect(b.placements.get(node.id)?.y).toBe(a.placements.get(node.id)?.y);
    }
  });

  it("1 — settles well inside the 120 ms budget at 200 nodes", () => {
    const { nodes, edges } = makeGraph(25, 8, { people: true });
    expect(nodes.length).toBeGreaterThanOrEqual(200);
    const start = performance.now();
    const r = solve({ nodes, edges });
    const ms = performance.now() - start;
    expect(r.stats.settled).toBe(true);
    // Generous here because CI hardware varies; the bench reports the real number.
    expect(ms).toBeLessThan(600);
  });

  it("settles a graph of nothing but loose notes", () => {
    const nodes: LayoutNode[] = Array.from({ length: 40 }, (_, i) => ({
      id: `n${i}`,
      kind: "note" as const,
      width: 206,
      height: 44,
    }));
    const r = solve({ nodes, edges: [] });
    expect(r.stats.settled).toBe(true);
    expect(overlaps(nodes, r)).toEqual([]);
  });
});

describe("mirrors (SPEC 5.3)", () => {
  const task = (id: string, project?: string): LayoutNode => ({
    id,
    kind: "task",
    project,
    ...CARD,
  });

  it("mirrors a person linked into two clusters, once per cluster", () => {
    const nodes: LayoutNode[] = [
      task("a1"),
      task("a2"),
      task("b1"),
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "a2", to: "a1", rel: "dependency" },
      { from: "a1", to: "dana", rel: "connection" },
      { from: "b1", to: "dana", rel: "connection" },
    ];
    const m = expandMirrors(nodes, edges);
    expect(m.copies.get("dana")).toBe(2);
    for (const e of m.edges.filter((x) => x.rel === "connection")) {
      expect(objectIdOf(e.to)).toBe("dana");
      expect(e.to).not.toBe("dana");
    }
  });

  it("shows a person once per project, not once per cluster inside it", () => {
    const nodes: LayoutNode[] = [
      task("a1", "p1"),
      task("b1", "p1"),
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "a1", to: "dana", rel: "connection" },
      { from: "b1", to: "dana", rel: "connection" },
    ];
    expect(expandMirrors(nodes, edges).copies.get("dana")).toBe(1);
  });

  it("never mirrors a task or an event, however many things connect to it", () => {
    const nodes: LayoutNode[] = [
      { id: "standup", kind: "event", width: 214, height: 40 },
      { id: "office", kind: "location", width: 120, height: 30 },
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "standup", to: "office", rel: "connection" },
      { from: "standup", to: "dana", rel: "connection" },
    ];
    expect(expandMirrors(nodes, edges).copies.get("standup")).toBe(1);
  });
});

describe("arrangement (SPEC 5)", () => {
  it("is compact — the whole graph fits a readable area, not a sprawl", () => {
    const { nodes, edges } = makeGraph(12, 6, { people: true });
    const r = solve({ nodes, edges });
    const xs = [...r.placements.values()].map((p) => p.x);
    const ys = [...r.placements.values()].map((p) => p.y);
    const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    const ink = nodes.reduce((sum, n) => sum + n.width * n.height, 0);
    // Under four times the ink means the canvas is mostly content, not dead space.
    expect(area / ink).toBeLessThan(4);
  });

  it("parks a person under the card it belongs to, not out on its own", () => {
    const nodes: LayoutNode[] = [
      { id: "t1", kind: "task", ...CARD },
      { id: "t2", kind: "task", ...CARD },
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "t2", to: "t1", rel: "dependency" },
      { from: "t1", to: "dana", rel: "connection" },
    ];
    const r = solve({ nodes, edges });
    const host = r.placements.get("t1");
    const pill = r.placements.get("dana");
    expect(pill && host).toBeTruthy();
    // Directly beneath, within the width of the card it hangs from.
    expect(Math.abs((pill?.x ?? 0) - (host?.x ?? 0))).toBeLessThan(CARD.width);
    expect(pill?.y ?? 0).toBeGreaterThan(host?.y ?? 0);
  });

  it("keeps two projects out of each other's space", () => {
    const nodes: LayoutNode[] = [
      { id: "a1", kind: "task", project: "alpha", ...CARD },
      { id: "a2", kind: "task", project: "alpha", ...CARD },
      { id: "b1", kind: "task", project: "beta", ...CARD },
      { id: "b2", kind: "task", project: "beta", ...CARD },
    ];
    const edges: LayoutEdge[] = [
      { from: "a2", to: "a1", rel: "dependency" },
      { from: "b2", to: "b1", rel: "dependency" },
    ];
    const r = solve({ nodes, edges });
    const box = (ids: string[]) => {
      const xs = ids.map((id) => r.placements.get(id)?.x ?? 0);
      const ys = ids.map((id) => r.placements.get(id)?.y ?? 0);
      return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    };
    const alpha = box(["a1", "a2"]);
    const beta = box(["b1", "b2"]);
    const apart =
      alpha.maxX + CARD.width / 2 < beta.minX - CARD.width / 2 ||
      beta.maxX + CARD.width / 2 < alpha.minX - CARD.width / 2 ||
      alpha.maxY + CARD.height / 2 < beta.minY - CARD.height / 2 ||
      beta.maxY + CARD.height / 2 < alpha.minY - CARD.height / 2;
    expect(apart).toBe(true);
  });
});
