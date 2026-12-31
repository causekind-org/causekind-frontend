import { describe, expect, it } from "vitest";
import { isNewYearActive } from "./newYear";

describe("isNewYearActive", () => {
  it("runs from 31 December to the end of 3 January, IST", () => {
    expect(isNewYearActive(new Date("2026-12-30T18:29:59Z"), undefined)).toBe(false);
    expect(isNewYearActive(new Date("2026-12-30T18:30:00Z"), undefined)).toBe(true);
    expect(isNewYearActive(new Date("2027-01-03T18:29:59Z"), undefined)).toBe(true);
    expect(isNewYearActive(new Date("2027-01-03T18:30:00Z"), undefined)).toBe(false);
  });

  it("can be forced on early or off, but never on after it ends", () => {
    expect(isNewYearActive(new Date("2026-12-01T00:00:00Z"), "on")).toBe(true);
    expect(isNewYearActive(new Date("2027-01-01T00:00:00Z"), "off")).toBe(false);
    expect(isNewYearActive(new Date("2027-02-01T00:00:00Z"), "on")).toBe(false);
  });
});
