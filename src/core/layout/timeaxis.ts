import type { Inferred } from "./inferred";
import type { Column, Granularity, LayoutNode, LayoutOptions } from "./types";

// SPEC 5.1 — X is the date axis. SPEC 19.5 — everything past its date collapses into
// one Overdue column immediately left of Today, which keeps the axis bounded and,
// because that column is older than Today throughout, keeps it order-preserving.

const DAY = 86_400_000;

export function periodStart(iso: string, g: Granularity): string {
  const d = new Date(iso);
  d.setUTCHours(0, 0, 0, 0);
  if (g === "week") {
    // ISO weeks start Monday.
    const dow = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - dow);
  } else if (g === "month") {
    d.setUTCDate(1);
  }
  return d.toISOString().slice(0, 10);
}

/** Number of whole periods from `a` to `b`; negative if b precedes a. */
export function periodsBetween(a: string, b: string, g: Granularity): number {
  const da = new Date(`${a}T00:00:00Z`);
  const db = new Date(`${b}T00:00:00Z`);
  if (g === "month") {
    return (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + (db.getUTCMonth() - da.getUTCMonth());
  }
  const days = Math.round((db.getTime() - da.getTime()) / DAY);
  return g === "week" ? Math.round(days / 7) : days;
}

export interface Axis {
  columns: Column[];
  /** Column index for a node, by its effective date. */
  columnOf: (node: LayoutNode) => number;
  xOf: (column: number) => number;
}

export function buildAxis(
  nodes: LayoutNode[],
  opts: LayoutOptions,
  inferred: Map<string, Inferred> = new Map(),
): Axis {
  const { granularity: g, now, columnWidth, noDateSide } = opts;
  const today = periodStart(now, g);

  let maxAhead = 0;
  let anyOverdue = false;
  let anyUndated = false;
  for (const n of nodes) {
    if (!n.date) {
      // An item whose position is inferred from its chain never lands in "No date",
      // so it must not cause that column to exist either.
      if (!inferred.has(n.id)) anyUndated = true;
      continue;
    }
    const offset = periodsBetween(today, periodStart(n.date, g), g);
    if (offset < 0) anyOverdue = true;
    else maxAhead = Math.max(maxAhead, offset);
  }

  // An inferred position can fall past the last dated item, so the axis has to make
  // room for it — otherwise a dependent gets clamped onto its own prerequisite's column
  // and the two read as simultaneous.
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  for (const hint of inferred.values()) {
    const anchor = nodeById.get(hint.anchor);
    if (!anchor?.date) continue;
    const anchorAhead = periodsBetween(today, periodStart(anchor.date, g), g);
    maxAhead = Math.max(maxAhead, Math.max(0, anchorAhead) + hint.offset);
  }

  const columns: Column[] = [];
  const push = (kind: Column["kind"], key: string) =>
    columns.push({ index: columns.length, kind, key, x: 0 });

  if (anyUndated && noDateSide === "left") push("nodate", "nodate");
  if (anyOverdue) push("overdue", "overdue");
  for (let i = 0; i <= maxAhead; i++) {
    const d = new Date(`${today}T00:00:00Z`);
    if (g === "month") d.setUTCMonth(d.getUTCMonth() + i);
    else d.setUTCDate(d.getUTCDate() + i * (g === "week" ? 7 : 1));
    push("date", d.toISOString().slice(0, 10));
  }
  if (anyUndated && noDateSide === "right") push("nodate", "nodate");

  for (const c of columns) c.x = c.index * columnWidth;

  const byKey = new Map(columns.map((c) => [c.key, c.index]));
  const overdueIndex = byKey.get("overdue") ?? 0;
  const noDateIndex = byKey.get("nodate") ?? 0;

  const firstDate = columns.find((c) => c.kind === "date")?.index ?? 0;
  const lastDate = [...columns].reverse().find((c) => c.kind === "date")?.index ?? firstDate;

  const dateColumnOf = (date: string): number => {
    const start = periodStart(date, g);
    const offset = periodsBetween(today, start, g);
    if (offset < 0) return overdueIndex;
    return byKey.get(start) ?? overdueIndex;
  };

  return {
    columns,
    columnOf(node) {
      if (node.date) return dateColumnOf(node.date);

      const hint = inferred.get(node.id);
      if (!hint) return noDateIndex;
      const anchor = nodeById.get(hint.anchor);
      if (!anchor?.date) return noDateIndex;

      // An anchor sitting in Overdue has no true position on the axis, so anything
      // derived from it starts at today rather than further into the past.
      const base = dateColumnOf(anchor.date);
      const from = base === overdueIndex ? firstDate : base;
      return Math.min(lastDate, Math.max(firstDate, from + hint.offset));
    },
    xOf: (column) => columns[column]?.x ?? 0,
  };
}
