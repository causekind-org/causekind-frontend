import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mission } from "./missionData";
import { PledgeCheckout } from "./PledgeCheckout";

const api = vi.hoisted(() => ({ pledge: vi.fn(), view: vi.fn() }));
vi.mock("@/lib/api", () => ({ ApiError: class extends Error {}, monthlyMissions: { pledge: api.pledge }, monthlyGifts: { view: api.view } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/monthly-pledge/checkout", useParams: () => ({}), useSearchParams: () => new URLSearchParams("amount=500") }));
vi.mock("@/components/LandingTranslation", () => ({ LandingText: ({ children }: { children: React.ReactNode }) => <>{children}</>, useLandingTranslation: (t: string) => t }));
vi.mock("@/components/AppLink", () => ({ default: (props: React.ComponentProps<"a">) => <a {...props} /> }));

const mission = { slug: "food-hunger", title: "Food", thanks: "Thanks", state: "open", amounts: [500], prices: [], image: null, whyMonthly: "" } as unknown as Mission;
const fbq = vi.fn();
const gtag = vi.fn();
const clarity = vi.fn();
let options: { handler: () => void };
let failed: () => void;

const meta = (name: string) => fbq.mock.calls.filter((c) => c[2] === name);
const ga = (name: string) => gtag.mock.calls.filter((c) => c[1] === name);

/** Fills the form as a guest and approves the review: ₹500 + the usual 5% support = ₹525 a month. */
async function openRazorpay() {
  const { container } = render(<PledgeCheckout mission={mission} status="ready" options={[mission]} />);
  const fill = (id: string, value: string) => fireEvent.change(container.querySelector(`#pf-${id}`)!, { target: { value } });
  fill("name", "Asha Rao"); fill("phone", "9876543210"); fill("email", "asha@example.com");
  fill("address", "12 Station Road, Vasai"); fill("pin", "401202");
  fireEvent.submit(container.querySelector("form")!);
  fireEvent.click(container.querySelector("#pf-consent")!);
  await act(async () => { fireEvent.submit(container.querySelector("form")!); await vi.advanceTimersByTimeAsync(0); });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  api.pledge.mockResolvedValue({ giftId: 42, subscriptionId: "sub_1", razorpayKeyId: "k", amount: 500, manageToken: "tok" });
  vi.stubGlobal("scrollTo", vi.fn());
  Object.assign(window, {
    fbq, gtag, clarity, dataLayer: [],
    Razorpay: class { constructor(o: typeof options) { options = o; } open() {} on(_: string, cb: () => void) { failed = cb; } },
  });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("monthly pledge tracking", () => {
  it("reports checkout when Razorpay opens, and one conversion only once the server says ACTIVE", async () => {
    await openRazorpay();
    expect(meta("InitiateCheckout")).toHaveLength(1);
    expect(ga("begin_checkout")).toHaveLength(1);

    api.view.mockResolvedValueOnce({ status: "CREATED", chargesCount: 0 }).mockResolvedValue({ status: "ACTIVE", chargesCount: 1 });
    await act(async () => { options.handler(); await vi.advanceTimersByTimeAsync(0); });
    expect(meta("Subscribe")).toHaveLength(0);
    expect(ga("purchase")).toHaveLength(0);

    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(meta("Subscribe")).toHaveLength(1);
    expect(meta("Donate")).toHaveLength(1);
    expect(meta("Donate")[0][3]).toMatchObject({ value: 525, currency: "INR" });
    expect(ga("purchase")).toHaveLength(1);
    expect(ga("purchase")[0][2]).toMatchObject({ value: 525, currency: "INR", transaction_id: "ck-monthly-42" });
    expect(ga("monthly_pledge_success")).toHaveLength(1);
    expect(clarity).toHaveBeenCalledWith("event", "monthly_pledge_success");
    expect((window as unknown as { dataLayer: { event?: string }[] }).dataLayer.filter((e) => e.event === "monthly_pledge_success")).toHaveLength(1);
    // Never a donor's details.
    expect(JSON.stringify([fbq.mock.calls, gtag.mock.calls, clarity.mock.calls])).not.toMatch(/asha|9876543210|401202/i);
  });

  it("does not count an unconfirmed pledge as a conversion", async () => {
    await openRazorpay();
    api.view.mockResolvedValue({ status: "CREATED", chargesCount: 0 });
    await act(async () => { options.handler(); await vi.advanceTimersByTimeAsync(60000); });
    expect(ga("monthly_pledge_pending")).toHaveLength(1);
    expect(ga("purchase")).toHaveLength(0);
    expect(meta("Donate")).toHaveLength(0);
    expect(screen.getByText(/We're confirming your pledge/)).toBeTruthy();
  });

  it("reports a failed payment without a conversion", async () => {
    await openRazorpay();
    act(() => failed());
    expect(ga("monthly_pledge_failed")).toHaveLength(1);
    expect(ga("purchase")).toHaveLength(0);
  });
});
