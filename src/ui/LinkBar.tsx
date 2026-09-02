import { titleOf } from "../core/objects";
import type { LinkKind } from "../store/app";
import { useApp } from "../store/app";
import * as cmd from "../store/commands";

// SPEC 4.1 — the floating Link bar. The mode persists until it is committed or
// cancelled, and Done commits the whole batch as one undo entry.

const NOUN: Record<LinkKind, string> = {
  connection: "Linking",
  "depends-on": "Depends on",
  "leads-to": "Leads to",
};

const LIMIT = 20;

export function LinkBar() {
  const app = useApp();
  if (!app.linking) return null;

  const sources = app.selection;
  const count = sources.length * app.targets.length;
  const byId = new Map(app.vault.objects.map((o) => [o.id, o] as const));
  const only = sources.length === 1 ? byId.get(sources[0] ?? "") : undefined;

  const commit = () => {
    if (app.targets.length === 0) return app.cancelLinking();
    const result = cmd.linkBatch(app.vault, sources, app.targets, app.linking ?? "connection");
    if (result.refused.length > 0) {
      // SPEC 4.2 — a refusal names the path, and the rest of the batch still commits.
      const path = result.refused[0]?.join(" → ") ?? "";
      app.say(`Refused: ${path}`);
    }
    if (result.label) app.apply(result);
    app.cancelLinking();
  };

  return (
    <div className="linkbar">
      <span className="what">
        {NOUN[app.linking]}{" "}
        <strong>
          {only ? titleOf(only) : `${sources.length} item${sources.length === 1 ? "" : "s"}`}
        </strong>
      </span>
      <span className="sep">·</span>
      <span className="chosen">
        {app.targets.length} chosen
        {count > LIMIT && <span className="over"> · {count} links</span>}
      </span>
      <span className="spacer" />
      <span className="tip">click cards to choose · pan and zoom freely</span>
      <button type="button" className="primary" onClick={commit}>
        {count > LIMIT ? `Make ${count} links` : "Done"}
      </button>
      <button type="button" onClick={() => app.cancelLinking()}>
        Cancel
      </button>
    </div>
  );
}
