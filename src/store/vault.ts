import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { HistoryEntry, Item } from "../core/model";
import {
  monthKey,
  parseHistory,
  parseItems,
  parseProjects,
  serializeItem,
  serializeItems,
} from "./parse";
import type { VaultData, VaultStore } from "./port";

// SPEC 9 — records are one line each, grouped one file per calendar month of creation.
// Not used by the browser prototype; this is the adapter the desktop shell binds.

export class FsVaultStore implements VaultStore {
  private cache = new Map<string, Item[]>();

  constructor(private root: string) {}

  private monthPath(key: string) {
    return join(this.root, "items", `${key}.ndjson`);
  }

  async load(): Promise<VaultData> {
    const itemsDir = join(this.root, "items");
    await mkdir(itemsDir, { recursive: true });
    const files = (await readdir(itemsDir)).filter((f) => f.endsWith(".ndjson")).sort();

    const items: Item[] = [];
    for (const f of files) {
      const parsed = parseItems(await readFile(join(itemsDir, f), "utf8"));
      this.cache.set(f.replace(".ndjson", ""), parsed);
      items.push(...parsed);
    }
    return {
      items,
      projects: parseProjects(await this.readOptional("projects.ndjson")),
      history: parseHistory(await this.readOptional("history.ndjson")),
    };
  }

  private async readOptional(name: string): Promise<string> {
    try {
      return await readFile(join(this.root, name), "utf8");
    } catch {
      return "";
    }
  }

  /** Append. No rewrite — capture is the hot path. */
  async create(item: Item): Promise<void> {
    const key = monthKey(item);
    const path = this.monthPath(key);
    await mkdir(dirname(path), { recursive: true });
    const list = this.cache.get(key) ?? [];
    list.push(item);
    this.cache.set(key, list);
    await appendLine(path, serializeItem(item));
  }

  async update(item: Item): Promise<void> {
    const key = monthKey(item);
    const list = this.cache.get(key) ?? [];
    const i = list.findIndex((x) => x.id === item.id);
    if (i < 0) return this.create(item);
    list[i] = item;
    await atomicWrite(this.monthPath(key), serializeItems(list));
  }

  async remove(item: Item): Promise<void> {
    const key = monthKey(item);
    const list = (this.cache.get(key) ?? []).filter((x) => x.id !== item.id);
    this.cache.set(key, list);
    await atomicWrite(this.monthPath(key), serializeItems(list));
  }

  async history(entry: HistoryEntry): Promise<void> {
    await appendLine(join(this.root, "history.ndjson"), JSON.stringify(entry));
  }
}

async function appendLine(path: string, line: string): Promise<void> {
  const { appendFile } = await import("node:fs/promises");
  await appendFile(path, `${line}\n`, "utf8");
}

/** Temp file, then rename. A torn write must never leave a truncated month. */
async function atomicWrite(path: string, contents: string): Promise<void> {
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, contents, "utf8");
  await rename(tmp, path);
}
