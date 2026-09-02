import { clearLayoutCache } from "../canvas/layout";
import { projectColor } from "../canvas/theme";
import type { Item, Kind } from "../core/model";
import { NOW, commands, useApp } from "./store";

const KINDS: Kind[] = ["note", "task", "milestone"];

export function Inspector() {
  const selected = useApp((s) => s.selected);
  const version = useApp((s) => s.version);
  const st = useApp.getState();
  const item = selected ? st.index.items.get(selected) : undefined;

  if (!item) {
    return (
      <aside className="inspector empty">
        <p className="hint-title">Nothing selected</p>
        <p>
          Click anywhere on the plane and start typing. <kbd>Enter</kbd> makes a sibling,{" "}
          <kbd>Tab</kbd> makes a child — building a list is building a tree.
        </p>
      </aside>
    );
  }

  const idx = st.index;
  const project = item.project ? idx.projects.get(item.project) : undefined;
  const parent = idx.parentOf(item.id);
  const children = idx.children(item.id);
  const blocks = item.links.filter((l) => l.type === "blocks");
  const evidence = idx.inboundOf(item.id).filter((b) => b.link.type === "evidence-for");
  const tier = idx.tier(item.id);
  const history = idx.historyFor(item.id);
  const pushes = idx.dueChanges(item.id);

  const rerender = () => {
    clearLayoutCache();
    st.bump();
  };

  return (
    <aside className="inspector" key={`${item.id}-${version}`}>
      <div className="chips">
        {KINDS.map((k) => (
          <button
            type="button"
            key={k}
            className={`chip ${item.kind === k ? "on" : ""}`}
            onClick={() => {
              commands.setKind(st.ctx, item.id, k);
              rerender();
            }}
          >
            {k}
          </button>
        ))}
      </div>

      <p className="inspector-text">{item.text}</p>

      {project && (
        <div className="project-row">
          <span className="swatch" style={{ background: projectColor(project.hue) }} />
          {project.parent ? `${idx.projects.get(project.parent)?.name} / ` : ""}
          {project.name}
        </div>
      )}

      <dl className="facts">
        <Fact k="tier" v={tier} />
        {item.status && <Fact k="status" v={item.status} />}
        <Fact
          k="due"
          v={item.due ?? "—"}
          warn={!!item.due && item.status === "open" && Date.parse(item.due) < Date.parse(NOW)}
        />
        {pushes > 0 && <Fact k="due pushed" v={`${pushes}×`} warn={pushes > 1} />}
        <Fact k="created" v={item.created.slice(0, 10)} />
        <Fact k="modified" v={item.modified.slice(0, 10)} />
        {item.resolved && <Fact k="resolved" v={item.resolved.slice(0, 10)} />}
        <Fact k="weight" v={st.weightOf(item.id).toFixed(2)} />
        {item.status === "open" && <Fact k="urgency" v={idx.urgencyOf(item, NOW).toFixed(2)} />}
      </dl>

      {item.kind !== "note" && (
        <div className="actions">
          <button
            type="button"
            onClick={() => {
              commands.setStatus(st.ctx, item.id, item.status === "done" ? "open" : "done");
              rerender();
            }}
          >
            {item.status === "done" ? "Reopen" : "Mark done"}
          </button>
          <button
            type="button"
            onClick={() => {
              commands.setStatus(st.ctx, item.id, item.status === "parked" ? "open" : "parked");
              rerender();
            }}
          >
            {item.status === "parked" ? "Unpark" : "Park"}
          </button>
        </div>
      )}

      <Group label="Parent" items={parent ? [parent] : []} />
      <Group label="Children" items={children} />
      <Group
        label="Blocks"
        items={blocks.map((l) => idx.items.get(l.to)).filter((i): i is Item => !!i)}
      />
      <Group
        label="Evidence"
        items={evidence.map((b) => idx.items.get(b.from)).filter((i): i is Item => !!i)}
      />

      <p className="section-label">History</p>
      <ul className="history">
        {history.map((h) => (
          <li key={`${h.t}-${h.op}-${h.to ?? ""}`}>
            <span className="t">{h.t.slice(0, 10)}</span>
            <span className="op">{h.op.replace("_", " ")}</span>
            {h.from && h.to && (
              <span className="delta">
                {h.from} → {h.to}
              </span>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Fact({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <>
      <dt>{k}</dt>
      <dd className={warn ? "warn" : ""}>{v}</dd>
    </>
  );
}

function Group({ label, items }: { label: string; items: Item[] }) {
  const select = useApp((s) => s.select);
  if (items.length === 0) return null;
  return (
    <div className="group">
      <p className="section-label">{label}</p>
      <ul className="links">
        {items.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => select(i.id)}>
              {i.text}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
