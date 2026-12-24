import { describe, expect, it } from "vitest";

import { isChristmasThemeActive } from "./christmas";

const ist = (local: string) => new Date(`${local}+05:30`);

describe("isChristmasThemeActive", () => {
  it("is on from 1 December to the end of 1 January, IST", () => {
    expect(isChristmasThemeActive(ist("2026-12-01T00:00:00"), undefined)).toBe(true);
    expect(isChristmasThemeActive(ist("2026-12-25T12:00:00"), undefined)).toBe(true);
    expect(isChristmasThemeActive(ist("2027-01-01T23:59:59"), undefined)).toBe(true);
  });

  it("is off before and after the window", () => {
    expect(isChristmasThemeActive(ist("2026-11-30T23:59:59"), undefined)).toBe(false);
    expect(isChristmasThemeActive(ist("2027-01-02T00:00:00"), undefined)).toBe(false);
  });

  it("can be forced on early or off, but never on after the window", () => {
    expect(isChristmasThemeActive(ist("2026-11-20T10:00:00"), "on")).toBe(true);
    expect(isChristmasThemeActive(ist("2026-12-25T10:00:00"), "off")).toBe(false);
    expect(isChristmasThemeActive(ist("2027-01-05T10:00:00"), "on")).toBe(false);
  });
});
