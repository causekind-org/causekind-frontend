import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

const row = (id: string, status: string, donorMode: string, adSource: string | null) => ({
  id, at: "2026-11-05T10:00:00", kind: "SAHAS", campaignId: 1, towards: "Blankets", donorName: `Donor ${id}`,
  donorEmail: `${id}@x.in`, donorPhone: "9876543210", anonymous: false, cause: 95, platformFee: 5, platformSupport: 0,
  paid: 100, paymentId: null, adSource, adCampaign: null, adContent: null, status, donorMode, hasPan: false, wants80g: false,
});

vi.mock("@/lib/api", () => ({
  superAdminMoney: { transactions: () => Promise.resolve([
    row("D1", "COMPLETED", "LOGGED_IN", "meta"),
    row("D2", "FAILED", "GUEST", null),
    row("D3", "INITIATED", "GUEST", "instagram"),
    { ...row("D4", "COMPLETED", "LOGGED_IN", null), kind: "MONTHLY_PLEDGE", towards: "Child Education" },
  ]) },
}));

import { pickOption } from "@/components/ui/glide-select.test-utils";
import { DonationsPanel } from "./DonationsPanel";

describe("DonationsPanel", () => {
  it("lists paid, failed and unfinished payments, and filters by status and ad platform", async () => {
    render(<DonationsPanel isDark={false} />);
    await screen.findByText("Donor D1");
    expect(screen.getByText("The payment failed")).toBeInTheDocument();
    expect(screen.getByText("Started, did not pay")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getAllByText("Guest")).toHaveLength(2);

    await pickOption(screen.getByRole("combobox", { name: "Status" }), "FAILED");
    expect(screen.getByText("Donor D2")).toBeInTheDocument();
    expect(screen.queryByText("Donor D1")).not.toBeInTheDocument();

    await pickOption(screen.getByRole("combobox", { name: "Status" }), "");
    await pickOption(screen.getByRole("combobox", { name: "Ad platform" }), "Instagram");
    expect(screen.getByText("Donor D3")).toBeInTheDocument();
    expect(screen.queryByText("Donor D2")).not.toBeInTheDocument();
  });

  it("names a monthly pledge payment and filters by it", async () => {
    render(<DonationsPanel isDark={false} />);
    const line = (await screen.findByText("Donor D4")).closest("tr")!;
    expect(within(line).getByText("Monthly pledge")).toBeInTheDocument();
    expect(within(line).queryByText("CauseKind campaign")).not.toBeInTheDocument();

    await pickOption(screen.getByRole("combobox", { name: "Source" }), "MONTHLY_PLEDGE");
    expect(screen.getByText("Donor D4")).toBeInTheDocument();
    expect(screen.queryByText("Donor D1")).not.toBeInTheDocument();
  });
});
