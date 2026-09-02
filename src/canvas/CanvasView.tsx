import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { objectIdOf } from "../core/layout";
import type { Project, VaultObject } from "../core/objects";
import type { Scene } from "../scene/build";
import { useApp } from "../store/app";
import { type Camera, fit, toWorld } from "./camera";
import { draw } from "./render";

// SPEC 6 — scroll pans, ⌘/Ctrl+scroll zooms, clicking a card focuses it. There is no
// drag-to-position: placement is the engine's (SPEC 1.1).

export function CanvasView({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [camera, setCamera] = useState<Camera>({ x: 400, y: 0, zoom: 0.75 });
  const [needsFit, setNeedsFit] = useState(0);
  const pan = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);

  const app = useApp();
  const byId = useMemo(
    () => new Map(app.vault.objects.map((o) => [o.id, o] as const)),
    [app.vault],
  );
  const projects = useMemo(
    () =>
      new Map(
        app.vault.objects
          .filter((o): o is Project => o.type === "project")
          .map((p) => [p.id, p] as const),
      ),
    [app.vault],
  );

  const redraw = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    draw(canvas, {
      scene,
      camera,
      byId: byId as Map<string, VaultObject>,
      projects,
      now: app.now,
      focus: app.focus,
      selected: app.selected,
      arrows: app.view().arrows,
      linking: app.linking !== undefined,
      sources: app.linking ? app.selection : app.selection,
      targets: app.targets,
    });
  }, [scene, camera, byId, projects, app]);

  useEffect(redraw, [redraw]);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // The canvas shares its row with panels that mount after it, so its width is not
    // final on the first frame. Watching the element is what keeps the fit honest.
    const observer = new ResizeObserver(() => {
      redraw();
      setNeedsFit((n) => n + 1);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [redraw]);

  // SPEC 4.2, 6 — changing view or filters refits, so navigation is filtering.
  const fitKey = `${app.viewId}|${app.query}|${scene.nodes.length}|${needsFit}`;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const boxes = scene.nodes.flatMap((n) => {
      const p = scene.layout.placements.get(n.id);
      return p
        ? [{ x: p.x - n.width / 2, y: p.y - n.height / 2, width: n.width, height: n.height }]
        : [];
    });
    const next = fit(boxes, canvas.clientWidth, canvas.clientHeight);
    if (next) setCamera(next);
  }, [fitKey, scene]);

  const hit = (clientX: number, clientY: number): string | undefined => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const rect = canvas.getBoundingClientRect();
    const [wx, wy] = toWorld(
      camera,
      rect.width,
      rect.height,
      clientX - rect.left,
      clientY - rect.top,
    );
    for (let i = scene.nodes.length - 1; i >= 0; i--) {
      const node = scene.nodes[i];
      if (!node) continue;
      const p = scene.layout.placements.get(node.id);
      if (!p) continue;
      if (Math.abs(wx - p.x) <= node.width / 2 && Math.abs(wy - p.y) <= node.height / 2) {
        return objectIdOf(node.id);
      }
    }
    return undefined;
  };

  return (
    <canvas
      ref={ref}
      className="canvas"
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        pan.current = { x: e.clientX, y: e.clientY, cx: camera.x, cy: camera.y, moved: false };
      }}
      onPointerMove={(e) => {
        const p = pan.current;
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
        if (p.moved) setCamera((c) => ({ ...c, x: p.cx - dx / c.zoom, y: p.cy - dy / c.zoom }));
      }}
      onPointerUp={(e) => {
        const p = pan.current;
        pan.current = null;
        if (!p || p.moved) return;
        const id = hit(e.clientX, e.clientY);
        // SPEC 4.1 — in link mode a click chooses a target; it does not commit anything.
        if (app.linking) {
          if (id) app.toggleTarget(id);
          return;
        }
        if (!id) {
          app.setFocus(undefined);
          app.select(undefined);
        } else if (e.shiftKey) {
          app.toggleSelected(id);
        } else {
          app.setFocus(id);
        }
      }}
      onDoubleClick={(e) => {
        const id = hit(e.clientX, e.clientY);
        if (id) app.edit(id);
      }}
      onWheel={(e) => {
        const canvas = ref.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        if (e.ctrlKey || e.metaKey) {
          setCamera((c) => {
            const zoom = Math.max(0.1, Math.min(2.4, c.zoom * Math.exp(-e.deltaY * 0.0022)));
            const [wx, wy] = toWorld(
              c,
              rect.width,
              rect.height,
              e.clientX - rect.left,
              e.clientY - rect.top,
            );
            const k = 1 - c.zoom / zoom;
            return { x: c.x + (wx - c.x) * k, y: c.y + (wy - c.y) * k, zoom };
          });
        } else {
          setCamera((c) => ({ ...c, x: c.x + e.deltaX / c.zoom, y: c.y + e.deltaY / c.zoom }));
        }
      }}
    />
  );
}
