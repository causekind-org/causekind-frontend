import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import type { SahasCampaignCard, SahasCampaignDetail } from "@/lib/api";

/**
 * Sahas campaigns, phase D1. Worth defending: the hub separates open, upcoming and closed
 * campaigns and tells a failed load apart from an empty one; the campaign page shows items as
 * needed/pledged/received and only offers "Give items" while the campaign is open; the
 * spotlight renders nothing rather than an empty frame.
 */

vi.mock("@/lib/features", () => ({ FEATURES: { sahas: true } }));
vi.mock("next/font/google", () => ({ Roboto_Condensed: () => ({ variable: "campaign-heading" }) }));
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

beforeEach(() => { live.mockReset().mockResolvedValue([]); detail.mockReset(); });

describe("campaign page sections", () => {
  const switchTo = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });

  it("groups the impact table with the gallery and carries a valid gift into checkout across tabs", async () => {
    detail.mockResolvedValue({
      ...detailOf("OPEN"), moneyOpen: true,
      card: card({ collectsMoney: true, collectsItems: false, targetAmount: 2000, amountRaised: 100, donationUnitAmount: 100, minDonationAmount: 200 }),
      donors: { count: 1, top: [{ name: null, amount: 100 }], recent: [{ name: null, amount: 100 }] },
      page: { proofTitle: "Past work", gallery: [{ url: "/distribution.jpg", caption: "Kits delivered" }],
        tiers: [
          { amount: "₹1,000", text: "Ten kits" }, { amount: "₹500", text: "Five kits" },
          { amount: "₹250", text: "Invalid unit" }, { amount: "₹2,000", text: "Over target" },
        ], trust: [{ title: "Donation receipts" }] },
    });
    render(<SahasCampaignPage />);
    expect((await screen.findByRole("tab", { name: "Details" })).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("tab").map(t => t.textContent)).toEqual(["Details", "Impact", "Why Trust Us"]);
    const panel = () => within(screen.getByRole("tabpanel"));
    expect(panel().getAllByRole("heading").map(h => h.textContent)).toEqual([
      "The Need", "Where your money goes", "Top donors", "Recent donors",
    ]);
    expect(panel().getByText("Bags")).toBeTruthy();
    expect(screen.queryByText("Kits delivered")).toBeNull();
    expect(screen.queryByText("Five kits")).toBeNull();
    switchTo("Impact");
    expect(screen.queryByText("Top donors")).toBeNull();
    expect(screen.queryByText("Donation receipts")).toBeNull();
    expect(panel().getAllByRole("heading").map(h => h.textContent)).toEqual([
      "Donation Impact Table", "Past work", "Distribution Photo Gallery",
    ]);
    expect(panel().getByText("Kits delivered")).toBeTruthy();
    const table = within(panel().getByRole("table", { name: "Donation Impact Table" }));
    expect(table.getAllByRole("columnheader").map(h => h.textContent)).toEqual(["Donation Amount", "Impact"]);
    expect(table.getAllByRole("rowheader").map(h => h.textContent)).toEqual(["₹500", "₹1,000"]);
    expect(table.getAllByRole("cell").map(cell => cell.textContent)).toEqual(["Five kits", "Ten kits"]);
    fireEvent.click(table.getByText("Five kits"));
    expect(table.getByRole("button", { name: "₹500", pressed: true })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Donate ₹500/ }).getAttribute("href")).toBe("/sahas/kits/donate?amount=500");
    const input = screen.getByLabelText("Custom Amount");
    for (const value of ["100", "250", "2000"]) {
      fireEvent.change(input, { target: { value } });
      expect(screen.getByRole("alert")).toBeTruthy();
      expect(screen.queryByRole("link", { name: /Donate ₹/ })).toBeNull();
    }
    fireEvent.change(input, { target: { value: "900" } });
    expect(table.queryByRole("button", { pressed: true })).toBeNull();
    switchTo("Why Trust Us");
    expect(panel().getByText("Donation receipts")).toBeTruthy();
    expect(screen.queryByText("Kits delivered")).toBeNull();
    expect(screen.queryByLabelText("Custom Amount")).toBeNull();
    switchTo("Impact");
    expect(screen.getByRole("link", { name: /Donate ₹900/ }).getAttribute("href")).toBe("/sahas/kits/donate?amount=900");
  });

  it("keeps custom giving available without an empty table when impacts are missing", async () => {
    detail.mockResolvedValue({
      ...detailOf("OPEN"), moneyOpen: true,
      card: card({ collectsMoney: true, collectsItems: false, targetAmount: 2000 }),
      page: { tiers: [{ amount: "₹400", text: null }] },
    });
    render(<SahasCampaignPage />);
    await screen.findByRole("tab", { name: "Impact" });
    switchTo("Impact");
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.change(screen.getByLabelText("Custom Amount"), { target: { value: "400" } });
    expect(screen.getByRole("link", { name: /Donate ₹400/ }).getAttribute("href")).toBe("/sahas/kits/donate?amount=400");
  });

  it("keeps one set of campaign cards and FAQs below every tab and preserves open answers", async () => {
    detail.mockResolvedValue({
      ...detailOf("OPEN"),
      page: {
        trustTitle: "Your donation is safe", trust: [{ title: "Secure payment" }, { title: "Nothing hidden" }],
        faqs: [{ question: "Who gets the ration?", answer: "Families" }, { question: "Can I give a different amount?", answer: "Yes" }],
      },
    });
    const slugs = ["secret-santa", "feed-stray-animals", "diwali-feed-hungry01", "blankets-for-the-needy", "another"];
    live.mockResolvedValue([card({}), card({ slug: "paused", phase: "PAUSED" }), ...slugs.map(slug => card({ slug, title: slug }))]);
    render(<SahasCampaignPage />);
    const links = await screen.findAllByRole("link", { name: "View campaign" });
    expect(links.map(link => link.getAttribute("href"))).toEqual(slugs.map(slug => `/sahas/${slug}`));
    const question = screen.getByText("Can I give a different amount?");
    fireEvent.click(question);
    for (const tab of ["Details", "Impact", "Why Trust Us"]) {
      switchTo(tab);
      const panel = screen.getByRole("tabpanel", { name: tab });
      const cards = screen.getByRole("heading", { name: "Other Campaigns" });
      const faq = screen.getByRole("heading", { name: "FAQ" });
      expect(panel.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(cards.compareDocumentPosition(faq) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getAllByRole("link", { name: "View campaign" })).toHaveLength(slugs.length);
      expect(screen.getByText("Can I give a different amount?").closest("details")?.open).toBe(true);
    }
    expect(screen.getByText("Your donation is safe")).toBeTruthy();
    expect(screen.getByText("Secure payment")).toBeTruthy();
    expect(screen.getByText("Nothing hidden")).toBeTruthy();
    expect(live).toHaveBeenCalledTimes(1);
  });

  it("keeps the gallery selection in sync across swipes and thumbnail taps", async () => {
    detail.mockResolvedValue({
      ...detailOf("OPEN"), card: card({ imageUrl: "/cover.jpg" }),
      page: { gallery: [{ url: "/books.jpg", altText: "Books" }] },
    });
    render(<SahasCampaignPage />);
    const cover = await screen.findByRole("button", { name: "Show photo 1" });
    const books = screen.getByRole("button", { name: "Show photo 2" });
    const photo = screen.getByRole("button", { name: "Photos" });
    fireEvent.touchStart(photo, { touches: [{ clientX: 260, clientY: 120 }] });
    fireEvent.touchEnd(photo, { changedTouches: [{ clientX: 80, clientY: 122 }] });
    expect(books.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(cover);
    expect(cover.getAttribute("aria-pressed")).toBe("true");
    fireEvent.touchStart(photo, { touches: [{ clientX: 200, clientY: 260 }] });
    fireEvent.touchEnd(photo, { changedTouches: [{ clientX: 145, clientY: 50 }] });
    expect(cover.getAttribute("aria-pressed")).toBe("true");
  });

  it("shows Anonymous for a donor with no public name, and hides empty sections", async () => {
    detail.mockResolvedValue({ ...detailOf("OPEN"), donors: { count: 2, top: [{ name: null, amount: 501 }], recent: [{ name: "Asha", amount: 101 }] },
      page: { stats: [{ value: "20+", label: "food drives held" }], proofTitle: "Past work", faqs: [] } });
    render(<SahasCampaignPage />);
    expect(await screen.findByText("Anonymous")).toBeTruthy();
    expect(screen.getByText("Asha")).toBeTruthy();
    switchTo("Impact");
    expect(screen.getByText("20+")).toBeTruthy();
    expect(screen.queryByText("FAQ")).toBeNull();
  });

  it("shows the small Donate button only after the main one scrolls off the top", async () => {
    let report: (e: { isIntersecting: boolean; boundingClientRect: { top: number } }[]) => void = () => {};
    vi.stubGlobal("IntersectionObserver", class { constructor(cb: typeof report) { report = cb; } observe() {} disconnect() {} });
    detail.mockResolvedValue({ ...detailOf("OPEN"), moneyOpen: true, card: card({ collectsMoney: true, targetAmount: 1000, amountRaised: 10 }) });
    render(<SahasCampaignPage />);
    const donate = await screen.findByRole("link", { name: "Donate Now" });
    expect(donate.getAttribute("href")).toBe("/sahas/kits/donate");
    expect(screen.queryByRole("button", { name: /₹/ })).toBeNull();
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
    // The hero stories repeat active titles, so look inside the campaign list itself.
    const list = await screen.findByRole("list", { name: "Campaigns" });
    expect(within(list).getByText("Open one")).toBeTruthy();
    expect(within(list).queryByText("Done one")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: /Completed/ }));
    expect(within(await screen.findByRole("list", { name: "Campaigns" })).getByText("Done one")).toBeTruthy();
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
