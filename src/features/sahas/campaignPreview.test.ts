import { describe, expect, it } from "vitest";
import type { SahasAdminDetail } from "@/lib/api";
import { previewData } from "./campaignPreview";

const saved = {
  id: 7, version: 1, status: "DRAFT", slug: null, title: "Old title", summary: null, description: null, category: null,
  city: "Vasai", state: null, imageUrl: "https://x/cover.webp", coverAltText: null, coverConsent: true, collectsItems: false,
  collectsMoney: true, targetAmount: 50000, amountRaised: 1200, startDate: null, endDate: null, featured: false, hidden: false,
  publishAt: null, pauseReason: null, missingForPublish: [],
} as SahasAdminDetail;

describe("campaign phone preview", () => {
  it("shows unsaved form edits over the saved campaign", () => {
    const p = previewData(saved, { title: "Help renovation of old age home", category: "Elder care", targetAmount: 80000 }, null);
    expect(p.card.title).toBe("Help renovation of old age home");
    expect(p.category).toBe("Elder care");
    expect(p.card.targetAmount).toBe(80000);
    expect(p.card.city).toBe("Vasai");
    expect(p.card.amountRaised).toBe(1200);
    expect(p.card.imageUrl).toBe("https://x/cover.webp");
  });

  it("gives a placeholder title while the title is empty", () => {
    expect(previewData({ ...saved, title: null }, {}, null).card.title).toBe("Your campaign title");
  });
});
