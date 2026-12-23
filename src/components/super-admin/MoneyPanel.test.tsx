import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const row = (id: string, kind: string, towards: string, cause: number, platformFee: number, platformSupport: number) => ({
  id, at: "2026-11-05T10:00:00", kind, campaignId: 1, towards, donorName: `Donor ${id}`, donorEmail: `${id}@x.in`,
  anonymous: false, cause, platformFee, platformSupport, paid: cause + platformFee + platformSupport, paymentId: null,
});

vi.mock("@/lib/api", () => ({
  superAdminMoney: { detail: () => Promise.resolve({ panNumber: "ABCDE1234F", address: "12 MG Road" }), rows: () => Promise.resolve([
    row("D1", "FUNDRAISER", "Surgery", 950, 50, 100),
    row("D2", "SAHAS", "Blankets", 500, 0, 0),
  ]) },
}));

import { pickOption } from "@/components/ui/glide-select.test-utils";
import { MoneyPanel } from "./MoneyPanel";

describe("MoneyPanel", () => {
  it("totals cause, fee and support apart, and the totals follow the filters", async () => {
    render(<MoneyPanel isDark={false} />);
    const totals = await screen.findByLabelText("Money totals");
    expect(within(totals).getByText("₹1,600")).toBeInTheDocument();
    expect(within(totals).getByText("₹1,450")).toBeInTheDocument();

    await pickOption(screen.getByRole("combobox", { name: "Money type" }), "platformSupport");
    expect(screen.queryByText("Donor D2")).not.toBeInTheDocument();
    expect(within(totals).getByText("₹1,100")).toBeInTheDocument();
    expect(within(totals).getByText("₹950")).toBeInTheDocument();
  });

  it("lists only name and phone, and shows the rest in a card when the row is opened", async () => {
    render(<MoneyPanel isDark={false} />);
    fireEvent.click(await screen.findByRole("button", { name: "Donor D1" }));
    expect(screen.queryByText("PAN number")).not.toBeInTheDocument();
    const card = screen.getByRole("dialog");
    expect(await within(card).findByText("ABCDE1234F")).toBeInTheDocument();
    expect(within(card).getByText("D1@x.in")).toBeInTheDocument();
    expect(within(card).getByText("12 MG Road")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("D1@x.in")).not.toBeInTheDocument();
  });
});
