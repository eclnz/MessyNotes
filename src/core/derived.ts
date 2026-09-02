import { type Link, type Vault, type VaultObject, dateOf } from "./objects";

// SPEC 4.5, 8, 19.5 — everything the UI needs that is not stored: what is waiting on
// what, what has passed, what has archived, what is overdue. Pure, and the clock is
// an input.

export type ItemState = "clear" | "waiting" | "done" | "skipped" | "passed" | "didnt-happen";
export type Tier = "active" | "archived";

export interface DerivedOptions {
  now: string;
  /** SPEC 8.2 — global, not per view. */
  archiveDelayDays: number;
}

export interface Derived {
  state: Map<string, ItemState>;
  tier: Map<string, Tier>;
  /** SPEC 4.5 — the unmet prerequisites behind a "waiting on N" label. */
  waitingOn: Map<string, string[]>;
  prerequisites: Map<string, string[]>;
  dependents: Map<string, string[]>;
  connections: Map<string, string[]>;
  overdue: Set<string>;
  /** SPEC 7.1 — a prerequisite was satisfied within the last 48 hours. */
  recentlyCleared: Set<string>;
}

const DAY = 86_400_000;

export function derive(vault: Vault, opts: DerivedOptions): Derived {
  const byId = new Map(vault.objects.map((o) => [o.id, o]));
  const now = Date.parse(opts.now);

  const prerequisites = new Map<string, string[]>();
  const dependents = new Map<string, string[]>();
  const connections = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, key: string, value: string) => {
    map.set(key, [...(map.get(key) ?? []), value]);
  };
  for (const link of vault.links) {
    if (link.type === "dependency") {
      if (!byId.has(link.from) || !byId.has(link.to)) continue;
      push(prerequisites, link.from, link.to);
      push(dependents, link.to, link.from);
    } else {
      if (!byId.has(link.a) || !byId.has(link.b)) continue;
      push(connections, link.a, link.b);
      push(connections, link.b, link.a);
    }
  }

  const state = new Map<string, ItemState>();
  const tier = new Map<string, Tier>();
  const overdue = new Set<string>();

  // First pass: everything that does not depend on another object's state.
  for (const o of vault.objects) {
    if (o.type === "event") {
      const passed = Date.parse(o.date) <= now;
      state.set(o.id, o.didNotHappen ? "didnt-happen" : passed ? "passed" : "clear");
    } else if (o.type === "task") {
      if (o.status === "done") state.set(o.id, "done");
      else if (o.status === "skipped") state.set(o.id, "skipped");
      const when = o.due ?? o.scheduled;
      if (o.status === "open" && when && Date.parse(when) < now) overdue.add(o.id);
    }
  }

  // SPEC 8.2, 8.5 — archiving is a property of the object, and an archived prerequisite
  // counts as satisfied (8.3), so it is resolved before the waiting pass.
  const delay = opts.archiveDelayDays * DAY;
  for (const o of vault.objects) {
    const ended = endedAt(o);
    const perObject =
      o.type === "task" && o.archiveAfterDays !== undefined ? o.archiveAfterDays * DAY : delay;
    tier.set(o.id, ended !== undefined && now - ended >= perObject ? "archived" : "active");
  }

  const satisfied = (id: string): boolean => {
    const s = state.get(id);
    if (tier.get(id) === "archived") return true; // SPEC 8.3
    return s === "done" || s === "passed";
  };

  const waitingOn = new Map<string, string[]>();
  const recentlyCleared = new Set<string>();
  for (const o of vault.objects) {
    if (o.type !== "task" || o.status !== "open") continue;
    const unmet = (prerequisites.get(o.id) ?? []).filter((p) => !satisfied(p));
    if (unmet.length > 0) {
      waitingOn.set(o.id, unmet);
      state.set(o.id, "waiting");
    } else {
      state.set(o.id, "clear");
      const cleared = (prerequisites.get(o.id) ?? []).some((p) => {
        const at = endedAt(byId.get(p));
        return at !== undefined && now - at <= 2 * DAY;
      });
      if (cleared) recentlyCleared.add(o.id);
    }
  }

  for (const o of vault.objects) if (!state.has(o.id)) state.set(o.id, "clear");

  return {
    state,
    tier,
    waitingOn,
    prerequisites,
    dependents,
    connections,
    overdue,
    recentlyCleared,
  };
}

/** When an object's life ended: completion for a task, its own date for an event. */
function endedAt(o: VaultObject | undefined): number | undefined {
  if (!o) return undefined;
  if (o.type === "task" && (o.status === "done" || o.status === "skipped")) {
    return Date.parse(o.resolved ?? o.modified);
  }
  if (o.type === "event" && !o.didNotHappen) {
    const end = Date.parse(o.date) + (o.durationDays ?? 0) * DAY;
    return end;
  }
  return undefined;
}

/** SPEC 19.2 — the date a card is positioned by, before any inference. */
export const effectiveDate = (o: VaultObject): string | undefined => dateOf(o);

export const isLinked = (links: Link[], a: string, b: string): boolean =>
  links.some(
    (l) =>
      (l.type === "dependency" && ((l.from === a && l.to === b) || (l.from === b && l.to === a))) ||
      (l.type === "connection" && ((l.a === a && l.b === b) || (l.a === b && l.b === a))),
  );
