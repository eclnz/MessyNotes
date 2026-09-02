import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A placeholder suite so `npm test` is wired up from the first commit.
// Replace it as soon as there is anything real to assert.
describe("scaffold", () => {
  it("ships the spec it is built against", () => {
    const spec = readFileSync(new URL("../SPEC.md", import.meta.url), "utf8");
    expect(spec).toContain("**Version:** 1.1 draft");
  });
});
