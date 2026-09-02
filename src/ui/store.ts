import { create } from "zustand";
import type { Camera } from "../canvas/camera";
import type { Ctx } from "../commands/commands";
import * as cmd from "../commands/commands";
import { BUILT_IN_LENSES, type Lens, projectLens } from "../core/lens";
import type { Item } from "../core/model";
import { weight } from "../core/weight";
import { VaultIndex } from "../store/indexer";
import { MemoryStore } from "../store/memory";
import { NOW, loadSeed } from "./seed";

const data = loadSeed();
const index = new VaultIndex(data);
const ctx: Ctx = { index, store: new MemoryStore(data), now: () => NOW };
index.rebuild(NOW);

export interface AppState {
  index: VaultIndex;
  ctx: Ctx;
  version: number;
  selected: string | null;
  editing: string | null;
  lensId: string;
  query: string;
  cam: Camera;
  fitToken: number;

  lenses: () => Lens[];
  lens: () => Lens;
  matched: () => Set<string> | null;
  weightOf: (id: string) => number;
  itemsArray: () => Item[];

  bump: () => void;
  select: (id: string | null) => void;
  edit: (id: string | null) => void;
  setLens: (id: string) => void;
  setQuery: (q: string) => void;
  setCam: (cam: Camera) => void;
  requestFit: () => void;
}

export const useApp = create<AppState>((set, get) => ({
  index,
  ctx,
  version: 0,
  selected: null,
  editing: null,
  lensId: "today",
  query: "",
  cam: { x: 880, y: -110, zoom: 0.78 },
  fitToken: 0,

  lenses: () => [
    ...BUILT_IN_LENSES,
    ...[...get().index.projects.values()]
      .filter((p) => !p.parent)
      .map((p) => projectLens(p.id, p.name)),
  ],
  lens: () => {
    const s = get();
    const found = s.lenses().find((l) => l.id === s.lensId);
    if (found) return found;
    const fallback = BUILT_IN_LENSES[0];
    if (!fallback) throw new Error("no lenses defined");
    return fallback;
  },

  matched: () => {
    const s = get();
    const lens = s.lens();
    const lensCtx = { now: NOW, tier: s.index.tier, dueChanges: s.index.dueChanges };
    const search = s.index.matches(s.query);
    const out = new Set<string>();
    for (const item of s.index.items.values()) {
      if (!lens.match(item, lensCtx)) continue;
      if (search && !search.has(item.id)) continue;
      out.add(item.id);
    }
    return out;
  },

  weightOf: (id) => {
    const s = get();
    const item = s.index.items.get(id);
    if (!item) return 1;
    return weight({
      item,
      inbound: s.index.inboundOf(id).length,
      outbound: item.links.length,
      revisits30d: item.modified === item.created ? 0 : 1,
      now: NOW,
    });
  },

  itemsArray: () => [...get().index.items.values()],

  bump: () => set((s) => ({ version: s.version + 1 })),
  select: (id) => set({ selected: id }),
  edit: (id) => set({ editing: id, ...(id ? { selected: id } : {}) }),
  setLens: (id) => set((s) => ({ lensId: id, fitToken: s.fitToken + 1 })),
  setQuery: (q) => set((s) => ({ query: q, fitToken: s.fitToken + 1 })),
  setCam: (cam) => set({ cam }),
  requestFit: () => set((s) => ({ fitToken: s.fitToken + 1 })),
}));

export const commands = cmd;
export { NOW };

// Dev-only handle so the screenshot harness can drive the app the way a person would.
if (import.meta.env.DEV) {
  (window as unknown as { __app: typeof useApp }).__app = useApp;
}
