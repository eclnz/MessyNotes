// SPEC 5 — the layout engine. Pure: no I/O, no clock, no DOM.
//
// Placement is deterministic, not force-directed. A force layout settles wherever its
// forces balance, which is not the same as being readable: regions interpenetrate, loose
// items scatter, and dead space pushes the zoom out until nothing can be read. Tidiness
// is not an equilibrium, so it is constructed instead.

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
  /** For a dependency this is the prerequisite, and so is placed to the left. */
  to: string;
  rel: "dependency" | "connection";
}

export interface LayoutOptions {
  /** Space between one step of a chain and the next. */
  columnGap: number;
  /** Space between rows within a chain. */
  rowGap: number;
  /** Space between one chain and the next inside a project. */
  chainGap: number;
  /** Space between project blocks. */
  blockGap: number;
  /** Padding inside a project region, around its members. */
  regionPad: number;
  /** How wide a row of blocks may grow before wrapping. */
  canvasWidth: number;
  /** How wide one project's chains may grow before wrapping onto a new row. */
  groupWidth: number;
  /** Vertical offset of a satellite pill below the card it belongs to. */
  satelliteGap: number;
}

export const DEFAULTS: LayoutOptions = {
  columnGap: 44,
  rowGap: 18,
  chainGap: 40,
  blockGap: 76,
  regionPad: 22,
  canvasWidth: 2600,
  groupWidth: 1180,
  satelliteGap: 8,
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
    /** Kept for the harness; a deterministic arrangement does not iterate. */
    iterations: number;
    settled: boolean;
    residual: number;
  };
}
