import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CAUSES } from "./causes";
import { STORIES, VERIFIED_IMPACT, bandFor, verifiedUnits, type CauseStory } from "./causeStories";

const copyOf = (st: CauseStory): string[] => [
  st.headline, st.message, st.journeyName, st.whoBenefits, st.whyMonthly, st.checkoutLine, st.thanks, st.caveat ?? "",
  ...st.journey.map((j) => j.label),
  ...Object.values(st.amounts).flatMap((a) => [a.title, a.body, ...a.supports.map((x) => x.label)]),
];

describe("cause stories", () => {
  it("covers every cause with three bands of three items", () => {
    for (const c of CAUSES) {
      const st = STORIES[c.slug];
      expect(st, c.slug).toBeDefined();
      for (const band of [1000, 3000, 5000] as const) {
        expect(st.amounts[band].title.length, `${c.slug} ${band}`).toBeGreaterThan(10);
        expect(st.amounts[band].supports).toHaveLength(3);
      }
      expect(st.journey).toHaveLength(3);
    }
  });

  it("gives every cause its own headline, checkout line and monthly reason", () => {
    for (const key of ["headline", "checkoutLine", "whyMonthly", "message"] as const) {
      const all = CAUSES.map((c) => STORIES[c.slug][key]);
      expect(new Set(all).size, key).toBe(all.length);
    }
  });

  // Impact numbers may only come from VERIFIED_IMPACT, never from copy.
  it("has no numbers in the copy", () => {
    for (const c of CAUSES) for (const line of copyOf(STORIES[c.slug])) expect(line, c.slug).not.toMatch(/\d/);
  });

  it("avoids guilt, urgency and guarantees", () => {
    const banned = /\b(suffer|let (them|this child) down|last chance|hurry|only today|guarantee|saves? a life|before it'?s too late)\b/i;
    for (const c of CAUSES) for (const line of copyOf(STORIES[c.slug])) expect(line, c.slug).not.toMatch(banned);
  });

  it("has a picture file for every support item", () => {
    for (const c of CAUSES) for (const a of Object.values(STORIES[c.slug].amounts)) for (const item of a.supports) {
      expect(existsSync(join(process.cwd(), "public/images/monthly-pledge/items", `${item.art}.webp`)), `${c.slug}: ${item.label}`).toBe(true);
    }
  });

  it("puts custom amounts in the nearest lower band", () => {
    expect(bandFor(null)).toBe(1000);
    expect(bandFor(1000)).toBe(1000);
    expect(bandFor(2999)).toBe(1000);
    expect(bandFor(3000)).toBe(3000);
    expect(bandFor(4999)).toBe(3000);
    expect(bandFor(5000)).toBe(5000);
    expect(bandFor(50000)).toBe(5000);
  });

  it("shows a quantity only from a verified figure", () => {
    expect(verifiedUnits("child-education", 3000)).toBeNull();
    VERIFIED_IMPACT["child-education"] = [{
      ngo: "Test NGO", unit: "school kit", unitPlural: "school kits", unitCost: 1200, period: "per school year",
      programme: "School kits for Class 1–5", source: "2026 budget", updatedAt: "2026-11-01",
    }];
    try {
      expect(verifiedUnits("child-education", 3000)?.units).toBe(2);
      expect(verifiedUnits("child-education", 1000)).toBeNull();
    } finally {
      delete VERIFIED_IMPACT["child-education"];
    }
  });
});
