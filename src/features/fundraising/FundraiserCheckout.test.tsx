import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import DonatePage from "@/app/[locale]/fundraisers/[id]/donate/page";

vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "45" }), useRouter: () => ({}), useSearchParams: () => new URLSearchParams("amount=1000"),
}));
vi.mock("@/lib/features", () => ({ FEATURES: { fundraising: true, sahas: true } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/lib/razorpayLoader", () => ({ loadRazorpayCheckout: async () => true }));
vi.mock("@/components/AppLink", () => ({ default: (props: React.ComponentProps<"a">) => <a {...props} /> }));
const orders: number[] = [];
/** The guest's "updates on WhatsApp" box, as sent with each donation. */
const boxes: (boolean | undefined)[] = [];
const baskets: { donationId: number; token?: string | null }[][] = [];
const fundraiser = (id: number) => ({ id, title: "Student " + id, raised: 0, target: 5000, donationCount: 0 });
const meals = { slug: "meals", title: "Meals", targetAmount: 10000, amountRaised: 0, moneyOpen: true, collectsMoney: true, phase: "OPEN" };
const order = (donationId: number, amountInPaise: number) => ({ donationId, amountInPaise, currency: "INR" });
vi.mock("@/lib/api", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/api")>(),
  fundraisers: {
    live: async () => [fundraiser(45), fundraiser(46)],
    detail: async (id: number) => ({ card: fundraiser(id), supporters: [], acceptingDonations: true, remaining: 5000, platformFeePercent: 5 }),
    donateAsGuest: async (id: number, _amount: number, _anonymous: boolean, guest: { whatsappUpdates?: boolean }) => { boxes.push(guest.whatsappUpdates); return { donationId: id, guestToken: "test" }; },
    checkout: async (id: number) => order(id, id === 45 ? 105000 : 52500),
    checkDonation: async () => ({ status: "COMPLETED" }),
  },
  sahasCampaigns: {
    live: async () => [meals],
    detail: async () => ({ card: meals, description: "Help serve meals.", campaignId: 48 }),
    donate: async (_id: number, body: { whatsappUpdates?: boolean }) => { boxes.push(body.whatsappUpdates); return { donationId: 48, panUploadToken: "test" }; },
    donationCheckout: async () => order(48, 10600),
    donationStatus: async () => ({ status: "COMPLETED" }),
  },
  combinedCheckout: async (items: { donationId: number; token?: string | null }[]) => {
    baskets.push(items);
    return { razorpayOrderId: "order_basket", amountInPaise: 115600, currency: "INR", razorpayKeyId: "key", donationIds: items.map(i => i.donationId) };
  },
}));

it("offers only campaign add-ons and pays the fundraiser and campaign together in one payment", async () => {
  vi.stubGlobal("ResizeObserver", class {
    constructor(private callback: (entries: { contentRect: { width: number } }[]) => void) {}
    observe() { this.callback([{ contentRect: { width: 320 } }]); }
    disconnect() {}
  });
  vi.stubGlobal("Razorpay", class {
    constructor(private options: { amount: number; handler: () => void }) {}
    open() { orders.push(this.options.amount); this.options.handler(); }
  });
  vi.stubGlobal("scrollTo", vi.fn());
  try {
    render(<DonatePage />);
    const causes = await screen.findByRole("region", { name: "Causes you need to know" });
    expect(screen.queryByText("Other fundraisers")).toBeNull();
    expect(within(causes).queryByText("Student 46")).toBeNull();
    fireEvent.click(within(causes).getByRole("button", { name: "Add campaign Meals" }));
    expect(screen.getAllByText("Added")).toHaveLength(1);
    expect(screen.queryByText("Custom amount")).toBeNull();
    expect(screen.getByText("Total").parentElement?.textContent).toContain("₹1,156");
    fireEvent.click(screen.getByText("Continue"));
    for (const [label, value] of [["Full name", "Test Donor"], ["Email", "test@example.com"], ["Phone", "9876543210"]]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(screen.getByText("Continue"));
    // Combined checkout (2026-12-19): both causes are one Razorpay payment for the whole total.
    const pay = await screen.findByRole("button", { name: /^Pay ₹1,156$/ });
    expect(screen.getAllByText("Your donation summary")).toHaveLength(1);
    expect(screen.getByText(/platform fee/).closest("strong")?.textContent).toContain("5%");
    expect(screen.queryByText("Payment 1 of 2")).toBeNull();
    const box = screen.getByRole("checkbox", { name: /updates on WhatsApp/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    fireEvent.click(pay);
    await waitFor(() => expect(orders).toHaveLength(1));
    expect(boxes).toEqual([false, false]);
    expect(await screen.findByText("Thank you for your donations")).toBeTruthy();
    expect(orders).toEqual([115600]);
    // The fundraiser gift (guest token) and the campaign gift (its own token), in one basket.
    expect(baskets).toEqual([[{ donationId: 45, token: "test" }, { donationId: 48, token: "test" }]]);
  } finally {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  }
});

it("previews a campaign in checkout and adds its base amount only once", async () => {
  const proto = HTMLDialogElement.prototype;
  const original = { showModal: proto.showModal, close: proto.close };
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  try {
    render(<DonatePage />);
    const preview = await screen.findByRole("button", { name: "View details Meals" });
    fireEvent.click(preview);
    const dialog = screen.getByRole("dialog", { name: "Meals" });
    expect(await within(dialog).findByText("Help serve meals.")).toBeTruthy();
    const fullPage = within(dialog).getByRole("link", { name: /View full campaign/ });
    expect(fullPage.getAttribute("href")).toBe("/sahas/meals");
    expect(fullPage.getAttribute("target")).toBe("_blank");
    expect(screen.queryByText("Your donation summary")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: /Add.*101/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText("Total").parentElement?.textContent).toContain("₹1,156");
    fireEvent.click(preview);
    fireEvent.click(screen.getByRole("button", { name: /Back to checkout/ }));
    expect(screen.getByText("Total").parentElement?.textContent).toContain("₹1,156");
  } finally {
    Object.assign(proto, original);
  }
});
