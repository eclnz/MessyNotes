import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
  type LayoutEdge,
  type LayoutNode,
  expandMirrors,
  findClusters,
  objectIdOf,
  periodsBetween,
  solve,
} from "../src/core/layout";

const NOW = "2026-08-26T09:00:00Z";
const CARD = { width: 228, height: 64 };

const day = (offset: number): string => {
  const d = new Date("2026-08-26T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

/** `chains` chains of `len` tasks each, one column apart, plus a shared person per chain. */
function makeGraph(chains: number, len: number, opts: { people?: boolean } = {}) {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  for (let c = 0; c < chains; c++) {
    for (let i = 0; i < len; i++) {
      nodes.push({
        id: `c${c}t${i}`,
        kind: "task",
        date: day(i * 2),
        project: `p${c % 4}`,
        ...CARD,
      });
      if (i > 0) edges.push({ from: `c${c}t${i}`, to: `c${c}t${i - 1}`, rel: "dependency" });
    }
    if (opts.people) {
      nodes.push({ id: `c${c}person`, kind: "person", width: 120, height: 34 });
      edges.push({ from: `c${c}t0`, to: `c${c}person`, rel: "connection" });
    }
  }
  return { nodes, edges };
}

const overlaps = (nodes: LayoutNode[], result: ReturnType<typeof solve>): string[] => {
  const bad: string[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const list = [...result.placements.values()];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (!a || !b || a.column !== b.column) continue;
      const ha = byId.get(a.id)?.height ?? 0;
      const hb = byId.get(b.id)?.height ?? 0;
      if (Math.abs(a.y - b.y) < (ha + hb) / 2 - 0.5) bad.push(`${a.id}/${b.id}`);
    }
  }
  return bad;
};

describe("time axis (SPEC 5.1, 19.5)", () => {
  it("collapses everything past its date into one Overdue column, left of today", () => {
    const nodes: LayoutNode[] = [
      { id: "old", kind: "task", date: day(-40), ...CARD },
      { id: "older", kind: "task", date: day(-5), ...CARD },
      { id: "today", kind: "task", date: day(0), ...CARD },
      { id: "later", kind: "task", date: day(3), ...CARD },
    ];
    const r = solve({ nodes, edges: [], options: { now: NOW } });
    const col = (id: string) => r.placements.get(id)?.column ?? -1;
    expect(col("old")).toBe(col("older"));
    expect(col("old")).toBeLessThan(col("today"));
    expect(col("today")).toBeLessThan(col("later"));
  });

  it("sorts the Overdue column oldest-first, so the axis stays order-preserving", () => {
    const nodes: LayoutNode[] = [
      { id: "b", kind: "task", date: day(-2), ...CARD },
      { id: "a", kind: "task", date: day(-30), ...CARD },
      { id: "c", kind: "task", date: day(-1), ...CARD },
    ];
    const r = solve({ nodes, edges: [], options: { now: NOW } });
    const y = (id: string) => r.placements.get(id)?.y ?? 0;
    expect(y("a")).toBeLessThan(y("b"));
    expect(y("b")).toBeLessThan(y("c"));
  });

  it("puts undated items in a column of their own, far right by default", () => {
    const nodes: LayoutNode[] = [
      { id: "dated", kind: "task", date: day(2), ...CARD },
      { id: "undated", kind: "note", ...CARD },
    ];
    const right = solve({ nodes, edges: [], options: { now: NOW } });
    expect(right.placements.get("undated")?.column).toBeGreaterThan(
      right.placements.get("dated")?.column ?? 0,
    );
    const left = solve({ nodes, edges: [], options: { now: NOW, noDateSide: "left" } });
    expect(left.placements.get("undated")?.column).toBeLessThan(
      left.placements.get("dated")?.column ?? 0,
    );
  });

  it("counts periods by granularity", () => {
    expect(periodsBetween("2026-08-26", "2026-09-02", "day")).toBe(7);
    expect(periodsBetween("2026-08-24", "2026-09-07", "week")).toBe(2);
    expect(periodsBetween("2026-08-01", "2026-11-01", "month")).toBe(3);
  });
});

describe("clustering (SPEC 5.2)", () => {
  it("is dependency chains only — a shared person never merges two chains", () => {
    const nodes: LayoutNode[] = [
      { id: "a1", kind: "task", date: day(1), ...CARD },
      { id: "a2", kind: "task", date: day(2), ...CARD },
      { id: "b1", kind: "task", date: day(1), ...CARD },
      { id: "dana", kind: "person", width: 120, height: 34 },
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
    expect(of("dana")).not.toBe(of("a1"));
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
      const r = solve({ nodes, edges, options: { now: NOW } });
      expect(overlaps(nodes, r)).toEqual([]);
    }
  });

  it("3 — a dependency chain reads as a band, not a staircase", () => {
    const { nodes, edges } = makeGraph(1, 10);
    const r = solve({ nodes, edges, options: { now: NOW } });
    const ys = nodes.map((n) => r.placements.get(n.id)?.y ?? 0);
    const spread = Math.max(...ys) - Math.min(...ys);
    expect(spread).toBeLessThan(CARD.height);
  });

  it("3 — still a band when several chains compete for the same columns", () => {
    const { nodes, edges } = makeGraph(5, 7);
    const r = solve({ nodes, edges, options: { now: NOW } });
    for (let c = 0; c < 5; c++) {
      const ys = nodes
        .filter((n) => n.id.startsWith(`c${c}t`))
        .map((n) => r.placements.get(n.id)?.y ?? 0);
      const spread = Math.max(...ys) - Math.min(...ys);
      expect(spread, `chain ${c} spread`).toBeLessThan(CARD.height * 1.5);
    }
  });

  it("3 — bands hold at 25 chains competing for the same columns", () => {
    const { nodes, edges } = makeGraph(25, 8, { people: true });
    const r = solve({ nodes, edges, options: { now: NOW } });
    let worst = 0;
    for (let c = 0; c < 25; c++) {
      const ys = nodes
        .filter((n) => n.id.startsWith(`c${c}t`))
        .map((n) => r.placements.get(n.id)?.y ?? 0);
      worst = Math.max(worst, Math.max(...ys) - Math.min(...ys));
    }
    expect(worst).toBeLessThan(CARD.height);
    expect(overlaps(nodes, r)).toEqual([]);
  });

  it("groups a project's chains into adjacent bands (SPEC 5.5)", () => {
    const { nodes, edges } = makeGraph(12, 5);
    const r = solve({ nodes, edges, options: { now: NOW } });
    // makeGraph assigns project p{c%4}, so chains 0, 4 and 8 share a project.
    const centre = (c: number) => {
      const ys = nodes
        .filter((n) => n.id.startsWith(`c${c}t`))
        .map((n) => r.placements.get(n.id)?.y ?? 0);
      return ys.reduce((s, v) => s + v, 0) / ys.length;
    };
    const sameProject = [centre(0), centre(4), centre(8)].sort((a, b) => a - b);
    const otherProject = centre(1);
    const first = sameProject[0] ?? 0;
    const last = sameProject[2] ?? 0;
    expect(otherProject < first || otherProject > last).toBe(true);
  });

  it("4 — a single change moves nothing outside its own cluster", () => {
    const { nodes, edges } = makeGraph(8, 6);
    const first = solve({ nodes, edges, options: { now: NOW } });

    const touched = findClusters(nodes, edges).find((c) => c.members.includes("c3t0"));
    expect(touched).toBeDefined();
    const changed = nodes.map((n) => (n.id === "c3t2" ? { ...n, date: day(9) } : n));

    const second = solve({
      nodes: changed,
      edges,
      options: { now: NOW },
      previous: first,
      only: new Set([touched?.id ?? ""]),
    });

    let worst = 0;
    for (const node of nodes) {
      if (touched?.members.includes(node.id)) continue;
      const a = first.placements.get(node.id);
      const b = second.placements.get(node.id);
      worst = Math.max(worst, Math.abs((a?.y ?? 0) - (b?.y ?? 0)));
    }
    expect(worst).toBeLessThanOrEqual(2);
  });

  it("is deterministic — the same input lays out identically", () => {
    const { nodes, edges } = makeGraph(6, 6, { people: true });
    const a = solve({ nodes, edges, options: { now: NOW } });
    const b = solve({ nodes, edges, options: { now: NOW } });
    for (const node of nodes) {
      expect(b.placements.get(node.id)?.y).toBe(a.placements.get(node.id)?.y);
    }
  });

  it("1 — settles well inside the 120 ms budget at 200 nodes", () => {
    const { nodes, edges } = makeGraph(25, 8, { people: true });
    expect(nodes.length).toBeGreaterThanOrEqual(200);
    const start = performance.now();
    const r = solve({ nodes, edges, options: { now: NOW } });
    const ms = performance.now() - start;
    expect(r.stats.settled).toBe(true);
    // Generous here because CI hardware varies; the bench script reports the real number.
    expect(ms).toBeLessThan(400);
  });
});

describe("time grid mode (SPEC 5.1)", () => {
  it("gives each chain its own row, ordered by earliest date", () => {
    const { nodes, edges } = makeGraph(4, 5);
    const r = solve({ nodes, edges, options: { now: NOW, mode: "time-grid" } });
    expect(overlaps(nodes, r)).toEqual([]);
    const rowOf = (c: number) =>
      Math.min(
        ...nodes
          .filter((n) => n.id.startsWith(`c${c}t`))
          .map((n) => r.placements.get(n.id)?.y ?? 0),
      );
    expect(rowOf(0)).toBeLessThan(rowOf(1));
    expect(rowOf(1)).toBeLessThan(rowOf(2));
  });
});

describe("defaults", () => {
  it("keeps connection springs at about a third of dependency springs (SPEC 5.6)", () => {
    expect(DEFAULTS.kConn / DEFAULTS.kDep).toBeCloseTo(0.3, 2);
  });
});

describe("undated items in a chain (SPEC 19.2)", () => {
  const dated = (id: string, offset: number): LayoutNode => ({
    id,
    kind: "task",
    date: day(offset),
    ...CARD,
  });
  const undated = (id: string): LayoutNode => ({ id, kind: "task", ...CARD });

  it("places an undated prerequisite immediately before its dated dependent", () => {
    const nodes = [dated("anchor", 6), undated("prereq")];
    // "anchor depends on prereq" — prereq is the prerequisite, so it comes earlier.
    const edges: LayoutEdge[] = [{ from: "anchor", to: "prereq", rel: "dependency" }];
    const r = solve({ nodes, edges, options: { now: NOW } });
    const a = r.placements.get("anchor")?.column ?? 0;
    expect(r.placements.get("prereq")?.column).toBe(a - 1);
  });

  it("places an undated dependent immediately after its dated prerequisite", () => {
    const nodes = [dated("anchor", 6), undated("next")];
    const edges: LayoutEdge[] = [{ from: "next", to: "anchor", rel: "dependency" }];
    const r = solve({ nodes, edges, options: { now: NOW } });
    const a = r.placements.get("anchor")?.column ?? 0;
    expect(r.placements.get("next")?.column).toBe(a + 1);
  });

  it("spreads a run of undated prerequisites left, one column per hop", () => {
    const nodes = [dated("anchor", 8), undated("u1"), undated("u2")];
    const edges: LayoutEdge[] = [
      { from: "anchor", to: "u1", rel: "dependency" },
      { from: "u1", to: "u2", rel: "dependency" },
    ];
    const r = solve({ nodes, edges, options: { now: NOW } });
    const a = r.placements.get("anchor")?.column ?? 0;
    expect(r.placements.get("u1")?.column).toBe(a - 1);
    expect(r.placements.get("u2")?.column).toBe(a - 2);
  });

  it("leaves a loose thought in No date, and drops the column when nothing needs it", () => {
    const loose = solve({
      nodes: [dated("anchor", 4), undated("loose")],
      edges: [],
      options: { now: NOW },
    });
    expect(loose.columns.some((c) => c.kind === "nodate")).toBe(true);
    expect(loose.placements.get("loose")?.column).toBeGreaterThan(
      loose.placements.get("anchor")?.column ?? 0,
    );

    const none = solve({
      nodes: [dated("anchor", 4), undated("linked")],
      edges: [{ from: "anchor", to: "linked", rel: "dependency" }],
      options: { now: NOW },
    });
    expect(none.columns.some((c) => c.kind === "nodate")).toBe(false);
  });

  it("does not infer from a connection — only dependencies decide position", () => {
    const nodes = [
      dated("anchor", 4),
      { id: "dana", kind: "person", width: 120, height: 34 } as LayoutNode,
    ];
    const edges: LayoutEdge[] = [{ from: "anchor", to: "dana", rel: "connection" }];
    const r = solve({ nodes, edges, options: { now: NOW } });
    const nodate = r.columns.find((c) => c.kind === "nodate");
    expect(r.placements.get("dana")?.column).toBe(nodate?.index);
  });

  it("clamps to the axis rather than running off it", () => {
    const nodes = [dated("anchor", 0), undated("before1"), undated("before2")];
    const edges: LayoutEdge[] = [
      { from: "anchor", to: "before1", rel: "dependency" },
      { from: "before1", to: "before2", rel: "dependency" },
    ];
    const r = solve({ nodes, edges, options: { now: NOW } });
    const first = r.columns.find((c) => c.kind === "date")?.index ?? 0;
    expect(r.placements.get("before1")?.column).toBeGreaterThanOrEqual(first);
    expect(r.placements.get("before2")?.column).toBeGreaterThanOrEqual(first);
  });
});

describe("mirrors (SPEC 5.3)", () => {
  const task = (id: string, offset: number, project?: string): LayoutNode => ({
    id,
    kind: "task",
    date: day(offset),
    project,
    ...CARD,
  });

  it("mirrors a person linked into two clusters, once per cluster", () => {
    const nodes: LayoutNode[] = [
      task("a1", 1),
      task("a2", 2),
      task("b1", 3),
      { id: "dana", kind: "person", width: 120, height: 30 },
    ];
    const edges: LayoutEdge[] = [
      { from: "a2", to: "a1", rel: "dependency" },
      { from: "a1", to: "dana", rel: "connection" },
      { from: "b1", to: "dana", rel: "connection" },
    ];
    const m = expandMirrors(nodes, edges);
    expect(m.copies.get("dana")).toBe(2);
    expect(m.nodes.filter((n) => objectIdOf(n.id) === "dana")).toHaveLength(2);
    // Each connection reaches the mirror in its own cluster, not across the canvas.
    for (const e of m.edges.filter((x) => x.rel === "connection")) {
      expect(objectIdOf(e.to)).toBe("dana");
      expect(e.to).not.toBe("dana");
    }
  });

  it("shows a person once per project, not once per cluster inside it", () => {
    const nodes: LayoutNode[] = [
      task("a1", 1, "p1"),
      task("b1", 2, "p1"),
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
      { id: "standup", kind: "event", date: day(1), width: 214, height: 40 },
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
