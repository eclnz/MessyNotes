import history from "../../fixtures/legacy-vault/history.ndjson?raw";
import june from "../../fixtures/legacy-vault/items/2026-06.ndjson?raw";
import july from "../../fixtures/legacy-vault/items/2026-07.ndjson?raw";
import august from "../../fixtures/legacy-vault/items/2026-08.ndjson?raw";
import projects from "../../fixtures/legacy-vault/projects.ndjson?raw";
import { parseHistory, parseItems, parseProjects } from "../store/parse";
import type { VaultData } from "../store/port";

/** The legacy prototype reads the pre-v1.1 vault; the lab reads the current one.
 * The prototype clock. Fixed so the demo vault reads the same whenever it is opened. */
export const NOW = "2026-08-26T09:30:00Z";

export function loadSeed(): VaultData {
  return {
    items: [...parseItems(june), ...parseItems(july), ...parseItems(august)],
    projects: parseProjects(projects),
    history: parseHistory(history),
  };
}
