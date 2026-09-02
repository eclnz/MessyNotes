import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { inferKind } from "../src/core/infer";
import type { Item } from "../src/core/model";
import { tierOf } from "../src/core/settle";
import { parseItem, serializeItem } from "../src/store/parse";

const base = (over: Partial<Item> = {}): Item => ({
  id: "01TEST",
  kind: "task",
  text: "something",
  status: "open",
  created: "2020-01-01T00:00:00Z",
  modified: "2020-01-01T00:00:00Z",
  pos: [0, 0],
  pinned: false,
  links: [],
  ...over,
});

const NOW = "2026-08-26T09:30:00Z";

describe("settling (SPEC 3)", () => {
  it("never settles an open task, at any age", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 40_000 }), (daysOld) => {
        const created = new Date(Date.parse(NOW) - daysOld * 86_400_000).toISOString();
        const tier = tierOf({
          item: base({ created, modified: created }),
          inbound: 0,
          outbound: 0,
          linkedToActive: false,
          now: NOW,
        });
        expect(tier).not.toBe("settled");
      }),
    );
  });

  it("settles a finished chore after three days", () => {
    const item = base({ status: "done", resolved: "2026-08-18T10:00:00Z" });
    expect(tierOf({ item, inbound: 0, outbound: 0, linkedToActive: false, now: NOW })).toBe(
      "settled",
    );
  });

  it("keeps finished project work forever", () => {
    const item = base({ status: "done", resolved: "2020-02-01T10:00:00Z", project: "billing" });
    expect(tierOf({ item, inbound: 0, outbound: 0, linkedToActive: false, now: NOW })).toBe(
      "active",
    );
  });

  it("settles an untouched orphan note after thirty days", () => {
    const item = base({
      kind: "note",
      status: undefined,
      created: "2026-07-05T09:00:00Z",
      modified: "2026-07-05T09:00:00Z",
    });
    expect(tierOf({ item, inbound: 0, outbound: 0, linkedToActive: false, now: NOW })).toBe(
      "settled",
    );
  });

  it("parks only when the user says so", () => {
    const item = base({ status: "parked" });
    expect(tierOf({ item, inbound: 0, outbound: 0, linkedToActive: false, now: NOW })).toBe(
      "parked",
    );
  });
});

describe("record round-trip (SPEC 9.4)", () => {
  it("preserves keys written by a newer build", () => {
    const line = JSON.stringify({
      id: "01X",
      kind: "task",
      text: "hi",
      created: "2026-08-01T00:00:00Z",
      modified: "2026-08-01T00:00:00Z",
      pos: [1, 2],
      pinned: false,
      links: [],
      cluster: "c-7",
      confidence: 0.82,
    });
    const round = JSON.parse(serializeItem(parseItem(line)));
    expect(round.cluster).toBe("c-7");
    expect(round.confidence).toBe(0.82);
  });

  it("is stable across two round-trips", () => {
    const once = serializeItem(parseItem(JSON.stringify(base({ due: "2026-09-01" }))));
    expect(serializeItem(parseItem(once))).toBe(once);
  });
});

describe("kind inference (SPEC 2.1)", () => {
  it("reads a question as a task", () => {
    expect(inferKind("why does the retry loop double-fire?")).toBe("task");
  });
  it("reads an action as a task", () => {
    expect(inferKind("call the dentist")).toBe("task");
  });
  it("reads an observation as a note", () => {
    expect(inferKind("the API returns 500 on an empty body")).toBe("note");
  });
});
