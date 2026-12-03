import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import type { SahasCampaignCard, SahasCampaignDetail } from "@/lib/api";

/**
 * Sahas campaigns, phase D1. Worth defending: the hub separates open, upcoming and closed
 * campaigns and tells a failed load apart from an empty one; the campaign page shows items as
 * needed/pledged/received and only offers "Give items" while the campaign is open; the
 * spotlight renders nothing rather than an empty frame.
 */

vi.mock("@/lib/features", () => ({ FEATURES: { sahas: true } }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/sahas/kits",
  useParams: () => ({ slug: "kits" }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/components/AppLink", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/components/skeletons", () => ({ PageSkeleton: () => <div>loading</div> }));

const live = vi.fn();
const detail = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, sahasCampaigns: { live: () => live(), detail: (s: string) => detail(s), item: vi.fn() } };
});

import SahasHubPage from "@/app/[locale]/sahas/SahasHubClient";
import SahasCampaignPage from "@/app/[locale]/sahas/[slug]/page";
import { SahasSpotlight } from "@/components/home/SahasSpotlight";

const card = (over: Partial<SahasCampaignCard>): SahasCampaignCard => ({
  slug: "kits", title: "School kits", summary: "Bags", city: "Virar", state: "MH", imageUrl: null, coverAltText: null,
  collectsItems: true, collectsMoney: false, targetAmount: null, amountRaised: null, startDate: null,
  endDate: "2026-12-01", phase: "OPEN", featured: false, description: null, moneyOpen: false, ...over,
});

const detailOf = (phase: SahasCampaignCard["phase"]): SahasCampaignDetail => ({
  card: card({ phase }), description: "Story", category: "Education", updatedAt: "2026-11-03T00:00:00",
  items: [{ driveId: 7, itemName: "School bag", unit: "piece", itemCondition: "New only", details: null, quantityNeeded: 100,
    quantityPledged: 30, quantityReceived: 20, quantityLeft: 50, handoverMode: "DROP_OFF", dropOffAddress: "Station Road",
    availableDays: null, pickupRadiusKm: null, locationCity: "Virar" }],
  updates: [], outcome: null, moneyOpen: false, campaignId: 1,
});

beforeEach(() => { live.mockReset(); detail.mockReset(); });

describe("campaign page sections", () => {
  it("shows Anonymous for a donor with no public name, and hides empty sections", async () => {
    detail.mockResolvedValue({ ...detailOf("OPEN"), donors: { count: 2, top: [{ name: null, amount: 501 }], recent: [{ name: "Asha", amount: 101 }] },
      page: { stats: [{ value: "20+", label: "food drives held" }], proofTitle: "Past work", faqs: [] } });
    render(<SahasCampaignPage />);
    expect(await screen.findByText("Anonymous")).toBeTruthy();
    expect(screen.getByText("Asha")).toBeTruthy();
    expect(screen.getByText("20+")).toBeTruthy();
    expect(screen.queryByText("FAQs")).toBeNull();
  });

  it("shows the small Donate button only after the main one scrolls off the top", async () => {
    let report: (e: { isIntersecting: boolean; boundingClientRect: { top: number } }[]) => void = () => {};
    vi.stubGlobal("IntersectionObserver", class { constructor(cb: typeof report) { report = cb; } observe() {} disconnect() {} });
    detail.mockResolvedValue({ ...detailOf("OPEN"), moneyOpen: true, card: card({ collectsMoney: true, targetAmount: 1000, amountRaised: 10 }) });
    render(<SahasCampaignPage />);
    await screen.findAllByText("Donate money");
    expect(screen.queryByText("Donate")).toBeNull();
    act(() => report([{ isIntersecting: false, boundingClientRect: { top: -50 } }]));
    expect(screen.getByText("Donate")).toBeTruthy();
    act(() => report([{ isIntersecting: true, boundingClientRect: { top: 100 } }]));
    expect(screen.queryByText("Donate")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("invites the first donor when nobody has given yet", async () => {
    detail.mockResolvedValue({ ...detailOf("OPEN"), donors: { count: 0, top: [], recent: [] } });
    render(<SahasCampaignPage />);
    expect(await screen.findByText("Be the first to support this campaign")).toBeTruthy();
  });
});

describe("Sahas hub", () => {
  it("lists open campaigns under Active and closed ones under Completed", async () => {
    live.mockResolvedValue([card({ slug: "a", title: "Open one" }), card({ slug: "b", title: "Done one", phase: "CLOSED" })]);
    render(<SahasHubPage />);
    expect(await screen.findByText("Open one")).toBeTruthy();
    expect(screen.queryByText("Done one")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Completed/ }));
    expect(screen.getByText("Done one")).toBeTruthy();
  });

  it("shows a retry, not an empty list, when loading fails", async () => {
    live.mockRejectedValue(new Error("offline"));
    render(<SahasHubPage />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByText("No active campaigns")).toBeNull();
  });
});

describe("Sahas campaign page", () => {
  it("shows needed, pledged and received and links each open item to its give page", async () => {
    detail.mockResolvedValue(detailOf("OPEN"));
    render(<SahasCampaignPage />);
    const link = await screen.findByRole("link", { name: "School bag" });
    expect(link.getAttribute("href")).toBe("/sahas/kits/give/7");
    expect(screen.getByText("50 left")).toBeTruthy();
  });

  it("is unavailable from a direct link while paused", async () => {
    detail.mockResolvedValue(detailOf("PAUSED"));
    render(<SahasCampaignPage />);
    await screen.findByText(/This campaign isn.t available right now/);
    expect(screen.queryByRole("link", { name: "Give items" })).toBeNull();
  });
});

describe("Sahas spotlight", () => {
  it("renders nothing when no campaign is open", async () => {
    live.mockResolvedValue([card({ phase: "CLOSED" })]);
    const { container } = render(<SahasSpotlight />);
    await waitFor(() => expect(live).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
  });

  it("renders single featured card when exactly 1 campaign is open", async () => {
    live.mockResolvedValue([card({ slug: "one", title: "Single Diwali Campaign", phase: "OPEN" })]);
    render(<SahasSpotlight />);
    expect(await screen.findByText("Single Diwali Campaign")).toBeTruthy();
    expect(screen.queryByLabelText("Previous campaign")).toBeNull();
  });

  it("renders continuous scrolling row with navigation controls when multiple campaigns are open", async () => {
    live.mockResolvedValue([
      card({ slug: "c1", title: "Diwali First", phase: "OPEN" }),
      card({ slug: "c2", title: "Diwali Second", phase: "OPEN" }),
    ]);
    render(<SahasSpotlight />);
    expect(await screen.findAllByText("Diwali First")).toHaveLength(2);
    expect(screen.getByLabelText("Previous campaign")).toBeTruthy();
    expect(screen.getByLabelText("Next campaign")).toBeTruthy();
  });
});
