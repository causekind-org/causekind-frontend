import { describe, expect, it } from "vitest";
import { CAUSE_FACTS, factsFor } from "./causeFacts";
import { CAUSES } from "./causes";

describe("cause facts", () => {
  const all = Object.values(CAUSE_FACTS).flat();
  it("gives every figure a linked source, a year and the date it was checked", () => {
    expect(all.length).toBeGreaterThan(0);
    for (const f of all) {
      expect(f.figure, f.text).toMatch(/\d/);
      expect(new URL(f.href).protocol, f.text).toBe("https:");
      expect(f.source, f.text).toMatch(/(19|20)\d\d/);
      expect(f.checkedOn, f.text).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });
  it("gives every cause at least one checked figure and at most three", () => {
    for (const { slug } of CAUSES) {
      expect(factsFor(slug).length, slug).toBeGreaterThan(0);
      expect(factsFor(slug).length, slug).toBeLessThanOrEqual(3);
    }
  });
});
