// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ waAnalytics: vi.fn() }));
vi.mock("@/lib/api", () => api);

import type { WhatsAppAnalytics } from "@/lib/api";
import { WhatsAppAnalyticsPanel, whatsAppAnalyticsDays } from "./WhatsAppAnalyticsPanel";

const data = (x: Partial<WhatsAppAnalytics> = {}): WhatsAppAnalytics => ({
  from: "2026-12-24", to: "2026-12-26", freeUsed: 320, freeLimit: 1000, asOf: "2026-12-26T07:00:00Z", problem: null,
  traffic: [{ date: "2026-12-24", sent: 20, delivered: 19, received: 12 }],
  priced: [
    { date: "2026-12-24", category: "SERVICE", freeService: 3, freeEntry: 0, paid: 10, cost: 1.15 },
    { date: "2026-12-26", category: "UTILITY", freeService: 0, freeEntry: 0, paid: 6, cost: 0.69 }],
  templates: [{ date: "2026-12-26", name: "donation_thank_you", delivered: 11, read: 7 }], ...x,
});

beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("WhatsApp Reports insights", () => {
  it("gives quiet days a row of zeros and adds categories up", () => {
    const days = whatsAppAnalyticsDays(data());
    expect(days.map((d) => d.delivered.total)).toEqual([13, 0, 6]);
    expect(days[0].free.total).toBe(3);
    expect(days[0].cost.service).toBeCloseTo(1.15);
  });

  it("shows charges, free replies and the read rate", async () => {
    api.waAnalytics.mockResolvedValue(data());
    const { container } = render(<WhatsAppAnalyticsPanel />);
    expect(await screen.findByText("₹1.84", { selector: "span" })).toBeTruthy();
    expect(container.textContent).toContain("320 of 1,000 used");
    fireEvent.click(screen.getByText("Performance overview"));
    expect(screen.getAllByText("64%").length).toBeGreaterThan(0);
  });

  it("says why Meta's numbers are missing but keeps our own", async () => {
    api.waAnalytics.mockResolvedValue(data({ priced: [], traffic: [], freeUsed: null, problem: "Could not reach Meta. Try again in a minute." }));
    render(<WhatsAppAnalyticsPanel />);
    expect((await screen.findByRole("alert")).textContent).toContain("Could not reach Meta");
    fireEvent.click(screen.getByText("Performance overview"));
    expect(screen.getAllByText("64%").length).toBeGreaterThan(0);
  });
});
