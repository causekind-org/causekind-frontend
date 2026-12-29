import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PledgeTrail } from "./PledgeTrail";

const api = vi.hoisted(() => ({ view: vi.fn(), mine: vi.fn(), act: vi.fn(), payments: vi.fn() }));
vi.mock("@/lib/api", async (real) => ({ ...(await real<typeof import("@/lib/api")>()), monthlyGifts: api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null, isLoading: false }) }));
vi.mock("./useMonthlyMissions", () => ({ useMonthlyMissions: () => ({ status: "ready", missions: [] }) }));
vi.mock("./useMonthlyCampaigns", () => ({ useMonthlyCampaigns: () => [] }));
vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/AppLink", () => ({ default: (props: React.ComponentProps<"a">) => <a {...props} /> }));

const gift = { id: 13, campaignId: 1, campaignTitle: "Homelessness", amount: 10, status: "ACTIVE", chargesCount: 1, totalGiven: 10,
  nextChargeAt: "2027-01-28T00:00:00", createdAt: "2026-12-29T10:00:00", endedAt: null, endReason: null };
const pay = { donationId: 5, paidAt: "2026-12-29T06:00:00Z", amount: 10, support: 1, receiptOwed: true, certificateLinkToken: "cert", receiptLinkToken: null };

beforeEach(() => {
  vi.clearAllMocks();
  api.view.mockResolvedValue(gift);
  api.payments.mockResolvedValue([pay]);
});

describe("the donor's pledge page", () => {
  it("opens managing on the same page, and closes it again", async () => {
    render(<PledgeTrail id={13} token="t" />);
    const button = await screen.findByRole("button", { name: "Manage pledge" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: /^Pause/ })).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: /^Pause/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Homelessness" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("button", { name: /^Pause/ })).toBeNull();
    expect(button).toHaveFocus();
  });

  it("pauses only after a yes, and the whole page shows it", async () => {
    api.act.mockResolvedValue({ ...gift, status: "PAUSED" });
    render(<PledgeTrail id={13} token="t" manage />); // an older /manage link: already open
    fireEvent.click(await screen.findByRole("button", { name: /^Pause/ }));
    expect(api.act).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, pause" }));
    await waitFor(() => expect(screen.getAllByText("Paused")).toHaveLength(2)); // the header and the panel
    expect(api.act).toHaveBeenCalledWith(13, "pause", "t");
    expect(screen.getByRole("button", { name: /^Start again/ })).toBeInTheDocument();
  });

  it("keeps saying what happened after the pledge is stopped", async () => {
    api.act.mockResolvedValue({ ...gift, status: "CANCELLED" });
    render(<PledgeTrail id={13} token="t" manage />);
    fireEvent.click(await screen.findByRole("button", { name: /^Stop/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, stop it" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Stopped. Nothing more will be charged.");
  });

  it("lists each payment with the documents that are ready", async () => {
    render(<PledgeTrail id={13} token="t" />);
    const box = within(await screen.findByRole("region", { name: "Receipts" }));
    const link = await box.findByRole("link", { name: "Download Certificate, 29 Dec 2026" });
    expect(link.getAttribute("href")).toMatch(/\/donations\/5\/file\/certificate\?t=cert$/);
    expect(box.getByText("80G receipt is being prepared")).toBeInTheDocument();
    expect(api.payments).toHaveBeenCalledWith(13, "t");
  });

  it("says so when there is no payment yet, and lets a failed load be tried again", async () => {
    api.payments.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
    render(<PledgeTrail id={13} token="t" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No payments yet")).toBeInTheDocument();
  });
});
