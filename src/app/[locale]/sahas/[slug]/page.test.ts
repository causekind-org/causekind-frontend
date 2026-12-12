import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ detail: vi.fn() }));
const flags = vi.hoisted(() => ({ sahas: true }));

vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/lib/features", () => ({ FEATURES: flags }));
vi.mock("@/lib/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  },
  sahasCampaigns: { detail: api.detail },
}));
vi.mock("./SahasCampaignClient", () => ({ default: () => null }));

import { ApiError } from "@/lib/api";
import { generateMetadata } from "./page";

const card = (over: Record<string, unknown> = {}) => ({
  card: {
    slug: "feed-stray-animals", title: "Feed Stray Animals", summary: null, city: "Vasai", state: "Maharashtra",
    imageUrl: null, collectsItems: true, collectsMoney: true, phase: "OPEN", ...over,
  },
});
const meta = (slug = "feed-stray-animals") => generateMetadata({ params: Promise.resolve({ slug, locale: "en" }) });

describe("/sahas/[slug] metadata", () => {
  beforeEach(() => { api.detail.mockReset(); flags.sahas = true; });

  it("gives each campaign its own title, description and a clean canonical (no utm parameters)", async () => {
    api.detail.mockResolvedValue(card());
    const m = await meta();
    expect(m.title).toBe("Feed Stray Animals");
    expect(m.description).toBe("Feed Stray Animals: a campaign by Sahas Charitable Trust in Vasai, Maharashtra. Give items or donate money on CauseKind.");
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
    expect(m.robots).toBeUndefined();
  });

  it("uses the campaign summary as the description, capped at 160 characters", async () => {
    api.detail.mockResolvedValue(card({ summary: "x".repeat(300) }));
    expect(((await meta()).description ?? "").length).toBe(160);
  });

  it("keeps a paused campaign out of search but still names its canonical", async () => {
    api.detail.mockResolvedValue(card({ phase: "PAUSED" }));
    const m = await meta();
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
  });

  it("keeps an unknown campaign (soft 404) out of search", async () => {
    api.detail.mockRejectedValue(new ApiError(404, "not found"));
    expect((await meta("nope")).robots).toEqual({ index: false, follow: true });
  });

  it("does not noindex when the lookup merely fails (backend down), and keeps the canonical", async () => {
    api.detail.mockRejectedValue(new Error("network"));
    const m = await meta();
    expect(m.robots).toBeUndefined();
    expect(m.alternates?.canonical).toBe("/sahas/feed-stray-animals");
  });

  it("is noindex and makes no request when the Sahas feature is off", async () => {
    flags.sahas = false;
    expect((await meta()).robots).toEqual({ index: false, follow: false });
    expect(api.detail).not.toHaveBeenCalled();
  });
});
