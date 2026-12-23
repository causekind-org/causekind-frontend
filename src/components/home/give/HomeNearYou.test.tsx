import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import type { PublicItemRequest } from "@/lib/api";
import { HomeNearYou } from "./HomeNearYou";

const need = (id: number, city: string) => ({ id, city, title: "x", category: "Education" }) as PublicItemRequest;
const show = (requests: PublicItemRequest[]) => render(
  <NextIntlClientProvider locale="en" messages={en as never}><HomeNearYou requests={requests} /></NextIntlClientProvider>,
);
// jsdom has no scrollIntoView; the open list keeps its active row in view with it.
Element.prototype.scrollIntoView = vi.fn();

/** Opens the styled city list and picks a city from it. */
const pickCity = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Choose your city" }));
  fireEvent.click(screen.getByRole("option", { name }));
};
const position = (latitude: number, longitude: number) => vi.fn((ok: PositionCallback) => ok({ coords: { latitude, longitude } } as GeolocationPosition));

describe("HomeNearYou", () => {
  beforeEach(() => localStorage.clear());

  it("never asks for location on its own", () => {
    const get = position(19.4, 72.8);
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: get } });
    show([need(1, "Virar")]);
    expect(get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Use my location" }));
    expect(get).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "1 need near Vasai-Virar" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("counts the chosen city, remembers it, and can be changed", () => {
    const { unmount } = show([need(1, "Dombivli"), need(2, "Virar"), need(3, "Pune")]);
    pickCity("Mumbai");
    expect(screen.getByRole("heading", { name: "2 needs near Mumbai" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See them/ })).toHaveAttribute("href", "/requests/city/mumbai");
    unmount();
    show([need(1, "Dombivli")]);
    expect(screen.getByRole("heading", { name: "1 need near Mumbai" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("button", { name: "Choose your city" })).toBeInTheDocument();
    expect(localStorage.getItem("ck-near-city")).toBeNull();
  });

  it("offers all needs and campaigns when nothing is near", () => {
    show([need(1, "Pune")]);
    pickCity("Chennai");
    expect(screen.getByRole("heading", { name: "Nothing near you yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See all needs/ })).toHaveAttribute("href", "/requests");
    expect(screen.getByRole("link", { name: "See campaigns" })).toHaveAttribute("href", "/sahas");
  });

  it("says what to do when location is refused", () => {
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: (_: unknown, no: () => void) => no() } });
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByText(/choose your city/i, { selector: "p" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
