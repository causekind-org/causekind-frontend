import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "./page";

/**
 * The donor dashboard shows one section at a time — Your Offers, Your
 * Inventory, Matches — behind tabs, the same treatment the donee side got.
 * Before this, an offer waiting on the donor sat above a full inventory ledger
 * and a match list, and a donor with no offers saw the section vanish entirely.
 * These pin which tab it opens on, that switching shows only that section, that
 * the choice survives in the URL hash, and that finished matches move into the
 * Matches tab's history with donor-side wording.
 */

const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  listings: vi.fn(),
  matches: vi.fn(),
  offers: vi.fn(),
  driveOffers: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { email: "ravi@donor.test", role: "DONOR" }, isLoading: false }),
}));
const nav = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useSearchParams: () => new URLSearchParams(nav.search) }));
// next-intl: the shared English fallback in vitest.setup.ts renders the real copy.
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/MyTasksCard", () => ({ MyTasksCard: () => null }));
vi.mock("@/hooks/useDynamicTranslation", () => ({ TranslatedText: ({ text }: { text: string }) => <>{text}</> }));
vi.mock("@/components/NewRequestLink", () => ({
  NewRequestLink: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) =>
    <a href={href} className={className}>{children}</a>,
}));
const live = vi.hoisted(() => ({ listeners: [] as { types: string[]; cb: () => void }[] }));
vi.mock("@/hooks/useEntityUpdates", () => ({ useEntityUpdates: (types: string[], cb: () => void) => { live.listeners.push({ types, cb }); } }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getMyProfile: mocks.profile,
  getMyItemListings: mocks.listings,
  getMyMatches: mocks.matches,
  getMyDonationOffers: mocks.offers,
  getMyNgoDriveOffers: mocks.driveOffers,
  getMyItemRequests: () => Promise.resolve([]),
  getOffersForMyRequests: () => Promise.resolve([]),
  getMatchCancellationOptions: () => Promise.resolve({ allowed: false, outcome: "NONE", actionLabel: null }),
  getOfferCancellationOptions: () => Promise.resolve({ allowed: false, outcome: "NONE", actionLabel: null }),
}));

const DAY = 24 * 60 * 60 * 1000;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();

const DONOR = "Ravi Kumar";
const DONOR_ID = 7;

const listing = (id: number, status: string, over: Record<string, unknown> = {}) => ({
  id, title: `Listed laptop ${id}`, category: "Electronics", city: "Virar", quantity: 2,
  status, rejectionReason: null, createdAt: iso(5 * DAY), imageUrl: null, ...over,
});

const offer = (id: number, status: string, over: Record<string, unknown> = {}) => ({
  id, status, requestId: 1, requestTitle: "Laptops for a computer class", requestCategory: "Electronics",
  requestCity: "Virar", requestQuantity: 10, donorName: DONOR, doneeName: "Asha Devi",
  flowType: "DIRECT_OFFER", createdAt: iso(3 * DAY), closedAt: null, compatibilityIndicator: null,
  itemDetails: { quantity: 6, condition: "Good", pickupCity: "Virar" }, media: [],
  rejectionReason: null, displayRejectionReason: null, ...over,
});

const match = (id: number, status: string, over: Record<string, unknown> = {}) => ({
  id, status, listingTitle: `Listed laptop ${id}`, requestTitle: "Laptops for a computer class",
  donorId: DONOR_ID, donorName: DONOR, doneeId: 99, doneeName: "Asha Devi",
  createdAt: iso(10 * DAY), closedAt: null,
  doneeConfirmedAt: null, doneeConfirmedQty: null, allocatedQuantity: null, matchScore: null,
  handoverMethod: null, rejectionReason: null, ...over,
});

beforeEach(() => {
  window.history.replaceState(null, "", "/dashboard");
  mocks.profile.mockResolvedValue({ id: DONOR_ID, fullName: DONOR, role: "DONOR", city: "Virar" });
  mocks.listings.mockResolvedValue([]);
  mocks.matches.mockResolvedValue([]);
  mocks.offers.mockResolvedValue([]);
  mocks.driveOffers.mockResolvedValue([]);
});

const tab = (name: RegExp) => screen.findByRole("tab", { name });
/** Waits for the tab to be the open one — the default is chosen once data lands. */
const openTab = (name: RegExp) => screen.findByRole("tab", { name, selected: true });

const INVENTORY_BLURB = /Only our matching engine sees these/;
const MATCHES_BLURB = /Verified needs your items can fulfil/;
const OFFERS_BLURB = /Your donation offers/;

/*
 * Tabs since 2026-10-07: Your Inventory (items not yet in a live flow, plus the
 * matches waiting on the donor's yes/no) · Matches (accepted matches and live
 * offers) · History (finished offers and matches). The hash key for History is
 * still "offers".
 */
describe("donor dashboard sections", () => {
  it("opens on Matches when an offer is waiting on the donor", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.offers.mockResolvedValue([offer(11, "DONOR_RECONFIRMATION_REQUIRED")]);
    render(<DashboardPage />);

    await openTab(/Matches/);
    // The live offer is shown inside Matches.
    expect(screen.getByText(OFFERS_BLURB)).toBeInTheDocument();
    expect(screen.getByText(MATCHES_BLURB)).toBeInTheDocument();
    expect(screen.queryByText(INVENTORY_BLURB)).toBeNull();
  });

  it("opens on Your Inventory when nothing is waiting", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.offers.mockResolvedValue([offer(11, "HANDOVER_IN_PROGRESS")]);
    render(<DashboardPage />);

    await openTab(/Your Inventory/);
    expect(screen.getByText("Listed laptop 1")).toBeInTheDocument();
    expect(screen.queryByText(OFFERS_BLURB)).toBeNull();
  });

  it("opens on Matches for a donor with live offers but nothing listed yet", async () => {
    // An empty inventory ledger would hide the work they already have in play.
    mocks.offers.mockResolvedValue([offer(11, "HANDOVER_IN_PROGRESS")]);
    render(<DashboardPage />);

    await openTab(/Matches/);
  });

  it("opens on Your Inventory when a match is waiting on the donor's answer", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([match(21, "DONOR_REVIEW")]);
    render(<DashboardPage />);

    await openTab(/Your Inventory/);
    expect(screen.getByRole("button", { name: /I still have it/i })).toBeInTheDocument();
  });

  it("switching tabs shows only that section and remembers it in the URL", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);
    await userEvent.click(await tab(/Matches/));

    await openTab(/Matches/);
    expect(screen.getByText(MATCHES_BLURB)).toBeInTheDocument();
    expect(screen.queryByText("Listed laptop 1")).toBeNull();
    expect(window.location.hash).toBe("#matches");
  });

  it("opens the section named in the URL hash", async () => {
    window.history.replaceState(null, "", "/dashboard#offers");
    // A waiting offer does not override the link; #offers is History.
    mocks.offers.mockResolvedValue([offer(11, "DONOR_RECONFIRMATION_REQUIRED")]);
    render(<DashboardPage />);

    await openTab(/History/);
    expect(await tab(/Matches/)).toHaveAttribute("aria-selected", "false");
  });

  it("counts only live items on each tab and flags the ones waiting on the donor", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE"), listing(2, "NEEDS_INFORMATION")]);
    mocks.offers.mockResolvedValue([offer(11, "DONOR_RECONFIRMATION_REQUIRED"), offer(12, "WITHDRAWN")]);
    mocks.matches.mockResolvedValue([match(21, "DONOR_REVIEW"), match(22, "COMPLETED")]);
    render(<DashboardPage />);

    // The match waiting on the donor is answered in Inventory, so that is where it opens.
    const itemsTab = await openTab(/Your Inventory/);
    expect(within(itemsTab).getByText("2")).toBeInTheDocument();
    expect(itemsTab).toHaveTextContent(/needs your attention/);

    const matchesTab = await tab(/Matches/);
    expect(within(matchesTab).getByText("1")).toBeInTheDocument(); // the live offer
    expect(matchesTab).toHaveTextContent(/needs your attention/);

    const historyTab = await tab(/History/);
    expect(within(historyTab).getByText("2")).toBeInTheDocument(); // withdrawn offer + completed match
    expect(historyTab).not.toHaveTextContent(/needs your attention/);
  });

  it("does not flag a tab when nothing on it is waiting", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([match(21, "PICKUP_SCHEDULED")]);
    render(<DashboardPage />);

    expect(await openTab(/Your Inventory/)).not.toHaveTextContent(/needs your attention/);
    expect(await tab(/Matches/)).not.toHaveTextContent(/needs your attention/);
  });

  it("keeps the History tab usable when there is no history yet", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);
    await userEvent.click(await tab(/History/));

    await openTab(/History/);
    expect(screen.getByText("Donation history")).toBeInTheDocument();
    expect(screen.getByText("Nothing here yet.")).toBeInTheDocument();
  });
});

describe("inventory filters", () => {
  it("filters the inventory by state without reloading, with a count on each chip", async () => {
    mocks.listings.mockResolvedValue([
      listing(1, "DRAFT", { title: "Draft chair" }),
      listing(2, "AVAILABLE", { title: "Live table" }),
      listing(3, "AVAILABLE", { title: "Matched laptop" }),
      listing(4, "FULFILLED", { title: "Done earbuds" }),
    ]);
    // In progress but not waiting on the donor, so the dashboard opens on Inventory.
    mocks.matches.mockResolvedValue([match(21, "PICKUP_SCHEDULED", { listingId: 3 })]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);

    const chips = screen.getByRole("group", { name: "Filter your inventory" });
    expect(within(chips).getByRole("button", { name: "All (3)" })).toHaveAttribute("aria-pressed", "true");
    expect(within(chips).getByRole("button", { name: "Drafts (1)" })).toBeInTheDocument();

    await userEvent.click(within(chips).getByRole("button", { name: "Drafts (1)" }));
    expect(screen.getByText("Draft chair")).toBeInTheDocument();
    expect(screen.queryByText("Live table")).toBeNull();

    // A live listing with a matched need sits under Matched, not Listed.
    await userEvent.click(within(chips).getByRole("button", { name: "Matched (1)" }));
    expect(screen.getByText("Matched laptop")).toBeInTheDocument();
    expect(screen.queryByText("Live table")).toBeNull();

    await userEvent.click(within(chips).getByRole("button", { name: "Listed (1)" }));
    expect(screen.getByText("Live table")).toBeInTheDocument();

    // Finished items are reachable from here, though All leaves them out.
    await userEvent.click(within(chips).getByRole("button", { name: "Completed (1)" }));
    expect(screen.getByText("Done earbuds")).toBeInTheDocument();
  });
});

describe("which matches are this donor's", () => {
  it("keeps a namesake's match off the donor's tab", async () => {
    // getMyMatches returns both sides' matches and the dashboard splits them by id.
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([
      match(21, "DONOR_REVIEW", { donorId: 404, donorName: DONOR, doneeId: DONOR_ID, doneeName: DONOR }),
    ]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);
    // Not this donor's to answer.
    expect(screen.queryByRole("button", { name: /I still have it/i })).toBeNull();

    const matchesTab = await tab(/Matches/);
    expect(within(matchesTab).getByText("0")).toBeInTheDocument();
    expect(matchesTab).not.toHaveTextContent(/needs your attention/);
  });

  it("does not claim a match whose names are all missing", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.profile.mockResolvedValue({ id: DONOR_ID, fullName: null, role: "DONOR", city: "Virar" });
    mocks.matches.mockResolvedValue([
      match(21, "DONOR_REVIEW", { donorId: 404, donorName: null, doneeId: 405, doneeName: null }),
    ]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);

    expect(within(await tab(/Matches/)).getByText("0")).toBeInTheDocument();
  });

  it("names the item on a direct donation, which has no listing to name", async () => {
    // DONATE_TO_REQUEST matches carry no listing, so listingTitle is null; the
    // card waiting on the donor names the item from its description instead.
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([
      match(21, "DONOR_REVIEW", {
        listingTitle: null,
        donorItemDescription: "Two Dell laptops, 8GB RAM, charger included",
      }),
    ]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);

    expect(screen.getAllByText(/Two Dell laptops, 8GB RAM, charger included/).length).toBeGreaterThan(0);
  });

  it("still shows the donor their own accepted match", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([match(21, "PICKUP_SCHEDULED")]);
    render(<DashboardPage />);

    const matchesTab = await tab(/Matches/);
    expect(within(matchesTab).getByText("1")).toBeInTheDocument();
  });
});

describe("donor match history", () => {
  it("keeps live matches in Matches and finished ones in History", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([
      match(21, "PICKUP_SCHEDULED"),
      match(22, "COMPLETED", { doneeConfirmedQty: 4, doneeConfirmedAt: iso(2 * DAY) }),
      match(23, "DONOR_REJECTED"),
    ]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);
    await userEvent.click(await tab(/Matches/));
    await openTab(/Matches/);

    expect(screen.getByText(/Listed laptop 21/)).toBeInTheDocument();
    expect(screen.queryByText("Listed laptop 22")).toBeNull();

    await userEvent.click(await tab(/History/));
    await openTab(/History/);
    expect(screen.getByText("Listed laptop 22")).toBeInTheDocument();
    // Donor-side wording: they delivered it, and the counterpart is the donee.
    expect(screen.getByText("Delivered")).toBeInTheDocument();
    expect(screen.getByText(/4 delivered/)).toHaveTextContent("Asha Devi");
    expect(screen.getByText("You declined")).toBeInTheDocument();
  });

  it("shows the honest empty state in Matches when nothing is live", async () => {
    mocks.listings.mockResolvedValue([listing(1, "AVAILABLE")]);
    mocks.matches.mockResolvedValue([match(22, "COMPLETED", { allocatedQuantity: 4 })]);
    render(<DashboardPage />);
    await openTab(/Your Inventory/);
    await userEvent.click(await tab(/Matches/));
    await openTab(/Matches/);

    // A live listing is being checked, so the scanning state is true here.
    expect(screen.getByText(/Scanning incoming needs/)).toBeInTheDocument();
    expect(screen.queryByText("Listed laptop 22")).toBeNull();
  });
});

describe("donation history & fulfilled inventory", () => {
  it("excludes fulfilled listings from inventory and lists them in Donation history", async () => {
    mocks.listings.mockResolvedValue([
      listing(1, "AVAILABLE"),
      listing(2, "FULFILLED", { title: "Fulfilled Study Earbuds" }),
    ]);
    mocks.matches.mockResolvedValue([
      match(50, "COMPLETED", { listingId: 2, listingTitle: "Fulfilled Study Earbuds" }),
    ]);
    render(<DashboardPage />);

    const itemsTab = await openTab(/Your Inventory/);
    expect(within(itemsTab).getByText("1")).toBeInTheDocument();
    expect(screen.getByText("Listed laptop 1")).toBeInTheDocument();
    expect(screen.queryByText("Fulfilled Study Earbuds")).toBeNull();

    await userEvent.click(await tab(/History/));
    await openTab(/History/);

    expect(screen.getByText("Donation history")).toBeInTheDocument();
    expect(screen.getAllByText("Fulfilled Study Earbuds").length).toBeGreaterThan(0);
    expect(screen.getByText("Donated · matched")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Certificate/i })).toHaveAttribute("href", "/certificate?matchId=50");
  });

  it("lists every finished donation, newest first", async () => {
    mocks.listings.mockResolvedValue([
      listing(1, "FULFILLED", { title: "Older Earbuds", createdAt: iso(10 * DAY) }),
      listing(2, "FULFILLED", { title: "Newer Earbuds", createdAt: iso(1 * DAY) }),
    ]);
    mocks.matches.mockResolvedValue([
      match(101, "COMPLETED", { listingId: 1, doneeConfirmedAt: iso(10 * DAY) }),
      match(102, "COMPLETED", { listingId: 2, doneeConfirmedAt: iso(1 * DAY) }),
    ]);
    render(<DashboardPage />);

    await userEvent.click(await tab(/History/));
    await openTab(/History/);

    const newer = screen.getAllByText("Newer Earbuds")[0];
    const older = screen.getAllByText("Older Earbuds")[0];
    expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sorts newest first by default, and filters by method, date and open issues", async () => {
    mocks.offers.mockResolvedValue([
      offer(201, "COMPLETED", { requestTitle: "Old notebooks", flowType: "WILL_PURCHASE", closedAt: iso(200 * DAY),
        purchaseCommitment: { fulfilmentMethod: "DIRECT_DELIVERY" } }),
      offer(202, "COMPLETED", { requestTitle: "Recent laptops", flowType: "WILL_PURCHASE", closedAt: iso(2 * DAY),
        purchaseCommitment: { fulfilmentMethod: "BUY_AND_HAND_OVER" },
        deliverySummary: { pledged: 5, received: 3, shortfall: 2, redelivered: null, issueStatus: "OPEN", outcome: "PARTIAL" } }),
      offer(203, "COMPLETED", { requestTitle: "Middle chairs", closedAt: iso(20 * DAY) }),
    ]);
    render(<DashboardPage />);
    await userEvent.click(await tab(/History/));
    await openTab(/History/);
    const titles = () => ["Recent laptops", "Middle chairs", "Old notebooks"]
      .filter(t => screen.queryAllByText(t).length > 0)
      .sort((a, b) => (screen.getAllByText(a)[0].compareDocumentPosition(screen.getAllByText(b)[0]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    expect(titles()).toEqual(["Recent laptops", "Middle chairs", "Old notebooks"]);

    await userEvent.selectOptions(screen.getByLabelText("Sort donation history"), "oldest");
    expect(titles()).toEqual(["Old notebooks", "Middle chairs", "Recent laptops"]);

    await userEvent.selectOptions(screen.getByLabelText("Filter by delivery method"), "direct");
    expect(titles()).toEqual(["Old notebooks"]);
    await userEvent.selectOptions(screen.getByLabelText("Filter by delivery method"), "all");

    await userEvent.selectOptions(screen.getByLabelText("Filter by date"), "30d");
    expect(titles()).toEqual(["Middle chairs", "Recent laptops"]);

    await userEvent.click(screen.getByLabelText(/Has an open issue/));
    expect(titles()).toEqual(["Recent laptops"]);

    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(titles()).toEqual(["Recent laptops", "Middle chairs", "Old notebooks"]);
  });

  it("does NOT match by title if listingId is different or missing", async () => {
    mocks.listings.mockResolvedValue([listing(99, "FULFILLED", { title: "earbuds" })]);
    mocks.matches.mockResolvedValue([match(200, "COMPLETED", { listingId: 88, listingTitle: "earbuds" })]);
    render(<DashboardPage />);

    await userEvent.click(await tab(/History/));
    await openTab(/History/);

    expect(screen.getAllByText("earbuds").length).toBeGreaterThan(0);
    // No certificate for the listing: listingId 99 is not the match's 88.
    expect(screen.queryByRole("link", { name: /Certificate/i })).toBeNull();
  });
});

describe("Matches: Donee | NGO segments count and show each item once", () => {
  const driveOffer = (id: number, status: string, over: Record<string, unknown> = {}) => ({
    id, status, driveId: 5, driveTitle: "Winter jackets drive", ngoName: "Hope Trust", quantity: 10,
    driveItemName: "Jackets", driveUnit: "PIECES", submittedAt: iso(2 * DAY), media: [], ...over,
  });

  it("one donee match + one drive offer: Donee 1, NGO 1, Matches 2, and each segment shows only its own", async () => {
    mocks.matches.mockResolvedValue([match(1, "BOTH_PARTIES_ACCEPTED")]);
    mocks.driveOffers.mockResolvedValue([driveOffer(3, "NGO_ACCEPTED")]);
    window.history.replaceState(null, "", "/dashboard#matches");
    render(<DashboardPage />);
    await openTab(/Matches/);
    const seg = await screen.findByTestId("match-segment");
    expect(within(seg).getByRole("radio", { name: /Donee/ })).toHaveTextContent(/Donee\s*1/);
    expect(within(seg).getByRole("radio", { name: /NGO/ })).toHaveTextContent(/NGO\s*1/);
    expect(await tab(/Matches/)).toHaveTextContent(/2/);
    // Donee segment: the match only, never the drive offer.
    expect(screen.queryByText("Winter jackets drive")).toBeNull();
    within(seg).getByRole("radio", { name: /NGO/ }).click();
    expect(await screen.findByText("Winter jackets drive")).toBeInTheDocument();
    expect(screen.queryByText("Listed laptop 1")).toBeNull();
  });

  it("completed and declined drive offers go to History once, never to Matches", async () => {
    mocks.driveOffers.mockResolvedValue([
      driveOffer(3, "COMPLETED", { driveStatus: "FULFILLED", driveBeneficiariesReached: 50, driveBeneficiaryGroup: "Children" }),
      driveOffer(4, "NGO_DECLINED", { driveTitle: "School bags drive" }),
    ]);
    window.history.replaceState(null, "", "/dashboard#offers");
    render(<DashboardPage />);
    await openTab(/History/);
    expect(await tab(/History/)).toHaveTextContent(/2/);
    expect(await screen.findByText("The NGO has distributed your 10 jackets. This drive reached 50 people (children).")).toBeInTheDocument();
    expect(screen.getByText(/School bags drive/)).toBeInTheDocument();
    expect(await tab(/Matches/)).toHaveTextContent(/0/);
  });
});

describe("History: an NGO drive offer from handover to proof", () => {
  const driveOffer = (id: number, status: string, over: Record<string, unknown> = {}) => ({
    id, status, driveId: 5, driveTitle: "Winter jackets drive", ngoName: "Hope Trust", quantity: 10,
    driveItemName: "Jackets", driveUnit: "PIECES", submittedAt: iso(2 * DAY), media: [], ...over,
  });
  const openHistory = async () => {
    window.history.replaceState(null, "", "/dashboard#offers");
    render(<DashboardPage />);
    await openTab(/History/);
  };

  it("handover completed (ISSUE_WINDOW_OPEN): Donated · certificate issued, Certificate link, proof pending", async () => {
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "ISSUE_WINDOW_OPEN")]);
    await openHistory();
    const entry = await screen.findByTestId("history-drive-offer-7");
    expect(entry).toHaveTextContent("Donated · certificate issued");
    expect(within(entry).getByRole("link", { name: /Certificate/ })).toHaveAttribute("href", "/certificate?offerId=7&type=ngo_drive");
    expect(within(entry).getByTestId("history-proof-pending")).toBeInTheDocument();
  });

  it("NGO drive entry fields, and All / Donee / NGO drives chips with counts", async () => {
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "ISSUE_WINDOW_OPEN", { requestTitle: "Winter jackets drive", receivedAt: iso(DAY) })]);
    await openHistory();
    const entry = await screen.findByTestId("history-drive-offer-7");
    expect(within(entry).getByTestId("history-ngo-drive-tag")).toHaveTextContent("NGO drive");
    expect(entry).toHaveTextContent("Hope Trust");
    expect(within(entry).getByTestId("history-ngo-verified")).toBeInTheDocument();
    expect(within(entry).getByTestId("history-drive-title")).toHaveTextContent("Winter jackets drive");
    expect(within(entry).getByTestId("history-drive-qty")).toHaveTextContent("10 given");
    expect(within(entry).getByTestId("history-drive-date")).toHaveTextContent(/Handed over/);
    expect(within(entry).getByRole("link", { name: /Certificate/ })).toHaveAttribute("href", "/certificate?offerId=7&type=ngo_drive");
    expect(within(entry).getByTestId("history-proof-pending")).toHaveTextContent("Proof pending: the NGO will share photos after distribution.");

    // One chip row only: All · Donee · NGO drives · Completed · Closed / Cancelled.
    expect(screen.queryByRole("group", { name: "Show donee or NGO drive donations" })).toBeNull();
    const chips = screen.getByRole("group", { name: "Filter donation history" });
    expect(within(chips).getAllByRole("button").map((b) => b.textContent?.replace(/\d+$/, "").trim()))
      .toEqual(["All", "Donee", "NGO drives", "Completed", "Closed / Cancelled"]);
    expect(within(chips).getByRole("button", { name: /NGO drives/ })).toHaveTextContent("1");
    expect(within(chips).getByRole("button", { name: /Donee/ })).toHaveTextContent("0");
    fireEvent.click(within(chips).getByRole("button", { name: /Donee/ }));
    expect(screen.queryByTestId("history-drive-offer-7")).toBeNull();
    fireEvent.click(within(chips).getByRole("button", { name: /NGO drives/ }));
    expect(await screen.findByTestId("history-drive-offer-7")).toBeInTheDocument();
    fireEvent.click(within(chips).getByRole("button", { name: /Closed \/ Cancelled/ }));
    expect(screen.queryByTestId("history-drive-offer-7")).toBeNull();
    fireEvent.click(within(chips).getByRole("button", { name: /Completed/ }));
    expect(await screen.findByTestId("history-drive-offer-7")).toBeInTheDocument();
    fireEvent.click(within(chips).getByRole("button", { name: /^All/ }));
    expect(await screen.findByTestId("history-drive-offer-7")).toBeInTheDocument();
  });

  it("proof published: the same single entry shows the distribution line, no duplicate", async () => {
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "COMPLETED", { driveStatus: "FULFILLED", driveBeneficiariesReached: 50, driveBeneficiaryGroup: "Elderly" })]);
    await openHistory();
    expect(await screen.findAllByTestId("history-drive-offer-7")).toHaveLength(1);
    expect(screen.getByText("The NGO has distributed your 10 jackets. This drive reached 50 people (elderly).")).toBeInTheDocument();
    expect(screen.queryByTestId("history-proof-pending")).toBeNull();
  });

  describe("proof published in History", () => {
  const proof = { driveStatus: "FULFILLED", proofPublished: true, driveBeneficiariesReached: 50, proofQuantityDistributed: 10, proofDistributedOn: "2026-10-20",
    proofLocation: "Pune", proofNote: "Handed out at the shelter", proofPhotoUrls: ["https://s.test/p1.jpg"] };

  it("shows the proof block on the one entry, tagged proof published", async () => {
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "COMPLETED", proof)]);
    await openHistory();
    const entry = await screen.findByTestId("history-drive-offer-7");
    expect(screen.getAllByTestId("history-drive-offer-7")).toHaveLength(1);
    expect(entry).toHaveTextContent("Donated · proof published");
    expect(entry).toHaveTextContent("Pune");
    expect(entry).toHaveTextContent("Handed out at the shelter");
    expect(within(entry).getAllByRole("button", { name: /photo/i }).length).toBeGreaterThan(0);
  });

  it("deep link opens History, scrolls to the entry and highlights it", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    nav.search = "tab=history&offer=7";
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "COMPLETED", proof)]);
    try {
      render(<DashboardPage />);
      await screen.findByTestId("history-drive-offer-7");
      await waitFor(() => expect(document.getElementById("history-entry-d7")).toHaveAttribute("data-highlighted", "true"));
      await waitFor(() => expect(scroll).toHaveBeenCalled());
    } finally {
      nav.search = "";
    }
  });

  it("the deep link wins over a section hash in the URL (#items): History opens", async () => {
    nav.search = "tab=history&offer=7";
    window.history.replaceState(null, "", "/dashboard?tab=history&offer=7#items");
    mocks.driveOffers.mockResolvedValue([driveOffer(7, "COMPLETED", proof)]);
    try {
      render(<DashboardPage />);
      expect(await screen.findByTestId("history-drive-offer-7")).toBeInTheDocument();
    } finally {
      nav.search = "";
      window.history.replaceState(null, "", "/dashboard");
    }
  });
  });
});

describe("live update: the donor dashboard follows a drive handover", () => {
  it("NGO_DRIVE_OFFER refetches: Matches > NGO moves to 'Received by NGO'", async () => {
    const d = { id: 3, driveId: 5, driveTitle: "Winter jackets drive", ngoName: "Hope Trust", quantity: 5, driveItemName: "Jackets", submittedAt: iso(DAY), media: [] };
    mocks.driveOffers.mockResolvedValue([{ ...d, status: "HANDOVER_IN_PROGRESS" }]);
    window.history.replaceState(null, "", "/dashboard?segment=ngo#matches");
    render(<DashboardPage />);
    const stage = async () => (await screen.findByTestId("drive-offer-stages")).querySelector('[aria-current="step"]')?.textContent;
    await waitFor(async () => expect(await stage()).toBe("Handover scheduled"));
    mocks.driveOffers.mockResolvedValue([{ ...d, status: "ISSUE_WINDOW_OPEN" }]);
    const listener = [...live.listeners].reverse().find((l) => l.types.includes("NGO_DRIVE_OFFER"));
    expect(listener).toBeDefined();
    listener!.cb();
    await waitFor(async () => expect(await stage()).toBe("Received by NGO"));
  });
});
