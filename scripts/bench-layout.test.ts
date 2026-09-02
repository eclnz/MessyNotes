import { it } from "vitest";
import { type LayoutEdge, type LayoutNode, findClusters, solve } from "../src/core/layout";

// Not part of the test suite. `npm run bench` — reports the numbers SPEC 21 leaves
// to calibration: settle time, iterations, and whether chains actually read as bands.

const NOW = "2026-08-26T09:00:00Z";
const CARD = { width: 228, height: 64 };

const day = (o: number) => {
  const d = new Date("2026-08-26T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + o);
  return d.toISOString().slice(0, 10);
};

function graph(chains: number, len: number) {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  for (let c = 0; c < chains; c++) {
    for (let i = 0; i < len; i++) {
      nodes.push({
        id: `c${c}t${i}`,
        kind: "task",
        date: day(i * 2),
        project: `p${c % 5}`,
        ...CARD,
      });
      if (i > 0) edges.push({ from: `c${c}t${i}`, to: `c${c}t${i - 1}`, rel: "dependency" });
    }
    nodes.push({ id: `c${c}p`, kind: "person", width: 120, height: 34 });
    edges.push({ from: `c${c}t0`, to: `c${c}p`, rel: "connection" });
  }
  return { nodes, edges };
}

function countOverlaps(nodes: LayoutNode[], r: ReturnType<typeof solve>): number {
  const h = new Map(nodes.map((n) => [n.id, n.height]));
  const list = [...r.placements.values()];
  let bad = 0;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (!a || !b || a.column !== b.column) continue;
      const need = ((h.get(a.id) ?? 0) + (h.get(b.id) ?? 0)) / 2;
      if (Math.abs(a.y - b.y) < need - 0.5) bad++;
    }
  }
  return bad;
}

it("sweep kCluster at 225 nodes", () => {
  const { nodes, edges } = graph(25, 8);
  const clusters = findClusters(nodes, edges).filter((c) => c.members.length > 1);
  const rows = ["  kCluster  iters   ms    overlaps  band spread", "  " + "-".repeat(46)];
  for (const kCluster of [0.05, 0.1, 0.2, 0.4, 0.8]) {
    const t = performance.now();
    const r = solve({ nodes, edges, options: { now: NOW, kCluster } });
    const ms = performance.now() - t;
    let spread = 0;
    for (const c of clusters) {
      const ys = c.members.map((m) => r.placements.get(m)?.y ?? 0);
      spread += Math.max(...ys) - Math.min(...ys);
    }
    rows.push(
      `  ${kCluster.toFixed(2).padStart(8)}  ${String(r.stats.iterations).padStart(5)}  ${ms.toFixed(1).padStart(5)}  ${String(countOverlaps(nodes, r)).padStart(8)}  ${(spread / clusters.length).toFixed(1).padStart(11)}`,
    );
  }
  console.log("\n" + rows.join("\n") + "\n");
});

it("bench", () => {
  const rows: string[] = [];
  const header = "  nodes  chains  iters  settled   ms    overlaps  band spread  coverage@1x";
  rows.push(header, "  " + "-".repeat(header.length - 2));

  for (const [chains, len] of [
    [4, 6],
    [12, 7],
    [25, 8],
    [50, 8],
    [100, 8],
  ] as const) {
    const { nodes, edges } = graph(chains, len);
    // Warm, then measure the median of five.
    solve({ nodes, edges, options: { now: NOW } });
    const times: number[] = [];
    let r = solve({ nodes, edges, options: { now: NOW } });
    for (let k = 0; k < 5; k++) {
      const t = performance.now();
      r = solve({ nodes, edges, options: { now: NOW } });
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    const ms = times[2] ?? 0;

    const overlaps = countOverlaps(nodes, r);

    let spreadSum = 0;
    for (const c of findClusters(nodes, edges)) {
      if (c.members.length < 2) continue;
      const ys = c.members.map((m) => r.placements.get(m)?.y ?? 0);
      spreadSum += Math.max(...ys) - Math.min(...ys);
    }
    const spread = spreadSum / chains;

    // Coverage as SPEC 5.2 defines it, against a 1600x900 viewport at zoom 1.
    const area = nodes.reduce((s, node) => s + node.width * node.height, 0);
    const coverage = (area / (1600 * 900)) * 100;

    rows.push(
      `  ${String(nodes.length).padStart(5)}  ${String(chains).padStart(6)}  ${String(r.stats.iterations).padStart(5)}  ${String(r.stats.settled).padStart(7)}  ${ms.toFixed(1).padStart(5)}  ${String(overlaps).padStart(8)}  ${spread.toFixed(1).padStart(11)}  ${coverage.toFixed(0).padStart(10)}%`,
    );
  }
  console.log("\n" + rows.join("\n") + "\n");
});
