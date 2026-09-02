import type { Derived } from "./derived";
import { type VaultObject, isInboxed } from "./objects";

// SPEC 7 — views are switchable lenses over one graph. They are designed, not
// user-created: there is no "new view" and no duplication, which keeps every view
// meaningful and the switcher short.
//
// A view no longer carries a layout mode. With the time axis gone there is one way to
// place things, so what distinguishes a view is what it contains, which arrows it draws,
// and what it emphasises.

export type ArrowPolicy = "dependencies" | "dependencies+connections" | "connections" | "on-focus";

export interface ViewContext {
  now: string;
  derived: Derived;
}

export interface View {
  id: string;
  name: string;
  hint: string;
  arrows: ArrowPolicy;
  contents: (o: VaultObject, c: ViewContext) => boolean;
  /** SPEC 7.1 — full opacity, or backdrop. Only Active makes the distinction. */
  emphasises?: (o: VaultObject, c: ViewContext) => boolean;
}

const DAY = 86_400_000;
const active = (o: VaultObject, c: ViewContext) => c.derived.tier.get(o.id) === "active";
// SPEC 3.2 — an inboxed item is hidden from the canvas in every view.
const isThing = (o: VaultObject) => o.type !== "project" && !isInboxed(o);
const editedWithin = (o: VaultObject, c: ViewContext, days: number) =>
  Date.parse(c.now) - Date.parse(o.modified) <= days * DAY;

export const VIEWS: View[] = [
  {
    id: "active",
    name: "Active",
    hint: "Everything still live — incomplete tasks, upcoming and recently-passed events, notes",
    arrows: "dependencies",
    contents: (o, c) => isThing(o) && active(o, c),
    emphasises: (o, c) => {
      const { derived } = c;
      if (derived.overdue.has(o.id)) return true; // 1
      const when =
        o.type === "task" ? (o.due ?? o.scheduled) : o.type === "event" ? o.date : undefined;
      if (when && Date.parse(when) - Date.parse(c.now) <= 7 * DAY) return true; // 2
      if (derived.recentlyCleared.has(o.id)) return true; // 3
      return editedWithin(o, c, 7); // 4
    },
  },
  {
    id: "upcoming",
    name: "Upcoming",
    hint: "What is coming, plus undated tasks that are waiting on something else",
    arrows: "dependencies",
    contents: (o, c) => {
      if (!isThing(o) || !active(o, c)) return false;
      if (o.type === "note") return false;
      if (o.type === "person" || o.type === "location") return false;
      if (o.type === "event") return true;
      if (o.type !== "task") return false;
      // SPEC 7 — an undated task earns its place here by waiting, not by having a date.
      return Boolean(o.due ?? o.scheduled) || c.derived.waitingOn.has(o.id);
    },
  },
  {
    id: "recent",
    name: "Recent",
    hint: "Created or edited in the last 7 days",
    arrows: "dependencies+connections",
    contents: (o, c) => isThing(o) && active(o, c) && editedWithin(o, c, 7),
  },
  {
    id: "people",
    name: "People",
    hint: "People as hubs, with what involves them arranged around",
    arrows: "connections",
    contents: (o, c) =>
      isThing(o) &&
      active(o, c) &&
      (o.type === "person" || (c.derived.connections.get(o.id) ?? []).length > 0),
  },
  {
    id: "places",
    name: "Places",
    hint: "Locations as hubs",
    arrows: "connections",
    contents: (o, c) =>
      isThing(o) &&
      active(o, c) &&
      (o.type === "location" || (c.derived.connections.get(o.id) ?? []).length > 0),
  },
  {
    id: "projects",
    name: "Projects",
    hint: "Project regions and the work inside them",
    arrows: "dependencies",
    contents: (o, c) => isThing(o) && active(o, c) && "project" in o && Boolean(o.project),
  },
  {
    id: "archive",
    name: "Archive",
    hint: "Completed, passed and archived",
    arrows: "on-focus",
    contents: (o, c) => isThing(o) && c.derived.tier.get(o.id) === "archived",
  },
];

export const viewById = (id: string): View => VIEWS.find((v) => v.id === id) ?? (VIEWS[0] as View);
