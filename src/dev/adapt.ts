import type { LayoutEdge, LayoutNode } from "../core/layout";
import type { Item } from "../core/model";

// The example vault predates SPEC v1.1, so the lab maps it onto the new object model.
// Milestones become tasks with a date, which is what SPEC 5.5 says a milestone now is.

const estimateHeight = (text: string, width: number): number => {
  const perLine = Math.max(12, Math.floor((width - 46) / 6.6));
  const lines = Math.max(1, Math.min(5, Math.ceil(text.length / perLine)));
  return 26 + lines * 18;
};

export function adapt(items: Item[]): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  labels: Map<string, string>;
} {
  const ids = new Set(items.map((i) => i.id));
  const nodes: LayoutNode[] = items.map((item) => {
    const width = item.kind === "note" ? 206 : 228;
    return {
      id: item.id,
      kind: item.kind === "note" ? "note" : "task",
      date: item.due,
      project: item.project,
      width,
      height: estimateHeight(item.text, width),
    };
  });

  const edges: LayoutEdge[] = [];
  for (const item of items) {
    for (const link of item.links) {
      if (!ids.has(link.to)) continue;
      edges.push({
        from: item.id,
        to: link.to,
        rel: link.type === "child-of" || link.type === "blocks" ? "dependency" : "connection",
      });
    }
  }
  return { nodes, edges, labels: new Map(items.map((i) => [i.id, i.text])) };
}
