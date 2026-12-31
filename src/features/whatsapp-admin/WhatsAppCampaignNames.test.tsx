// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  waApproveCampaign: vi.fn(), waCampaignAction: vi.fn(), waCampaignAudiences: vi.fn(), waCampaignCauses: vi.fn(), waCampaignDetail: vi.fn(), waCampaignPeople: vi.fn(), waSavedCampaignPeople: vi.fn(),
  waCampaigns: vi.fn(), waCreateCampaign: vi.fn(), waDeleteCampaign: vi.fn(), waMetaTemplates: vi.fn(), waTestCampaign: vi.fn(), waUploadCampaignImage: vi.fn(),
}));
vi.mock("@/lib/api", () => api);
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { WhatsAppCampaignsPanel } from "./WhatsAppCampaignsPanel";

const template = { name: "winter", language: "en", status: "APPROVED", category: "MARKETING", body: "Hi {{1}}, we need {{2}}.", footer: null, header: null, buttons: [] };
const campaign = { id: 5, name: "Winter", templateName: "winter", language: "en", audience: "DONORS", status: "DRAFT", params: ["{{name|friend}}", "blankets"],
  dailyLimit: 250, gapSeconds: 60, windowStart: "09:00", windowEnd: "20:00", scheduledAt: null, testSentAt: null, approvedBy: null, pauseReason: null,
  hasImage: false, createdAt: "", finishedAt: null, total: 0, queued: 0, sent: 0, delivered: 0, read: 0, failed: 0, skipped: 0, causeTitle: null };

describe("Names in a WhatsApp campaign", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.waCampaigns.mockResolvedValue([]);
    api.waMetaTemplates.mockResolvedValue([template]);
    api.waCampaignAudiences.mockResolvedValue({ donors: 7, donees: 0, ngos: 0, all: 7 });
    api.waCampaignCauses.mockResolvedValue([]);
    api.waCreateCampaign.mockResolvedValue(campaign);
    api.waCampaignDetail.mockResolvedValue({ campaign, recipients: [], reach: 7, nameless: 3 });
  });
  afterEach(cleanup);

  it("fills the greeting with each person's name, needs a backup word, and says who gets it", async () => {
    const { container } = render(<WhatsAppCampaignsPanel isSuperAdmin />);
    fireEvent.click(screen.getByText("New campaign"));
    await screen.findByText(/winter \(marketing\)/);
    fireEvent.change(screen.getByLabelText(/Name \(only for you\)/), { target: { value: "Winter" } });
    fireEvent.change(screen.getByLabelText(/Template/), { target: { value: "winter|en" } });
    expect((screen.getByLabelText("Value for {{1}}") as HTMLSelectElement).value).toBe("name");
    expect((screen.getByLabelText("Value for {{2}}") as HTMLSelectElement).value).toBe("text");
    fireEvent.change(screen.getByLabelText("Text for {{2}}"), { target: { value: "blankets" } });

    const save = screen.getByRole("button", { name: "Save draft" }) as HTMLButtonElement;
    const backup = screen.getByLabelText(/If we don't have a name/);
    fireEvent.change(backup, { target: { value: "" } });
    expect(save.disabled).toBe(true);
    fireEvent.change(backup, { target: { value: "friend" } });
    fireEvent.click(save);

    await waitFor(() => expect(api.waCreateCampaign.mock.calls[0][0].params).toEqual(["{{name|friend}}", "blankets"]));
    await screen.findByText(/3 of 7 people have no name we can use/);
    expect(container.textContent).toContain('each person\'s name (or "friend") · blankets');
  });

  it("shows the people by name and full number before saving, and again on the draft", async () => {
    const people = [
      { phone: "919800000001", name: "Asha Rao", nameFrom: "OURS", greeting: "Asha", leftOut: null },
      { phone: "919800000002", name: "Ravi", nameFrom: "TYPED", greeting: null, leftOut: null },
      { phone: "919800000003", name: "Sunny", nameFrom: "WHATSAPP", greeting: null, leftOut: "Got a campaign in the last 7 days" },
      { phone: "919800000004", name: null, nameFrom: null, greeting: null, leftOut: null },
    ];
    api.waCampaignPeople.mockResolvedValue(people);
    api.waSavedCampaignPeople.mockResolvedValue(people);
    api.waCampaigns.mockResolvedValue([campaign]);
    const { container } = render(<WhatsAppCampaignsPanel isSuperAdmin />);
    fireEvent.click(screen.getByText("New campaign"));
    await screen.findByText(/winter \(marketing\)/);
    fireEvent.click(screen.getByRole("button", { name: "See the people" }));
    await screen.findByText("4 people, 1 will be left out");
    expect(api.waCampaignPeople).toHaveBeenCalledWith("DONORS", "");
    const cells = () => [...container.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("td")].map((d) => d.textContent));
    expect(cells()).toEqual([
      ["Asha Rao", "9800000001", ""], ["Ravinumber not verified", "9800000002", ""],
      ["~ Sunny", "9800000003", "Got a campaign in the last 7 days"], ["No name", "9800000004", ""]]);
    fireEvent.change(screen.getByLabelText("Search the people"), { target: { value: "98000 00004" } });
    expect(cells()).toHaveLength(1);
    fireEvent.change(screen.getByLabelText(/Who gets it/), { target: { value: "DONEES" } }); // another group: the old list must go
    expect(cells()).toHaveLength(0);

    fireEvent.click(screen.getByText("Cancel"));
    fireEvent.click(screen.getByText("Winter"));
    fireEvent.click(await screen.findByRole("button", { name: "See the people" }));
    await screen.findByText("Name in the message");
    expect(cells().map((r) => r[2])).toEqual(["Asha", "friend", "friend", "friend"]);
  });

  it("says who each person is and finds them by it", async () => {
    const row = (n: number, kind: string, donated = false) => ({ phone: `91980000000${n}`, name: `P${n}`, nameFrom: "OURS", greeting: null, leftOut: null, kind, donated });
    api.waCampaignPeople.mockResolvedValue([row(1, "DONOR", true), row(2, "DONOR"), row(3, "DONEE"), row(4, "NGO"), row(5, "GUEST", true), row(6, "GUEST")]);
    const { container } = render(<WhatsAppCampaignsPanel isSuperAdmin />);
    fireEvent.click(screen.getByText("New campaign"));
    fireEvent.click(await screen.findByRole("button", { name: "See the people" }));
    await screen.findByText("Who they are");
    const kinds = () => [...container.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("td")][1].textContent);
    expect(kinds()).toEqual(["DonorDonated", "Donor", "Donee", "NGO", "GuestDonated", "Guest"]);
    const search = screen.getByLabelText("Search the people");
    fireEvent.change(search, { target: { value: "guest" } });
    expect(kinds()).toEqual(["GuestDonated", "Guest"]);
    fireEvent.change(search, { target: { value: "Donated" } });
    expect(kinds()).toEqual(["DonorDonated", "GuestDonated"]);
  });
});
