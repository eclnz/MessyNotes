import { type Item, DAY_MS } from "./model";

// SPEC 3 — settling applies only to finished work and untouched orphan notes.

export type Tier = "active" | "parked" | "settled";

export interface SettleInput {
  item: Item;
  inbound: number;
  outbound: number;
  linkedToActive: boolean;
  now: string;
}

export const CHORE_SETTLE_DAYS = 3;
export const ORPHAN_NOTE_SETTLE_DAYS = 30;

/**
 * SPEC 3.1: an open task is never settled, hidden, dimmed or expired by the system,
 * at any age. Age is not evidence.
 */
export function tierOf({ item, inbound, outbound, linkedToActive, now }: SettleInput): Tier {
  if (item.status === "parked") return "parked";
  if (item.pinned || item.kind === "milestone") return "active";
  if (item.kind === "task" && item.status === "open") return "active";

  const t = Date.parse(now);

  if (item.kind === "task" && item.status === "done") {
    if (item.project) return "active"; // project history, kept forever
    const isChore = inbound === 0 && outbound === 0;
    if (!isChore) return "active";
    const since = item.resolved ?? item.modified;
    return t - Date.parse(since) >= CHORE_SETTLE_DAYS * DAY_MS ? "settled" : "active";
  }

  if (item.kind === "note") {
    if (item.project) return "active";
    if (inbound + outbound > 0 && linkedToActive) return "active";
    if (item.modified !== item.created) return "active"; // revisited
    return t - Date.parse(item.created) >= ORPHAN_NOTE_SETTLE_DAYS * DAY_MS ? "settled" : "active";
  }

  return "active";
}
