import { projectColor } from "../canvas/theme";
import { type VaultObject, dateOf, titleOf } from "../core/objects";
import type { Scene } from "../scene/build";
import { useApp } from "../store/app";
import * as cmd from "../store/commands";

const STATE_LABEL: Record<string, string> = {
  clear: "clear",
  waiting: "waiting",
  done: "done",
  skipped: "skipped",
  passed: "passed",
  "didnt-happen": "didn't happen",
};

export function Inspector({ scene }: { scene: Scene }) {
  const app = useApp();
  const byId = new Map(app.vault.objects.map((o) => [o.id, o] as const));
  const object = app.selected ? byId.get(app.selected) : undefined;

  if (!object) {
    return (
      <aside className="inspector empty">
        <p className="lead">Nothing selected</p>
        <p>
          Click a card to focus it — its neighbours stay, everything else fades back.{" "}
          <kbd>Shift</kbd>+<kbd>→</kbd> brings in the next hop.
        </p>
        <p>
          Nothing here is ever prevented. A task whose prerequisites are unmet is <em>waiting</em>,
          and still completable.
        </p>
      </aside>
    );
  }

  const state = scene.derived.state.get(object.id) ?? "clear";
  const project = "project" in object && object.project ? byId.get(object.project) : undefined;
  const waiting = scene.derived.waitingOn.get(object.id) ?? [];
  const prerequisites = scene.derived.prerequisites.get(object.id) ?? [];
  const dependents = scene.derived.dependents.get(object.id) ?? [];
  const connections = scene.derived.connections.get(object.id) ?? [];
  const copies = scene.copies.get(object.id) ?? 1;

  return (
    <aside className="inspector">
      <div className="row">
        <span className={`type ${object.type}`}>{object.type}</span>
        <span className={`state ${state}`}>{STATE_LABEL[state]}</span>
        {scene.derived.tier.get(object.id) === "archived" && (
          <span className="state">archived</span>
        )}
        {copies > 1 && <span className="state">×{copies} mirrors</span>}
      </div>

      <h2>{titleOf(object)}</h2>

      {project && project.type === "project" && (
        <p className="project">
          <span className="swatch" style={{ background: projectColor(project.hue) }} />
          {project.name}
        </p>
      )}

      <dl className="facts">
        {object.type === "task" && (
          <>
            <dt>due</dt>
            <dd className={scene.derived.overdue.has(object.id) ? "warn" : ""}>
              {object.due ?? "—"}
            </dd>
            <dt>scheduled</dt>
            <dd>{object.scheduled ?? "—"}</dd>
          </>
        )}
        {object.type === "event" && (
          <>
            <dt>date</dt>
            <dd>{object.date}</dd>
            {object.durationDays !== undefined && (
              <>
                <dt>duration</dt>
                <dd>{object.durationDays} days</dd>
              </>
            )}
          </>
        )}
        {"recurrence" in object && object.recurrence && (
          <>
            <dt>repeats</dt>
            <dd>{object.recurrence}</dd>
          </>
        )}
        <dt>modified</dt>
        <dd>{object.modified.slice(0, 10)}</dd>
      </dl>

      {waiting.length > 0 && (
        <p className="waiting-note">
          Waiting on {waiting.length}. Still completable — nothing here is blocked.
        </p>
      )}

      <div className="actions">
        {object.type === "task" && (
          <button
            type="button"
            onClick={() => app.apply(cmd.toggleComplete(app.vault, object.id, app.now))}
          >
            {state === "done" ? "Reopen" : "Complete"}
          </button>
        )}
        {object.type === "event" && state !== "clear" && (
          <button
            type="button"
            onClick={() => app.apply(cmd.toggleDidNotHappen(app.vault, object.id, app.now))}
          >
            {object.didNotHappen ? "It did happen" : "Didn't happen"}
          </button>
        )}
        {(object.type === "task" || object.type === "note") && (
          <button
            type="button"
            title="Off the canvas, links kept"
            onClick={() => app.apply(cmd.moveToInbox(app.vault, object.id, app.now))}
          >
            To Inbox
          </button>
        )}
        <button type="button" onClick={() => app.apply(cmd.deleteObject(app.vault, object.id))}>
          Delete
        </button>
      </div>

      <Group label="Prerequisites" ids={prerequisites} byId={byId} unmet={new Set(waiting)} />
      <Group label="Dependents" ids={dependents} byId={byId} />
      <Group label="Connections" ids={connections} byId={byId} />
    </aside>
  );
}

function Group({
  label,
  ids,
  byId,
  unmet,
}: {
  label: string;
  ids: string[];
  byId: Map<string, VaultObject>;
  unmet?: Set<string>;
}) {
  const app = useApp();
  if (ids.length === 0) return null;
  return (
    <div className="group">
      <p className="label">{label}</p>
      <ul>
        {ids.map((id) => {
          const o = byId.get(id);
          if (!o) return null;
          return (
            <li key={id}>
              <button
                type="button"
                className={unmet?.has(id) ? "unmet" : ""}
                onClick={() => app.setFocus(id)}
              >
                <span className={`dot ${o.type}`} />
                {titleOf(o)}
                {dateOf(o) ? <span className="when">{dateOf(o)?.slice(5)}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
