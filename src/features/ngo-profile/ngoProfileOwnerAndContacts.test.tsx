import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { pickOption } from "@/components/ui/glide-select.test-utils";

const api = vi.hoisted(() => ({
  getPublicNgo: vi.fn(),
  getMyNgoProfileManage: vi.fn(),
  updateNgoProfileCosmetic: vi.fn(),
  requestNgoProfileChange: vi.fn(),
  uploadNgoProfilePhoto: vi.fn(),
  removeNgoProfilePhoto: vi.fn(),
  uploadNgoDocument: vi.fn(),
  adminGetNgoProfileChanges: vi.fn(),
  adminApproveNgoProfileChange: vi.fn(),
  adminRejectNgoProfileChange: vi.fn(),
}));
const auth = vi.hoisted(() => ({ user: null as null | { id: number; email: string; role: string } }));
vi.mock("@/lib/api", async (orig) => ({ ...(await orig<Record<string, unknown>>()), ...api }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: auth.user, isLoading: false }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn() }), usePathname: () => "/ngos/hope", useSearchParams: () => new URLSearchParams() }));

import { NgoPublicPage } from "./NgoPublicPage";
import { NgoProfileChangesPanel } from "@/app/[locale]/admin/ngos/NgoProfileChangesPanel";
import { HandoverContactsCall } from "@/features/handover/HandoverContactPanel";

const ngo = {
  slug: "hope", organizationName: "Hope Trust", aboutUs: "We run reading classes.", registrationNumber: "REG/1",
  registeredOfficeAddress: "12 Shanti Nagar, Pune", organizationPhone: "+919876543210", officialEmail: "info@hope.test",
  links: ["https://hope.example"], representatives: [{ fullName: "Asha Rao", designation: "Secretary" }], photoUrls: [],
};
const manage = {
  slug: "hope", organizationName: "Hope Trust", panNumber: "AABCT1234C", registrationNumber: "REG/1", officialEmail: "info@hope.test",
  aboutUs: "We run reading classes.", organizationPhone: "+919876543210", registeredOfficeAddress: "12 Shanti Nagar, Pune",
  links: ["https://hope.example"], representatives: [{ fullName: "Asha Rao", designation: "Secretary" }], photos: [], requests: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  api.getPublicNgo.mockResolvedValue(ngo);
  api.getMyNgoProfileManage.mockResolvedValue(manage);
});

describe("the NGO editing its own public page", () => {
  it("donors never see Edit buttons (and the page never asks for the NGO's own data)", async () => {
    auth.user = { id: 7, email: "donor@test", role: "DONOR" };
    render(<NgoPublicPage slug="hope" />);
    expect(await screen.findByRole("heading", { name: "Hope Trust", level: 1 })).toBeInTheDocument();
    expect(screen.queryAllByTestId("owner-edit")).toHaveLength(0);
    expect(api.getMyNgoProfileManage).not.toHaveBeenCalled();
  });

  it("another NGO sees no Edit buttons on this page", async () => {
    auth.user = { id: 8, email: "other@ngo.test", role: "NGO_PARTNER" };
    api.getMyNgoProfileManage.mockResolvedValue({ ...manage, slug: "someone-else" });
    render(<NgoPublicPage slug="hope" />);
    await screen.findByRole("heading", { name: "Hope Trust", level: 1 });
    await waitFor(() => expect(api.getMyNgoProfileManage).toHaveBeenCalled());
    expect(screen.queryAllByTestId("owner-edit")).toHaveLength(0);
  });

  it("the owner edits About us: saved at once and the page reloads what donors see", async () => {
    auth.user = { id: 1, email: "info@hope.test", role: "NGO_PARTNER" };
    render(<NgoPublicPage slug="hope" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit about us" }));
    const box = screen.getByLabelText("About us");
    fireEvent.change(box, { target: { value: "too short" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/100 to 2000 characters/)).toBeInTheDocument();
    expect(api.updateNgoProfileCosmetic).not.toHaveBeenCalled();
    const text = "We run weekend reading classes and collect school bags for children in rural Pune every single month.";
    api.updateNgoProfileCosmetic.mockResolvedValue({ ...manage, aboutUs: text });
    fireEvent.change(box, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateNgoProfileCosmetic).toHaveBeenCalledWith({ aboutUs: text }));
    await waitFor(() => expect(api.getPublicNgo).toHaveBeenCalledTimes(2));
  });

  it("a verified field becomes a change request, and donors keep seeing the current value", async () => {
    auth.user = { id: 1, email: "info@hope.test", role: "NGO_PARTNER" };
    api.requestNgoProfileChange.mockResolvedValue({ id: 3, field: "officialEmail", status: "PENDING" });
    api.getMyNgoProfileManage
      .mockResolvedValueOnce(manage)
      .mockResolvedValue({ ...manage, requests: [{ id: 3, field: "officialEmail", newValue: "new@hope.test", status: "PENDING", createdAt: "2026-10-29T10:00:00" }] });
    render(<NgoPublicPage slug="hope" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit organization details" }));
    expect(screen.queryByRole("button", { name: /Edit phone/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit links/ })).toBeNull();
    const readOnly = screen.getByTestId("details-readonly");
    expect(readOnly).toHaveTextContent("Legal name");
    expect(readOnly).toHaveTextContent("PAN");
    expect(readOnly).toHaveTextContent("Registration number");
    expect(within(readOnly).queryByRole("textbox")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Official email/), { target: { value: "new@hope.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.requestNgoProfileChange).toHaveBeenCalledWith("officialEmail", "new@hope.test"));
    expect(await screen.findByText(/after our team reviews/)).toBeInTheDocument();
    // Nothing donors see changes until approval: the public page is not reloaded (only the first load).
    expect(api.getPublicNgo).toHaveBeenCalledTimes(1);
  });

  it("the card shows the reason when a change was not approved", async () => {
    auth.user = { id: 1, email: "info@hope.test", role: "NGO_PARTNER" };
    api.getMyNgoProfileManage.mockResolvedValue({ ...manage, requests: [{ id: 4, field: "officialEmail", newValue: "x@hope.test", status: "REJECTED", adminReason: "PAN card does not match", createdAt: "2026-10-29T10:00:00" }] });
    render(<NgoPublicPage slug="hope" />);
    expect(await screen.findByTestId("change-rejected")).toHaveTextContent("PAN card does not match");
  });
});

describe("verified details need the wizard's fields", () => {
  beforeEach(() => { auth.user = { id: 1, email: "info@hope.test", role: "NGO_PARTNER" }; });

  it("adding a representative asks for mobile, email, PAN and an ID proof before sending", async () => {
    api.requestNgoProfileChange.mockResolvedValue({ id: 5, field: "representatives", status: "PENDING" });
    api.uploadNgoDocument.mockResolvedValue({ documentId: 77 });
    render(<NgoPublicPage slug="hope" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit representatives" }));
    fireEvent.click(screen.getByRole("button", { name: /Add person/ }));
    fireEvent.change(screen.getByLabelText("Representative 2 name"), { target: { value: "Ravi Rao" } });
    await pickOption(screen.getByLabelText("Representative 2 role"), "Director");
    fireEvent.click(screen.getByRole("button", { name: "Send for review" }));
    expect(await screen.findByText(/Representative 2: Enter a 10-digit mobile number/)).toBeInTheDocument();
    expect(api.requestNgoProfileChange).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Representative 2 mobile"), { target: { value: "9812345678" } });
    fireEvent.change(screen.getByLabelText("Representative 2 email"), { target: { value: "ravi@hope.test" } });
    fireEvent.change(screen.getByLabelText("Representative 2 PAN"), { target: { value: "abcpr1234k" } });
    fireEvent.click(screen.getByRole("button", { name: "Send for review" }));
    expect(await screen.findByText(/Representative 2: upload the ID proof/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("rep-1-idproof-input"), { target: { files: [new File(["x"], "id.pdf", { type: "application/pdf" })] } });
    await waitFor(() => expect(api.uploadNgoDocument).toHaveBeenCalledWith(expect.any(File), "rep-id-proof", "must-have"));
    fireEvent.click(await screen.findByRole("button", { name: "Send for review" }));
    await waitFor(() => expect(api.requestNgoProfileChange).toHaveBeenCalled());
    const sent = JSON.parse(api.requestNgoProfileChange.mock.calls[0][1]);
    // The existing person: name/role only. The new person: every detail.
    expect(sent[0]).toEqual({ fullName: "Asha Rao", designation: "Secretary" });
    expect(sent[1]).toEqual({ fullName: "Ravi Rao", designation: "Director", mobileNumber: "9812345678", email: "ravi@hope.test", panNumber: "ABCPR1234K", idProofDocumentId: 77 });
  });

  it("the phone saves at once from the one Save", async () => {
    api.updateNgoProfileCosmetic.mockResolvedValue(manage);
    render(<NgoPublicPage slug="hope" />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit organization details" }));
    fireEvent.change(screen.getByLabelText(/Organization phone/), { target: { value: "+919811112222" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.updateNgoProfileCosmetic).toHaveBeenCalledWith({ organizationPhone: "+919811112222" }));
    expect(api.requestNgoProfileChange).not.toHaveBeenCalled();
  });
});

describe("admin: Profile changes tab", () => {
  it("shows every representative detail old vs new, with the ID proof link", async () => {
    api.adminGetNgoProfileChanges.mockResolvedValue([{ ngoUserId: 1, organizationName: "Hope Trust", slug: "hope", idProofUrls: { "77": "https://signed/id.pdf" },
      request: { id: 10, field: "representatives", status: "PENDING", createdAt: "2026-10-29T10:00:00",
        oldValue: JSON.stringify([{ fullName: "Asha Rao", designation: "Secretary", mobileNumber: "+919800000000" }]),
        newValue: JSON.stringify([{ fullName: "Asha Rao", designation: "Secretary" }, { fullName: "Ravi Rao", designation: "Director",
          mobileNumber: "+919812345678", email: "ravi@hope.test", panNumber: "ABCPR1234K", idProofDocumentId: 77 }]) } }]);
    render(<NgoProfileChangesPanel />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^Review/ }))[0]);
    const item = await screen.findByTestId("admin-profile-change");
    expect(item).toHaveTextContent("ravi@hope.test");
    expect(item).toHaveTextContent("PAN ABCPR1234K");
    expect(within(item).getByRole("link", { name: "ID proof" })).toHaveAttribute("href", "https://signed/id.pdf");
  });


  it("shows old vs new, approves, and needs a reason to reject", async () => {
    api.adminGetNgoProfileChanges.mockResolvedValue([{ ngoUserId: 1, organizationName: "Hope Trust", slug: "hope",
      request: { id: 9, field: "organizationName", oldValue: "Hope Trust", newValue: "Hope Foundation", status: "PENDING", createdAt: "2026-10-29T10:00:00" } }]);
    api.adminApproveNgoProfileChange.mockResolvedValue({});
    api.adminRejectNgoProfileChange.mockResolvedValue({});
    render(<NgoProfileChangesPanel />);
    fireEvent.click((await screen.findAllByRole("button", { name: /^Review/ }))[0]);
    const item = await screen.findByTestId("admin-profile-change");
    expect(item).toHaveTextContent("Hope Foundation");
    fireEvent.click(within(item).getByRole("button", { name: "Reject" }));
    expect(await screen.findByText(/Tell the NGO why/)).toBeInTheDocument();
    expect(api.adminRejectNgoProfileChange).not.toHaveBeenCalled();
    fireEvent.click(within(item).getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(api.adminApproveNgoProfileChange).toHaveBeenCalledWith(9));
  });
});

describe("handover contacts", () => {
  const lockedMessage = "Not yet";
  it("one row per person with their own Call button; the first is the primary contact", () => {
    render(<HandoverContactsCall label="Call NGO" lockedMessage={lockedMessage} phone="+919876543210" contacts={[
      { name: "Rahul", phone: "+919876543210" }, { name: "Asha", phone: "+918123456789", role: "Volunteer lead" }]} />);
    expect(screen.getAllByTestId("handover-contact-row")).toHaveLength(2);
    expect(screen.getByText("Primary contact")).toBeInTheDocument();
    expect(screen.getByText("Volunteer lead")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Call Rahul/ })).toHaveAttribute("href", "tel:+919876543210");
    expect(screen.getByRole("link", { name: /Call Asha/ })).toHaveAttribute("href", "tel:+918123456789");
  });

  it("an older drive (no list) still calls its single contact; no phone yet → locked", () => {
    const { rerender } = render(<HandoverContactsCall label="Call NGO" lockedMessage={lockedMessage} phone="+919876543210" contacts={null} />);
    expect(screen.getByRole("link", { name: /Call NGO/ })).toHaveAttribute("href", "tel:+919876543210");
    rerender(<HandoverContactsCall label="Call NGO" lockedMessage={lockedMessage} phone={null} contacts={[{ name: "Rahul", phone: null }, { name: "Asha", phone: null }]} />);
    expect(screen.queryByRole("link", { name: /Call/ })).toBeNull();
    expect(screen.getByText("Asha")).toBeInTheDocument();
  });
});
