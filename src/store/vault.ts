import linksRaw from "../../fixtures/example-vault/links.ndjson?raw";
import objectsRaw from "../../fixtures/example-vault/objects.ndjson?raw";
import type { Link, Task, Vault, VaultObject } from "../core/objects";

// SPEC 18 — local-first. The vault lives in a local store, the app works offline, and
// there is no account. Export and import is a single JSON file.

const STORAGE_KEY = "messynotes.vault.v1";

const lines = <T>(text: string): T[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T);

export const exampleVault = (): Vault => ({
  objects: lines<VaultObject>(objectsRaw),
  links: lines<Link>(linksRaw),
});

export function loadVault(): Vault {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return JSON.parse(stored) as Vault;
  } catch {
    // A vault that will not parse is not worth failing to start over.
  }
  return exampleVault();
}

export function saveVault(vault: Vault): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
  } catch {
    // Private windows and full quotas are not errors worth interrupting anyone for.
  }
}

export const clearVault = (): void => localStorage.removeItem(STORAGE_KEY);

export const exportJson = (vault: Vault): string => JSON.stringify(vault, null, 2);

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}`;
}

export const isTask = (o: VaultObject | undefined): o is Task => o?.type === "task";
