import MiniSearch from "minisearch";
import type { HistoryEntry, Item, Link, Project } from "../core/model";
import { type Tier, tierOf } from "../core/settle";
import { urgency } from "../core/urgency";
import type { VaultData } from "./port";

// SPEC 9.5 — records are truth, everything else is a cache. This is the cache:
// derived at load, never persisted, and a bad one is fixed by restarting.

export interface Backlink {
  from: string;
  link: Link;
}

export class VaultIndex {
  items = new Map<string, Item>();
  projects = new Map<string, Project>();
  history: HistoryEntry[] = [];

  private inbound = new Map<string, Backlink[]>();
  private tiers = new Map<string, Tier>();
  private dueChangeCount = new Map<string, number>();
  private search!: MiniSearch<{ id: string; text: string }>;

  constructor(data: VaultData) {
    for (const p of data.projects) this.projects.set(p.id, p);
    for (const i of data.items) this.items.set(i.id, i);
    this.history = [...data.history];
    this.rebuild();
  }

  rebuild(now = new Date().toISOString()): void {
    this.inbound.clear();
    for (const item of this.items.values()) {
      for (const link of item.links) {
        if (!this.items.has(link.to)) continue; // dangling: dropped at load (SPEC 9.2)
        const list = this.inbound.get(link.to) ?? [];
        list.push({ from: item.id, link });
        this.inbound.set(link.to, list);
      }
    }

    this.dueChangeCount.clear();
    for (const h of this.history) {
      if (h.op !== "due_changed") continue;
      this.dueChangeCount.set(h.item, (this.dueChangeCount.get(h.item) ?? 0) + 1);
    }

    this.tiers.clear();
    for (const item of this.items.values()) {
      const inbound = this.inboundOf(item.id).length;
      const outbound = item.links.filter((l) => this.items.has(l.to)).length;
      const linkedToActive = this.neighbours(item.id).some((n) => {
        const other = this.items.get(n);
        return (
          !!other && (other.status === "open" || other.kind === "milestone" || !!other.project)
        );
      });
      this.tiers.set(item.id, tierOf({ item, inbound, outbound, linkedToActive, now }));
    }

    this.search = new MiniSearch({ fields: ["text"], storeFields: ["id"] });
    this.search.addAll([...this.items.values()].map((i) => ({ id: i.id, text: i.text })));
  }

  inboundOf(id: string): Backlink[] {
    return this.inbound.get(id) ?? [];
  }

  neighbours(id: string): string[] {
    const out = (this.items.get(id)?.links ?? []).map((l) => l.to);
    return [...new Set([...out, ...this.inboundOf(id).map((b) => b.from)])];
  }

  children(id: string): Item[] {
    return this.inboundOf(id)
      .filter((b) => b.link.type === "child-of")
      .map((b) => this.items.get(b.from))
      .filter((i): i is Item => !!i);
  }

  parentOf(id: string): Item | undefined {
    const link = this.items.get(id)?.links.find((l) => l.type === "child-of");
    return link ? this.items.get(link.to) : undefined;
  }

  tier = (id: string): Tier => this.tiers.get(id) ?? "active";
  dueChanges = (id: string): number => this.dueChangeCount.get(id) ?? 0;

  blockingCount(id: string): number {
    return (this.items.get(id)?.links ?? []).filter((l) => l.type === "blocks").length;
  }

  /** SPEC 2.3 — activity over the last N days, used for surfacing. */
  projectMomentum(project: string | undefined, now: string): number {
    if (!project) return 0;
    const cutoff = Date.parse(now) - 30 * 86_400_000;
    let n = 0;
    for (const item of this.items.values()) {
      if (item.project === project && Date.parse(item.modified) >= cutoff) n++;
    }
    return Math.min(3, n / 4);
  }

  urgencyOf(item: Item, now: string): number {
    return urgency({
      item,
      blockingCount: this.blockingCount(item.id),
      projectMomentum: this.projectMomentum(item.project, now),
      milestoneProximity: 0,
      deferralCount: this.dueChanges(item.id),
      now,
    });
  }

  matches(query: string): Set<string> | null {
    const q = query.trim();
    if (!q) return null;
    return new Set(this.search.search(q, { prefix: true, fuzzy: 0.2 }).map((r) => r.id));
  }

  historyFor(id: string): HistoryEntry[] {
    return this.history.filter((h) => h.item === id);
  }
}
