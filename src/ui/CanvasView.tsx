import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Camera, fitTo, toScreen, toWorld } from "../canvas/camera";
import { WIDTH, clearLayoutCache } from "../canvas/layout";
import { draw } from "../canvas/render";
import { Scene } from "../canvas/scene";
import { NOW, commands, useApp } from "./store";

export function CanvasView() {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(() => new Scene(), []);
  const [, force] = useState(0);
  const s = useApp();
  const drag = useRef<{
    mode: "pan" | "item";
    id?: string;
    sx: number;
    sy: number;
    ox: number;
    oy: number;
    moved: boolean;
  } | null>(null);

  const redraw = useCallback(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    const st = useApp.getState();
    scene.rebuild(ctx2d, st.index.items.values());
    draw(canvas, {
      items: st.itemsArray(),
      scene,
      cam: st.cam,
      matched: st.matched(),
      selected: st.selected,
      projects: st.index.projects,
      tier: st.index.tier,
      weightOf: st.weightOf,
      now: NOW,
    });
  }, [scene]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the extra entries are the
  // redraw triggers — the canvas reads state directly rather than through React, so these
  // are what tell it something changed.
  useEffect(() => {
    redraw();
  }, [redraw, s.version, s.cam, s.lensId, s.query, s.selected, s.editing]);

  useEffect(() => {
    const onResize = () => redraw();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [redraw]);

  // SPEC 4.2 — applying a lens fits the viewport to what matched.
  useEffect(() => {
    if (s.fitToken === 0) return; // the opening framing is chosen, not fitted
    const canvas = ref.current;
    if (!canvas) return;
    const st = useApp.getState();
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    scene.rebuild(ctx2d, st.index.items.values());
    const ids = st.matched();
    const rects = [...scene.boxes.entries()]
      .filter(([id]) => !ids || ids.has(id))
      .map(([, b]) => b);
    const cam = fitTo(rects, canvas.clientWidth, canvas.clientHeight);
    if (cam) st.setCam(cam);
  }, [s.fitToken, scene]);

  const worldAt = (e: { clientX: number; clientY: number }): [number, number] => {
    const canvas = ref.current;
    if (!canvas) return [0, 0];
    const r = canvas.getBoundingClientRect();
    return toWorld(useApp.getState().cam, r.width, r.height, e.clientX - r.left, e.clientY - r.top);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const [wx, wy] = worldAt(e);
    const id = scene.hit(wx, wy);
    const st = useApp.getState();
    if (id) {
      const item = st.index.items.get(id);
      st.select(id);
      st.edit(null);
      drag.current = {
        mode: "item",
        id,
        sx: wx,
        sy: wy,
        ox: item?.pos[0] ?? 0,
        oy: item?.pos[1] ?? 0,
        moved: false,
      };
    } else {
      drag.current = {
        mode: "pan",
        sx: e.clientX,
        sy: e.clientY,
        ox: st.cam.x,
        oy: st.cam.y,
        moved: false,
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const st = useApp.getState();
    if (d.mode === "pan") {
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      st.setCam({ ...st.cam, x: d.ox - dx / st.cam.zoom, y: d.oy - dy / st.cam.zoom });
    } else if (d.id) {
      const [wx, wy] = worldAt(e);
      if (Math.abs(wx - d.sx) + Math.abs(wy - d.sy) > 2) d.moved = true;
      if (d.moved) {
        clearLayoutCache();
        commands.moveItem(st.ctx, d.id, [d.ox + (wx - d.sx), d.oy + (wy - d.sy)]);
        st.bump();
      }
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved) return;
    const st = useApp.getState();
    if (d.mode === "pan") {
      // Click anywhere and type: the item exists the moment a character is typed (SPEC 4.1).
      const [wx, wy] = worldAt(e);
      const item = commands.capture(st.ctx, { pos: [Math.round(wx), Math.round(wy)] });
      clearLayoutCache();
      st.bump();
      st.edit(item.id);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    const [wx, wy] = worldAt(e);
    const id = scene.hit(wx, wy);
    if (id) useApp.getState().edit(id);
  };

  const onWheel = (e: React.WheelEvent) => {
    const st = useApp.getState();
    const canvas = ref.current;
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) {
      const factor = Math.exp(-e.deltaY * 0.0022);
      const zoom = Math.max(0.12, Math.min(2.6, st.cam.zoom * factor));
      const [wx, wy] = toWorld(st.cam, r.width, r.height, e.clientX - r.left, e.clientY - r.top);
      const k = 1 - st.cam.zoom / zoom;
      st.setCam({ x: st.cam.x + (wx - st.cam.x) * k, y: st.cam.y + (wy - st.cam.y) * k, zoom });
    } else {
      st.setCam({
        ...st.cam,
        x: st.cam.x + e.deltaX / st.cam.zoom,
        y: st.cam.y + e.deltaY / st.cam.zoom,
      });
    }
    force((n) => n + 1);
  };

  return (
    <div className="canvas-wrap">
      <canvas
        ref={ref}
        className="canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
      />
      <Editor scene={scene} canvasRef={ref} onCommit={redraw} />
      <ZoomBadge cam={s.cam} />
    </div>
  );
}

function ZoomBadge({ cam }: { cam: Camera }) {
  return (
    <div className="zoom-badge">
      {Math.round(cam.zoom * 100)}%{cam.zoom < 0.42 ? " · graph" : ""}
    </div>
  );
}

/** SPEC 12.5 — text editing is a DOM overlay. Only one is ever live. */
function Editor({
  scene,
  canvasRef,
  onCommit,
}: {
  scene: Scene;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onCommit: () => void;
}) {
  const editing = useApp((s) => s.editing);
  const cam = useApp((s) => s.cam);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    const st = useApp.getState();
    setText(editing ? (st.index.items.get(editing)?.text ?? "") : "");
    if (!editing) return;
    const focus = () => ref.current?.focus({ preventScroll: true });
    focus();
    const raf = requestAnimationFrame(focus);
    return () => cancelAnimationFrame(raf);
  }, [editing]);

  if (!editing) return null;
  const canvas = canvasRef.current;
  const st = useApp.getState();
  const item = st.index.items.get(editing);
  if (!canvas || !item) return null;
  const box = scene.boxes.get(editing) ?? {
    x: item.pos[0],
    y: item.pos[1],
    w: WIDTH[item.kind],
    h: 46,
    lines: [],
    textX: item.kind === "note" ? 13 : 33,
  };
  const [sx, sy] = toScreen(cam, canvas.clientWidth, canvas.clientHeight, box.x, box.y);

  const commit = (): boolean => {
    const trimmed = text.trim();
    if (!trimmed) {
      commands.remove(st.ctx, editing);
      st.select(null);
      clearLayoutCache();
      st.bump();
      return false;
    }
    commands.editText(st.ctx, editing, trimmed);
    clearLayoutCache();
    st.bump();
    onCommit();
    return true;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      commit();
      st.edit(null);
    } else if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!commit()) return st.edit(null);
      const next = commands.captureSibling(st.ctx, editing);
      clearLayoutCache();
      st.bump();
      st.edit(next?.id ?? null);
    } else if (e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      if (!commit()) return st.edit(null);
      const child = commands.captureChild(st.ctx, editing);
      clearLayoutCache();
      st.bump();
      st.edit(child?.id ?? null);
    } else if (e.key === "Tab" && e.shiftKey) {
      e.preventDefault();
      commit();
      commands.promote(st.ctx, editing);
      clearLayoutCache();
      st.bump();
    }
  };

  return (
    <textarea
      ref={ref}
      // biome-ignore lint/a11y/noAutofocus: capture is the whole point — the caret must already be here
      autoFocus
      className="editor"
      value={text}
      spellCheck={false}
      placeholder="type a thought…"
      onChange={(e) => setText(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => {
        commit();
        useApp.getState().edit(null);
      }}
      style={{
        left: sx,
        top: sy,
        width: box.w * cam.zoom,
        minHeight: box.h * cam.zoom,
        fontSize: 13 * cam.zoom,
        lineHeight: `${18 * cam.zoom}px`,
        paddingLeft: box.textX * cam.zoom,
        paddingTop: 11 * cam.zoom,
      }}
    />
  );
}
