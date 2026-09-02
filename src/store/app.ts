import { create } from "zustand";
import type { Vault } from "../core/objects";
import { VIEWS, type View, viewById } from "../core/views";
import type { CommandResult } from "./commands";
import { loadVault, saveVault } from "./vault";

// SPEC 12 — one global, ordered timeline. An entry records the vault before the change
// plus the view and focus that were active, so undo restores context and not just data.
// Snapshots rather than inverse operations: automated side effects are then part of the
// entry by construction, which is exactly what SPEC 12 asks for.

const DEPTH = 100;

export interface HistoryEntry {
  label: string;
  vault: Vault;
  viewId: string;
  focus?: string;
  subject?: string;
}

export interface AppState {
  vault: Vault;
  viewId: string;
  focus?: string;
  selected?: string;
  editing?: string;
  query: string;
  hops: number;
  now: string;
  archiveDelayDays: number;
  past: HistoryEntry[];
  future: HistoryEntry[];
  toast?: string;

  view: () => View;
  apply: (result: CommandResult) => void;
  undo: () => void;
  redo: () => void;
  setView: (id: string) => void;
  setFocus: (id?: string) => void;
  select: (id?: string) => void;
  edit: (id?: string) => void;
  setQuery: (q: string) => void;
  setHops: (n: number) => void;
  say: (message?: string) => void;
  reset: (vault: Vault) => void;
}

/** The demo clock, so the example vault reads the same whenever it is opened. */
export const NOW = "2026-08-26T09:30:00Z";

export const useApp = create<AppState>((set, get) => ({
  vault: loadVault(),
  viewId: VIEWS[0]?.id ?? "active",
  query: "",
  hops: 1,
  now: NOW,
  archiveDelayDays: 3,
  past: [],
  future: [],

  view: () => viewById(get().viewId),

  apply: (result) => {
    if (!result.label) return;
    const s = get();
    const entry: HistoryEntry = {
      label: result.label,
      vault: s.vault,
      viewId: s.viewId,
      focus: s.focus,
      subject: result.subject,
    };
    saveVault(result.vault);
    set({
      vault: result.vault,
      past: [...s.past, entry].slice(-DEPTH),
      future: [],
      toast: result.label,
      selected: result.subject ?? s.selected,
    });
  },

  undo: () => {
    const s = get();
    const entry = s.past[s.past.length - 1];
    if (!entry) return;
    saveVault(entry.vault);
    // SPEC 12 — a missing context never blocks an undo; the navigation is best-effort.
    const viewExists = VIEWS.some((v) => v.id === entry.viewId);
    const focusExists = entry.focus ? entry.vault.objects.some((o) => o.id === entry.focus) : false;
    set({
      vault: entry.vault,
      past: s.past.slice(0, -1),
      future: [
        {
          label: entry.label,
          vault: s.vault,
          viewId: s.viewId,
          focus: s.focus,
          subject: entry.subject,
        },
        ...s.future,
      ].slice(0, DEPTH),
      viewId: viewExists ? entry.viewId : s.viewId,
      focus: focusExists ? entry.focus : undefined,
      selected: entry.subject,
      toast: `Undid: ${entry.label.toLowerCase()}${viewExists ? "" : " — its view is gone, staying here"}`,
    });
  },

  redo: () => {
    const s = get();
    const entry = s.future[0];
    if (!entry) return;
    saveVault(entry.vault);
    set({
      vault: entry.vault,
      future: s.future.slice(1),
      past: [
        ...s.past,
        {
          label: entry.label,
          vault: s.vault,
          viewId: s.viewId,
          focus: s.focus,
          subject: entry.subject,
        },
      ].slice(-DEPTH),
      toast: `Redid: ${entry.label.toLowerCase()}`,
    });
  },

  // SPEC 12 — pure navigation is not on the timeline.
  setView: (id) => set({ viewId: id, focus: undefined, hops: 1 }),
  setFocus: (id) => set({ focus: id, hops: 1, selected: id }),
  select: (id) => set({ selected: id }),
  edit: (id) => set({ editing: id, selected: id ?? get().selected }),
  setQuery: (query) => set({ query }),
  setHops: (hops) => set({ hops: Math.max(1, Math.min(4, hops)) }),
  say: (toast) => set({ toast }),
  reset: (vault) => {
    saveVault(vault);
    set({
      vault,
      past: [],
      future: [],
      focus: undefined,
      selected: undefined,
      toast: "Reset to the example vault",
    });
  },
}));
