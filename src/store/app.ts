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

/** SPEC 4.1, 4.2 — a mode that persists until it is committed or cancelled. */
export type LinkKind = "connection" | "depends-on" | "leads-to";

export interface AppState {
  vault: Vault;
  viewId: string;
  focus?: string;
  selected?: string;
  editing?: string;
  query: string;
  hops: number;
  /** Multi-select: the sources a link would be made from (SPEC 4.1). */
  selection: string[];
  linking?: LinkKind;
  targets: string[];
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
  toggleSelected: (id: string) => void;
  startLinking: (kind: LinkKind) => void;
  toggleTarget: (id: string) => void;
  cancelLinking: () => void;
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
  selection: [],
  targets: [],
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
  // SPEC 4.1 — selection is cleared when the view changes; carrying it across views
  // is not worth the complexity it creates.
  setView: (id) =>
    set({ viewId: id, focus: undefined, hops: 1, selection: [], linking: undefined, targets: [] }),
  setFocus: (id) => set({ focus: id, hops: 1, selected: id, selection: id ? [id] : [] }),
  select: (id) => set({ selected: id, selection: id ? [id] : [] }),

  toggleSelected: (id) =>
    set((s) => ({
      selection: s.selection.includes(id)
        ? s.selection.filter((x) => x !== id)
        : [...s.selection, id],
      selected: id,
    })),

  startLinking: (kind) => {
    const s = get();
    const sources = s.selection.length > 0 ? s.selection : s.selected ? [s.selected] : [];
    if (sources.length === 0) {
      set({ toast: "Select something to link from first" });
      return;
    }
    set({ linking: kind, selection: sources, targets: [] });
  },

  toggleTarget: (id) =>
    set((s) => ({
      targets: s.targets.includes(id) ? s.targets.filter((x) => x !== id) : [...s.targets, id],
    })),

  cancelLinking: () => set({ linking: undefined, targets: [] }),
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

// Dev-only handle so the harness can drive the app the way a person would.
if (import.meta.env.DEV) {
  (window as unknown as { __app: typeof useApp }).__app = useApp;
}
