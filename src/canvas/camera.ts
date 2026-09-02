export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const toScreen = (
  c: Camera,
  vw: number,
  vh: number,
  x: number,
  y: number,
): [number, number] => [(x - c.x) * c.zoom + vw / 2, (y - c.y) * c.zoom + vh / 2];

export const toWorld = (
  c: Camera,
  vw: number,
  vh: number,
  x: number,
  y: number,
): [number, number] => [(x - vw / 2) / c.zoom + c.x, (y - vh / 2) / c.zoom + c.y];

export function fit(boxes: Box[], vw: number, vh: number, pad = 90): Camera | null {
  if (boxes.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  // Never fit into graph mode by accident: zooming out to dots is a deliberate move.
  const zoom = Math.max(
    0.44,
    Math.min(1.1, Math.min((vw - pad * 2) / (maxX - minX), (vh - pad * 2) / (maxY - minY))),
  );
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom };
}
