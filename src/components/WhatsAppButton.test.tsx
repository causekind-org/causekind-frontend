// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";

const { state } = vi.hoisted(() => ({ state: { path: "/", role: null as string | null } }));
vi.mock("@/lib/useSitePathname", () => ({ useSitePathname: () => state.path }));
vi.mock("@/hooks/useAppRouter", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.role ? { role: state.role } : null }) }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));

import { FloatingSupportButton } from "./MobileUI";

beforeEach(() => { state.path = "/"; state.role = null; localStorage.clear(); });
afterEach(cleanup);

const link = () => screen.getByRole("link", { name: "Chat on WhatsApp" });
/** Whether the browser would follow the link. */
const click = (el: HTMLElement) => { const e = createEvent.click(el); fireEvent(el, e); return !e.defaultPrevented; };

it("opens our WhatsApp chat with Hi typed, in one tap and with no menu", () => {
  render(<FloatingSupportButton />);
  expect(link().getAttribute("href")).toBe("https://wa.me/917887890208?text=Hi");
  expect(link().getAttribute("target")).toBe("_blank");
  expect(screen.queryByText("getSupport")).toBeNull();
  expect(click(link())).toBe(true);
});

it("dragging it does not open WhatsApp, and the next tap does", () => {
  render(<FloatingSupportButton />);
  fireEvent.pointerDown(link(), { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 160, clientY: 160 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 160, clientY: 160 });
  expect(click(link())).toBe(false);
  fireEvent.pointerDown(link(), { button: 0, pointerId: 2, clientX: 160, clientY: 160 });
  fireEvent.pointerUp(window, { pointerId: 2, clientX: 160, clientY: 160 });
  expect(click(link())).toBe(true);
});

it("stays off payment pages and the admin console", () => {
  state.path = "/sahas/food/donate";
  const { rerender } = render(<FloatingSupportButton />);
  expect(screen.queryByRole("link")).toBeNull();
  state.path = "/"; state.role = "SUPER_ADMIN";
  rerender(<FloatingSupportButton />);
  expect(screen.queryByRole("link")).toBeNull();
});
