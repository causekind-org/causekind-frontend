import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** The console's menu and address: which page opens, and that a refresh, Back or a link lands on it. */
const h = vi.hoisted(() => ({ perms: {} as Record<string, boolean>, push: vi.fn(), links: new Set<() => void>() }));

vi.mock("@/lib/api", async (original) => {
  const real = await original<Record<string, unknown>>();
  const isClass = (v: unknown) => typeof v === "function" && /^class\b/.test(Function.prototype.toString.call(v));
  return {
    ...Object.fromEntries(Object.entries(real).map(([k, v]) => [k, typeof v === "function" && !isClass(v) ? vi.fn(() => Promise.resolve([])) : v])),
    adminGetMyPermissions: vi.fn(() => Promise.resolve(h.perms)),
    adminGetMyLevels: vi.fn(() => Promise.resolve({})),
    adminGetItemListings: vi.fn((status?: string) => Promise.resolve([
      { id: 1, title: "Paused lamp", status: "PAUSED", donorName: "Asha", quantity: 1 },
      { id: 2, title: "Rejected kit", status: "REJECTED", donorName: "Ravi", quantity: 1, category: "BOOKS", rejectedByAi: true, rejectionReason: "Blurry" },
    ].filter((l) => !status || l.status === status))),
    adminGetMatches: vi.fn((status?: string) => Promise.resolve([
      { id: 9, status: "DONOR_REVIEW", requestTitle: "School bag", donorName: "Asha", doneeName: "Meera" },
    ].filter((m) => !status || m.status === status))),
    superAdminOverview: vi.fn(() => new Promise(() => {})),
    adminGetAllOffers: vi.fn(() => Promise.resolve([{ id: 1, status: "ISSUE_RAISED" }, { id: 2, status: "HANDOVER_AT_RISK" }, { id: 3, status: "COMPLETED" }])),
  };
});
vi.mock("@/components/super-admin/OverviewInsights", () => ({ OverviewInsights: () => null }));
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const router = { push: h.push, replace: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/admin/dashboard",
    // Like Next: a link clicked on this page changes the search params without a remount.
    useSearchParams: () => new URLSearchParams(useSyncExternalStore((cb) => { h.links.add(cb); return () => h.links.delete(cb); }, () => window.location.search, () => "")),
  };
});
const user = { id: 1, role: "ADMIN", email: "staff@example.test" };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user, isLoading: false, logout: vi.fn() }) }));
vi.mock("@/hooks/useEntityUpdates", () => ({ useEntityUpdates: () => {} }));
vi.mock("@/lib/categoryLabel", () => ({ useCategoryLabel: () => (c: string) => c }));
const stub = vi.hoisted(() => (name: string) => () => name);
vi.mock("@/components/NotificationBell", () => ({ NotificationBell: stub("bell") }));
vi.mock("@/components/super-admin/TopbarSearch", () => ({ TopbarSearch: stub("search") }));
vi.mock("../verifications/VerificationQueuePanel", () => ({ VerificationQueuePanel: stub("REQUESTS PANEL") }));
vi.mock("../offers/OffersQueuePanel", () => ({ OffersQueuePanel: stub("OFFERS PANEL") }));
vi.mock("../ngo-drives/NgoDriveAdminPanels", () => ({ NgoDriveReviewPanel: stub("DRIVES PANEL"), NgoDriveOffersPanel: stub("x"), NgoDriveProofsPanel: stub("PROOFS PANEL") }));
vi.mock("@/components/ngo/NgoDirectoryPanel", () => ({ NgoDirectoryPanel: ({ scope }: { scope: string }) => `NGO LIST ${scope}` }));
vi.mock("@/components/super-admin/UserDirectoryPanel", () => ({ UserDirectoryPanel: stub("USER DIRECTORY") }));
vi.mock("@/components/admin/UserJourneyPanel", () => ({ UserJourneyPanel: ({ initialUserId }: { initialUserId: number | null }) => `JOURNEY OF ${initialUserId ?? "nobody"}` }));
vi.mock("@/features/fundraising/AdminFundraisingNav", () => ({
  AdminFundraisingNav: ({ onSelect }: { onSelect: (p: string) => void }) => <button onClick={() => onSelect("/admin/fundraising/reports")}>Fundraiser reports</button>,
}));
vi.mock("@/features/fundraising/AdminFundraisingPanel", () => ({ AdminFundraisingPanel: ({ path }: { path: string }) => `FUNDRAISING ${path}` }));

vi.mock("@/features/whatsapp-admin/WhatsAppConsole", () => ({ WhatsAppConsoleSection: stub("WHATSAPP CONSOLE") }));
vi.mock("@/features/crm/CrmConsole", () => ({ CrmConsoleSection: stub("CRM CONSOLE") }));

import AdminDashboardPage from "./page";

const QUEUES = { CAMPAIGNS: true, REQUEST_REVIEW: true, LISTING_REVIEW: true, MATCH_INTERVENE: true, OFFER_REVIEW: true };
const NONE = Object.fromEntries(["CAMPAIGNS", "REQUEST_REVIEW", "LISTING_REVIEW", "MATCH_INTERVENE", "OFFER_REVIEW", "SUPPORT_CASE_MANAGE", "PAYMENT_REVIEW", "FUNDRAISER_ADMIN", "WEBSITE_ASSESSMENT", "WHATSAPP", "USER_READ"].map((k) => [k, false]));
async function open(search: string, perms: Record<string, boolean>) {
  h.perms = { ...NONE, ...perms };
  window.history.replaceState(null, "", `/admin/dashboard${search}`);
  render(<AdminDashboardPage />);
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
}
/** The menu is drawn twice (sidebar and phone drawer); either one will do. */
const menu = (name: RegExp) => screen.queryAllByRole("button", { name })[0];
const go = async (name: RegExp) => { fireEvent.click(menu(name)); await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); };
const query = () => window.location.search;

beforeEach(() => { vi.clearAllMocks(); window.scrollTo = vi.fn() as never; Element.prototype.scrollIntoView = vi.fn(); });

describe("admin console", { timeout: 30000 }, () => {
  it("opens WhatsApp and CRM in the right panel instead of leaving the console", async () => {
    await open("?tab=requests", { ...QUEUES, WHATSAPP: true, CRM_ACCESS: true });
    await go(/^WhatsApp$/);
    expect(await screen.findByText("WHATSAPP CONSOLE")).toBeInTheDocument();
    expect(new URLSearchParams(query()).get("section")).toBe("whatsapp");
    await go(/^CRM$/);
    expect(await screen.findByText("CRM CONSOLE")).toBeInTheDocument();
    expect(new URLSearchParams(query()).get("section")).toBe("crm");
    expect(h.push).not.toHaveBeenCalledWith("/whatsapp-admin");
    expect(h.push).not.toHaveBeenCalledWith("/crm");
  });

  it("keeps WhatsApp and CRM hidden and closed without their permissions", async () => {
    await open("?section=crm", { ...QUEUES, WHATSAPP: false, CRM_ACCESS: false });
    expect(menu(/^WhatsApp$/)).toBeUndefined();
    expect(menu(/^CRM$/)).toBeUndefined();
    expect(screen.queryByText("CRM CONSOLE")).toBeNull();
    expect(screen.getByText(/don't have access to this page/)).toBeInTheDocument();
  });

  it("shows a spinner, not a false denial, while permissions load on a reload", async () => {
    let finish: (p: Record<string, boolean>) => void = () => {};
    const api = await import("@/lib/api");
    vi.mocked(api.adminGetMyPermissions).mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    window.history.replaceState(null, "", "/admin/dashboard?section=crm&crm=followups");
    render(<AdminDashboardPage />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(screen.queryByText(/don't have access to this page/)).toBeNull();
    expect(screen.queryByText("CRM CONSOLE")).toBeNull();
    await act(async () => { finish({ ...NONE, ...QUEUES, CRM_ACCESS: true }); await new Promise((r) => setTimeout(r, 30)); });
    expect(await screen.findByText("CRM CONSOLE")).toBeInTheDocument();
    expect(screen.queryByText(/don't have access to this page/)).toBeNull();
  });

  it("opens the tab in the address, which is what a refresh does", async () => {
    await open("?tab=requests", QUEUES);
    expect(screen.getByText("REQUESTS PANEL")).toBeInTheDocument();
    expect(query()).toBe("?tab=requests");
  });

  it("writes the tab on a click, and Back returns to the one before", async () => {
    await open("?tab=requests&status=x", QUEUES);
    await go(/^Offers/);
    expect(query()).toBe("?tab=offers");
    expect(screen.getByText("OFFERS PANEL")).toBeInTheDocument();
    act(() => window.history.back());
    expect(await screen.findByText("REQUESTS PANEL")).toBeInTheDocument();
  });

  it("follows a bell link clicked while the page is open", async () => {
    await open("?tab=requests", QUEUES);
    window.history.pushState(null, "", "/admin/dashboard?tab=drive-proofs");
    act(() => h.links.forEach((cb) => cb()));
    expect(await screen.findByText("PROOFS PANEL")).toBeInTheDocument();
  });

  it("keeps the open fundraising page in the address", async () => {
    await open("?tab=fundraising&fr=/admin/fundraising/12", { FUNDRAISER_ADMIN: true });
    expect(screen.getByText("FUNDRAISING /admin/fundraising/12")).toBeInTheDocument();
    await go(/^Fundraiser reports/);
    expect(new URLSearchParams(query()).get("fr")).toBe("/admin/fundraising/reports");
  });

  it("opens the first page this person may see when the address asks for another", async () => {
    await open("?tab=requests", { MATCH_INTERVENE: true });
    expect(await screen.findByRole("tablist", { name: "Matches" })).toBeInTheDocument();
    expect(screen.queryByText("REQUESTS PANEL")).toBeNull();
    expect(query()).toBe("?tab=matches");
  });

  it("counts at-risk and problem offers in the Offers badge", async () => {
    await open("?tab=offers", QUEUES);
    expect(menu(/^Offers/)).toHaveTextContent("2");
  });

  it("shows Matches as Review and History, with a view for matches waiting on the donor", async () => {
    await open("?tab=matches", QUEUES);
    expect(menu(/^Match History/)).toBeUndefined();
    fireEvent.click(await screen.findByRole("tab", { name: "Waiting for donor" }));
    expect(await screen.findByText("School bag")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("tablist", { name: "Matches" })).getByRole("tab", { name: "History" }));
    await waitFor(() => expect(query()).toBe("?tab=match-history"));
    expect(await screen.findByRole("button", { name: "Donor review" })).toBeInTheDocument();
  });

  it("shows paused listings, and rejected ones in their own view", async () => {
    await open("?tab=listings", QUEUES);
    expect(screen.queryByText("Rejected kit")).toBeNull();
    fireEvent.click(await screen.findByRole("tab", { name: "Paused" }));
    expect(await screen.findByText("Paused lamp")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Rejected (1)" }));
    expect(await screen.findByText("Rejected kit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Make live again" })).toBeInTheDocument();
  });

  it("opens an old journey link in Users, for that person", async () => {
    await open("?journeyUser=7", { ...QUEUES, USERS_VIEW: true, USER_READ: true });
    expect(screen.getByText("JOURNEY OF 7")).toBeInTheDocument();
    const tabs = within(screen.getByRole("tablist", { name: "Users" })).getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Find a user", "User journey", "Edit table"]);
    expect(query()).not.toContain("tab=");
  });

  it("gives someone with only the journey permission a Users item that opens it", async () => {
    await open("?tab=requests", { ...QUEUES, USER_READ: true });
    await go(/^Users$/);
    expect(screen.getByText("JOURNEY OF nobody")).toBeInTheDocument();
    expect(screen.queryByRole("tablist", { name: "Users" })).toBeNull();
  });

  it("has one NGOs item: the full list when granted, the review one otherwise", async () => {
    await open("?tab=requests", { ...QUEUES, NGO_DIRECTORY: true });
    expect(menu(/^Registrations/)).toBeUndefined();
    await go(/^NGOs/);
    expect(screen.getByText("NGO LIST super-admin")).toBeInTheDocument();
    expect(query()).toBe("?section=ngos");
  });
  it("opens the review NGO list for an admin without the directory permission", async () => {
    await open("?tab=requests", QUEUES);
    await go(/^NGOs/);
    expect(screen.getByText("NGO LIST admin")).toBeInTheDocument();
  });

  it("opens Donation documents as a console tab for people who may review payments", async () => {
    await open("?tab=requests", { ...QUEUES, PAYMENT_REVIEW: true });
    await go(/^Donation documents/);
    expect(h.push).not.toHaveBeenCalledWith("/admin/donations/documents");
    expect(await screen.findByText(/certificate or receipt needs a person/)).toBeInTheDocument();
  });
  it("hides Donation documents from everyone else", async () => {
    await open("?tab=requests", QUEUES);
    expect(menu(/^Donation documents/)).toBeUndefined();
  });

  it("starts on Overview when granted and nothing else was asked for", async () => {
    await open("", { ...QUEUES, OVERVIEW: true });
    expect(query()).toBe("?section=overview");
  });
});
