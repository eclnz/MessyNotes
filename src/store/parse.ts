import type { HistoryEntry, Item, Project } from "../core/model";

// SPEC 9.2 — one item per line, so a line is a record and a diff is one changed line
// per changed item. SPEC 9.4 — unknown keys are preserved, never dropped.

const ITEM_KEYS = [
  "id",
  "kind",
  "text",
  "status",
  "created",
  "modified",
  "resolved",
  "due",
  "project",
  "pos",
  "pinned",
  "links",
] as const;

const KNOWN = new Set<string>(ITEM_KEYS);

export function parseItem(line: string): Item {
  const raw = JSON.parse(line) as Record<string, unknown>;
  const extra: Record<string, unknown> = {};
  for (const k of Object.keys(raw)) if (!KNOWN.has(k)) extra[k] = raw[k];

  const item: Item = {
    id: String(raw.id),
    kind: (raw.kind as Item["kind"]) ?? "note",
    text: String(raw.text ?? ""),
    created: String(raw.created),
    modified: String(raw.modified ?? raw.created),
    pos: (raw.pos as [number, number]) ?? [0, 0],
    pinned: Boolean(raw.pinned),
    links: (raw.links as Item["links"]) ?? [],
  };
  if (raw.status !== undefined) item.status = raw.status as Item["status"];
  if (raw.resolved !== undefined) item.resolved = String(raw.resolved);
  if (raw.due !== undefined) item.due = String(raw.due);
  if (raw.project !== undefined) item.project = String(raw.project);
  if (Object.keys(extra).length > 0) item.extra = extra;
  return item;
}

/** Stable key order, so a semantic change is the only thing a diff ever shows. */
export function serializeItem(item: Item): string {
  const out: Record<string, unknown> = {};
  for (const k of ITEM_KEYS) {
    const v = item[k as keyof Item];
    if (v !== undefined) out[k] = v;
  }
  if (item.extra) for (const [k, v] of Object.entries(item.extra)) out[k] = v;
  return JSON.stringify(out);
}

export const parseNdjson = <T>(text: string, fn: (line: string) => T): T[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"))
    .map(fn);

export const parseItems = (text: string) => parseNdjson(text, parseItem);
export const parseProjects = (text: string) => parseNdjson(text, (l) => JSON.parse(l) as Project);
export const parseHistory = (text: string) =>
  parseNdjson(text, (l) => JSON.parse(l) as HistoryEntry);

export const serializeItems = (items: Item[]) => `${items.map(serializeItem).join("\n")}\n`;

/** SPEC 9.1 — the grouping key is the creation month, and creation month never changes. */
export const monthKey = (item: Item): string => item.created.slice(0, 7);
