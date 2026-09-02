import linksRaw from "../../fixtures/example-vault/links.ndjson?raw";
import objectsRaw from "../../fixtures/example-vault/objects.ndjson?raw";
import type { LayoutEdge, LayoutNode } from "../core/layout";
import { type Link, type Vault, type VaultObject, dateOf, titleOf } from "../core/objects";

const lines = <T>(text: string): T[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);

export function loadVault(): Vault {
  return { objects: lines<VaultObject>(objectsRaw), links: lines<Link>(linksRaw) };
}

const CARD_WIDTH = { task: 228, note: 206 } as const;

function size(o: VaultObject): { width: number; height: number } {
  if (o.type === "person" || o.type === "location") return { width: 118, height: 30 };
  if (o.type === "event") return { width: 214, height: 40 };
  const width = CARD_WIDTH[o.type === "note" ? "note" : "task"];
  const perLine = Math.max(12, Math.floor((width - 40) / 6.5));
  const lineCount = Math.max(1, Math.min(4, Math.ceil(titleOf(o).length / perLine)));
  return { width, height: 24 + lineCount * 18 };
}

/** SPEC 5.5 — a project is a region, not a node, so it is not laid out as one. */
export function toLayout(vault: Vault): {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  byId: Map<string, VaultObject>;
} {
  const laid = vault.objects.filter((o) => o.type !== "project");
  const nodes: LayoutNode[] = laid.map((o) => ({
    id: o.id,
    kind: o.type,
    date: dateOf(o),
    project: "project" in o ? o.project : undefined,
    ...size(o),
  }));

  const present = new Set(nodes.map((n) => n.id));
  const edges: LayoutEdge[] = [];
  for (const link of vault.links) {
    if (link.type === "dependency") {
      if (present.has(link.from) && present.has(link.to)) {
        edges.push({ from: link.from, to: link.to, rel: "dependency" });
      }
    } else if (present.has(link.a) && present.has(link.b)) {
      edges.push({ from: link.a, to: link.b, rel: "connection" });
    }
  }
  return { nodes, edges, byId: new Map(vault.objects.map((o) => [o.id, o])) };
}
