// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  waConsents: vi.fn(), waConsentCatchUp: vi.fn(), waWebsiteOptInPreview: vi.fn(), waWebsiteOptIn: vi.fn(),
}));
vi.mock("@/lib/api", () => ({ ...api, whatsAppPages: () => 1, whatsAppTotal: () => 0 }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/whatsapp-admin/useWhatsAppAutoRefresh", () => ({ useWhatsAppAutoRefresh: () => {} }));

import { WhatsAppConsentPanel } from "./WhatsAppConsentPanel";

const BUTTON = "Opt in website users who agreed";

it("shows each person's name, and says so when there is none", async () => {
  const row = { phoneMasked: "", userId: null, status: "OPTED_IN", source: "DONATION", optedInAt: null, optedOutAt: null, updatedAt: "" };
  api.waConsents.mockResolvedValue({ content: [{ ...row, id: 1, phone: "919811100001", name: "Asha Rao" }, { ...row, id: 2, phone: "919811100002" }] });
  render(<WhatsAppConsentPanel />);
  expect((await screen.findByText("Asha Rao")).closest("tr")?.textContent).toContain("9811100001");
  expect(screen.getByText("No name").closest("tr")?.textContent).toContain("9811100002");
  cleanup();
});

describe("Opt in website users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.waConsents.mockResolvedValue({ content: [] });
    api.waWebsiteOptInPreview.mockResolvedValue({ canAdd: 12, unverified: 5, alreadyOptedIn: 3, optedOut: 2, noUsableNumber: 1 });
    api.waWebsiteOptIn.mockResolvedValue({ optedIn: 12 });
  });
  afterEach(cleanup);

  it("is only offered to a super admin", () => {
    render(<WhatsAppConsentPanel />);
    expect(screen.queryByText(BUTTON)).toBeNull();
  });

  it("shows the counts first and needs a note before anyone is opted in", async () => {
    render(<WhatsAppConsentPanel isSuperAdmin />);
    fireEvent.click(screen.getByText(BUTTON));
    await screen.findByText("Opt in 12 website users?");
    expect(screen.getByText(/5 of the 12 numbers were never verified/)).toBeTruthy();

    const yes = screen.getByRole("button", { name: "Yes, they agreed. Opt them in" }) as HTMLButtonElement;
    expect(yes.disabled).toBe(true);
    expect(api.waWebsiteOptIn).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox", { name: /Where and when did they agree/ }), { target: { value: "Agreed at signup, checked by manager" } });
    fireEvent.click(yes);
    await waitFor(() => expect(api.waWebsiteOptIn).toHaveBeenCalledWith("Agreed at signup, checked by manager"));
  });
});
