// SPEC 5.1, 5.6 — the layout engine. Pure: no I/O, no clock, no DOM.
// Given nodes, edges and options it returns placements. Nothing else in the app
// decides where anything goes.

export type LayoutMode = "time-spring" | "spring" | "time-grid";
export type Granularity = "day" | "week" | "month";
export type NodeKind = "task" | "note" | "event" | "person" | "location";

export interface LayoutNode {
  id: string;
  kind: NodeKind;
  /** Effective date (SPEC 19.2): due, else scheduled, else undefined. */
  date?: string;
  project?: string;
  width: number;
  height: number;
}

export interface LayoutEdge {
  /** For a dependency this is the dependent: `from` depends on `to`. */
  from: string;
  /** For a dependency this is the prerequisite, and so belongs earlier in time. */
  to: string;
  /** SPEC 2 — dependencies shape the layout; connections pull far more weakly. */
  rel: "dependency" | "connection";
}

export interface LayoutOptions {
  mode: LayoutMode;
  granularity: Granularity;
  /** The clock is an input, never read inside the engine. */
  now: string;
  columnWidth: number;
  /** Minimum vertical gap between two cards at rest. */
  gap: number;
  /** SPEC 5.1 — "No date" sits far right by default, far left as a backlog. */
  noDateSide: "right" | "left";

  // --- the constants §21 leaves to calibration -------------------------------
  kDep: number;
  kConn: number;
  kCluster: number;
  kProject: number;
  /** Weak pull back toward a node's seeded position; see the note in solve.ts. */
  kHome: number;
  repel: number;
  /** Adjacent-column repulsion is weaker than same-column. */
  adjacentRepel: number;
  damping: number;
  dt: number;
  maxIterations: number;
  /** Settled when the largest single-step movement falls below this. */
  epsilon: number;
}

export const DEFAULTS: LayoutOptions = {
  mode: "time-spring",
  granularity: "day",
  now: "1970-01-01T00:00:00Z",
  columnWidth: 264,
  gap: 14,
  noDateSide: "right",
  kDep: 0.42,
  kConn: 0.126, // ≈ 0.3 · kDep (SPEC 5.6)
  kCluster: 0.18,
  kProject: 0.12,
  kHome: 0.06,
  repel: 1400,
  adjacentRepel: 0.5,
  damping: 0.82,
  dt: 0.55,
  maxIterations: 400,
  epsilon: 0.05,
};

export type ColumnKind = "overdue" | "date" | "nodate";

export interface Column {
  index: number;
  kind: ColumnKind;
  /** Period start for a date column; stable id otherwise. */
  key: string;
  x: number;
}

export interface Cluster {
  id: string;
  members: string[];
  /** The project most of its members belong to; "" when unprojected. */
  project?: string;
  /** Earliest effective date among members; undefined if none are dated. */
  earliest?: string;
}

export interface Placement {
  id: string;
  /** Left edge of the node's column. */
  x: number;
  /** Vertical centre of the node. */
  y: number;
  column: number;
}

export interface LayoutResult {
  placements: Map<string, Placement>;
  columns: Column[];
  clusters: Cluster[];
  stats: {
    iterations: number;
    settled: boolean;
    /** Largest movement in the final step. */
    residual: number;
  };
}
