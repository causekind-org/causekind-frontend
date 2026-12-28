import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { MissionUpdate } from "@/lib/api";
import { factsFor } from "./causeFacts";
import { DeliveryTimeline, GoesTo, RealImpact, WhyItMatters } from "./MissionProof";
import { PledgeBar } from "./PledgeBar";

vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const prices = [{ amount: 800, text: "one ration kit" }, { amount: 2400, text: "three ration kits" }];
const entry = (id: number, over: Partial<MissionUpdate> = {}): MissionUpdate =>
  ({ id, version: 0, title: `Update ${id}`, note: "", delivered: false, media: [], publishedAt: "2026-12-01", correctedAt: null, ...over });

describe("RealImpact", () => {
  it("names the largest price the amount reaches", () => {
    const { container } = render(<RealImpact prices={prices} amount={1700} />);
    expect(container.textContent).toContain("₹800: one ration kit");
    expect(container.textContent).toContain("Your ₹1,700 a month covers this 2 times.");
    expect(container.querySelectorAll('[data-on="true"]')).toHaveLength(1);
  });
  it("claims nothing for an amount below every price, and renders nothing without prices", () => {
    const { container, rerender } = render(<RealImpact prices={prices} amount={100} />);
    expect(container.querySelector('[data-on="true"]')).toBeNull();
    rerender(<RealImpact prices={[]} amount={100} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("GoesTo", () => {
  it("names the mission and who runs it, and no campaign", () => {
    const { container } = render(<GoesTo title="Food for families" />);
    screen.getByText("Food for families");
    expect(container.textContent).not.toMatch(/campaign/i);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("DeliveryTimeline", () => {
  it("shows three updates first, then all, and badges only delivered ones", () => {
    render(<DeliveryTimeline updates={[entry(4, { delivered: true }), entry(3), entry(2), entry(1)]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByText("Delivered")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Show all updates/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });
  it("shows an update's photos and its video", () => {
    const { container } = render(<DeliveryTimeline updates={[entry(1, { media: [
      { file: null, url: "https://x/a.webp", video: false, alt: "Kits on a table" }, { file: null, url: "https://x/b.mp4", video: true, alt: null }] })]} />);
    screen.getByAltText("Kits on a table");
    expect(container.querySelector("video")?.getAttribute("src")).toBe("https://x/b.mp4");
  });
  it("says plainly when there are none", () => {
    render(<DeliveryTimeline updates={[]} />);
    screen.getByText(/No updates yet/);
  });
});

describe("WhyItMatters", () => {
  it("links each figure to its source and leaves the block out when there are none", () => {
    const { rerender } = render(<WhyItMatters facts={factsFor("food-hunger")} />);
    screen.getByText("35.5%");
    expect(screen.getAllByRole("link", { name: /World Bank/ })).toHaveLength(2);
    rerender(<WhyItMatters facts={[]} />);
    expect(screen.queryByText("Why this matters")).toBeNull();
    screen.getByText("Sahas Charitable Trust");
  });
});

describe("PledgeBar", () => {
  let report: (seen: boolean) => void = () => {};
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: (e: { isIntersecting: boolean }[]) => void) { report = (seen) => cb([{ isIntersecting: seen }]); }
      observe() {} disconnect() {}
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  it("steps aside while the summary card is on screen", () => {
    const ref = createRef<HTMLElement>();
    const onPledge = vi.fn();
    const { container } = render(<><aside ref={ref} /><PledgeBar card={ref} title="Food" total={1000} onPledge={onPledge} /></>);
    const bar = () => container.querySelector("[data-on]")!.getAttribute("data-on");
    expect(bar()).toBe("true");
    act(() => report(true));
    expect(bar()).toBe("false");
    act(() => report(false));
    expect(bar()).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Donate monthly" }));
    expect(onPledge).toHaveBeenCalledOnce();
  });
});
