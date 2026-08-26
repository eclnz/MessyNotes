import type { HistoryEntry, Item, Project } from "../core/model";

// SPEC 12.2 — storage is a port with two adapters from day one.

export interface VaultData {
  items: Item[];
  projects: Project[];
  history: HistoryEntry[];
}

export interface VaultStore {
  load(): Promise<VaultData>;
  /** Append one line to the current month file. Capture is the hot path and stays O(1). */
  create(item: Item): Promise<void>;
  /** Rewrite that item's month file, debounced and atomic. */
  update(item: Item): Promise<void>;
  remove(item: Item): Promise<void>;
  history(entry: HistoryEntry): Promise<void>;
}
