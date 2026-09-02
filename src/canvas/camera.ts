export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const toScreen = (
  cam: Camera,
  vw: number,
  vh: number,
  wx: number,
  wy: number,
): [number, number] => [(wx - cam.x) * cam.zoom + vw / 2, (wy - cam.y) * cam.zoom + vh / 2];

export const toWorld = (
  cam: Camera,
  vw: number,
  vh: number,
  sx: number,
  sy: number,
): [number, number] => [(sx - vw / 2) / cam.zoom + cam.x, (sy - vh / 2) / cam.zoom + cam.y];

/** SPEC 4.2 — applying a lens fits the viewport to what matched. Navigation is filtering. */
export function fitTo(rects: Rect[], vw: number, vh: number, pad = 110): Camera | null {
  if (rects.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  // Clamped so fitting a lens never drops the plane into graph mode by accident.
  const zoom = Math.max(0.44, Math.min(1.05, Math.min((vw - pad * 2) / w, (vh - pad * 2) / h)));
  return { x: minX + w / 2, y: minY + h / 2, zoom };
}
