import { act, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import hi from "../../messages/hi.json";
import { OfflineBanner } from "./OfflineBanner";

function setOnline(value: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

afterEach(() => vi.restoreAllMocks());

describe("OfflineBanner", () => {
  it("shows while offline and hides when the connection returns", () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => setOnline(false));
    expect(screen.getByRole("status")).toHaveTextContent("You're offline.");
    act(() => setOnline(true));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is translated from the catalogue", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(
      <NextIntlClientProvider locale="hi" messages={hi}>
        <OfflineBanner />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("आप ऑफ़लाइन हैं।");
  });
});
