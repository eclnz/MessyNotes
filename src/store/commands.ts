import type { Link, ObjectType, Task, Vault, VaultObject } from "../core/objects";
import { newId } from "./vault";

// SPEC 12 — every mutation is one entry on one timeline, and undo restores the whole
// resulting state. Commands are therefore pure: vault in, vault out, plus a label.
// Automated side effects are part of the command that caused them, never separate.

export interface CommandResult {
  vault: Vault;
  label: string;
  /** The object the change is about, so undo can bring it back into view. */
  subject?: string;
}

const touch = (o: VaultObject, now: string): VaultObject => ({ ...o, modified: now });

const replace = (vault: Vault, id: string, fn: (o: VaultObject) => VaultObject): Vault => ({
  ...vault,
  objects: vault.objects.map((o) => (o.id === id ? fn(o) : o)),
});

export function createObject(
  vault: Vault,
  type: Exclude<ObjectType, "project">,
  now: string,
  title = "",
): CommandResult {
  const id = newId(type.slice(0, 2));
  const base = { id, created: now, modified: now };
  let object: VaultObject;
  if (type === "task") object = { ...base, type, title, status: "open" };
  else if (type === "note") object = { ...base, type, title };
  else if (type === "event") object = { ...base, type, title, date: now.slice(0, 10) };
  else object = { ...base, type, name: title };
  return {
    vault: { ...vault, objects: [...vault.objects, object] },
    label: `Created a ${type}`,
    subject: id,
  };
}

/** SPEC 3.2 — quick capture: unlinked, unprojected, and off the canvas until placed. */
export function captureToInbox(
  vault: Vault,
  type: "task" | "note",
  title: string,
  now: string,
): CommandResult {
  const created = createObject(vault, type, now, title);
  const id = created.subject ?? "";
  return {
    vault: {
      ...created.vault,
      objects: created.vault.objects.map((o) =>
        o.id === id && (o.type === "task" || o.type === "note") ? { ...o, inboxed: true } : o,
      ),
    },
    label: `Captured a ${type}`,
    subject: id,
  };
}

/** SPEC 3.2 — placing an item is what puts it on the canvas. */
export function placeOnCanvas(vault: Vault, id: string, now: string): CommandResult {
  return {
    vault: replace(vault, id, (o) =>
      o.type === "task" || o.type === "note" ? touch({ ...o, inboxed: false }, now) : o,
    ),
    label: "Placed on the canvas",
    subject: id,
  };
}

/**
 * SPEC 3.2 — un-placing removes project membership and takes the item off the canvas.
 * Links are kept, and dependents stay waiting on it: an inboxed prerequisite is still
 * unmet, which is the honest reading.
 */
export function moveToInbox(vault: Vault, id: string, now: string): CommandResult {
  return {
    vault: replace(vault, id, (o) =>
      o.type === "task" || o.type === "note"
        ? touch({ ...o, inboxed: true, project: undefined }, now)
        : o,
    ),
    label: "Moved to the Inbox",
    subject: id,
  };
}

export function editTitle(vault: Vault, id: string, title: string, now: string): CommandResult {
  return {
    vault: replace(vault, id, (o) =>
      touch("title" in o ? { ...o, title } : { ...o, name: title }, now),
    ),
    label: "Edited",
    subject: id,
  };
}

/** SPEC 3.5 — deleting a task never deletes the people, places or notes it referenced. */
export function deleteObject(vault: Vault, id: string): CommandResult {
  return {
    vault: {
      objects: vault.objects.filter((o) => o.id !== id),
      links: vault.links.filter((l) =>
        l.type === "dependency" ? l.from !== id && l.to !== id : l.a !== id && l.b !== id,
      ),
    },
    label: "Deleted",
  };
}

/** SPEC 8.1 — dependents become clear and un-dim immediately; that is derived, not stored. */
export function toggleComplete(vault: Vault, id: string, now: string): CommandResult {
  const target = vault.objects.find((o) => o.id === id);
  if (target?.type !== "task") return { vault, label: "" };
  const done = target.status === "done";
  return {
    vault: replace(vault, id, (o) =>
      o.type === "task"
        ? touch({ ...o, status: done ? "open" : "done", resolved: done ? undefined : now }, now)
        : o,
    ),
    label: done ? "Reopened" : "Completed",
    subject: id,
  };
}

/** SPEC 20.3 — a passed event can be marked as not having occurred. Reversible. */
export function toggleDidNotHappen(vault: Vault, id: string, now: string): CommandResult {
  const target = vault.objects.find((o) => o.id === id);
  if (target?.type !== "event") return { vault, label: "" };
  return {
    vault: replace(vault, id, (o) =>
      o.type === "event" ? touch({ ...o, didNotHappen: !o.didNotHappen }, now) : o,
    ),
    label: target.didNotHappen ? "Marked as happened" : "Marked didn't happen",
    subject: id,
  };
}

export function setDue(
  vault: Vault,
  id: string,
  due: string | undefined,
  now: string,
): CommandResult {
  return {
    vault: replace(vault, id, (o) => (o.type === "task" ? touch({ ...o, due }, now) : o)),
    label: due ? "Set the deadline" : "Cleared the deadline",
    subject: id,
  };
}

export function setProject(
  vault: Vault,
  id: string,
  project: string | undefined,
  now: string,
): CommandResult {
  return {
    vault: replace(vault, id, (o) =>
      o.type === "task" || o.type === "note" || o.type === "event"
        ? touch({ ...o, project }, now)
        : o,
    ),
    label: project ? "Moved to a project" : "Removed from its project",
    subject: id,
  };
}

/** SPEC 4.2 — refused if it would create a cycle; the caller is told which path. */
export function addDependency(
  vault: Vault,
  dependent: string,
  prerequisite: string,
): CommandResult & { refused?: string[] } {
  if (dependent === prerequisite) return { vault, label: "", refused: [dependent] };
  const cycle = pathBetween(vault.links, prerequisite, dependent);
  if (cycle) return { vault, label: "", refused: [...cycle, prerequisite] };
  const exists = vault.links.some(
    (l) => l.type === "dependency" && l.from === dependent && l.to === prerequisite,
  );
  if (exists) return { vault, label: "" };
  return {
    vault: {
      ...vault,
      links: [...vault.links, { type: "dependency", from: dependent, to: prerequisite }],
    },
    label: "Linked a prerequisite",
    subject: dependent,
  };
}

/**
 * SPEC 4.1 — Done commits all source × target links in one operation, and therefore as
 * one undo entry. Links that would create a cycle are refused individually; the rest of
 * the batch still commits (SPEC 4.2).
 */
export function linkBatch(
  vault: Vault,
  sources: string[],
  targets: string[],
  kind: "connection" | "depends-on" | "leads-to",
): CommandResult & { refused: string[][] } {
  let next = vault;
  const refused: string[][] = [];
  let made = 0;

  for (const source of sources) {
    for (const target of targets) {
      if (source === target) continue;
      let step: CommandResult & { refused?: string[] };
      if (kind === "connection") step = addConnection(next, source, target);
      else if (kind === "depends-on") step = addDependency(next, source, target);
      else step = addDependency(next, target, source);
      if (step.refused) {
        refused.push(step.refused);
        continue;
      }
      if (step.label) made += 1;
      next = step.vault;
    }
  }

  const noun =
    kind === "connection"
      ? made === 1
        ? "connection"
        : "connections"
      : made === 1
        ? "dependency"
        : "dependencies";
  return {
    vault: next,
    label: made === 0 ? "" : `Made ${made} ${noun}`,
    subject: sources[0],
    refused,
  };
}

export function addConnection(vault: Vault, a: string, b: string): CommandResult {
  if (a === b) return { vault, label: "" };
  const exists = vault.links.some(
    (l) => l.type === "connection" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)),
  );
  if (exists) return { vault, label: "" };
  return {
    vault: { ...vault, links: [...vault.links, { type: "connection", a, b }] },
    label: "Connected",
    subject: a,
  };
}

export function removeLink(vault: Vault, link: Link): CommandResult {
  return {
    vault: { ...vault, links: vault.links.filter((l) => !same(l, link)) },
    label: "Removed a link",
  };
}

const same = (a: Link, b: Link): boolean =>
  a.type === "dependency" && b.type === "dependency"
    ? a.from === b.from && a.to === b.to
    : a.type === "connection" && b.type === "connection"
      ? (a.a === b.a && a.b === b.b) || (a.a === b.b && a.b === b.a)
      : false;

/** Walks prerequisites; returns the path if `to` is reachable from `from`. */
function pathBetween(links: Link[], from: string, to: string): string[] | undefined {
  const next = new Map<string, string[]>();
  for (const l of links) {
    if (l.type !== "dependency") continue;
    next.set(l.from, [...(next.get(l.from) ?? []), l.to]);
  }
  const queue: string[][] = [[from]];
  const seen = new Set([from]);
  while (queue.length > 0) {
    const path = queue.shift();
    const head = path?.[path.length - 1];
    if (!path || !head) continue;
    if (head === to) return path;
    for (const n of next.get(head) ?? []) {
      if (seen.has(n)) continue;
      seen.add(n);
      queue.push([...path, n]);
    }
  }
  return undefined;
}
