import { describe, expect, it } from "vitest";
import type { MonthlyMission } from "@/lib/api";
import { firstAmount, impactFor, liveOnly, toMission } from "./missionData";

const missionsOf = (list: MonthlyMission[]) => list.map(toMission);

const mission = (over: Partial<MonthlyMission> = {}, content: Partial<MonthlyMission["content"]> = {}): MonthlyMission => ({
  slug: "food-hunger", campaignId: 7, name: "Food for families", open: true, imageUrl: null, imageAlt: null, raised: 500, monthlyDonors: 2, updates: [], ...over,
  content: { headline: "Nobody sleeps hungry", message: "m", whoFor: "w", whyMonthly: "y", amounts: [500, 1000], prices: [], facts: [], gallery: [], faqs: [], ...content },
});

describe("what donors are shown", () => {
  it("lists only live missions, in the admin's order", () => {
    const all = missionsOf([mission({ slug: "healthcare" }), mission({ slug: "clean-water", open: false }), mission()]);
    expect(liveOnly(all).map((m) => m.slug)).toEqual(["healthcare", "food-hunger"]);
    expect(liveOnly([])).toEqual([]);
  });
  it("uses the admin's own words, and the website's photo until one is uploaded", () => {
    const all = missionsOf([mission(), mission({ slug: "clean-water", name: "Clean water", open: false, imageUrl: "https://x/y.webp" })]);
    expect([all[0].state, all[0].title, all[0].headline]).toEqual(["open", "Food for families", "Nobody sleeps hungry"]);
    expect(all[0].image).toContain("food-hunger");
    expect([all[1].state, all[1].image]).toEqual(["paused", "https://x/y.webp"]);
  });
  it("shows only the facts the admin kept, and sorts the prices", () => {
    const [m] = missionsOf([mission({}, { prices: [{ amount: 2400, text: "three kits" }, { amount: 800, text: "one kit" }] })]);
    expect(m.facts).toEqual([]);
    expect(m.prices.map((x) => x.amount)).toEqual([800, 2400]);
  });
});

describe("an almost empty mission", () => {
  it("shows its name as the headline, the usual amounts, and no half-filled rows", () => {
    const [m] = missionsOf([mission({ slug: "clean-water", name: "Clean water" }, { headline: null, message: null, whoFor: null, whyMonthly: null, amounts: [],
      prices: [{ amount: null, text: "a filter" }, { amount: 50, text: null }], faqs: [{ question: "Where?", answer: null }],
      facts: [{ figure: "5%", text: null, source: null, href: null }, { figure: "6%", text: "of homes.", source: null, href: null }] })]);
    expect([m.headline, m.message, m.image, m.prices, m.faqs]).toEqual(["Clean water", "", null, [], []]);
    expect(m.amounts.length).toBeGreaterThan(0);
    expect(m.facts.map((x) => x.figure)).toEqual(["6%"]);
  });
});

describe("amounts", () => {
  const prices = [{ amount: 800, text: "one kit" }, { amount: 2400, text: "three kits" }];
  it("picks the largest price the amount reaches, and claims nothing below them all", () => {
    expect(impactFor(prices, 1700)?.text).toBe("one kit");
    expect(impactFor(prices, 5000)?.text).toBe("three kits");
    expect(impactFor(prices, 100)).toBeNull();
    expect(impactFor(prices, null)).toBeNull();
  });
  it("starts on the usual amount when it is offered, else on the middle one", () => {
    expect(firstAmount([1000, 3000, 5000])).toBe(3000);
    expect(firstAmount([200, 500, 900])).toBe(500);
    expect(firstAmount([])).toBe(3000);
  });
});
