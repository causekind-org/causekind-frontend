import { describe, expect, it } from "vitest";
import type { SahasCampaignCard } from "@/lib/api";
import { amountProblem, billingAddress, campaignsFor, categoryCause, checkoutHref, parseAmount } from "./causes";

const card = (slug: string, title: string, summary: string, extra: Partial<SahasCampaignCard> = {}): SahasCampaignCard => ({
  slug, title, summary, city: null, state: null, imageUrl: null, coverAltText: null, collectsItems: false, collectsMoney: true,
  targetAmount: 40000, amountRaised: 1000, startDate: null, endDate: null, phase: "OPEN", featured: false, description: null, moneyOpen: true, ...extra,
});
const school = card("kits", "School Kits for Children", "Support school supplies for children.");
const strays = card("strays", "Meals and Care for Stray Animals", "Food and basic care for stray animals.");

describe("campaignsFor", () => {
  it("matches campaigns to causes by their words", () => {
    expect(campaignsFor("child-education", [school, strays]).map((c) => c.slug)).toEqual(["kits"]);
    expect(campaignsFor("animal-welfare", [school, strays]).map((c) => c.slug)).toEqual(["strays"]);
  });
  it("sends a campaign to its best cause only, so meals for animals is not Food", () => {
    expect(campaignsFor("food-hunger", [school, strays])).toEqual([]);
  });
  it("lets an admin category pin a campaign to a cause", () => {
    expect(campaignsFor("elderly-care", [school], { kits: "Elderly Care" }).map((c) => c.slug)).toEqual(["kits"]);
    expect(campaignsFor("child-education", [school], { kits: "elderly-care" })).toEqual([]);
  });
  it("skips campaigns that are closed, paused, full or not taking money", () => {
    for (const extra of [{ moneyOpen: false }, { phase: "PAUSED" as const }, { amountRaised: 40000 }, { collectsMoney: false }]) {
      expect(campaignsFor("child-education", [card("k", "School kits", "", extra)])).toEqual([]);
    }
  });
});

describe("helpers", () => {
  it("parses whole rupees only", () => {
    expect(parseAmount("3000")).toBe(3000);
    for (const bad of ["", "0", "12.5", "abc", null]) expect(parseAmount(bad)).toBeNull();
  });
  it("checks the backend's monthly limits", () => {
    expect(amountProblem(9)).toMatch(/₹10 /);
    for (const ok of [10, 50, 999]) expect(amountProblem(ok)).toBeNull();
    expect(amountProblem(100001)).toMatch(/1,00,000/);
    expect(amountProblem(1000)).toBeNull();
  });
  it("reads a category by title or slug", () => {
    expect(categoryCause("Animal Welfare")).toBe("animal-welfare");
    expect(categoryCause("Something else")).toBeNull();
  });
  it("builds links and addresses", () => {
    expect(checkoutHref("healthcare", 1000)).toBe("/monthly-pledge/healthcare?amount=1000");
    expect(checkoutHref("healthcare", null)).toBe("/monthly-pledge/healthcare");
    expect(billingAddress("  12 MG  Road, Pune ", "411001")).toBe("12 MG Road, Pune, PIN 411001");
    expect(billingAddress("x".repeat(400), "411001")).toHaveLength(300);
  });
});
