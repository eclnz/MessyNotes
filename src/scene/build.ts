import { type Derived, derive } from "../core/derived";
import {
  type Granularity,
  type LayoutEdge,
  type LayoutNode,
  type LayoutResult,
  type Region,
  expandMirrors,
  measureRegions,
  objectIdOf,
  solve,
} from "../core/layout";
import { type Project, type Vault, type VaultObject, dateOf, titleOf } from "../core/objects";
import type { View, ViewContext } from "../core/views";

// Assembling what is on screen: filter by view, mirror what needs mirroring, lay it out,
// then measure the project regions around the result. Nothing here decides positions —
// that is the engine's job (SPEC 5.1).

export interface SceneInput {
  vault: Vault;
  view: View;
  /** Overrides the granularity chosen from the span (SPEC 5.1). */
  granularity?: Granularity;
  now: string;
  archiveDelayDays: number;
  query: string;
  focus?: string;
  hops: number;
}

export interface Scene {
  derived: Derived;
  granularity: Granularity;
  objects: VaultObject[];
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  layout: LayoutResult;
  regions: Region[];
  mirrorOf: Map<string, string>;
  copies: Map<string, number>;
  /** SPEC 7.1 — full opacity. Everything else is backdrop. */
  emphasised: Set<string>;
  /** SPEC 6 — the focus neighbourhood, when something is focused. */
  neighbourhood: Set<string>;
  /** SPEC 6 — how many neighbours the current filters are hiding. */
  hiddenByFilter: number;
  matches: Set<string> | null;
}

const CARD = { task: 228, note: 206 } as const;

function size(o: VaultObject): { width: number; height: number } {
  if (o.type === "person" || o.type === "location") return { width: 120, height: 30 };
  if (o.type === "event") return { width: 218, height: 42 };
  const width = CARD[o.type === "note" ? "note" : "task"];
  const perLine = Math.max(12, Math.floor((width - 44) / 6.4));
  const count = Math.max(1, Math.min(4, Math.ceil(titleOf(o).length / perLine)));
  return { width, height: 26 + count * 18 };
}

export function buildScene(input: SceneInput): Scene {
  const { vault, view, now, query, focus, hops } = input;
  const derived = derive(vault, { now, archiveDelayDays: input.archiveDelayDays });
  const ctx: ViewContext = { now, derived };

  const projects = vault.objects.filter((o): o is Project => o.type === "project");
  const visible = vault.objects.filter((o) => o.type !== "project" && view.contents(o, ctx));

  const matches = searchMatches(vault.objects, query);
  const onCanvas = matches ? visible.filter((o) => matches.has(o.id)) : visible;

  const present = new Set(onCanvas.map((o) => o.id));
  const nodes: LayoutNode[] = onCanvas.map((o) => ({
    id: o.id,
    kind: o.type === "project" ? "note" : o.type,
    date: dateOf(o),
    project: "project" in o ? o.project : undefined,
    ...size(o),
  }));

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

  const mirrored = expandMirrors(nodes, edges);
  const granularity = input.granularity ?? pickGranularity(nodes, now);
  const layout = solve({
    nodes: mirrored.nodes,
    edges: mirrored.edges,
    options: { now, mode: view.layout, granularity },
  });
  const regions = measureRegions(projects, mirrored.nodes, layout);

  const neighbourhood = focus ? within(focus, vault, present, hops) : new Set<string>();
  const hiddenByFilter = focus
    ? [...allNeighbours(focus, vault)].filter((id) => !present.has(id)).length
    : 0;

  const emphasised = new Set<string>();
  for (const o of onCanvas) {
    if (focus) {
      if (neighbourhood.has(o.id)) emphasised.add(o.id);
    } else if (!view.emphasises || view.emphasises(o, ctx)) {
      emphasised.add(o.id);
    }
  }

  return {
    derived,
    granularity,
    objects: onCanvas,
    nodes: mirrored.nodes,
    edges: mirrored.edges,
    layout,
    regions,
    mirrorOf: mirrored.mirrorOf,
    copies: mirrored.copies,
    emphasised,
    neighbourhood,
    hiddenByFilter,
    matches,
  };
}

export const objectFor = (scene: Scene, nodeId: string): string => objectIdOf(nodeId);

/**
 * SPEC 5.1 — granularity adapts so the axis stays a readable width. Days for a week or
 * two of work, weeks for a quarter, months beyond that. Without this a single item
 * months out stretches the axis to thousands of columns and the whole view collapses
 * into graph mode.
 */
function pickGranularity(nodes: LayoutNode[], now: string): Granularity {
  const DAY = 86_400_000;
  let furthest = 0;
  for (const n of nodes) {
    if (!n.date) continue;
    furthest = Math.max(furthest, (Date.parse(n.date) - Date.parse(now)) / DAY);
  }
  if (furthest <= 24) return "day";
  if (furthest <= 24 * 7) return "week";
  return "month";
}

function allNeighbours(id: string, vault: Vault): Set<string> {
  const out = new Set<string>();
  for (const l of vault.links) {
    if (l.type === "dependency") {
      if (l.from === id) out.add(l.to);
      if (l.to === id) out.add(l.from);
    } else {
      if (l.a === id) out.add(l.b);
      if (l.b === id) out.add(l.a);
    }
  }
  return out;
}

/** SPEC 6 — expand outward one hop at a time, deliberately. */
function within(focus: string, vault: Vault, present: Set<string>, hops: number): Set<string> {
  const reached = new Set([focus]);
  let frontier = [focus];
  for (let hop = 0; hop < hops; hop++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of allNeighbours(id, vault)) {
        // SPEC 6 — filters win over focus: a neighbour the view hides stays hidden.
        if (!present.has(n) || reached.has(n)) continue;
        reached.add(n);
        next.push(n);
      }
    }
    frontier = next;
  }
  return reached;
}

/** SPEC 11 — titles, notes, people, locations, project names and subtask text. */
function searchMatches(objects: VaultObject[], query: string): Set<string> | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const out = new Set<string>();
  for (const o of objects) {
    const haystack = [
      titleOf(o),
      "notes" in o ? (o.notes ?? "") : "",
      "body" in o ? (o.body ?? "") : "",
      "subtasks" in o ? (o.subtasks ?? []).map((s) => s.title).join(" ") : "",
    ]
      .join(" ")
      .toLowerCase();
    if (haystack.includes(q)) out.add(o.id);
  }
  return out;
}
