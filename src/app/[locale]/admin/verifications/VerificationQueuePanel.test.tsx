import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/lib/api", () => ({
  adminGetItemRequests: vi.fn(), adminApproveItemRequest: vi.fn(), adminRejectItemRequest: vi.fn(), reassessItemRequest: vi.fn(),
  adminGetItemRequestVerification: vi.fn(() => Promise.resolve({ checklist: [], fraudFlags: [], documents: [] })),
  adminUpdateChecklistItem: vi.fn(), adminOverrideTier: vi.fn(), adminHoldItemRequest: vi.fn(), adminResumeItemRequestReview: vi.fn(),
}));
vi.mock("@/hooks/useEntityUpdates", () => ({ useEntityUpdates: () => {} }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/CategoryName", () => ({ CategoryName: ({ id }: { id: string }) => <span>{id}</span> }));
vi.mock("@/components/admin/AiReviewPanel", () => ({ AiReviewPanel: () => null }));
vi.mock("@/features/donee-request-wizard/AdminCourierAnswer", () => ({ AdminCourierAnswer: () => null }));
vi.mock("@/features/donee-request-wizard/AdminRequestMedia", () => ({ AdminRequestMedia: () => null }));

import { adminApproveItemRequest, adminGetItemRequests } from "@/lib/api";
import { toast } from "@/lib/toast";
import { VerificationQueuePanel } from "./VerificationQueuePanel";

const row = (id: number, status: string) => ({
  id, status, title: `Item ${id}`, doneeName: `Donee ${id}`, city: "Pune", category: "BOOKS", quantity: 1,
  createdAt: "2026-12-20T10:00:00", verificationDueAt: null, rejectionReason: status === "REJECTED" ? "Photos were unclear and did not show the item" : null,
});
const ALL = [row(1, "PUBLIC_REQUEST"), row(2, "MATCH_IN_PROGRESS"), row(3, "FULLY_FULFILLED"), row(4, "CANCELLED"), row(5, "REJECTED"), row(6, "DRAFT")];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(adminGetItemRequests).mockImplementation(((status?: string) => Promise.resolve(ALL.filter((r) => !status || r.status === status))) as never);
});
const pick = (name: string) => fireEvent.click(within(screen.getByRole("group", { name: "Request status" })).getByRole("button", { name }));

describe("Requests tab", { timeout: 15000 }, () => {
  it("keeps an approved, matched, completed or cancelled request findable", async () => {
    render(<VerificationQueuePanel />);
    await screen.findByText("No requests in this view");
    for (const [view, donee] of [["Approved / open", "Donee 1"], ["Matched / in progress", "Donee 2"], ["Completed", "Donee 3"], ["Closed", "Donee 4"]]) {
      pick(view);
      expect(await screen.findByText(donee)).toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /Open review/ })).toHaveLength(1);
    }
    pick("All");
    expect(await screen.findByText("Donee 6")).toBeInTheDocument();
  });

  it("puts a rejected request back live only after a confirmation, and shows the server's reason when refused", async () => {
    vi.mocked(adminApproveItemRequest).mockRejectedValueOnce(new Error("A required document is missing"));
    render(<VerificationQueuePanel />);
    pick("Rejected");
    expect(await screen.findByText(/Photos were unclear/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Open review/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Make live again" }));
    expect(adminApproveItemRequest).not.toHaveBeenCalled();
    const confirm = within(screen.getByRole("dialog")).getByRole("button", { name: "Make live again" });
    fireEvent.click(confirm);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("A required document is missing"));
    vi.mocked(adminApproveItemRequest).mockResolvedValueOnce({} as never);
    fireEvent.click(confirm);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(adminApproveItemRequest).toHaveBeenLastCalledWith(5);
  });
});
