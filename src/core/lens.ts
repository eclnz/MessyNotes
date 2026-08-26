import { type Item, DAY_MS } from "./model";
import type { Tier } from "./settle";

// SPEC 4.2 — a lens is a saved filter and the primary navigation device.
// Applying one moves nothing: it dims what does not match and fits the viewport to what does.

export interface LensContext {
  now: string;
  tier: (id: string) => Tier;
  dueChanges: (id: string) => number;
}

export interface Lens {
  id: string;
  name: string;
  hint: string;
  match: (item: Item, ctx: LensContext) => boolean;
}

const sameDay = (a: string, b: string) => a.slice(0, 10) === b.slice(0, 10);
const visible = (i: Item, c: LensContext) => c.tier(i.id) === "active";

export const BUILT_IN_LENSES: Lens[] = [
  {
    id: "today",
    name: "Today",
    hint: "Touched today, due, or open and recent — deliberately generous so nothing is stranded",
    match: (i, c) => {
      if (!visible(i, c)) return false;
      if (i.pinned) return true;
      if (sameDay(i.created, c.now) || sameDay(i.modified, c.now)) return true;
      if (i.due && Date.parse(i.due) <= Date.parse(c.now)) return true;
      if (i.kind === "task" && i.status === "open") {
        return Date.parse(c.now) - Date.parse(i.modified) <= 7 * DAY_MS;
      }
      return false;
    },
  },
  {
    id: "all",
    name: "Everything",
    hint: "Every active item on the plane",
    match: (i, c) => visible(i, c),
  },
  {
    id: "open",
    name: "Open work",
    hint: "Tasks and milestones still to finish",
    match: (i, c) => visible(i, c) && i.status === "open" && i.kind !== "note",
  },
  {
    id: "overdue",
    name: "Overdue",
    hint: "Past its due date and still open",
    match: (i, c) =>
      visible(i, c) && i.status === "open" && !!i.due && Date.parse(i.due) < Date.parse(c.now),
  },
  {
    id: "slipping",
    name: "Slipping",
    hint: "Due date pushed more than once — the signal that a plan is wrong",
    match: (i, c) => visible(i, c) && c.dueChanges(i.id) > 1,
  },
  {
    id: "milestones",
    name: "Milestones",
    hint: "Outcomes, not actions",
    match: (i, c) => visible(i, c) && i.kind === "milestone",
  },
  {
    id: "parked",
    name: "Parked",
    hint: "Your own not-now list. Never mixed into the archive",
    match: (i, c) => c.tier(i.id) === "parked",
  },
  {
    id: "archive",
    name: "Archive",
    hint: "Settled by the system: finished chores and untouched orphan notes",
    match: (i, c) => c.tier(i.id) === "settled",
  },
];

export function projectLens(id: string, name: string): Lens {
  return {
    id: `project:${id}`,
    name,
    hint: "Everything under this project, sub-projects included",
    match: (i, c) => visible(i, c) && i.project === id,
  };
}
