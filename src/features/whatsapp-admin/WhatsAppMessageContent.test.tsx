// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/api", () => ({ waMetaTemplates: vi.fn() }));

import type { WhatsAppChatLine } from "@/lib/api";
import { WhatsAppMessageContent } from "./WhatsAppMessageContent";

const line = (x: Partial<WhatsAppChatLine>): WhatsAppChatLine => ({ id: 1, direction: "IN", type: "text", body: null, at: "2026-12-26T06:00:00Z", ...x });
const show = (m: WhatsAppChatLine, all: WhatsAppChatLine[] = []) =>
  render(<WhatsAppMessageContent message={m} all={[...all, m]} texts={{ state: "ready", byName: new Map() }} />).container;

afterEach(cleanup);

describe("what the inbox shows for each kind of message", () => {
  it("shows the emoji of a reaction and the message it is about", () => {
    const thanks = line({ id: 7, direction: "OUT", body: "Thank you, Asha" });
    expect(show(line({ id: 8, type: "reaction", body: "Reacted ❤️", replyTo: 7 }), [thanks]).textContent)
      .toBe("CauseKind: Thank you, AshaReacted ❤️");
  });

  it("says so for old reactions, and when the message is no longer in the chat", () => {
    expect(show(line({ type: "reaction", body: "[reaction]" })).textContent).toContain("not saved at that time");
    expect(show(line({ type: "reaction", body: "Reacted 👍", replyTo: 0 })).textContent).toBe("An earlier messageReacted 👍");
  });

  it("plays a voice note and shows a photo with its caption", () => {
    expect(show(line({ type: "audio", body: "[Voice note]", audioUrl: "https://f/a.ogg" })).querySelector("audio")?.src).toBe("https://f/a.ogg");
    expect(show(line({ type: "image", body: "[Photo] my table", photoUrl: "https://f/p.jpg" })).textContent).toBe("my table");
    expect(screen.getByAltText("Photo sent on WhatsApp")).toBeTruthy();
  });

  it("links a file by its name and a location to the map", () => {
    const doc = show(line({ type: "document", body: "[Document] list.xlsx\nplease check", photoUrl: "https://f/d.xlsx" }));
    expect(doc.querySelector("a")?.textContent?.trim()).toBe("list.xlsx");
    expect(doc.textContent).toContain("please check");
    const pin = show(line({ type: "location", body: "18.52,73.85\nShaniwar Wada" }));
    expect(pin.querySelector("a")?.getAttribute("href")).toBe("https://www.google.com/maps?q=18.52,73.85");
    expect(pin.textContent).toContain("Shaniwar Wada");
  });

  it("shows the picture a campaign was sent with", () => {
    const t = { name: "new_year", params: [], mediaUrl: "https://f/ny.jpg", mediaKind: "IMAGE" as const };
    show(line({ direction: "OUT", type: "template", template: t }));
    expect((screen.getByAltText("Picture on top of this message") as HTMLImageElement).src).toBe("https://f/ny.jpg");
  });

  it("says when a file could not be kept", () => {
    expect(show(line({ type: "video", body: "[video]" })).textContent).toContain("was not saved here");
  });
});
