import { useEffect, useMemo } from "react";
import { CanvasView } from "../canvas/CanvasView";
import { VIEWS } from "../core/views";
import { buildScene } from "../scene/build";
import { useApp } from "../store/app";
import * as cmd from "../store/commands";
import { exampleVault } from "../store/vault";
import { Inspector } from "./Inspector";

export function App() {
  const app = useApp();

  const scene = useMemo(
    () =>
      buildScene({
        vault: app.vault,
        view: app.view(),
        now: app.now,
        archiveDelayDays: app.archiveDelayDays,
        query: app.query,
        focus: app.focus,
        hops: app.hops,
      }),
    [
      app.vault,
      app.viewId,
      app.now,
      app.archiveDelayDays,
      app.query,
      app.focus,
      app.hops,
      app.view,
    ],
  );

  // SPEC 9 — the keyboard summary.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
        if (e.key === "Escape") target.blur();
        return;
      }
      const s = useApp.getState();
      const id = s.selected;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? s.redo() : s.undo();
        return;
      }
      if (e.key === "Escape") {
        s.setFocus(undefined);
        s.select(undefined);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>(".search")?.focus();
        return;
      }
      if (e.shiftKey && e.key === "ArrowRight") return s.setHops(s.hops + 1);
      if (e.shiftKey && e.key === "ArrowLeft") return s.setHops(s.hops - 1);
      if (/^[1-7]$/.test(e.key)) {
        const view = VIEWS[Number(e.key) - 1];
        if (view) s.setView(view.id);
        return;
      }
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        return s.apply(cmd.createObject(s.vault, e.shiftKey ? "note" : "task", s.now, "New"));
      }
      if (e.key.toLowerCase() === "e") {
        e.preventDefault();
        return s.apply(cmd.createObject(s.vault, "event", s.now, "New event"));
      }
      if (!id) return;
      if (e.key === " ") {
        e.preventDefault();
        s.apply(cmd.toggleComplete(s.vault, id, s.now));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        s.apply(cmd.deleteObject(s.vault, id));
        s.select(undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!app.toast) return;
    const t = setTimeout(() => app.say(undefined), 3200);
    return () => clearTimeout(t);
  }, [app.toast, app.say]);

  const overdueCount = scene.derived.overdue.size;

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">
          <span className="mark" />
          messynotes
        </span>

        <nav className="views">
          {VIEWS.map((v, i) => (
            <button
              type="button"
              key={v.id}
              title={`${v.hint}  (${i + 1})`}
              className={app.viewId === v.id ? "on" : ""}
              onClick={() => app.setView(v.id)}
            >
              {v.name}
              {/* SPEC 16 — a count of overdue items on Active and Upcoming. */}
              {(v.id === "active" || v.id === "upcoming") && overdueCount > 0 && (
                <span className="badge">{overdueCount}</span>
              )}
            </button>
          ))}
        </nav>

        <input
          className="search"
          placeholder="search  /"
          value={app.query}
          onChange={(e) => app.setQuery(e.target.value)}
        />
        <span className="count">
          {scene.objects.length}/{app.vault.objects.filter((o) => o.type !== "project").length}
        </span>
        <button type="button" className="ghost" onClick={() => app.reset(exampleVault())}>
          reset
        </button>
      </header>

      <p className="hint">
        {app.view().hint}
        {" · "}
        <span className="grain">{scene.granularity}s</span>
        {app.focus && (
          <>
            {" · focused, "}
            <strong>{app.hops}</strong>
            {" hop"}
            {app.hops > 1 ? "s" : ""}
            {scene.hiddenByFilter > 0 && (
              <span className="hidden-note"> · {scene.hiddenByFilter} hidden by this view</span>
            )}
          </>
        )}
      </p>

      <main>
        <CanvasView scene={scene} />
        <Inspector scene={scene} />
      </main>

      <footer>
        <span>
          <kbd>click</kbd> focus
        </span>
        <span>
          <kbd>⇧→</kbd> expand a hop
        </span>
        <span>
          <kbd>Space</kbd> complete
        </span>
        <span>
          <kbd>N</kbd>/<kbd>E</kbd> task / event
        </span>
        <span>
          <kbd>1</kbd>–<kbd>7</kbd> views
        </span>
        <span>
          <kbd>⌘Z</kbd> undo
        </span>
        {app.toast && <span className="toast">{app.toast}</span>}
      </footer>
    </div>
  );
}
