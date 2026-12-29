import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DESKTOP_CHATS, PHONE_CHATS } from "./chats";
import { HomeWhatsApp } from "./HomeWhatsApp";
import { nextMoment } from "./useChatPlayer";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
const language = vi.hoisted(() => ({ code: "en" }));
vi.mock("next-intl", () => ({ useLocale: () => language.code, useMessages: () => ({}) }));

const LINK = "https://wa.me/917887890208?text=";
let show: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  const callbacks: ((e: { isIntersecting: boolean }[]) => void)[] = [];
  vi.stubGlobal("IntersectionObserver", class {
    constructor(cb: (typeof callbacks)[number]) { callbacks.push(cb); }
    observe() {}
    disconnect() {}
  });
  show = () => act(() => callbacks.forEach((cb) => cb([{ isIntersecting: true }])));
});
afterEach(() => { language.code = "en"; vi.useRealTimers(); vi.unstubAllGlobals(); });

const phone = () => within(screen.getByRole("group", { name: "What would you like to do?" }));

describe("HomeWhatsApp", () => {
  it("opens WhatsApp with the words the bot understands", () => {
    render(<HomeWhatsApp />);
    const sent: [string, string][] = [
      ["Donate", "I want to donate money"], ["Give item", "I want to give an item"],
      ["Get help", "I need help"], ["Talk", "Talk to a human"],
    ];
    for (const [name, words] of sent) {
      fireEvent.click(phone().getByRole("button", { name }));
      expect(screen.getByRole("link", { name: /^(Donate|Give|Get help|Talk) on WhatsApp$/ })).toHaveAttribute("href", LINK + encodeURIComponent(words));
    }
  });

  it("shows the whole chat until it is on screen, then plays it and stops on Pause", () => {
    render(<HomeWhatsApp />);
    const thanks = () => screen.queryAllByText("Thank you, Priya!").length;
    expect(thanks()).toBe(2);
    show();
    act(() => { vi.advanceTimersByTime(0); });
    act(() => { vi.advanceTimersByTime(450); });
    expect(thanks()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.click(screen.getByRole("button", { name: "Pause the sample chat" }));
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(thanks()).toBe(0);
  });

  it.each([
    ["hi", "व्हाट्सएप पर ही मदद दें या पाएं", "व्हाट्सएप", "₹45,000 में से ₹18,000 जुटाए गए"],
    ["hi", "मदद दें या पाएं, सीधे वॉट्सऐप पर", "वॉट्सऐप", "₹45,000 में से 18,000 रुपये जुटाए गए"],
    ["mr", "थेट व्हॉट्सॲपवर मदत करा किंवा मिळवा", "व्हॉट्सॲप", "₹45,000 पैकी ₹18,000 जमा झाले"],
    ["mr", "थेट व्हॉट्सअ‍ॅपवर मदत करा किंवा मिळवा", "व्हॉट्सअ‍ॅप", "₹४५,००० पैकी ₹१८,००० जमा झाले"],
    ["mr", "थेट WhatsApp वर मदत करा किंवा मिळवा", "WhatsApp", "₹45,000 पैकी ₹18,000 जमा झाले"],
  ])("in %s keeps WhatsApp green and the amounts in one sentence: %s", async (code, heading, green, raised) => {
    language.code = code;
    sessionStorage.clear();
    const known: Record<string, string> = {
      "Give or get help, right on WhatsApp": heading, "₹18,000 raised of ₹45,000": raised,
    };
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
      const { texts } = JSON.parse(init.body) as { texts: string[] };
      return new Response(JSON.stringify({ results: texts.map((text) => ({ text: known[text] ?? `${text} `, translated: true })) }));
    }));
    vi.resetModules();
    const { HomeWhatsApp: Fresh } = await import("./HomeWhatsApp");
    render(<Fresh />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings).toHaveLength(2);
    for (const h of headings) {
      expect(h).toHaveTextContent(heading);
      expect(h.querySelector("span")).toHaveTextContent(green);
    }
    expect(screen.getAllByText((_, el) => el?.tagName === "SPAN" && el.textContent === raised)).toHaveLength(2);
  });

  it.each([["computer", DESKTOP_CHATS], ["phone", PHONE_CHATS]])("plays every message of all four %s chats, then starts again", (_, chats) => {
    let now = { chat: 0, shown: 99, phase: "still" as const, next: 0 } as Parameters<typeof nextMoment>[0];
    const finished: number[] = [];
    for (let i = 0; i < 200 && finished.length < 5; i++) {
      now = nextMoment(now, chats)[0];
      if (now.phase === "on" && now.shown === chats[now.chat].length) finished.push(now.chat);
    }
    expect(finished).toEqual([0, 1, 2, 3, 0]);
  });
});
