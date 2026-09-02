import { it } from "vitest";
import { type LayoutEdge, type LayoutNode, findClusters, solve } from "../src/core/layout";

// `npm run bench` — the numbers SPEC 21 leaves to calibration.

const CARD = { width: 228, height: 64 };

function graph(chains: number, len: number) {
  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  for (let c = 0; c < chains; c++) {
    for (let i = 0; i < len; i++) {
      nodes.push({ id: `c${c}t${i}`, kind: "task", project: `p${c % 5}`, ...CARD });
      if (i > 0) edges.push({ from: `c${c}t${i}`, to: `c${c}t${i - 1}`, rel: "dependency" });
    }
    nodes.push({ id: `c${c}p`, kind: "person", width: 120, height: 30 });
    edges.push({ from: `c${c}t0`, to: `c${c}p`, rel: "connection" });
  }
  return { nodes, edges };
}

function countOverlaps(nodes: LayoutNode[], r: ReturnType<typeof solve>): number {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const list = [...r.placements.values()];
  let bad = 0;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const na = a && byId.get(a.id);
      const nb = b && byId.get(b.id);
      if (!a || !b || !na || !nb) continue;
      if (
        (na.width + nb.width) / 2 - Math.abs(a.x - b.x) > 0.5 &&
        (na.height + nb.height) / 2 - Math.abs(a.y - b.y) > 0.5
      ) {
        bad++;
      }
    }
  }
  return bad;
}

it("bench", () => {
  const header = "  nodes  chains  iters  settled   ms    overlaps  flow ok  band spread";
  const rows = [header, `  ${"-".repeat(header.length - 2)}`];

  for (const [chains, len] of [
    [4, 6],
    [12, 7],
    [25, 8],
    [50, 8],
    [100, 8],
  ] as const) {
    const { nodes, edges } = graph(chains, len);
    solve({ nodes, edges });
    const times: number[] = [];
    let r = solve({ nodes, edges });
    for (let k = 0; k < 5; k++) {
      const t = performance.now();
      r = solve({ nodes, edges });
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);

    let flowOk = 0;
    let flowTotal = 0;
    for (const e of edges) {
      if (e.rel !== "dependency") continue;
      flowTotal++;
      const a = r.placements.get(e.from);
      const b = r.placements.get(e.to);
      if (a && b && b.x < a.x) flowOk++;
    }

    let spread = 0;
    const chainsFound = findClusters(nodes, edges).filter((c) => c.members.length > 1);
    for (const c of chainsFound) {
      const ys = c.members.map((m) => r.placements.get(m)?.y ?? 0);
      spread += Math.max(...ys) - Math.min(...ys);
    }

    rows.push(
      `  ${String(nodes.length).padStart(5)}  ${String(chains).padStart(6)}  ${String(r.stats.iterations).padStart(5)}  ${String(r.stats.settled).padStart(7)}  ${(times[2] ?? 0).toFixed(1).padStart(5)}  ${String(countOverlaps(nodes, r)).padStart(8)}  ${`${flowOk}/${flowTotal}`.padStart(7)}  ${(spread / chainsFound.length).toFixed(1).padStart(11)}`,
    );
  }
  console.log(`\n${rows.join("\n")}\n`);
});
