import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InventoryMatch } from "@/lib/api";
import { InventoryMatchDetail } from "./InventoryMatchDetail";
import { addressErrors, fromSavedAddress, toAddressBody } from "./inventoryMatch";

const api = vi.hoisted(() => ({
  answerInventoryMatch: vi.fn(), saveInventoryAddress: vi.fn(), confirmInventoryReceived: vi.fn(), sendInventoryMessage: vi.fn(),
}));
vi.mock("@/lib/api", () => api);
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const base: InventoryMatch = {
  id: 7, requestId: 3, requestTitle: "School bags", itemName: "School bag", quantity: 2, status: "ASSIGNED", courierPayer: "DONEE",
  deliveryAddress: null, courierName: null, trackingNumber: null, receivedPhotoUrl: null, cancelReason: null, canMessageDonor: false,
  createdAt: "2026-12-18T10:00:00Z", updatedAt: "2026-12-18T10:00:00Z", shippedAt: null, deliveredAt: null,
};
const contact = { name: "Meena Devi", phone: "+91 98765 43210", city: "Nagpur" };

function show(over: Partial<InventoryMatch> = {}) {
  const onChange = vi.fn();
  const onStale = vi.fn();
  render(<InventoryMatchDetail match={{ ...base, ...over }} contact={contact} onChange={onChange} onStale={onStale} />);
  return { onChange, onStale };
}

beforeEach(() => vi.clearAllMocks());

describe("InventoryMatchDetail", () => {
  it("sends Yes at once and hands back the new state", async () => {
    api.answerInventoryMatch.mockResolvedValue({ ...base, status: "AWAITING_ADDRESS" });
    const { onChange } = show();
    fireEvent.click(screen.getByRole("button", { name: "Yes, I want it" }));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ status: "AWAITING_ADDRESS" })));
    expect(api.answerInventoryMatch).toHaveBeenCalledWith(7, true);
  });

  it("asks before saying No", async () => {
    api.answerInventoryMatch.mockResolvedValue({ ...base, status: "DECLINED" });
    show();
    fireEvent.click(screen.getByRole("button", { name: "No, thank you" }));
    expect(api.answerInventoryMatch).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Yes, say no" }));
    await waitFor(() => expect(api.answerInventoryMatch).toHaveBeenCalledWith(7, false));
  });

  it("checks the address, then sends it", async () => {
    api.saveInventoryAddress.mockResolvedValue({ ...base, status: "READY_TO_SHIP" });
    show({ status: "AWAITING_ADDRESS" });
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    expect(screen.getByText("Enter the 6-digit pincode")).toBeTruthy();
    expect(api.saveInventoryAddress).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/House number/), { target: { value: "Flat 4, Shanti Nagar" } });
    fireEvent.change(screen.getByLabelText(/Pincode/), { target: { value: "440010" } });
    fireEvent.click(screen.getByRole("button", { name: "Save address" }));
    await waitFor(() => expect(api.saveInventoryAddress).toHaveBeenCalledWith(7,
      { name: "Meena Devi", phone: "9876543210", address: "Flat 4, Shanti Nagar, Nagpur - 440010" }));
  });

  it("reloads when the server refuses, because the match moved on", async () => {
    api.answerInventoryMatch.mockRejectedValue(new Error("This match is no longer waiting for your answer"));
    const { onChange, onStale } = show();
    fireEvent.click(screen.getByRole("button", { name: "Yes, I want it" }));
    await waitFor(() => expect(onStale).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows who pays the courier", () => {
    show({ courierPayer: "TO_CONFIRM" });
    expect(screen.getByText(/We are asking the donor/)).toBeTruthy();
  });

  it("offers the message to the donor only while it is allowed", () => {
    show({ status: "DELIVERED", canMessageDonor: false });
    expect(screen.queryByText("Send to donor")).toBeNull();
  });
});

describe("address text", () => {
  it("reads back what was saved", () => {
    const form = { name: "Meena", phone: "9876543210", street: "Flat 4,\nShanti Nagar", city: "Nagpur", pincode: "440010" };
    const body = toAddressBody(form);
    expect(fromSavedAddress(`${body.name}\n${body.phone}\n${body.address}`)).toEqual(form);
    expect(addressErrors(form)).toEqual({});
  });
});
