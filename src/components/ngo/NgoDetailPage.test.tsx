import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** The NGO page's Documents / Photos / Representatives / Application tabs must finish loading. */

vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const api = vi.hoisted(() => ({
  ApiError: class extends Error {},
  getNgoDetail: vi.fn(),
  adminGetNgoApplication: vi.fn(),
  adminGetNgoEvidenceLink: vi.fn(),
  superAdminDelete: vi.fn(),
  superAdminUpdate: vi.fn(),
  getNgoDirectory: vi.fn(() => Promise.resolve([])),
  getNgoRegistrations: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

import { NgoDetailPage } from "./NgoDetailPage";

const detail = {
  progress: { id: 5, userId: 5, organizationName: "Hope Trust", stage: "APPROVED", progress: "Approved", step: null },
  account: { id: 5, fullName: "Asha", email: "hope@test.com", phone: "+91", active: true, suspended: false },
  profile: { id: 9, organizationName: "Hope Trust" },
  draft: null,
  submissions: [{ id: 1, applicationId: "CK-NGO-1", status: "APPROVED", legalStructure: "TRUST" }],
  latestApplicationId: "CK-NGO-1",
  documents: { uploaded: 1, required: 1, missing: [] },
  timeline: [], drives: [], driveOffers: [], activities: [], profileChanges: [],
};

describe("NgoDetailPage", () => {
  it("loads the documents tab instead of spinning forever", async () => {
    api.getNgoDetail.mockResolvedValue(detail);
    api.adminGetNgoApplication.mockResolvedValue({
      application: { applicationId: "CK-NGO-1" },
      files: [{ id: 3, kind: "document", type: "TRUST_DEED", name: "deed.pdf", ownershipRecorded: true, moderationVerdict: null, field: "documents.trust-deed" }],
      submissions: [], decisions: [], current: true, requiredDocuments: ["documents.trust-deed"], representatives: [],
    });
    render(<NgoDetailPage scope="super-admin" userId={5} onBack={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: /Documents/ }));
    expect(await screen.findByText("deed.pdf")).toBeInTheDocument();
    expect(screen.getByText(/All 1 required documents are uploaded/)).toBeInTheDocument();
    expect(api.adminGetNgoApplication).toHaveBeenCalledTimes(1);
  });
});
