import type { HistoryEntry, Item } from "../core/model";
import type { VaultData, VaultStore } from "./port";

/** Adapter for tests and for the browser prototype. Writes go nowhere. */
export class MemoryStore implements VaultStore {
  constructor(private data: VaultData) {}

  async load(): Promise<VaultData> {
    return this.data;
  }
  async create(item: Item) {
    this.data.items.push(item);
  }
  async update(item: Item) {
    const i = this.data.items.findIndex((x) => x.id === item.id);
    if (i >= 0) this.data.items[i] = item;
  }
  async remove(item: Item) {
    this.data.items = this.data.items.filter((x) => x.id !== item.id);
  }
  async history(entry: HistoryEntry) {
    this.data.history.push(entry);
  }
}
