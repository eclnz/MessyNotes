// SPEC 2 — the object model. Six types, three link types, and links that belong to
// neither end. Pure types: no I/O.

export type ObjectType = "task" | "note" | "person" | "location" | "event" | "project";

export type TaskStatus = "open" | "done" | "skipped";

interface Base {
  id: string;
  type: ObjectType;
  created: string;
  modified: string;
}

export interface Task extends Base {
  type: "task";
  title: string;
  notes?: string;
  status: TaskStatus;
  /** SPEC 19.1 — when I intend to work on it. The field that recurs. */
  scheduled?: string;
  /** SPEC 19.1 — the deadline. */
  due?: string;
  /** SPEC 19.3 — set on a recurring series; the deadline is derived from each occurrence. */
  dueOffsetDays?: number;
  recurrence?: string;
  project?: string;
  subtasks?: { title: string; done: boolean }[];
  resolved?: string;
  /** SPEC 8.2 — a per-object override of the global archive delay. */
  archiveAfterDays?: number;
  /** SPEC 3.2 — captured but not yet placed: kept off the canvas, links and dates intact. */
  inboxed?: boolean;
}

export interface Note extends Base {
  type: "note";
  title: string;
  body?: string;
  project?: string;
  attachments?: string[];
  /** SPEC 3.2 — captured but not yet placed. */
  inboxed?: boolean;
}

export interface Person extends Base {
  type: "person";
  name: string;
  /** SPEC 5.5 — people transcend projects but can also be members. */
  projects?: string[];
}

export interface Location extends Base {
  type: "location";
  name: string;
  address?: string;
  projects?: string[];
}

/** SPEC 20 — something that will occur. No checkbox, no due date; an event is its date. */
export interface EventObject extends Base {
  type: "event";
  title: string;
  notes?: string;
  date: string;
  /** SPEC 20.2 — with a duration the event draws as a span, without one as a point. */
  durationDays?: number;
  recurrence?: string;
  project?: string;
  /** SPEC 20.3 — set when a passed event is marked as not having occurred. */
  didNotHappen?: boolean;
  /** SPEC 15 — present on an imported event until it is edited locally. */
  source?: string;
}

export interface Project extends Base {
  type: "project";
  name: string;
  /** SPEC 5.5 — nests up to three levels. */
  parent?: string;
  hue: number;
}

export type VaultObject = Task | Note | Person | Location | EventObject | Project;

/**
 * SPEC 2 — a link belongs to neither end, so it is stored separately rather than on one
 * of the objects. A dependency is directed: `from` depends on `to`, so `to` is the
 * prerequisite. A connection is undirected.
 */
export type Link =
  | { type: "dependency"; from: string; to: string }
  | { type: "connection"; a: string; b: string };

export interface Vault {
  objects: VaultObject[];
  links: Link[];
}

export const titleOf = (o: VaultObject): string => ("title" in o ? o.title : o.name);

export const dateOf = (o: VaultObject): string | undefined => {
  if (o.type === "event") return o.date;
  if (o.type === "task") return o.due ?? o.scheduled;
  return undefined;
};

/** SPEC 3.2 — an inboxed item is off the canvas until it is placed. */
export const isInboxed = (o: VaultObject): boolean =>
  (o.type === "task" || o.type === "note") && o.inboxed === true;
