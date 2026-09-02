import { useEffect } from "react";
import { clearLayoutCache } from "../canvas/layout";
import { CanvasView } from "./CanvasView";
import { Inspector } from "./Inspector";
import { NOW, commands, useApp } from "./store";

export function App() {
  const s = useApp();
  const lenses = s.lenses();
  const matched = s.matched();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useApp.getState();
      if (st.editing) return;
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      const id = st.selected;

      if (e.key === "Escape") st.select(null);
      if (!id) return;
      const item = st.index.items.get(id);
      if (!item) return;

      if (e.key === "Enter" || e.key === "e") {
        e.preventDefault();
        st.edit(id);
      } else if (e.key === "Tab") {
        e.preventDefault();
        const child = commands.captureChild(st.ctx, id);
        clearLayoutCache();
        st.bump();
        st.edit(child?.id ?? null);
      } else if (e.key === " " && item.kind !== "note") {
        e.preventDefault();
        commands.setStatus(st.ctx, id, item.status === "done" ? "open" : "done");
        clearLayoutCache();
        st.bump();
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        commands.remove(st.ctx, id);
        st.select(null);
        clearLayoutCache();
        st.bump();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const total = s.index.items.size;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" />
          <span className="name">MessyNotes</span>
          <span className="version">prototype · {NOW.slice(0, 10)}</span>
        </div>

        <nav className="lenses">
          {lenses.map((l) => (
            <button
              type="button"
              key={l.id}
              title={l.hint}
              className={`lens ${s.lensId === l.id ? "on" : ""}`}
              onClick={() => s.setLens(l.id)}
            >
              {l.name}
            </button>
          ))}
        </nav>

        <div className="right">
          <input
            className="search"
            placeholder="search…"
            value={s.query}
            onChange={(e) => s.setQuery(e.target.value)}
          />
          <span className="count">
            {matched ? matched.size : total} / {total}
          </span>
        </div>
      </header>

      <p className="lens-hint">{s.lens().hint}</p>

      <main>
        <CanvasView />
        <Inspector />
      </main>

      <footer className="keys">
        <span>
          <kbd>click</kbd> capture
        </span>
        <span>
          <kbd>Enter</kbd> sibling
        </span>
        <span>
          <kbd>Tab</kbd> child
        </span>
        <span>
          <kbd>Space</kbd> done
        </span>
        <span>
          <kbd>drag</kbd> move · pan
        </span>
        <span>
          <kbd>⌘/Ctrl+wheel</kbd> zoom
        </span>
      </footer>
    </div>
  );
}
