// SPEC 5 — the layout engine. Pure: no I/O, no clock, no DOM.
// Placement is force-directed. There is no time axis: dates are what a card says, not
// where it sits.

export type NodeKind = "task" | "note" | "person" | "location" | "event";

export interface LayoutNode {
  id: string;
  kind: NodeKind;
  project?: string;
  width: number;
  height: number;
}

export interface LayoutEdge {
  /** For a dependency this is the dependent: `from` depends on `to`. */
  from: string;
  /** For a dependency this is the prerequisite, and so is drawn to the left. */
  to: string;
  rel: "dependency" | "connection";
}

export interface LayoutOptions {
  /** Horizontal step between one link in a dependency chain and the next. */
  chainStep: number;
  /** Minimum clear space between two nodes at rest. */
  gap: number;

  // --- forces ---------------------------------------------------------------
  kDep: number;
  kConn: number;
  /** Holds a chain's left-to-right reading order without a time axis to do it. */
  kFlow: number;
  kCluster: number;
  kProject: number;
  kHome: number;
  repel: number;
  repelRadius: number;
  damping: number;
  dt: number;
  /** Hard cap on how far a node may move in one step. */
  maxStep: number;
  /** Per-iteration cooling. Below 1 it guarantees the solve terminates. */
  cooling: number;
  maxIterations: number;
  epsilon: number;
}

export const DEFAULTS: LayoutOptions = {
  chainStep: 268,
  gap: 26,
  kDep: 0.16,
  kConn: 0.048, // ≈ 0.3 · kDep — dependencies shape the layout, connections only nudge
  kFlow: 0.2,
  kCluster: 0.12,
  kProject: 0.08,
  kHome: 0.05,
  repel: 620,
  repelRadius: 320,
  damping: 0.74,
  dt: 0.5,
  maxStep: 26,
  cooling: 0.985,
  maxIterations: 500,
  epsilon: 0.05,
};

export interface Cluster {
  id: string;
  members: string[];
  project?: string;
}

export interface Placement {
  id: string;
  /** Centre of the node, in both axes. */
  x: number;
  y: number;
  /** Position along its dependency chain: 0 for a node with no prerequisites. */
  depth: number;
}

export interface LayoutResult {
  placements: Map<string, Placement>;
  clusters: Cluster[];
  stats: {
    iterations: number;
    settled: boolean;
    residual: number;
  };
}
