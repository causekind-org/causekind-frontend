// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ waMetaTemplates: vi.fn(), waTestSend: vi.fn(), waUploadCampaignImage: vi.fn() }));
vi.mock("@/lib/api", () => api);

import { WhatsAppTemplateTest } from "./WhatsAppTemplateTest";
import { whatsAppErrorInWords } from "./WhatsAppDeliveryTick";

const t = (name: string, x = {}) => ({ id: name, name, language: "en", category: "MARKETING", status: "APPROVED", header: null, body: "Hi {{1}}", footer: null, buttons: [], buttonDetails: [], bodyExamples: [], usedByCode: false, ...x });
afterEach(cleanup);

it("lists every approved template and sends the chosen one", async () => {
  api.waMetaTemplates.mockResolvedValue([t("diwali_wish"), t("new_year", { header: "[image]", body: "Happy" }), t("waiting", { status: "PENDING" }), t("code", { category: "AUTHENTICATION" })]);
  api.waTestSend.mockResolvedValue({ status: "SENT", outboxKey: null });
  render(<WhatsAppTemplateTest />);
  const select = await screen.findByRole("combobox");
  expect([...select.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["diwali_wish", "new_year"]);
  fireEvent.change(screen.getByPlaceholderText("9876543210"), { target: { value: "9876543210" } });
  fireEvent.change(screen.getByLabelText(/Value/), { target: { value: "Asha" } });
  fireEvent.click(screen.getByText("Send test"));
  await waitFor(() => expect(api.waTestSend).toHaveBeenCalledWith({ template: "diwali_wish", language: "en", phone: "9876543210", params: ["Asha"], headerImageKey: "" }));

  fireEvent.change(select, { target: { value: "new_year|en" } });
  expect(screen.getByText("Picture on top of the message")).toBeTruthy();
  expect((screen.getByText("Send test") as HTMLButtonElement).disabled).toBe(true); // no picture chosen yet
});

it("says a Meta code in words", () => {
  expect(whatsAppErrorInWords("Meta code 131026")).toBe("This phone cannot receive it (131026)");
  expect(whatsAppErrorInWords("Meta code 999")).toBe("Meta code 999");
  expect(whatsAppErrorInWords(null)).toBeNull();
});
