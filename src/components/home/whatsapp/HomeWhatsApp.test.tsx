import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DESKTOP_CHATS, PHONE_CHATS } from "./chats";
import { HomeWhatsApp } from "./HomeWhatsApp";
import { nextMoment } from "./useChatPlayer";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useMessages: () => ({}) }));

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
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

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
