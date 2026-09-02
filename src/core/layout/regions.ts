import type { LayoutNode, LayoutResult } from "./types";

// SPEC 5.5 — a project is a visible region: a container that auto-sizes to fit its
// members, drawn behind them. Containment is already structural (chains of one project
// get adjacent bands, SPEC 5.6), so a region is measured, not solved.

export interface Region {
  id: string;
  name: string;
  hue: number;
  parent?: string;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  memberCount: number;
}

export interface ProjectInfo {
  id: string;
  name: string;
  hue: number;
  parent?: string;
}

const PAD = 18;
const TITLE = 26;

export function measureRegions(
  projects: ProjectInfo[],
  nodes: LayoutNode[],
  result: LayoutResult,
): Region[] {
  const byId = new Map(projects.map((p) => [p.id, p]));

  const depthOf = (id: string): number => {
    let depth = 0;
    let cursor = byId.get(id)?.parent;
    while (cursor && depth < 4) {
      depth += 1;
      cursor = byId.get(cursor)?.parent;
    }
    return depth;
  };

  /** A task belongs to one project but sits inside its ancestors too (SPEC 5.5). */
  const chain = (id: string | undefined): string[] => {
    const out: string[] = [];
    let cursor = id;
    while (cursor && out.length < 4) {
      out.push(cursor);
      cursor = byId.get(cursor)?.parent;
    }
    return out;
  };

  const members = new Map<string, LayoutNode[]>();
  for (const node of nodes) {
    for (const p of chain(node.project)) {
      members.set(p, [...(members.get(p) ?? []), node]);
    }
  }

  const regions: Region[] = [];
  for (const project of projects) {
    const own = members.get(project.id) ?? [];
    if (own.length === 0) continue;
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    let counted = 0;
    for (const node of own) {
      const p = result.placements.get(node.id);
      if (!p) continue;
      counted += 1;
      minX = Math.min(minX, p.x - node.width / 2);
      maxX = Math.max(maxX, p.x + node.width / 2);
      minY = Math.min(minY, p.y - node.height / 2);
      maxY = Math.max(maxY, p.y + node.height / 2);
    }
    if (counted === 0) continue;
    const depth = depthOf(project.id);
    const inset = PAD - depth * 5;
    regions.push({
      id: project.id,
      name: project.name,
      hue: project.hue,
      parent: project.parent,
      depth,
      x: minX - inset,
      y: minY - inset - TITLE,
      width: maxX - minX + inset * 2,
      height: maxY - minY + inset * 2 + TITLE,
      memberCount: counted,
    });
  }
  // Shallowest first, so a nested region draws on top of its parent.
  return regions.sort((a, b) => a.depth - b.depth);
}
