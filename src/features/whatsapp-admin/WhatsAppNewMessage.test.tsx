// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ waLatestIncoming: vi.fn(), waMetaTemplates: vi.fn() }));
vi.mock("@/lib/api", () => api);
const toast = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast }));

import { useWhatsAppMessageAlert } from "./useWhatsAppMessageAlert";
import { soundForWhatsAppNotice } from "./whatsAppMessageSound";
import { WhatsAppSentTemplate, useWhatsAppTemplateTexts, whatsAppTemplatePreview } from "./WhatsAppSentTemplate";
import type { WhatsAppSentTemplateInfo } from "@/lib/api";

const played = vi.fn();
class FakeAudio {
  currentTime = 0;
  destination = {};
  constructor() { played(); }
  createOscillator() { return { type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start() {}, stop() {} }; }
  createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }; }
  close() { return Promise.resolve(); }
}

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); vi.stubGlobal("AudioContext", FakeAudio); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("sound for a new WhatsApp message", () => {
  function Admin({ inInbox }: { inInbox: boolean }) { useWhatsAppMessageAlert(inInbox, () => {}); return null; }
  const poll = () => act(async () => { await vi.advanceTimersByTimeAsync(5000); });

  it("sounds for a message that arrives after opening, not for the ones already there", async () => {
    api.waLatestIncoming.mockResolvedValue({ id: 10, from: "Asha" });
    render(<Admin inInbox={false} />);
    await poll();
    expect(played).not.toHaveBeenCalled();

    api.waLatestIncoming.mockResolvedValue({ id: 11, from: "+919876543210" });
    await poll();
    await poll();
    expect(played).toHaveBeenCalledTimes(1);
    expect(toast.mock.calls[0][0]).toBe("New WhatsApp message from 9876543210");
  });

  it("only sounds, without a pop-up, while the inbox is on screen", async () => {
    api.waLatestIncoming.mockResolvedValue({ id: 0, from: null });
    render(<Admin inInbox />);
    await poll();
    api.waLatestIncoming.mockResolvedValue({ id: 1, from: "Asha" });
    await poll();
    expect(played).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("the bell sounds once per message, and stays quiet while the WhatsApp admin already does it", async () => {
    const at = Date.now() + 1000;
    soundForWhatsAppNotice({ id: "n-1", title: "New WhatsApp message", receivedAt: 5 });
    expect(played).not.toHaveBeenCalled();
    soundForWhatsAppNotice({ id: "n-2", title: "New WhatsApp message", receivedAt: at });
    soundForWhatsAppNotice({ id: "n-2", title: "New WhatsApp message", receivedAt: at });
    expect(played).toHaveBeenCalledTimes(1);

    api.waLatestIncoming.mockResolvedValue({ id: 1, from: null });
    const { unmount } = render(<Admin inInbox />);
    soundForWhatsAppNotice({ id: "n-2", title: "2 new WhatsApp messages", receivedAt: at });
    expect(played).toHaveBeenCalledTimes(1);
    unmount();
    soundForWhatsAppNotice({ id: "n-2", title: "3 new WhatsApp messages", receivedAt: at });
    expect(played).toHaveBeenCalledTimes(2);
  });
});

describe("a sent template in the inbox", () => {
  function Bubble({ sent }: { sent: WhatsAppSentTemplateInfo }) {
    const texts = useWhatsAppTemplateTexts(true);
    return <><WhatsAppSentTemplate sent={sent} texts={texts} /><p data-testid="row">{whatsAppTemplatePreview(sent, texts)}</p></>;
  }
  const show = async (sent: WhatsAppSentTemplateInfo) => { render(<Bubble sent={sent} />); await act(async () => {}); };

  it("says so when Meta cannot be reached", async () => {
    api.waMetaTemplates.mockRejectedValue(new Error("no"));
    await show({ name: "donation_thank_you", params: ["Asha", "Meals"] });
    expect(screen.getByText("The message text could not be loaded from Meta.")).toBeTruthy();
    expect(screen.getByTestId("row").textContent).toBe("Template: donation_thank_you");
  });

  it("shows the wording with its values, and dots for a value we did not keep", async () => {
    const t = { id: "1", language: "en", category: "UTILITY", status: "APPROVED", header: null, footer: "CauseKind", buttonDetails: [{ type: "QUICK_REPLY", text: "Menu" }] };
    api.waMetaTemplates.mockResolvedValue([
      { ...t, name: "donation_thank_you", language: "hi", body: "Hindi" },
      { ...t, name: "donation_thank_you", body: "Dear {{1}},\nthank you for {{2}}." },
      { ...t, name: "verify_phone_code", body: "{{1}} is your code." }]);
    await show({ name: "donation_thank_you", params: ["Asha", "Meals"] });
    expect(screen.getByTestId("row").textContent).toBe("Dear Asha, thank you for Meals.");
    expect(screen.getByText("CauseKind")).toBeTruthy();
    expect(screen.getByText("Menu")).toBeTruthy();
    cleanup();
    await show({ name: "verify_phone_code", params: null });
    expect(screen.getByTestId("row").textContent).toBe("••• is your code.");
    cleanup();
    await show({ name: "gone", params: [] });
    expect(screen.getByText(/no longer at Meta/)).toBeTruthy();
  });
});
