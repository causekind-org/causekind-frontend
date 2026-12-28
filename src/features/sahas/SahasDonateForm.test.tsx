import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { SahasCampaignDetail } from "@/lib/api";

/**
 * Sahas donate form. Worth defending: bundles from the admin's amounts list are clickable and
 * the first one is picked for the donor; small amounts stay available; PAN and address are asked
 * only from a donor who wants the 80G receipt.
 */

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("@/components/AppLink", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
// The donate page asks before leaving and needs a router; the tests only render the form.
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/skeletons", () => ({ PageSkeleton: () => <div>loading</div> }));
let signedIn: { email: string; role: string; fullName: string } | null = null;
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: signedIn }) }));
vi.mock("@/lib/razorpayLoader", () => ({ loadRazorpayCheckout: async () => true }));
vi.mock("@/features/scan-donation/tracking", () => ({ captureUtm: vi.fn(), trackDonationSuccess: vi.fn(), trackInitiateCheckout: vi.fn(), trackSahasDonateStep: vi.fn() }));

const detail = vi.fn();
const live = vi.fn();
const donate = vi.fn();
vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return { ...actual, sahasCampaigns: { live: () => live(), detail: (s: string) => detail(s), donate: (...a: unknown[]) => donate(...a) } };
});

import { SahasDonateForm, bundlesOf, unitOf, minOf } from "@/features/sahas/SahasDonateForm";

const campaign = (tiers: { amount: string | null; text: string | null }[] | null): SahasCampaignDetail => ({
  card: {
    slug: "feed-stray-animals", title: "Feed a Stray Animal", summary: null, city: "Vasai West", state: "Maharashtra",
    imageUrl: null, coverAltText: null, collectsItems: false, collectsMoney: true, targetAmount: 10000, amountRaised: 0,
    startDate: null, endDate: "2026-12-15", phase: "OPEN", featured: true, description: null, moneyOpen: true,
  },
  description: null, category: null, updatedAt: "", items: [], updates: [], outcome: null, moneyOpen: true, campaignId: 9,
  page: tiers ? ({ tiers } as SahasCampaignDetail["page"]) : null,
});

const TIERS = [
  { amount: "₹300", text: "Can feed up to 10 stray dogs or cats" },
  { amount: "₹600", text: "Can feed up to 30 stray dogs or cats" },
  { amount: "₹1,500", text: "Can feed up to 50 stray dogs or cats" },
  { amount: "Any amount", text: "Whatever you can give helps" },
];

describe("bundlesOf", () => {
  it("reads rupee amounts and skips rows without a number", () => {
    expect(bundlesOf(campaign(TIERS)).map((b) => b.value)).toEqual([300, 600, 1500]);
    expect(bundlesOf(campaign(null))).toEqual([]);
  });
});

const KIT_TIERS = [
  { amount: "₹800", text: "One ration kit" },
  { amount: "₹1,600", text: "Two ration kits" },
  { amount: "₹1,000", text: "A mistake in the list" },
  { amount: "Any amount", text: "Whatever you can give helps" },
];
const unitCampaign = (unit: number | null, tiers: typeof KIT_TIERS | null): SahasCampaignDetail => {
  const c = campaign(tiers);
  c.card = { ...c.card, slug: "ration-kits", donationUnitAmount: unit };
  return c;
};

describe("amount per unit", () => {
  it("reads the unit and ignores zero, null and missing", () => {
    expect(unitOf({ donationUnitAmount: 800 })).toBe(800);
    expect(unitOf({ donationUnitAmount: 0 })).toBeNull();
    expect(unitOf({ donationUnitAmount: null })).toBeNull();
    expect(unitOf({})).toBeNull();
    expect(unitOf(undefined)).toBeNull();
  });

  it("offers only multiples from the page's amounts list", () => {
    expect(bundlesOf(unitCampaign(800, KIT_TIERS)).map((b) => b.value)).toEqual([800, 1600]);
  });

  it("does not turn bundles on for a campaign that sets no unit and is not listed", () => {
    expect(bundlesOf(unitCampaign(null, KIT_TIERS))).toEqual([]);
  });
});

const minCampaign = (min: number | null, tiers: typeof KIT_TIERS | null): SahasCampaignDetail => {
  const c = campaign(tiers);
  c.card = { ...c.card, slug: "ration-for-the-needy", minDonationAmount: min };
  return c;
};

describe("smallest gift", () => {
  it("reads the minimum and falls back to ₹1", () => {
    expect(minOf({ minDonationAmount: 50 })).toBe(50);
    expect(minOf({ minDonationAmount: 0 })).toBe(1);
    expect(minOf({ minDonationAmount: null })).toBe(1);
    expect(minOf(undefined)).toBe(1);
  });
});

describe("SahasDonateForm", () => {
  beforeEach(() => { detail.mockReset(); live.mockResolvedValue([]); });

  // One tag rule for every campaign and fundraiser (owner, 2026-12-18): "Most popular" on the
  // second amount once anything is raised, whatever the donor history says.
  it.each([
    [{ count: 3, top: [], recent: [101, 501, 501].map(amount => ({ name: null, amount })) }],
    [{ count: 0, top: [], recent: [] }],
  ])("puts Most popular on the second amount once money is raised", async (donors) => {
    const first = campaign(null);
    first.card.slug = "meals";
    first.card.amountRaised = 1103;
    first.donors = donors;
    detail.mockResolvedValue(first);
    render(<SahasDonateForm slug="meals" />);
    expect((await screen.findByText("Most popular")).closest("button")?.textContent).toContain("251");
    expect(screen.queryByText("Be the first")).toBeNull();
  });

  // Amount cards set by the admin (owner, 2026-12-19) replace the usual amounts, in their order.
  it("shows the admin's amount cards instead of the usual ones", async () => {
    const first = campaign(null);
    first.card.amountRaised = 500;
    first.page = { ...(first.page ?? {}), amounts: [300, 700, 1500] } as typeof first.page;
    detail.mockResolvedValue(first);
    render(<SahasDonateForm slug={first.card.slug} />);
    expect((await screen.findByText("Most popular")).closest("button")?.textContent).toContain("700");
    expect(screen.getByRole("button", { name: /₹300/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /₹251/ })).toBeNull();
  });

  it("takes no payment in the admin preview", async () => {
    const first = campaign(null);
    render(<SahasDonateForm slug={first.card.slug} preview={first} />);
    expect((await screen.findAllByRole("button", { name: /₹/ })).length).toBeGreaterThan(0);
    expect(detail).not.toHaveBeenCalled();
  });

  it("puts Be the first on the first amount while nothing is raised", async () => {
    const first = campaign(null);
    first.card.amountRaised = 0;
    detail.mockResolvedValue(first);
    render(<SahasDonateForm slug={first.card.slug} />);
    expect((await screen.findByText("Be the first")).closest("button")?.textContent).toContain("101");
    expect(screen.queryByText("Most popular")).toBeNull();
  });

  it("shows Be the first on the first preset of an added campaign with zero gifts", async () => {
    const first = campaign(null);
    first.card.amountRaised = 250;
    const meals = campaign(null);
    meals.card.slug = "meals";
    meals.card.title = "Cooked meals";
    meals.donors = { count: 0, top: [], recent: [] };
    detail.mockResolvedValueOnce(first).mockResolvedValue(meals);
    live.mockResolvedValue([meals.card]);
    render(<SahasDonateForm slug={first.card.slug} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add campaign Cooked meals" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Cooked meals" }));
    expect((await screen.findByText("Be the first")).closest("button")?.textContent).toContain("101");
  });

  it("updates the bill when another campaign is added, edited and removed", async () => {
    const first = campaign(null);
    detail.mockResolvedValue(first);
    live.mockResolvedValue([{ ...first.card, slug: "winter", title: "Winter blankets" }]);
    render(<SahasDonateForm slug={first.card.slug} />);
    const toggle = await screen.findByRole("button", { name: /Add campaign Winter blankets/ });
    const card = toggle.closest("article");
    fireEvent.click(toggle);
    expect(screen.getByText("Added")).toBeTruthy();
    expect(screen.queryByLabelText("Winter blankets Amount")).toBeNull();
    expect(screen.getByText("Total").parentElement?.textContent).toContain("₹212");
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Winter blankets" }));
    const extra = screen.getByLabelText("Winter blankets Amount");
    expect(extra.closest("article")).toBe(card);
    fireEvent.click(extra.closest("fieldset")!.querySelectorAll("button")[1]);
    expect(extra).toHaveProperty("value", "251");
    fireEvent.change(extra, { target: { value: "250" } });
    expect(screen.getByText("Total").parentElement?.textContent).toContain("₹369");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByLabelText("Winter blankets Amount")).toBeNull();
    const edit = screen.getByRole("button", { name: "Edit amount Winter blankets" });
    expect(edit.closest("article")?.textContent).toContain("₹250");
    fireEvent.click(edit);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByText("Your donation summary")).toBeNull();
  });

  it("edits one campaign at a time and preserves each amount when switching", async () => {
    const first = campaign(null);
    detail.mockResolvedValue(first);
    live.mockResolvedValue([
      { ...first.card, slug: "winter", title: "Winter blankets" },
      { ...first.card, slug: "meals", title: "Meals" },
    ]);
    render(<SahasDonateForm slug={first.card.slug} />);
    fireEvent.click(await screen.findByRole("button", { name: "Add campaign Winter blankets" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Winter blankets" }));
    fireEvent.change(screen.getByLabelText("Winter blankets Amount"), { target: { value: "350" } });
    fireEvent.click(screen.getByRole("button", { name: "Add campaign Meals" }));
    expect(screen.queryByLabelText("Winter blankets Amount")).toBeNull();
    expect(screen.queryByLabelText("Meals Amount")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Meals" }));
    expect(screen.getByLabelText("Meals Amount")).toHaveProperty("value", "101");
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Winter blankets" }));
    expect(screen.queryByLabelText("Meals Amount")).toBeNull();
    expect(screen.getByLabelText("Winter blankets Amount")).toHaveProperty("value", "350");
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.queryByLabelText("Meals Amount")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit amount Meals" }));
    expect(screen.getByLabelText("Meals Amount")).toHaveProperty("value", "101");
  });

  it("with a smallest gift: kit buttons only, no small amounts, and the minimum is named only when someone goes below it", async () => {
    detail.mockResolvedValue(minCampaign(50, KIT_TIERS));
    const { container } = render(<SahasDonateForm slug="ration-for-the-needy" />);
    const input = await screen.findByLabelText("Enter your amount (₹)");
    expect(input).toHaveProperty("value", "800");
    expect(screen.getByRole("button", { name: /^₹1,600/ })).toBeTruthy();
    // (₹30, ₹50 and ₹100 are the platform-support buttons every campaign has, not amounts for the campaign.)
    for (const n of ["₹10", "₹20", "₹101", "₹251"]) expect(screen.queryByRole("button", { name: n })).toBeNull();
    expect(container.textContent).not.toMatch(/minimum|at least|smallest/i);
    // Any amount from the minimum up is fine, not only the kit sizes.
    fireEvent.change(input, { target: { value: "75" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(input, { target: { value: "30" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/give ₹50 or more/i);
  });

  it("takes only multiples of the unit: 800 and 1,600 pass, 1,000 is refused", async () => {
    detail.mockResolvedValue(unitCampaign(800, KIT_TIERS));
    render(<SahasDonateForm slug="ration-kits" />);
    const input = await screen.findByLabelText("Enter your amount (₹)");
    expect(input).toHaveProperty("value", "800");
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.change(input, { target: { value: "1000" } });
    expect((await screen.findByRole("alert")).textContent).toMatch(/multiples of ₹800/);
    fireEvent.change(input, { target: { value: "1600" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("offers one, two, three, five and ten units when the page has no amounts list", async () => {
    detail.mockResolvedValue(unitCampaign(154, null));
    render(<SahasDonateForm slug="ration-kits" />);
    expect(await screen.findByLabelText("Amount (₹)")).toHaveProperty("value", "154");
    for (const n of [154, 308, 462, 770, 1540]) expect(screen.getByRole("button", { name: `₹${n.toLocaleString("en-IN")}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "₹101" })).toBeNull();
  });

  it("shows small amounts and bundles, with the first bundle picked", async () => {
    detail.mockResolvedValue(campaign(TIERS));
    render(<SahasDonateForm slug="feed-stray-animals" />);
    const input = await screen.findByLabelText("Enter your amount (₹)");
    expect(input).toHaveProperty("value", "300");
    expect(screen.getByRole("button", { name: "₹10" })).toBeTruthy();
    expect(screen.getByText("Can feed up to 30 stray dogs or cats")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /₹600/ }));
    expect(input).toHaveProperty("value", "600");
    fireEvent.click(screen.getByRole("button", { name: "₹20" }));
    expect(input).toHaveProperty("value", "20");
  });

  it("keeps the old amounts on other campaigns, even with an amounts list", async () => {
    const diwali = campaign(TIERS);
    diwali.card = { ...diwali.card, slug: "diwali-feed-hungry01" };
    detail.mockResolvedValue(diwali);
    render(<SahasDonateForm slug="diwali-feed-hungry01" />);
    expect(await screen.findByLabelText("Amount (₹)")).toHaveProperty("value", "101");
    expect(screen.getByRole("button", { name: "₹251" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "₹10" })).toBeNull();
    expect(screen.queryByText("Can feed up to 10 stray dogs or cats")).toBeNull();
  });

  it("keeps the old amounts when the campaign has no amounts list", async () => {
    detail.mockResolvedValue(campaign(null));
    render(<SahasDonateForm slug="feed-stray-animals" />);
    expect(await screen.findByLabelText("Amount (₹)")).toHaveProperty("value", "101");
    expect(screen.getByRole("button", { name: "₹251" })).toBeTruthy();
  });

  it.each([[false], [true]])("asks a guest about WhatsApp updates on the last step, never a signed-in donor (signed in: %s)", async (loggedIn) => {
    signedIn = loggedIn ? { email: "asha@example.com", role: "DONOR", fullName: "Asha Rao" } : null;
    donate.mockReset().mockRejectedValue(new Error("stop here"));
    vi.stubGlobal("Razorpay", class {});
    const c = campaign(null);
    c.card = { ...c.card, slug: "some-other-campaign" };
    detail.mockResolvedValue(c);
    try {
      render(<SahasDonateForm slug="some-other-campaign" />);
      await screen.findByLabelText("Amount (₹)");
      const box = () => screen.queryByRole("checkbox", { name: /updates on WhatsApp/ }) as HTMLInputElement | null;
      expect(box()).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
      if (!loggedIn) {
        fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Rao" } });
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
      }
      fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "+919876543210" } });
      expect(box()).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
      if (loggedIn) expect(box()).toBeNull();
      else {
        expect(box()?.checked).toBe(true);
        fireEvent.click(box()!);
      }
      fireEvent.click(screen.getByRole("button", { name: /^Pay/ }));
      await vi.waitFor(() => expect(donate).toHaveBeenCalled());
      expect(donate.mock.calls[0][1].whatsappUpdates).toBe(loggedIn ? undefined : false);
    } finally { signedIn = null; vi.unstubAllGlobals(); }
  });

  it("asks for PAN and address only after the 80G tick, on every campaign", async () => {
    const other = campaign(TIERS);
    other.card = { ...other.card, slug: "some-other-campaign" };
    detail.mockResolvedValue(other);
    const previousObserver = globalThis.ResizeObserver;
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: ResizeObserverCallback) {}
      observe(target: Element) { this.callback([{target, contentRect: {width: 320}} as ResizeObserverEntry], this as unknown as ResizeObserver); }
      disconnect() {}
      unobserve() {}
    });
    try {
    render(<SahasDonateForm slug="some-other-campaign" />);
    await screen.findByLabelText("Amount (₹)");
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Asha Rao" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "asha@example.com" } });
    fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "+919876543210" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    // Without the 80G tick this last step pays straight away.
    expect(screen.getByRole("button", { name: /^Pay/ })).toHaveProperty("disabled", false);
    expect(screen.queryByPlaceholderText("ABCDE1234F")).toBeNull();
    expect(screen.queryByLabelText("Address")).toBeNull();
    fireEvent.click(screen.getByLabelText("I want an 80G receipt"));
    expect(screen.getByPlaceholderText("ABCDE1234F")).toBeTruthy();
    expect(screen.getByLabelText("Address")).toBeTruthy();
    // No PAN photo since 2026-11-17: PAN and address are enough.
    expect(screen.queryByText("Upload PAN card")).toBeNull();
    expect(screen.getByRole("button", { name: "Check your PAN" })).toHaveProperty("disabled", true);
    } finally { vi.stubGlobal("ResizeObserver", previousObserver); }
  });
});
