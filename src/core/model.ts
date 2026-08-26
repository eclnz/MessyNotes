// Pure domain types. This module imports nothing.

export type Kind = "note" | "task" | "milestone";
export type Status = "open" | "done" | "parked" | "dropped";
export type LinkType = "child-of" | "blocks" | "relates-to" | "evidence-for";
export type LinkSource = "gesture" | "proximity" | "sweep" | "cluster";

export interface Link {
  type: LinkType;
  to: string;
  source: LinkSource;
}

export interface Item {
  id: string;
  kind: Kind;
  text: string;
  status?: Status;
  created: string;
  modified: string;
  resolved?: string;
  due?: string;
  project?: string;
  pos: [number, number];
  pinned: boolean;
  links: Link[];
  /** Keys written by a build that this one does not understand. Preserved verbatim (SPEC 9.4). */
  extra?: Record<string, unknown>;
}

export interface Project {
  id: string;
  name: string;
  parent?: string;
  spunOutOf?: string;
  hue: number;
  created: string;
}

export type HistoryOp =
  | "created"
  | "edited"
  | "linked"
  | "unlinked"
  | "due_set"
  | "due_changed"
  | "status_changed"
  | "resolved"
  | "parked"
  | "archived"
  | "restored"
  | "project_moved";

export interface HistoryEntry {
  t: string;
  item: string;
  op: HistoryOp;
  from?: string;
  to?: string;
}

export const isTask = (i: Item): boolean => i.kind === "task";
export const isOpen = (i: Item): boolean => i.status === "open";
export const isDone = (i: Item): boolean => i.status === "done";

export const DAY_MS = 86_400_000;

export function daysBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / DAY_MS;
}
