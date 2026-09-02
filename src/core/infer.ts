import type { Kind } from "./model";

// SPEC 2.1 — kind is inferred at capture and shown as a chip the user can flip.
// Wrong one time in five is fine; asking every time is not.

const ACTION_VERBS = [
  "call",
  "email",
  "book",
  "buy",
  "send",
  "write",
  "fix",
  "ship",
  "review",
  "renew",
  "pay",
  "book",
  "ask",
  "check",
  "order",
  "cancel",
  "file",
  "submit",
  "draft",
  "update",
  "clean",
  "wash",
  "return",
  "reply",
  "schedule",
  "confirm",
  "print",
  "pack",
  "collect",
  "install",
  "replace",
  "chase",
  "read",
  "finish",
  "start",
  "test",
  "deploy",
  "merge",
  "refactor",
  "migrate",
  "sort",
  "plan",
  "learn",
  "try",
  "understand",
  "work out",
  "figure out",
  "look into",
  "find out",
  "decide",
];

const OUTCOME_MARKERS = [
  "ships",
  "shipped",
  "live",
  "launched",
  "done by",
  "in place",
  "complete",
  "completed",
  "signed off",
  "released",
  "migrated",
  "v1",
  "v2",
  "milestone",
];

export function inferKind(text: string): Kind {
  const t = text.trim().toLowerCase();
  if (!t) return "note";

  // A question is a task: understand this better (SPEC 2.1).
  if (t.endsWith("?") || /^(why|how|what|whether|should we|can we|do we)\b/.test(t)) return "task";

  if (/^\[?[x ]?\]?\s*(todo|to do)\b/.test(t)) return "task";

  const firstWord = t.split(/\s+/)[0] ?? "";
  if (ACTION_VERBS.includes(firstWord)) return "task";
  if (ACTION_VERBS.some((v) => v.includes(" ") && t.startsWith(v))) return "task";

  if (OUTCOME_MARKERS.some((m) => t.includes(m)) && t.split(/\s+/).length <= 8) return "milestone";

  return "note";
}
