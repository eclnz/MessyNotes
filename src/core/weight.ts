import { type Item, daysBetween } from "./model";

// SPEC 3.4 — a display and lifecycle signal. Deliberately NOT priority.

export interface WeightInput {
  item: Item;
  inbound: number;
  outbound: number;
  revisits30d: number;
  now: string;
}

const BASE: Record<Item["kind"], number> = { note: 1, task: 1.5, milestone: 3 };

export function weight({ item, inbound, outbound, revisits30d, now }: WeightInput): number {
  let w = BASE[item.kind];
  w += 0.5 * inbound;
  w += 0.3 * outbound;
  w += item.project ? 1 : 0;
  w += 0.8 * revisits30d;
  w += item.pinned ? 2 : 0;

  // Age penalty applies to completed items and orphan notes only (SPEC 3.1, 3.4).
  const decays =
    item.status === "done" || (item.kind === "note" && !item.project && inbound + outbound === 0);
  if (decays) {
    const days = Math.max(0, daysBetween(item.modified, now));
    w -= Math.min(4, 0.02 * days * days);
  }
  return w;
}
