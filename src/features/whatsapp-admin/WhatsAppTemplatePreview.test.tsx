// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  waMetaTemplates: vi.fn(), waCreateTemplate: vi.fn(), waEditTemplate: vi.fn(), waDeleteTemplate: vi.fn(), waUploadCampaignImage: vi.fn(),
  waTemplates: vi.fn(), waTestSend: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

import { WhatsAppTemplatePreview } from "./WhatsAppTemplatePreview";
import { WhatsAppTemplatesPanel } from "./WhatsAppTemplatesPanel";

const stats = { paramCount: 1, queued: 0, sent: 0, delivered: 0, read: 0, failed: 0, skipped: 0 };
beforeEach(() => {
  vi.clearAllMocks();
  api.waMetaTemplates.mockResolvedValue([{
    id: "1", name: "thank_you", language: "en", category: "UTILITY", status: "APPROVED", rejectedReason: null, header: "[document]",
    body: "Hi {{1}}", footer: null, buttons: ["Open"], usedByCode: false, buttonDetails: [{ type: "URL", text: "Open" }], bodyExamples: ["Asha"],
  }]);
  api.waTemplates.mockResolvedValue([{ ...stats, name: "welcome_donar" }, { ...stats, name: "verify_phone_code", sent: 12 }]);
});
afterEach(cleanup);

const show = (body: string, examples: string[] = []) => {
  render(<WhatsAppTemplatePreview body={body} examples={examples} buttons={[]} />);
  return screen.getByTestId("whatsapp-preview");
};

describe("template preview", () => {
  it("fills the examples and shows WhatsApp's bold; a value without an example stays visible", () => {
    const box = show("Thank you for *{{1}}* 💚\n\n*Donation:* {{2}}\n*Total:* {{3}}", ["Child Education", "₹1,000"]);
    expect([...box.querySelectorAll("strong")].map((x) => x.textContent)).toEqual(["Child Education", "Donation:", "Total:"]);
    expect(box.textContent).toBe("Thank you for Child Education 💚\n\nDonation: ₹1,000\nTotal: {{3}}");
  });

  it("leaves lone stars and names with underscores alone", () => {
    const box = show("2 * 3 * 4, monthly_pledge_payment, _really_ *a*");
    expect(box.textContent).toBe("2 * 3 * 4, monthly_pledge_payment, really a");
    expect(box.querySelectorAll("strong, em")).toHaveLength(2);
  });

  it("follows the form while typing, buttons included", async () => {
    render(<WhatsAppTemplatesPanel isSuperAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: /new template/i }));
    const box = screen.getByTestId("whatsapp-preview");
    expect(box.textContent).toContain("Your message will show here.");
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Hi {{1}}, thank you" } });
    fireEvent.change(screen.getByLabelText("Example for {{1}}"), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText(/small footer/i), { target: { value: "Reply STOP" } });
    fireEvent.click(screen.getByRole("button", { name: "Add a button" }));
    fireEvent.change(screen.getByPlaceholderText("Label"), { target: { value: "Get certificate" } });
    expect(box.textContent).toContain("Hi Asha, thank you");
    expect(box.textContent).toContain("Reply STOP");
    expect(within(box).getByRole("listitem").textContent).toBe("Get certificate");
  });

  it("shows a template already at Meta the same way, with its file on top", async () => {
    render(<WhatsAppTemplatesPanel isSuperAdmin />);
    fireEvent.click(await screen.findByRole("button", { name: /thank_you/ }));
    expect(screen.getByTestId("whatsapp-preview").textContent).toBe("PDFHi AshaOpen");
  });

  it("counts the phone code but does not offer it as a test", async () => {
    render(<WhatsAppTemplatesPanel isSuperAdmin />);
    const row = (await screen.findByText("verify_phone_code", { selector: "td" })).closest("tr")!;
    expect(row.textContent).toContain("12");
    expect(screen.queryByRole("option", { name: "verify_phone_code" })).toBeNull();
  });
});
