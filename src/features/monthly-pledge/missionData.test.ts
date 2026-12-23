import { describe, expect, it } from "vitest";
import type { SahasCampaignCard, SahasCampaignDetail } from "@/lib/api";
import { campaignFor, causeMission, fundedCampaign, heroCauses, impactFor, shortInr, updatesOf } from "./missionData";
import type { MonthlyCampaigns } from "./useMonthlyCampaigns";

const card = (slug: string, title: string, target: number | null, raised: number): SahasCampaignCard => ({
  slug, title, summary: null, city: null, state: null, imageUrl: null, coverAltText: null, collectsItems: false, collectsMoney: true,
  targetAmount: target, amountRaised: raised, startDate: null, endDate: null, phase: "OPEN", featured: false, description: null, moneyOpen: true,
});
const detail = (over: Partial<SahasCampaignDetail> = {}): SahasCampaignDetail => ({
  card: card("x", "x", null, 0), description: null, category: null, updatedAt: "2026-12-01", items: [], updates: [], outcome: null,
  moneyOpen: true, campaignId: 1, ...over,
});

const data = (campaigns: SahasCampaignCard[], details: Record<string, SahasCampaignDetail> = {}): MonthlyCampaigns => ({
  campaigns, categories: {}, ids: Object.fromEntries(campaigns.map((c, i) => [c.slug, i + 1])), details,
});

describe("causeMission", () => {
  it("adds up the cause's own campaigns and their donor counts", () => {
    const d = data([card("a", "School notebooks", 100000, 25000), card("b", "Tuition for students", 100000, 75000)],
      { a: detail({ donors: { count: 3, top: [], recent: [] } }), b: detail({ donors: { count: 4, top: [], recent: [] } }) });
    const m = causeMission("child-education", d);
    expect(m.fallback).toBe(false);
    expect([m.raised, m.target, m.pct, m.donors]).toEqual([100000, 200000, 50, 7]);
  });
  it("shows no progress or donors for a cause that only borrows other campaigns", () => {
    const m = causeMission("animal-welfare", data([card("a", "School notebooks", 100000, 25000)]));
    expect(m.fallback).toBe(true);
    expect([m.pct, m.donors, m.raised]).toEqual([null, null, null]);
    expect(m.campaigns).toHaveLength(1);
  });
  it("has no percentage without a target", () => {
    expect(causeMission("child-education", data([card("a", "School books", null, 5000)])).pct).toBeNull();
  });
});

describe("fundedCampaign", () => {
  it("finds only the cause's own campaign, and only once its goal is reached", () => {
    const d = { ...data([card("a", "Meals", 25000, 25000), card("b", "Books", 40000, 100)]), categories: { a: "Animal welfare", b: "Child Education" } };
    expect(fundedCampaign("animal-welfare", d)?.slug).toBe("a");
    expect(fundedCampaign("child-education", d)).toBeNull();
    expect(fundedCampaign("healthcare", d)).toBeNull();
  });
});

describe("impactFor", () => {
  const d = detail({ page: { tiers: [{ amount: "₹1,000", text: "A month of notebooks" }, { amount: "₹5,000", text: "A term of tuition" }, { amount: "", text: "no amount" }] } as SahasCampaignDetail["page"] });
  it("picks the largest tier the amount reaches", () => {
    expect(impactFor(d, 3000)).toEqual({ amount: 1000, text: "A month of notebooks" });
    expect(impactFor(d, 5000)?.text).toBe("A term of tuition");
  });
  it("invents nothing when no tier fits or none exist", () => {
    expect(impactFor(d, 500)).toBeNull();
    expect(impactFor(detail(), 3000)).toBeNull();
  });
});

describe("helpers", () => {
  it("formats lakhs", () => { expect(shortInr(126000)).toBe("₹1.26L"); expect(shortInr(300000)).toBe("₹3L"); expect(shortInr(45000)).toBe("₹45,000"); });
  it("picks the first campaign with room", () => {
    expect(campaignFor([card("a", "a", 1000, 900), card("b", "b", null, 0)], 3000)?.slug).toBe("b");
  });
  it("puts causes with their own campaign first", () => {
    expect(heroCauses(data([card("a", "Stray dog food", null, 0)]))[0].slug).toBe("animal-welfare");
  });
  it("sorts published updates newest first", () => {
    const u = updatesOf(detail({ updates: [
      { id: 1, version: null, title: "old", body: "", publishedAt: "2026-11-01", correctedAt: null },
      { id: 2, version: null, title: "draft", body: "", publishedAt: null, correctedAt: null },
      { id: 3, version: null, title: "new", body: "", publishedAt: "2026-12-01", correctedAt: null }] }));
    expect(u.map((x) => x.title)).toEqual(["new", "old"]);
  });
});
