import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { InventoryDonation, InventoryDonationMatch } from "@/lib/api";
import { InventoryDonationDetail, donationStep } from "./InventoryDonationDetail";
import { InventoryDonationCard } from "./InventoryDonationCard";

const answer = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", async (original) => ({ ...(await original<typeof import("@/lib/api")>()), answerDonorCourier: answer }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const family = (over: Partial<InventoryDonationMatch> = {}): InventoryDonationMatch => ({
  id: 5, quantity: 1, status: "MATCHED", city: "Nagpur", askCourier: true, mustPay: false, pays: null,
  receivedPhotoUrl: null, message: null, deliveredAt: null, ...over,
});
const item = (over: Partial<InventoryDonation> = {}): InventoryDonation => ({
  listingId: 9, itemName: "School bag", quantity: 1, available: 1, stage: "SEND", inboundMethod: "DROP_OFF",
  centreAddress: "CauseKind, Vasai West 401202", centreMapUrl: "https://maps.app.goo.gl/x", certificateNumber: null, matches: [], ...over,
});
const show = (d: InventoryDonation, onChange = vi.fn(), onStale = vi.fn()) => {
  render(<InventoryDonationDetail donation={d} onChange={onChange} onStale={onStale} />);
  return { onChange, onStale };
};

beforeEach(() => { answer.mockReset(); });

describe("a donor's item at the CauseKind centre", () => {
  it("gives the centre address while we wait for the item", () => {
    show(item());
    expect(screen.getByText("CauseKind, Vasai West 401202")).toBeInTheDocument();
    expect(screen.getByText("Bring your item to our centre")).toBeInTheDocument();
  });

  it("opens the certificate from the page, so a missed email loses nothing", () => {
    show(item({ stage: "DELIVERED", certificateNumber: "CK-WA-2026-1" }));
    expect(screen.getByRole("link", { name: /Open certificate/ })).toHaveAttribute("href", expect.stringContaining("/certificate?certNumber=CK-WA-2026-1"));
  });

  it("moves along the steps", () => {
    expect(donationStep(item())).toBe(0);
    expect(donationStep(item({ stage: "RECEIVED" }))).toBe(1);
    expect(donationStep(item({ stage: "RECEIVED", matches: [family()] }))).toBe(2);
    expect(donationStep(item({ stage: "DELIVERED", matches: [family({ status: "DELIVERED" })] }))).toBe(4);
  });

  it("sends the donor's courier answer and shows the new state", async () => {
    const next = item({ stage: "RECEIVED", matches: [family({ pays: true })] });
    answer.mockResolvedValue(next);
    const { onChange } = show(item({ stage: "RECEIVED", matches: [family()] }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, I can pay" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(next));
    expect(answer).toHaveBeenCalledWith(5, true);
  });

  it("reloads when the answer is refused", async () => {
    answer.mockRejectedValue(new Error("This can't be changed any more"));
    const { onStale, onChange } = show(item({ stage: "RECEIVED", matches: [family()] }));
    fireEvent.click(screen.getByRole("button", { name: /No, I can/ }));
    await waitFor(() => expect(onStale).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("tells a donor who offered that the family pays, unless the family can't", () => {
    show(item({ stage: "RECEIVED", matches: [family({ pays: true }), family({ id: 6, pays: true, mustPay: true })] }));
    expect(screen.getByText(/you don't need to pay anything/)).toBeInTheDocument();
    expect(screen.getByText(/will contact you about the courier charges/)).toBeInTheDocument();
  });

  it("shows the family's message and no question once delivered", () => {
    show(item({ stage: "DELIVERED", matches: [family({ status: "DELIVERED", askCourier: false, message: "Thank you so much" })] }));
    expect(screen.getByText("Thank you so much")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Yes, I can pay" })).not.toBeInTheDocument();
  });

  it("links the dashboard card to the item's page", () => {
    render(<InventoryDonationCard donation={item({ stage: "RECEIVED", matches: [family()] })} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", expect.stringContaining("/inventory-donations/9"));
    expect(screen.getByText(/Please answer one question/)).toBeInTheDocument();
  });
});
