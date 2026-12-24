import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MonthlyMission } from "@/lib/api";
import { toMission } from "./missionData";
import { MissionCard } from "./MissionCard";
import { MissionPreview } from "./MissionPage";
import { PledgeHero } from "./PledgeHero";
import { ImpactLine, MonthlyMissions } from "./PledgeSections";
import type { MissionsState } from "./useMonthlyMissions";

const state = vi.hoisted(() => ({ now: {} as unknown }));
vi.mock("./useMonthlyMissions", () => ({ useMonthlyMissions: () => state.now }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/monthly-pledge", useParams: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</>, useLandingTranslation: (t: string) => t }));

const mission = (slug: string, name: string, open = true) => toMission({
  slug, campaignId: 1, name, open, imageUrl: null, imageAlt: null, raised: 0, monthlyDonors: 0, updates: [],
  content: { headline: null, message: null, whoFor: null, whyMonthly: null, amounts: [], prices: [], facts: [], gallery: [], faqs: [] },
} satisfies MonthlyMission);

const show = (now: MissionsState) => { state.now = now; render(<><PledgeHero /><MonthlyMissions /><ImpactLine /></>); };

beforeEach(() => { vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("the monthly pledge page before and after a mission is live", () => {
  it("lists only the live ones: no paused mission, no cause without one", () => {
    show({ status: "ready", missions: [mission("clean-water", "Clean Water", false), mission("food-hunger", "Food & Hunger Relief")] });
    expect(screen.getAllByRole("link", { name: /^Donate monthly to/ }).map((x) => x.getAttribute("aria-label"))).toEqual(["Donate monthly to Food & Hunger Relief"]);
    for (const gone of ["Clean Water", "Elderly Care", "Opening soon"]) expect(screen.queryByText(gone)).toBeNull();
    expect(screen.getByText("Start your pledge")).toBeTruthy();
  });

  it("shows no cause, no form and no pledge button when none is live", () => {
    show({ status: "ready", missions: [mission("clean-water", "Clean Water", false)] });
    expect(screen.getByText("Monthly pledges are not open right now.")).toBeTruthy();
    for (const gone of ["Clean Water", "Donate monthly", "Start your pledge", "monthly missions"]) expect(screen.queryByText(gone)).toBeNull();
  });

  it("names no cause while the list loads, and says so when it fails", () => {
    show({ status: "loading", missions: [] });
    expect(screen.getByText("Loading causes…")).toBeTruthy();
    expect(screen.queryByText("Food & Hunger Relief")).toBeNull();
    cleanup();
    show({ status: "error", missions: [] });
    expect(screen.getByText("We could not load the causes.")).toBeTruthy();
  });
});

describe("a mission's page and card", () => {
  it("never show the amount raised or the number of donors", () => {
    const m = toMission({
      slug: "food-hunger", campaignId: 1, name: "Food & Hunger Relief", open: true, imageUrl: null, imageAlt: null, raised: 5332, monthlyDonors: 26, updates: [],
      content: { headline: null, message: null, whoFor: null, whyMonthly: null, amounts: [], prices: [], facts: [], gallery: [], faqs: [] },
    });
    const { container } = render(<><MissionPreview mission={m} /><MissionCard mission={m} status="ready" /></>);
    expect(container.textContent).toContain("Pledge once, donate every month");
    expect(container.textContent).toContain("Tax Benefits Available");
    expect(container.textContent).not.toMatch(/5,332|26|donors|given so far|raised/);
  });
});
