import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { FEATURES } from "@/lib/features";

// HomeClient renders the whole landing tree; under parallel load a render can pass 5 s.
vi.setConfig({ testTimeout: 20000 });

/**
 * The donor/donee signup pathways are guest-only.
 *
 * <p>The bug this guards: `HomeClient` rendered `AudiencePathwaysSection`
 * unconditionally, so a signed-in donor was shown "Join as a donor" on the home
 * page. It also has to hold in two places at once — the page keeps a
 * `hidden lg:block` tree and an `lg:hidden` tree, and a component placed in one
 * is simply absent from the other, so fixing one occurrence leaves the other
 * broken on the layout nobody happened to be testing in.
 *
 * <p><b>Rendered rather than source-scanned.</b> `HomeClient` pulls in a dozen
 * sibling sections, next-intl, and two API calls, so the sibling sections are
 * stubbed — but the component under test is the real
 * `AudiencePathwaysSection`, and `useTranslations` resolves against the real
 * `messages/en.json` (vitest.setup.ts). The assertions are therefore on copy a visitor actually
 * reads, not on an identifier a stub happened to carry.
 *
 * <p>The loading case is the one worth keeping. `useAuth` begins with no user
 * and only then restores the session from storage, so a `!user` check passes
 * during hydration and flashes guest signup CTAs at someone already signed in.
 *
 * <p>The gate is `isRestoring`, NOT `isLoading`. `isLoading` stays true for a
 * guest until `/users/me` answers over a deliberately cold pool, and gating on
 * it made a guest watch the whole page rearrange seconds after load. These
 * cases set both flags so a regression in either direction fails here.
 */

// ── Auth, the thing actually under test ──────────────────────────────────────

const authState = {
  user: null as { email: string; role: string } | null,
  isLoading: true,
  isRestoring: true,
};

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => authState,
}));

// HomeClient renders NewRequestLink CTAs, which need the gate provider the root
// layout supplies. These cases are about which pathways appear, not the gate.
vi.mock("@/hooks/useNeedProfileGate", () => ({
  useNeedProfileGate: () => ({ requestAccess: async () => true, checking: false }),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock("@/hooks/useDynamicTranslation", () => ({
  useDynamicTranslation: (value: string | null) => value,
  TranslatedText: ({ text }: { text?: string }) => <>{text ?? ""}</>,
}));

// ── The landing page's other sections ────────────────────────────────────────
// Stubbed because they are siblings of the subject, not the subject. Each one
// would otherwise drag in carousels, WebGL and its own data.

vi.mock("@/lib/api", () => ({
  getMyProfile: vi.fn().mockResolvedValue(null),
  getItemRequests: vi.fn().mockResolvedValue([]),
  getMyItemRequests: vi.fn().mockResolvedValue([]),
  getNgoDrives: vi.fn().mockResolvedValue([]),
  getInKindStats: vi.fn().mockResolvedValue({ verifiedHandovers: 0 }),
  // The guest home now leads with live fundraisers (HomeFundraisers).
  fundraisers: { live: vi.fn().mockResolvedValue([]) },
}));

// A gsap phone film; the new home shows it, and nothing here depends on it.
vi.mock("@/components/PhoneAnimationSection", () => ({ PhoneAnimationSection: () => null }));
vi.mock("@/components/Reveal", () => ({
  Reveal: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/CampaignCarousel", () => ({ LatestActiveCampaignsSection: () => null }));
vi.mock("@/components/BeTheChangeSection", () => ({ BeTheChangeSection: () => null }));
vi.mock("@/components/ComingSoonMagnets", () => ({ ComingSoonMagnets: () => null }));
vi.mock("@/components/IndependenceDayStrip", () => ({ IndependenceDayStrip: () => null }));
vi.mock("@/components/home/HeroSection", () => ({ HeroSection: () => null }));
// Loads its faces through next/font, which does not run under Vitest.
vi.mock("@/components/home/supportGallery/SupportGallery", () => ({ SupportGallery: () => null }));
vi.mock("@/components/home/whatIsCauseKind/WhatIsCauseKind", () => ({ WhatIsCauseKind: () => null }));
vi.mock("@/components/home/StatsBars", () => ({
  DesktopStatsBar: () => null,
  LiveTicker: () => null,
}));
vi.mock("@/components/home/WhatWeProvideSection", () => ({ WhatWeProvideSection: () => null }));
vi.mock("@/components/home/CTASection", () => ({ CTASection: () => null }));
// WebGL: `ogl` touches window on import and the section loads it through
// next/dynamic with ssr:false. Nothing here depends on what it draws.
vi.mock("@/components/LightRays", () => ({ default: () => null }));

// gsap-driven chrome from the cinematic landing: stubbed so no ScrollTrigger sync
// interval or animation timer starts and outlives this file.
// Every gsap call (to, timeline, matchMedia().add, context().revert, …) is a no-op
// that returns another no-op, so sections can chain whatever they like.
vi.mock("gsap", () => {
  const noop: unknown = new Proxy(function () {}, { get: () => noop, apply: () => noop });
  return { gsap: noop, default: noop };
});
vi.mock("gsap/ScrollTrigger", () => {
  const noop: unknown = new Proxy(function () {}, { get: () => noop, apply: () => noop });
  return { ScrollTrigger: noop, default: noop };
});
vi.mock("@/components/SmoothScroll", () => ({ SmoothScroll: () => null, getLenis: () => null }));
vi.mock("@/components/cinematic/HeroFilm", () => ({
  HeroFilm: ({ hero }: { hero: React.ReactNode }) => <>{hero}</>,
}));

import HomeClient from "./HomeClient";

/**
 * Renders and lets the page's own effects settle.
 *
 * <p>The signed-in branch fetches the profile on mount, so its `setState`
 * lands a microtask after `render` returns. Without the flush every
 * authenticated case logs an act(...) warning — noise that would sit in the
 * suite output forever and train everyone to ignore the next real one.
 */
async function renderHome() {
  const result = render(
    <HomeClient
      initialCampaigns={[]}
      initialStats={null}
      initialActivity={[]}
      initialItemRequests={[]}
    />,
  );
  await act(async () => {});
  return result;
}

const donorCtas = () => screen.queryAllByText(/join as a donor/i);
const doneeCtas = () => screen.queryAllByText(/join as a donee/i);
const guestJoinAnchors = () => document.querySelectorAll('[data-tour="guest-join"]');
const headings = () => screen.queryAllByText(/whichever side you're on/i);
let intersectMobileTail = true;
const tailObservers = new Map<Element, () => void>();

beforeEach(() => {
  // These cases describe the earlier home, still there behind NEXT_PUBLIC_NEW_HOME="false".
  // The home people see today has its own cases at the end of this file.
  FEATURES.newHome = false;
  intersectMobileTail = true;
  tailObservers.clear();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(private callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      if (!target.hasAttribute("data-mobile-tail-ready")) return;
      const enter = () => this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      tailObservers.set(target, enter);
      if (intersectMobileTail) enter();
    }
    unobserve() {}
    disconnect() {}
  });
  authState.user = null;
  authState.isLoading = true;
  authState.isRestoring = true;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("leaves the distant mobile tail unmounted until it approaches the viewport", async () => {
  intersectMobileTail = false;
  authState.isRestoring = false;
  await renderHome();
  const tail = document.querySelector('[data-mobile-tail-ready="false"]');
  expect(tail).not.toBeNull();
  expect(tail!.children).toHaveLength(0);
  await act(async () => tailObservers.get(tail!)!());
  expect(tail).toHaveAttribute("data-mobile-tail-ready", "true");
  expect(tail!.children.length).toBeGreaterThan(0);
});

describe("while auth is still resolving", () => {
  it("renders no guest signup pathway at all", async () => {
    authState.isRestoring = true;
    authState.user = null;

    await renderHome();

    // Fails closed. `user` is null here too, so a `!user` check would pass and
    // show a signed-in visitor "Join as a donor" for the length of hydration.
    expect(headings()).toHaveLength(0);
    expect(donorCtas()).toHaveLength(0);
    expect(doneeCtas()).toHaveLength(0);
    expect(guestJoinAnchors()).toHaveLength(0);
  });
});

describe("a guest, once auth has resolved", () => {
  beforeEach(() => {
    authState.isLoading = false;
    authState.isRestoring = false;
    authState.user = null;
  });

  it("sees both pathways", async () => {
    await renderHome();

    expect(headings().length).toBeGreaterThan(0);
    expect(donorCtas().length).toBeGreaterThan(0);
    expect(doneeCtas().length).toBeGreaterThan(0);
  });

  /**
   * The mobile tree stopped rendering `AudiencePathwaysSection` when the Doors
   * spine took its job at the top of that column — see `MobileDoors`. Rendering
   * both would put the same two signup CTAs on the page twice.
   *
   * So the section is now desktop-only, and the thing that must exist in BOTH
   * trees is the guest's way in, not this particular component. Both halves are
   * asserted here so a regression that drops either one still fails.
   */
  // The pathways section was replaced by the final "choose your path" CTA in the
  // landing redesign (198fdfb), which is rendered once in each tree on purpose.
  it("gives the guest the join CTA once in each tree (desktop and mobile)", async () => {
    await renderHome();

    expect(headings()).toHaveLength(2);
  });

  it("gives a guest both doors on mobile, without duplicating the desktop CTAs", async () => {
    await renderHome();

    // One from the desktop pathways section, one from the mobile doors.
    expect(donorCtas()).toHaveLength(2);
    expect(doneeCtas()).toHaveLength(2);
  });

  it("puts the guest tour anchor on the mobile instance only", async () => {
    await renderHome();

    // `document.querySelector` returns the first match, and the desktop copy
    // reports a zero rect while hidden — two anchors would collapse the tour
    // spotlight onto the invisible one.
    expect(guestJoinAnchors()).toHaveLength(1);
  });
});

describe("an authenticated user", () => {
  const roles = ["DONOR", "DONEE", "ADMIN", "SUPER_ADMIN", "ROLE_DONOR"];

  for (const role of roles) {
    it(`sees no guest signup pathway as ${role}`, async () => {
      authState.isLoading = false;
    authState.isRestoring = false;
      authState.user = { email: "someone@example.invalid", role };

      await renderHome();

      expect(headings()).toHaveLength(0);
      expect(donorCtas()).toHaveLength(0);
      expect(doneeCtas()).toHaveLength(0);
      expect(guestJoinAnchors()).toHaveLength(0);
    });
  }

  it("hides it for a role nobody has thought of yet", async () => {
    // The condition is "authenticated at all", not a list of role strings —
    // roles circulate both bare and `ROLE_`-prefixed, and a per-role check
    // would start leaking signup CTAs the day a new one is added.
    authState.isLoading = false;
    authState.isRestoring = false;
    authState.user = { email: "someone@example.invalid", role: "PARTNER_LIAISON" };

    await renderHome();

    expect(headings()).toHaveLength(0);
    expect(donorCtas()).toHaveLength(0);
  });

  it("removes it from the DOM rather than hiding it visually", async () => {
    authState.isLoading = false;
    authState.isRestoring = false;
    authState.user = { email: "someone@example.invalid", role: "DONOR" };

    const { container } = await renderHome();

    // A CSS/aria-hidden approach would leave the CTAs reachable by anything
    // that reads the DOM directly — including the tour's querySelector.
    expect(container.textContent).not.toMatch(/join as a donor/i);
    expect(container.querySelector('[data-tour="guest-join"]')).toBeNull();
  });
});

describe("the new home (what people see today)", () => {
  beforeEach(() => {
    FEATURES.newHome = true;
    authState.isLoading = false;
    authState.isRestoring = false;
  });

  const link = (name: RegExp) => screen.getByRole("link", { name });

  it("sends a guest through login before listing an item or posting a need", async () => {
    await renderHome();
    expect(link(/list item privately/i)).toHaveAttribute("href", expect.stringMatching(/^\/login\?/));
    expect(link(/post a need/i)).toHaveAttribute("href", expect.stringMatching(/^\/login\?/));
  });

  it("takes a signed-in donor straight there, with no login link", async () => {
    authState.user = { email: "someone@example.invalid", role: "DONOR" };
    const { container } = await renderHome();
    expect(link(/list item privately/i)).toHaveAttribute("href", "/items/new");
    expect(container.querySelector('a[href^="/login"], a[href^="/register"]')).toBeNull();
  });

  it("gives a signed-in donee their own closing card, and nobody else's needs", async () => {
    authState.user = { email: "someone@example.invalid", role: "DONEE" };
    const { container } = await renderHome();
    expect(link(/post your first need/i)).toHaveAttribute("href", "/requests/new");
    expect(screen.queryByRole("link", { name: /list item privately/i })).toBeNull();
    expect(container.querySelector('a[href^="/login"], a[href^="/register"]')).toBeNull();
  });
});
