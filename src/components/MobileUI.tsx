"use client";
import { isDriveGiveFormPath } from "@/lib/driveFlowPaths";
import { LandingText, LandingAttributes } from "@/components/LandingTranslation";


import Link from "@/components/AppLink";
import { useRouter } from "@/hooks/useAppRouter";
// Visitor path without the internal /en segment, so server and client agree (React #418).
import { useSitePathname as usePathname } from "@/lib/useSitePathname";
import { Home, LayoutDashboard, Megaphone, ClipboardList, User, MessageCircle, X, Mail, Phone, Plus, type LucideIcon } from "lucide-react";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useLocale, useTranslations } from "next-intl";
import { FEATURES } from "@/lib/features";
import { usesGivingHome } from "@/lib/givingHome";
import { buildSupportGmailUrl, DEFAULT_SUPPORT_GMAIL_URL } from "@/lib/utils";
import { useDraggableBubble } from "@/hooks/useDraggableBubble";
import { RequestNudge } from "@/components/RequestNudge";
import { scrollToTop } from "@/lib/scrollToTop";
import GlassSurface from "@/components/GlassSurface";
import { useImmersiveNav } from "@/hooks/useImmersiveNav";

/* ─── Mobile bottom nav ─────────────────────────────────────────── */
type MobileNavItem = {
  href: string;
  icon: LucideIcon;
  label: string;
};

export function MobileBottomNav() {
  const warmedRoutes = useRef(new Map<string, number>());
  const t = useTranslations("mobileNav");
  const navT = useTranslations("nav");
  const dashboardT = useTranslations("dashboard");
  const locale = useLocale();
  const isRtl = locale === "ar" || locale === "ur";
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragPointerId = useRef<number | null>(null);
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [dragPosition, setDragPosition] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  // Shared with SiteBottomBlur, so the two bottom-anchored elements agree about
  // when the footer is near and leave/return together instead of drifting.
  // The landing film owns the whole screen while it plays; the dock parks
  // exactly as it does near the footer.
  const immersive = useImmersiveNav();
  // Auth pages are short enough for the footer to be visible immediately.
  // Keep their navigation available, including on locale-prefixed URLs.
  const routeWithoutLocale = pathname.replace(new RegExp(`^/${locale}(?=/|$)`), "") || "/";
  const isAuthPage = /^\/(login|register)\/?$/.test(routeWithoutLocale);
  // Always visible on every page (owner, 2026-12-01): it no longer hides near the
  // footer. Only the full-screen landing film still parks it.
  const parked = !isAuthPage && immersive;

  // Centre + button — smart routing based on feature flag + role
  const centerHref = FEATURES.money
    ? "/donate"
    : user?.role === "DONOR"
      ? "/items/new"
      : user?.role === "DONEE"
        ? "/requests/new"
        : "/register";
  const centerLabel = FEATURES.money
    ? t("donateNow")
    : user?.role === "DONOR"
      ? dashboardT("listItem")
      : user?.role === "DONEE"
        ? dashboardT("requestItem")
        : navT("signUp");

  const role = user?.role?.replace(/^ROLE_/, "");
  const dashboardHref = role === "SUPER_ADMIN" || role === "ADMIN" ? "/admin/dashboard"
    : role === "NGO" || role === "NGO_PARTNER" ? "/dashboard/ngo"
    : "/dashboard";

  function warmDockRoute(href: string) {
    // Deliberate intent only: never restore the old viewport-wide prefetch fanout.
    if (href === routeWithoutLocale) return;
    const connection = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (connection.connection?.saveData) return;
    const key = `${user?.email ?? "guest"}:${href}`;
    const now = performance.now();
    if (now - (warmedRoutes.current.get(key) ?? -Infinity) < 30_000) return;
    warmedRoutes.current.set(key, now);
    router.prefetch(href);
  }

  const items: MobileNavItem[] = [
    { href: "/", icon: Home, label: t("home") },
    ...(FEATURES.money
      ? [{ href: "/campaigns", icon: Megaphone, label: t("campaigns") }]
      : []),
    // Signed-in donors and donees don't get the centre "+". For a donee it pointed
    // at /requests/new, which the Requests tab already covers (isActive() treats
    // /requests/* as Requests, so both entries lit the same tab). Removed for
    // donors too on request, leaving Home / Requests / Profile for both roles.
    //
    // Logged-out visitors don't get it either, also on request. It used to be
    // their sign-up call to action, but the Profile tab already routes a guest
    // to /login, so the bar keeps a route into auth without spending a quarter
    // of it on a second one. Guests now see the same Home / Requests / Profile
    // as everyone else.
    //
    // Note for whoever flips FEATURES.money back on: with money enabled this
    // entry becomes "Donate now" rather than "Sign up", and a guest arguably
    // should see that. Revisit this condition then rather than assuming it
    // still says what you want.
    ...(!user || user.role === "DONEE" || user.role === "DONOR" || user.role === "NGO_PARTNER" || user.role === "NGO"
      ? []
      : [{ href: centerHref, icon: Plus, label: centerLabel }]),
    // Requests is public now — browsing needs no account, only offering does.
    // This used to be gated on `user`, so a logged-out visitor had no route to
    // the board from the bottom bar at all: the destination was reachable from
    // the desktop navbar and simply missing on a phone, which is where most
    // guests arrive.
    { href: "/requests", icon: ClipboardList, label: t("requests") },
    ...(user ? [{ href: dashboardHref, icon: LayoutDashboard, label: navT("dashboard") }] : []),
    { href: user ? "/profile" : "/login", icon: User, label: t("profile") },
  ];

  const isActive = (href: string) => {
    if (href === "/") return routeWithoutLocale === "/";
    // Dashboard and Profile are separate tabs; only the matching one lights up.
    return routeWithoutLocale === href || routeWithoutLocale.startsWith(`${href}/`);
  };

  const routeActiveIndex = items.findIndex((item) => isActive(item.href));
  const activeIndex = dragIndex ?? pendingIndex ?? routeActiveIndex;
  const activeItem = activeIndex >= 0 ? items[activeIndex] : null;
  const visualActiveIndex = isRtl ? items.length - 1 - Math.max(activeIndex, 0) : Math.max(activeIndex, 0);
  // The Requests tab is now present for guests too, so its index no longer
  // implies a signed-in user — the nudge below needs its own explicit check.
  // Left implicit, a logged-out visitor would get the nudge with donor-framed
  // copy, since RequestNudge falls back to the donor label whenever role is
  // not DONEE and a guest has no role at all.
  const requestsIndex = items.findIndex((item) => item.href === "/requests");
  const visualRequestsIndex = isRtl ? items.length - 1 - requestsIndex : requestsIndex;
  const indicatorLeft = dragPosition === null
    ? `${((visualActiveIndex + 0.5) / items.length) * 100}%`
    : `${dragPosition}px`;

  useEffect(() => {
    setPendingIndex(null);
    setDragPosition(null);
    setDragIndex(null);
    setIsDragging(false);
    dragPointerId.current = null;
  }, [pathname, user?.role]);

  /**
   * The one rule for every way a tab is activated (link tap, bead tap, bead
   * drag-release, Enter): already on that exact page → scroll to the top and
   * leave the URL (query, hash) alone; anywhere else, including a sub-page of
   * the tab → navigate to the tab. Returns true when it scrolled instead.
   */
  function activateTab(index: number, navigate: boolean): boolean {
    const item = items[index];
    if (!item) return false;
    if (routeWithoutLocale === item.href) {
      scrollToTop();
      return true;
    }
    setPendingIndex(index);
    if (navigate) router.push(item.href);
    return false;
  }

  function pointOnTrack(clientX: number) {
    const track = trackRef.current;
    if (!track || items.length === 0) return null;

    const rect = track.getBoundingClientRect();
    const slotWidth = rect.width / items.length;
    const x = Math.min(
      rect.width - slotWidth / 2,
      Math.max(slotWidth / 2, clientX - rect.left),
    );
    const visualIndex = Math.min(
      items.length - 1,
      Math.max(0, Math.round(x / slotWidth - 0.5)),
    );
    const index = isRtl ? items.length - 1 - visualIndex : visualIndex;

    return { x, index };
  }

  // Hidden only inside super-admin and the admin dashboard (their own navigation).
  // Shown on every other page, wizards included, since 1 Dec 2026 (owner), except the CauseKind
  // campaign donate page, whose own pay bar takes the bottom (owner, 2026-12-18).
  if (
    pathname?.startsWith("/super-admin") ||
    pathname?.startsWith("/admin/dashboard") ||
    /\/sahas\/[^/]+\/donate\/?$/.test(pathname ?? "") ||
    // A monthly mission page has its own pledge bar at the bottom.
    (/\/monthly-pledge\/[^/]+\/?$/.test(pathname ?? "") && !pathname?.includes("/checkout")) ||
    user?.role === "SUPER_ADMIN"
  ) return null;

  return (
    <LandingAttributes><nav
      // `inert` while parked: the links leave the tab order too, so keyboard
      // focus cannot land on a bar that is off-screen.
      inert={parked}
      className="ck-mobile-dock fixed left-1/2 z-50 h-[3.75rem] w-[calc(100%-2rem)] max-w-[27rem] lg:hidden"
      style={{
        bottom: "calc(var(--ck-nav-float) + var(--ck-bottom-inset))",
        // Travel derived from --ck-bottom-chrome (float + safe-area inset + bar
        // height) rather than a guessed pixel value, so the bar clears itself
        // exactly on a notched phone and on a plain one alike.
        transform: parked
          ? "translate(-50%, calc(var(--ck-bottom-chrome) + 1.5rem))"
          : "translate(-50%, 0)",
        opacity: parked ? 0 : 1,
        pointerEvents: parked ? "none" : "auto",
      }}
      aria-label={t("mobileNavAriaLabel")}
      dir={isRtl ? "rtl" : "ltr"}
    >
      {/* Decorative liquid-glass shell. A LAYER behind the track, never a
          wrapper around it: GlassSurface clips to its own box, which would cut
          off the raised bead, the socket, the glow and the RequestNudge bubble —
          all of which deliberately extend past the dock. pointer-events are off
          so it can never intercept a tap, drag or focus. */}
      <div aria-hidden="true" className="ck-mobile-dock-glass-layer">
        <GlassSurface
          width="100%"
          height="100%"
          borderRadius={22}
          mixBlendMode="screen"
          borderWidth={0.05}
          brightness={60}
          opacity={0.84}
          blur={10}
          displace={0}
          // Frost tint (--ck-glass-frost). Started at 0.22, where page content
          // read straight through the capsule and competed with the icons.
          // The dark rule adds a further +0.28 on top of this.
          backgroundOpacity={0.75}
          saturation={1.28}
          // Was -75: the corners bent the page behind into a visible smudge.
          distortionScale={-30}
          redOffset={0}
          greenOffset={4}
          blueOffset={9}
        />
      </div>

      <div
        ref={trackRef}
        className="ck-mobile-dock-track mx-2 grid h-full"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden
          className={`ck-mobile-dock-socket ${activeIndex < 0 ? "opacity-0" : "opacity-100"} ${isDragging ? "is-dragging" : ""}`}
          style={{ left: indicatorLeft }}
        />
        <span
          aria-hidden
          className={`ck-mobile-dock-glow ${activeIndex < 0 ? "opacity-0" : "opacity-100"} ${isDragging ? "is-dragging" : ""}`}
          style={{ left: indicatorLeft }}
        />

        {items.map((item, index) => {
          const Icon = item.icon;
          const selected = index === activeIndex;

          return (
            <LandingAttributes key={item.href}><Link
              key={item.href}
              href={item.href}
              aria-current={index === routeActiveIndex ? "page" : undefined}
              aria-label={item.label}
              onPointerDown={() => warmDockRoute(item.href)}
              onFocus={() => warmDockRoute(item.href)}
              onClick={(event) => {
                if (
                  event.defaultPrevented ||
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) return;
                // The link navigates on its own; only stop it when scrolling instead.
                if (activateTab(index, false)) event.preventDefault();
              }}
              className="group relative z-10 flex min-w-0 items-center justify-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-role-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#faf8f5] dark:focus-visible:ring-offset-zinc-950"
            >
              <Icon
                aria-hidden
                className={`h-[1.15rem] w-[1.15rem] transition-all duration-300 ${selected
                  ? "-translate-y-1 scale-75 opacity-0"
                  : "translate-y-0 scale-100 text-stone-500 opacity-100 dark:text-stone-300 group-active:scale-90"
                }`}
                strokeWidth={2.1}
              />
              <span
                className={`pointer-events-none absolute inset-x-1 bottom-1.5 truncate text-center text-4xs font-black tracking-[0.025em] text-[var(--ck-role-accent)] transition-all duration-300 ${selected
                  ? "translate-y-0 opacity-100"
                  : "translate-y-1 opacity-0"
                }`}
              >
                <LandingText>{item.label}</LandingText>
              </span>
            </Link></LandingAttributes>
          );
        })}

        {activeItem && (
          <span
            aria-hidden
            className={`ck-mobile-dock-bead ${isDragging ? "is-dragging" : ""}`}
            style={{ left: indicatorLeft }}
            onPointerDown={(event) => {
              const point = pointOnTrack(event.clientX);
              if (!point) return;
              dragPointerId.current = event.pointerId;
              setIsDragging(true);
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragPosition(point.x);
              setDragIndex(point.index);
            }}
            onPointerMove={(event) => {
              if (dragPointerId.current !== event.pointerId) return;
              const point = pointOnTrack(event.clientX);
              if (!point) return;
              warmDockRoute(items[point.index].href);
              setDragPosition(point.x);
              setDragIndex(point.index);
            }}
            onPointerUp={(event) => {
              if (dragPointerId.current !== event.pointerId) return;
              const point = pointOnTrack(event.clientX);
              dragPointerId.current = null;
              setIsDragging(false);
              setDragPosition(null);
              setDragIndex(null);
              if (!point) return;
              activateTab(point.index, true);
            }}
            onPointerCancel={() => {
              dragPointerId.current = null;
              setIsDragging(false);
              setDragPosition(null);
              setDragIndex(null);
            }}
            onLostPointerCapture={() => {
              if (dragPointerId.current === null) return;
              dragPointerId.current = null;
              setIsDragging(false);
              setDragPosition(null);
              setDragIndex(null);
            }}
          >
            {(() => {
              const ActiveIcon = activeItem.icon;
              return <ActiveIcon className="relative z-10 h-5 w-5" strokeWidth={2.25} />;
            })()}
          </span>
        )}

        {user && requestsIndex >= 0 && (
          <RequestNudge
            leftPercent={((visualRequestsIndex + 0.5) / items.length) * 100}
            role={user?.role}
          />
        )}
      </div>
    </nav></LandingAttributes>
  );
}

/* ─── Floating support / chat button (mobile + desktop) ─────────── */
export function FloatingSupportButton() {
  const t = useTranslations("mobileNav");
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mailHref, setMailHref] = useState(DEFAULT_SUPPORT_GMAIL_URL);
  // Phones and tablets: the bubble gets out of the way while the page is being
  // read downwards and returns on scroll up (UI audit: it covered content).
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setTucked(y > last && y > 120);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // The Handover Hub puts its own Messages button in this exact spot. Two
  // near-identical chat bubbles stacked on one edge reads as a bug, and the hub's
  // chat is the more relevant of the two there, so this one stands down. Both
  // routes that render the hub end in /handover (app/matches/[id]/handover,
  // app/offers/[id]/handover).
  const onHandover = !!pathname?.endsWith("/handover");

  /*
    The support bubble can be dragged anywhere and stays where it is dropped.

    52px is its rendered size (`w-13 h-13`). The bottom inset keeps it clear of
    the mobile dock, which is the one thing on screen it must never hide behind
    -- `--ck-bottom-chrome` is that dock's height, so it is read rather than
    guessed, and falls back to the default corner offset when the var is absent.
  */
  const {
    position: bubblePosition,
    dragging,
    guardClick,
    handlers: dragHandlers,
  } = useDraggableBubble({
    storageKey: "ck_support_bubble_pos",
    size: 52,
    bottomInset: 88,
  });

  /*
    Keep the panel fully on screen, wherever the bubble has been dragged.

    An earlier version only ever opened it upward from the bubble, which put it
    off the top of the screen the moment the bubble was dragged anywhere near
    it. Direction cannot be assumed: it has to be chosen from the space that is
    actually available, and that needs the panel's real size, so this measures
    rather than guesses. `offsetWidth`/`offsetHeight` and not
    `getBoundingClientRect`, because the closed panel is held at `scale-90` and
    the rect would report the scaled size.

    Runs in a layout effect so the position is committed in the same frame the
    panel becomes visible — computing it during render read `window`, which is
    both an SSR hazard and stale the moment anything moved.
  */
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties | undefined>(undefined);

  useLayoutEffect(() => {
    if (!bubblePosition) { setPanelStyle(undefined); return; }

    const place = () => {
      const el = panelRef.current;
      if (!el) return;
      const GAP = 8;
      const BUBBLE = 52;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = el.offsetWidth;
      const h = el.offsetHeight;

      // Above if it fits, otherwise below, otherwise wherever there is more room.
      const spaceAbove = bubblePosition.y - GAP;
      const spaceBelow = vh - (bubblePosition.y + BUBBLE) - GAP;
      const openUp = h <= spaceAbove || spaceAbove >= spaceBelow;

      let top = openUp ? bubblePosition.y - GAP - h : bubblePosition.y + BUBBLE + GAP;
      top = Math.min(Math.max(top, GAP), Math.max(GAP, vh - h - GAP));

      // Align to the bubble's side, then clamp — alignment is a preference,
      // staying on screen is not.
      const onRight = bubblePosition.x + BUBBLE / 2 > vw / 2;
      let left = onRight ? bubblePosition.x + BUBBLE - w : bubblePosition.x;
      left = Math.min(Math.max(left, GAP), Math.max(GAP, vw - w - GAP));

      // Grow out of the bubble itself, not out of a corner it no longer sits in.
      const originX = Math.min(Math.max(bubblePosition.x + BUBBLE / 2 - left, 0), w);
      const originY = openUp ? h : 0;

      setPanelStyle({
        top,
        left,
        right: "auto",
        bottom: "auto",
        transformOrigin: `${originX}px ${originY}px`,
      });
    };

    place();
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [bubblePosition, open]);

  useEffect(() => {
    // Client-only, post-mount — window.location isn't available during
    // server render, so computing this at render time (instead of here)
    // causes a server/client href mismatch and a hydration error.
    setMailHref(buildSupportGmailUrl());
  }, [pathname]);

  useEffect(() => {
    // Sync initial state if menu is already open
    if (typeof document !== "undefined") {
      setMenuOpen(
        document.documentElement.classList.contains("mobile-menu-open") ||
        document.body.classList.contains("mobile-menu-open")
      );
    }

    function handleMenuToggle(e: Event) {
      const customEvent = e as CustomEvent;
      const isMenuOpen = !!customEvent.detail?.open;
      setMenuOpen(isMenuOpen);
      if (isMenuOpen) {
        setOpen(false);
      }
    }
    window.addEventListener("ck-mobile-menu-toggle", handleMenuToggle);
    return () => {
      window.removeEventListener("ck-mobile-menu-toggle", handleMenuToggle);
    };
  }, []);

  // Hidden inside super-admin, admin dashboard, Handover Hub, and focused form wizards.
  // The support bubble otherwise lands directly on top of the wizard's sticky CTA.
  const isItemListingWizard = pathname === "/items/new" || (pathname?.startsWith("/items/") && pathname?.endsWith("/edit"));
  const isDonationOfferWizard = /^\/requests\/[^/]+\/offer\/?$/.test(pathname ?? "");
  const isDriveGiveWizard = isDriveGiveFormPath(pathname);
  const isDonationCheckout = /\/(?:fundraisers|sahas)\/[^/]+\/donate\/?$/.test(pathname ?? "");
  if (
    pathname?.startsWith("/super-admin") ||
    pathname?.startsWith("/admin/dashboard") ||
    onHandover ||
    isItemListingWizard ||
    isDonationOfferWizard ||
    isDonationCheckout ||
    isDriveGiveWizard ||
    user?.role === "SUPER_ADMIN"
  ) return null;

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-45 bg-black/10 dark:bg-black/40 backdrop-blur-xs"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}

      {/* Popover panel */}
      <div
        ref={panelRef}
        style={panelStyle}
        className={`floating-support-item fixed z-50 w-60
          ${panelStyle ? "" : "ck-support-panel lg:bottom-24 lg:right-5"}
          bg-white/75 dark:bg-zinc-900/70 backdrop-blur-md
          rounded-2xl shadow-2xl border border-white/50 dark:border-white/10
          transition-all duration-300 origin-bottom-right
          ${open ? "scale-100 opacity-100 pointer-events-auto" : "scale-90 opacity-0 pointer-events-none"}
          ${menuOpen ? "menu-open" : ""}`}
      >
        <div className="p-4 space-y-3">
          <p className="text-xs font-black text-stone-500 dark:text-zinc-400 uppercase tracking-widest">{t("getSupport")}</p>
          <a
            href={mailHref}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--ck-role-soft)] dark:hover:bg-zinc-800 transition-colors group"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--ck-role-accent)]/10 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[var(--ck-role-accent)]" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-850 dark:text-stone-100">{t("emailUs")}</p>
              <p className="text-3xs text-stone-400 font-medium"><LandingText>support@causekind.com</LandingText></p>
            </div>
          </a>
          <a
            href="/faq"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--ck-role-soft)] dark:hover:bg-zinc-800 transition-colors group"
          >
            <span className="w-8 h-8 rounded-full bg-[var(--ck-role-accent)]/10 flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4 text-[var(--ck-role-accent)]" />
            </span>
            <div>
              <p className="text-xs font-bold text-stone-850 dark:text-stone-100">{t("helpFaq")}</p>
              <p className="text-3xs text-stone-400 font-medium">{t("helpFaqSub")}</p>
            </div>
          </a>
        </div>
      </div>

      {/* Trigger button.

          Below lg, `.ck-support-fab` (styles.css) makes it 48px and parks it
          directly above the dock from --ck-bottom-chrome, so it tracks the
          dock and the safe-area inset instead of a fixed 7.25rem guess.

          Draggable. `position` is null until the viewer actually moves it, and
          while it is null the button keeps its Tailwind corner classes — so the
          default placement stays exactly where it was and only a viewer who has
          dragged it gets inline coordinates.

          `touch-none` matters: without it a drag on a touch screen scrolls the
          page instead of moving the button. */}
      <LandingAttributes><button
        onClick={guardClick(() => setOpen(v => !v))}
        {...dragHandlers}
        aria-label={open ? t("closeSupport") : t("openSupport")}
        style={bubblePosition ? { left: bubblePosition.x, top: bubblePosition.y, right: "auto", bottom: "auto" } : undefined}
        className={`floating-support-item fixed z-50 touch-none
                   ${bubblePosition ? "" : usesGivingHome(pathname, user) ? "lg:bottom-3 lg:right-4" : "lg:bottom-8 lg:right-5"}
                   ${dragging ? "cursor-grabbing" : "cursor-grab"}
                   ck-support-fab lg:w-13 lg:h-13 rounded-full
                   bg-[var(--ck-role-accent)]/65 backdrop-blur-md
                   shadow-[0_8px_32px_-4px_rgba(var(--ck-role-shadow-rgb,176,74,21),0.55),inset_0_1px_0_rgba(255,255,255,0.18)]
                   border border-white/20 dark:border-white/12
                   flex items-center justify-center
                   ${/* No transition mid-drag, or the button lags the finger. */ ""}
                   ${dragging ? "" : "active:scale-95 transition-all duration-200"}
                   support-btn-ripple
                   ${tucked && !open ? "max-lg:!opacity-0 max-lg:!pointer-events-none max-lg:focus-visible:!opacity-100" : ""}
                   ${menuOpen ? "menu-open" : ""}`}
      >
        <span className={`transition-all duration-200 ${open ? "rotate-90 scale-90" : ""}`}>
          {open
            ? <X className="w-5 h-5 text-white" />
            : <MessageCircle className="w-5 h-5 text-white" />
          }
        </span>
      </button></LandingAttributes>
    </>
  );
}
