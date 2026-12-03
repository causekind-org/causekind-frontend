import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { LoadWhenNear } from "./LoadWhenNear";

vi.mock("@/lib/gsapLoader", () => ({ refreshScrollTrigger: vi.fn() }));

type Cb = (entries: { isIntersecting: boolean }[]) => void;
let fire: Cb | null = null;
const original = globalThis.IntersectionObserver;

function mockObserver() {
  globalThis.IntersectionObserver = class {
    constructor(cb: Cb) { fire = cb; }
    observe() {}
    disconnect() {}
    unobserve() {}
    takeRecords() { return []; }
  } as unknown as typeof IntersectionObserver;
}

afterEach(() => { globalThis.IntersectionObserver = original; fire = null; });

describe("LoadWhenNear", () => {
  it("holds the space and renders nothing until the visitor scrolls near", () => {
    mockObserver();
    const { container } = render(<LoadWhenNear name="t-gallery" minHeight="600px"><p>Gallery</p></LoadWhenNear>);
    expect(screen.queryByText("Gallery")).toBeNull();
    expect((container.firstChild as HTMLElement).style.minHeight).toBe("600px");

    act(() => fire?.([{ isIntersecting: true }]));
    expect(screen.getByText("Gallery")).toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.minHeight).toBe("");
  });

  it("stays loaded when it remounts later in the visit", () => {
    mockObserver();
    const first = render(<LoadWhenNear name="t-sticky" minHeight="600px"><p>Sticky</p></LoadWhenNear>);
    act(() => fire?.([{ isIntersecting: true }]));
    first.unmount();
    render(<LoadWhenNear name="t-sticky" minHeight="600px"><p>Sticky</p></LoadWhenNear>);
    expect(screen.getByText("Sticky")).toBeInTheDocument();
  });

  it("renders straight away where IntersectionObserver is missing", () => {
    // @ts-expect-error simulate an old browser
    delete globalThis.IntersectionObserver;
    render(<LoadWhenNear name="t-reviews" minHeight="600px"><p>Reviews</p></LoadWhenNear>);
    expect(screen.getByText("Reviews")).toBeInTheDocument();
  });
});
