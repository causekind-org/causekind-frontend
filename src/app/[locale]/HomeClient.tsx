"use client";
import { LandingText, LandingAttributes, useLandingTranslation } from "@/components/LandingTranslation";


/**
 * HomeClient — landing page orchestrator.
 *
 * WHY SPLIT?
 * The original file was 900+ lines — one giant component mixing hero images,
 * stats bars, in-kind cards, "how it works", mobile views, and CTAs. That made
 * it hard to find bugs, add features, or understand what any section does.
 *
 * HOW IT'S NOW STRUCTURED:
 *   src/components/home/
 *     HeroSection.tsx         — shared responsive front door + category rail
 *     StatsBars.tsx           — desktop stats row + live activity ticker
 *     ItemDonationScrolly.tsx — scroll-scrubbed film hero ("How it works")
 *     CTASection.tsx          — bottom "Get started" CTA (hidden when logged in)
 *
 * This file keeps only:
 *   1. State (campaigns, stats, requests, listings, activity)
 *   2. Shared responsive hero (rendered once before both legacy branches)
 *   3. Desktop layout wrapper (imports the sections above)
 *   4. Mobile layout (still inline — ~200 lines — a future task can extract it too)
 */

import React, { Suspense, useEffect, useState, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { isNgoRole } from "@/lib/isNgoRole";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { Reveal } from "@/components/Reveal";
import { homeSerif } from "@/components/home/homeSerif";
import { LatestActiveCampaignsSection } from "@/components/CampaignCarousel";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import {
  Sparkles,
  Heart,
  HandCoins,
  Coins,
  Users,
  ArrowRight,
  ShieldCheck,
  Check,
  Clock,
} from "lucide-react";
import { FEATURES } from "@/lib/features";
import { IndependenceDayStrip } from "@/components/IndependenceDayStrip";
import { RakshaBandhanStrip } from "@/components/RakshaBandhanStrip";
import { RakshaBandhanIntro } from "@/components/RakshaBandhanIntro";

import type { Campaign, ItemRequest, PlatformStats, PublicItemRequest, RecentActivity, FulfilledNeedSummary } from "@/lib/api";
import { isRakshaBandhanCampaignActive, longestWaiting } from "@/lib/raksha-bandhan";
import { UnclaimedSection } from "@/components/home/UnclaimedSection";
import {
  getMyProfile,
  type UserProfile,
} from "@/lib/api";
import { toast } from "@/lib/toast";

// ── Extracted section components ─────────────────────────────────────────────
import { HeroSection } from "@/components/home/HeroSection";
import { SahasInitiativeBadge } from "@/components/home/SahasInitiativeBadge";
import { SahasByline } from "@/components/home/SahasByline";
import { HomeSahasCampaigns } from "@/components/home/HomeSahasCampaigns";
import { AboutTwoWays } from "@/components/home/AboutTwoWays";
import { HeroFilm } from "@/components/cinematic/HeroFilm";
import { LoadWhenNear } from "@/components/home/LoadWhenNear";
// Photo gallery and Google reviews: little SEO text, heavy to render, so their
// code and markup load only as the visitor scrolls near them (2026-11-20).
const SupportGallery = dynamic(() => import("@/components/home/supportGallery/SupportGallery").then((m) => m.SupportGallery), { loading: SectionSpace });
const HomeWhatsApp = dynamic(() => import("@/components/home/whatsapp/HomeWhatsApp").then((m) => m.HomeWhatsApp), { loading: SectionSpace });
const GoogleReviewsSection = dynamic(() => import("@/components/home/GoogleReviewsSection").then((m) => m.GoogleReviewsSection), { loading: SectionSpace });
const GALLERY_SPACE = "clamp(735px, 71vw, 1020px)";
const REVIEWS_SPACE = "clamp(535px, 44vw, 631px)";
import { HowItWorksSection } from "@/components/home/HowItWorksSection";
import type { GoogleReviewsData } from "@/data/googleReviews";
import { FinalCtaSection } from "@/components/home/FinalCtaSection";
import { CreditsSection } from "@/components/home/CreditsSection";
import { SmoothScroll } from "@/components/SmoothScroll";
import { DesktopStatsBar, LiveTicker } from "@/components/home/StatsBars";
import { LiveNeedsSection } from "@/components/home/LiveNeedsSection";
import { NgoDrivesSection } from "@/features/ngo-drives/components/NgoDrivesSection";
import { HomeFundraisers } from "@/components/home/HomeFundraisers";
import { HomeWhatWeDo } from "@/components/home/give/HomeWhatWeDo";
import { HomeNeeds } from "@/components/home/give/HomeNeeds";
import { HomeNearYou } from "@/components/home/give/HomeNearYou";
import { HomeCampaignStrip } from "@/components/home/give/HomeCampaignStrip";
import { HomeFundraiserStories } from "@/components/home/give/HomeFundraiserStories";
import { HomeChooseAmount } from "@/components/home/give/HomeChooseAmount";
import { HomeContact } from "@/components/home/give/HomeContact";
import { HomeVolunteer } from "@/components/home/give/HomeVolunteer";
import { GuestHomeHero } from "@/components/home/new/GuestHomeHero";
import { usesGivingHome } from "@/lib/givingHome";
import { NewHomeStories } from "@/components/home/new/NewHomeStories";
import { NewHomeDrives, NewHomeFinalCta } from "@/components/home/new/NewHomeClosing";
import { refreshScrollTrigger } from "@/lib/gsapLoader";
import { CategoryName } from "@/components/CategoryName";
import { isChristmasThemeActive } from "@/lib/christmas";
import { isNewYearActive } from "@/lib/newYear";
// Christmas 2026 on the guest home (guests only, see the file).
import "@/components/home/christmas/christmasHome.css";
import { XmasSnowfall } from "@/components/home/christmas/XmasSnowfall";

// Width/role-gated sections do not need to compile/download in every visitor's
// initial homepage chunk. Their existing viewport/auth guards select the chunk.
/**
 * Shown while a lazily loaded section's code downloads. Without a `loading`
 * fallback, next/dynamic suspends up to the route's loading.tsx and the WHOLE
 * page is briefly swapped for "Loading…": the page shrinks, the browser jumps
 * the scroll, and it reads as a flicker (found 2026-12-12).
 */
function SectionSpace() {
  return <div aria-hidden className="min-h-[40vh]" />;
}

// New Year fireworks: browser only, and downloaded only while its dates are on (lib/newYear.ts).
const NewYearFireworks = dynamic(() => import("@/components/home/NewYearFireworks").then(m => m.NewYearFireworks), { ssr: false });
const HowItWorksDesktop = dynamic(() => import("@/components/home/desktop/HowItWorksDesktop").then(m => m.HowItWorksDesktop), { loading: SectionSpace });
const TrustSafetySection = dynamic(() => import("@/components/home/TrustSafetySection").then(m => m.TrustSafetySection), { loading: SectionSpace });
const HomeTeam = dynamic(() => import("@/components/home/give/HomeTeam").then(m => m.HomeTeam), { loading: SectionSpace });
const FoundersNoteSection = dynamic(() => import("@/components/home/FoundersNoteSection").then(m => m.FoundersNoteSection), { loading: SectionSpace });
const RoleHome = dynamic(() => import("@/components/home/RoleHome").then(m => m.RoleHome), { loading: SectionSpace });
const NgoLandingView = dynamic(() => import("@/components/ngo-landing/NgoLandingView").then(m => m.NgoLandingView), { loading: SectionSpace });



// ── Helpers ───────────────────────────────────────────────────────────────────

function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
}

const MOBILE_CATEGORY_IMAGES: Record<string, string[]> = {
  Medical: ["/images/medical-1.webp", "/images/medical-2.webp"],
  Education: ["/images/hero-7.webp"],
  Livelihood: ["/images/hero-3.webp"],
  Community: ["/images/hero-6.webp"],
};
function getMobileCardImage(category: string, id: number): string {
  const imgs = MOBILE_CATEGORY_IMAGES[category];
  return imgs?.length ? imgs[id % imgs.length] : "/images/hero-1.webp";
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371, dLat = ((lat2 - lat1) * Math.PI) / 180, dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Main component ────────────────────────────────────────────────────────────

export default function HomeClient({
  initialCampaigns,
  initialStats,
  initialActivity,
  initialItemRequests,
  initialPublicRequests: seedPublicRequests = [],
  initialData,
  fulfilledNeeds = [],
  initialReviews = null,
}: {
  initialCampaigns: Campaign[];
  initialStats: PlatformStats | null;
  initialActivity: RecentActivity[];
  initialItemRequests: ItemRequest[];
  /** Optional server-started live data; never suspend the hero while awaiting it. */
  initialData?: Promise<{
    campaigns: Campaign[];
    stats: PlatformStats | null;
    activity: RecentActivity[];
    publicRequests: PublicItemRequest[];
  }>;
  /**
   * The guest-browsable need board. Everything on it is unclaimed by
   * construction — a request reaches PUBLIC_REQUEST status only after private
   * matching failed — which is what the Raksha Bandhan surfaces rely on.
   * Defaults to empty so the prop is additive and every existing caller and
   * test keeps working untouched.
   */
  initialPublicRequests?: PublicItemRequest[];
  fulfilledNeeds?: FulfilledNeedSummary[];
  /** Google reviews from the server render; null fetches them in the browser. */
  initialReviews?: GoogleReviewsData | null;
}) {
  const t = useTranslations("landing");
  const tCommon = useTranslations("common");
  const { user, isRestoring } = useAuth();

  const [campaigns, setCampaigns] = useState<Campaign[]>(initialCampaigns);
  const [itemRequests] = useState<ItemRequest[]>(initialItemRequests);
  const [stats, setStats] = useState<PlatformStats | null>(initialStats);
  const [activity, setActivity] = useState<RecentActivity[]>(initialActivity);
  const [initialPublicRequests, setPublicRequests] = useState<PublicItemRequest[]>(seedPublicRequests);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!initialData) return;
    let active = true;
    void Promise.resolve(initialData).then((data) => {
      if (!active) return;
      setCampaigns(data.campaigns);
      setStats(data.stats);
      setActivity(data.activity);
      setPublicRequests(data.publicRequests);
    }).catch(() => {
      // Server fetches have per-endpoint fallbacks; retain the usable shell
      // if a streamed payload cannot arrive after navigation/network failure.
    });
    return () => { active = false; };
  }, [initialData]);

  const tStats = useTranslations("stats");
  const statItems = useMemo(() => [
    { value: stats ? `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(stats.totalRaised)}` : "₹5,652", label: tStats("totalRaised"), icon: Coins, color: "text-[#b04a15]" },
    { value: stats ? stats.activeCampaigns : "3", label: tStats("activeCampaigns"), icon: Heart, color: "text-[#c2660a]" },
    { value: stats ? stats.totalDonations : "24", label: tStats("donations"), icon: Sparkles, color: "text-[#1e3a60]" },
    { value: stats ? stats.uniqueDonors : "18", label: tStats("donors"), icon: Users, color: "text-amber-700" },
  ], [stats, tStats]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<UserProfile | null>(null);

  // The private requests section below is disabled. Do not fetch its inventory
  // on the landing page; the live needs board uses initialPublicRequests.

  useEffect(() => {
    // Refresh ScrollTrigger after initial mount and layout settling
    const timer = setTimeout(() => {
      refreshScrollTrigger();
    }, 150);
    return () => clearTimeout(timer);
  }, [initialPublicRequests, stats, loading, error]);

  useEffect(() => {
    const handleFilter = async (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.category) {
        setSelectedCategory(detail.category);
        try {
          const profile = await getMyProfile();
          setMyProfile(profile);
        } catch (err) { }

        // Scroll slightly after state updates
        setTimeout(() => {
          document.getElementById("inkind-requests-section")?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    };
    window.addEventListener("filter-home-requests", handleFilter);
    return () => window.removeEventListener("filter-home-requests", handleFilter);
  }, []);

  const displayedRequests = useMemo(() => {
    let out = itemRequests;
    if (selectedCategory) {
      out = out.filter(r => r.category === selectedCategory);
      if (myProfile?.latitude && myProfile?.longitude) {
        const lat = myProfile.latitude;
        const lon = myProfile.longitude;
        out = [...out].sort((a, b) => {
          const dA = a.latitude && a.longitude ? haversineKm(lat, lon, a.latitude, a.longitude) : 99999;
          const dB = b.latitude && b.longitude ? haversineKm(lat, lon, b.latitude, b.longitude) : 99999;
          return dA - dB;
        });
      }
    }
    return out;
  }, [itemRequests, selectedCategory, myProfile]);

  // ── Raksha Bandhan ────────────────────────────────────────────────────────
  //
  // One switch, read once here and handed down, so the hero thread, the need at
  // the end of it and the section below can never disagree about whether the
  // campaign is on.
  const rakshaBandhan = isRakshaBandhanCampaignActive();

  const HeroComponent = HeroSection;
  const LiveNeedsComponent = LiveNeedsSection;
  const FinalCtaComponent = FinalCtaSection;

  // The single need that has gone unclaimed longest. It ends the hero's thread,
  // and is excluded from the section below so the same request does not appear
  // twice within one screen of itself.
  const longestWaitingRequest = useMemo(
    () => (rakshaBandhan ? longestWaiting(initialPublicRequests, 1)[0] ?? null : null),
    [rakshaBandhan, initialPublicRequests],
  );


  const roleStr = user?.role?.replace(/^ROLE_/, "");
  const isDonorOrDonee = roleStr === "DONOR" || roleStr === "DONEE";
  // The live needs board is for givers; a donee is shown no one else's needs.
  const showLiveNeeds = roleStr !== "DONEE";
  // NGO drives: visible to guests and logged-in donors; not for NGO, donee, or admin.
  const showNgoDrives = !user || roleStr === "DONOR";
  // Guests get Prachi's split "choose your path" CTA (6a6cc53); signed-in viewers
  // the dark card. Restored 2026-10-08 — a merge on 10-07 dropped this switch.
  // Not a guest while the session is restoring: a signed-in visitor must never
  // see the guest's signup CTA flash during hydration.
  const isGuest = !isRestoring && !user;
  // The new home: guests, and (owner, 2026-12-08) signed-in donors and donees,
  // in their role colour. It replaced the desktop RoleHome for them. NGOs keep
  // their own home; admins never land here.
  const useNewHome = FEATURES.newHome && (!user || isDonorOrDonee);
  const showGivingHome = usesGivingHome("/", user);
  // The home-only navbar look (html[data-ck-home-nav]) is off: home shows the normal navbar (owner, 2026-12-09).
  const homeAudience: "guest" | "donor" | "donee" = roleStr === "DONEE" ? "donee" : roleStr === "DONOR" ? "donor" : "guest";
  
  // Phones skip mounting the desktop sections once the width is known. Before
  // that (server HTML, first render) the desktop "How it works", trust and
  // founder sections ARE rendered and hidden below lg by CSS, so crawlers get
  // their text in the HTML (SEO, 2026-11-25).
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  const mobileTailRef = useRef<HTMLDivElement>(null);
  const [mobileTailReady, setMobileTailReady] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    setIsDesktop(mql.matches);
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    if (isDesktop !== false || mobileTailReady) return;
    const section = mobileTailRef.current;
    if (!section) return;
    if (typeof IntersectionObserver === "undefined") { setMobileTailReady(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setMobileTailReady(true);
      observer.disconnect();
    }, { rootMargin: "1000px" });
    observer.observe(section);
    return () => observer.disconnect();
  }, [isDesktop, mobileTailReady]);

  // Show the guest tree if we are restoring, OR if they are not a donor/donee, OR if it is mobile (where the shared components are needed).
  const showGuestDesktopTree = isRestoring || !isDonorOrDonee || isDesktop === false || (FEATURES.newHome && isDonorOrDonee);
  // Signed-in donors and donees: on desktop they get RoleHome instead of the
  // guest page; on mobile they share the guest sections, minus the two that
  // pitch signing up ("How it works" and the "Free to join" CTA).
  const isRoleHome = isDonorOrDonee && !isRestoring;
  // The donee page has no lines between its sections (desktop RoleHome and this phone column).
  const isDoneeHome = roleStr === "DONEE" && !isRestoring;

  // Where the landing film's "Skip intro" lands and moves focus to: one labelled
  // region around both "Who we are" variants (handoffs/Landing Film Skip Plan.md).
  const afterFilmRef = useRef<HTMLElement>(null);
  const whoWeAreLabel = useLandingTranslation("Who we are");

  // Christmas look for guests (lib/christmas.ts); the CSS keeps it off for signed-in visitors.
  const christmas = isChristmasThemeActive();

  // The general landing redesign must not replace the NGO-specific home.
  if (!isRestoring && (roleStr === "NGO" || roleStr === "NGO_PARTNER")) {
    return <NgoLandingView />;
  }

  return (
    <div className={`ck-home-page ${homeSerif.variable}${christmas ? " ck-xmas" : ""} bg-[#fbf9f4] dark:bg-[#09090b] text-stone-900 dark:text-stone-100 min-h-[100svh] overflow-x-clip transition-colors duration-300`}>
      <div aria-hidden className="ck-home-grain" />
      {/* Full-screen Raksha Bandhan intro. Mounted here rather than in the
          root layout, which is what makes it homepage-only — HomeClient renders
          on "/" and nowhere else, so login, dashboard, requests, profile and
          admin never see it. Renders null (and never fetches the video) on
          every day but 28 August 2026 IST. */}
      <RakshaBandhanIntro />
      {/* Bottom-left "An initiative by Sahas Charitable Trust" note, home page only. */}
      {!showGivingHome && <SahasInitiativeBadge />}
      {/* Phones: "An initiative by Sahas Charitable Trust" as a byline under the header (owner, 2026-12-14). */}
      <SahasByline />

      <IndependenceDayStrip />
      <RakshaBandhanStrip />
      <SmoothScroll />
      {christmas && <XmasSnowfall />}
      {isNewYearActive() && <NewYearFireworks />}
      {/* SHARED / GUEST DESKTOP TREE */}
      {showGuestDesktopTree && (
        <div className={`ck-guest-desktop ck-dw-web${useNewHome ? " ck-new-home" : ""}`}>
      {/* One responsive front door. With cinematicLanding on, the film sits
          pinned underneath it and slides off it on scroll — see HeroFilm. */}
      {/* Live fundraisers follow the hero and leave with it, then the film. */}
      {useNewHome ? (
        <>
          <GuestHomeHero isDonee={homeAudience === "donee"} openNeeds={initialPublicRequests.length} />
          {/* "See how it works" in the hero and the WhatsApp bot's link (/#how-it-works) land here
              now that the phone animation is gone (owner, 2026-12-28; HomeWhatsApp took its place). */}
          <div id="how-it-works" className="scroll-mt-24"><HomeWhatWeDo audience={homeAudience} /></div>
          {/* In-kind needs board, right after "Give an item" (2026-12-12). Donees are shown no one else's needs. */}
          {homeAudience !== "donee" && <HomeNearYou requests={initialPublicRequests} />}
          {homeAudience !== "donee" && <HomeNeeds requests={initialPublicRequests} audience={homeAudience} />}
          {/* Owner, 2026-12-11: the quick donate card first, then CauseKind campaigns and fundraisers. Not for donees. */}
          {homeAudience !== "donee" && <><HomeChooseAmount /><HomeCampaignStrip /><HomeFundraiserStories /></>}
          {homeAudience !== "donee" && <NewHomeDrives />}
          <div ref={afterFilmRef as React.RefObject<HTMLDivElement>} tabIndex={-1} className="outline-none">
          </div>
        </>
      ) : (<>
      {FEATURES.cinematicLanding ? <HeroFilm hero={<><HeroComponent /><HomeSahasCampaigns /></>} destinationRef={afterFilmRef} /> : <><HeroComponent /><HomeSahasCampaigns /></>}


      {/* Verified fundraisers come first, then Who Are We / About CauseKind (swapped 2026-11-13).
          The wrapper is the film's skip target, so skipping the intro lands on the fundraisers. */}
      <div ref={afterFilmRef as React.RefObject<HTMLDivElement>} tabIndex={-1} className="outline-none">
        <HomeFundraisers />
      </div>

      {/* LIVE NEEDS ("Real people. Real needs.") — straight after the verified
          fundraisers, on every width (owner, 2026-11-16; was after How it works on
          desktop and further down on mobile). */}
      {showLiveNeeds && (
        <div className="ck-home-paper relative z-10 space-y-8 lg:space-y-12">
          <LiveNeedsComponent initialRequests={initialPublicRequests} stats={stats} />
          {showNgoDrives && <NgoDrivesSection />}
        </div>
      )}

      </>)}

      {/* WHO ARE WE (The CauseKind Orbit) — superseded by NewHomeActionsBento when useNewHome is active. */}
      {!useNewHome && (
      <section id="who-we-are" aria-label={whoWeAreLabel} className="outline-none">
        {/* Layout C "Two ways to give" (owner, 2026-11-16) replaces the orbit, all widths. */}
        <AboutTwoWays />
      </section>
      )}

      {/* Right before "From our community drives", every width and visitor (owner, 2026-12-28). */}
      {useNewHome && <HomeWhatsApp />}

      <LoadWhenNear name="gallery" minHeight={GALLERY_SPACE}><SupportGallery /></LoadWhenNear>

      {/* New guest home, phase 2: one "five steps" story with the app phone
          replaces How it works and the trust section (which repeated it). */}
      {useNewHome ? null : (<>
      {/* SECTION 3 — HOW DO WE WORK */}
      {isDesktop !== false && <div className="hidden lg:block">
        <HowItWorksDesktop />
      </div>}
      {!isRoleHome && isDesktop === false && (
        <div className="lg:hidden">
          <HowItWorksSection />
        </div>
      )}

      {/* SECTION 5 — CAN I TRUST YOU (Desktop) */}
      {isDesktop !== false && <div className="hidden lg:block">
        <TrustSafetySection variant="desktop" />
      </div>}

      </>)}

      {/* FOUNDER'S NOTE (Desktop) */}
      {!useNewHome && isDesktop !== false && <div className="hidden lg:block">
        <FoundersNoteSection variant="desktop" />
      </div>}

      {/* New home: founder's note, then the reviews (owner, 2026-12-11; FAQ removed). */}
      {useNewHome ? (isDesktop !== false && <div className="hidden lg:block"><FoundersNoteSection variant="desktop" /><HomeTeam /><div id="home-stories" className="scroll-mt-24"><NewHomeStories initialReviews={initialReviews} /></div></div>) : (isDesktop === true && <div className="hidden lg:block" data-dw-panel>
        <LoadWhenNear name="reviews-desktop" minHeight={REVIEWS_SPACE}><GoogleReviewsSection initial={initialReviews} /></LoadWhenNear>
      </div>)}

      <div className="ck-home-paper hidden lg:block relative z-10">
        {/* Latest campaigns carousel */}
        {FEATURES.money && (
          <>
            <LatestActiveCampaignsSection campaigns={campaigns} loading={loading} error={error} />
          </>
        )}

        {/* In-Kind Requests section — hidden from landing page; shown only via WelcomeOverlay filter */}
        {false && (loading || itemRequests.length > 0) && (
          <section id="inkind-requests-section" className="bg-white dark:bg-zinc-900 border-b border-[var(--ck-home-surface,#ffedd5)]/35 dark:border-stone-850 py-20">
            <div className="mx-auto max-w-7xl px-6">
              <Reveal className="mb-14">
                <div className="grid lg:grid-cols-[1fr_auto] gap-6 items-end">
                  <div>
                    <div className="flex items-center gap-4 mb-3">
                      <span className="text-2xs font-black uppercase tracking-widest text-[var(--ck-home-ink,#b04a15)]"><LandingText>In-Kind Giving</LandingText></span>
                      <span className="h-px flex-1 bg-[var(--ck-home-accent,#b04a15)]/20" />
                    </div>
                    <h2 className="text-4xl lg:text-5xl font-extrabold tracking-tight text-stone-900 dark:text-white leading-[1.05]">
                      <LandingText>{selectedCategory ? `${selectedCategory} Needs Near You` : t("inkindSection.title")}</LandingText>
                    </h2>
                    <p className="text-base text-stone-500 dark:text-stone-400 font-medium mt-3 max-w-xl">
                      <LandingText>{selectedCategory ? `Showing ${(selectedCategory ?? "").toLowerCase()} requests sorted by distance.` : t("inkindSection.subtitle")}</LandingText>
                    </p>
                  </div>
                  <Link href="/requests" className="inline-flex shrink-0">
                    <Button variant="outline" className="btn-3d border-[var(--ck-home-soft,#fed7aa)] dark:border-stone-850 hover:bg-[var(--ck-home-surface,#fff7ed)] dark:hover:bg-zinc-800 rounded-xl font-bold px-5 py-5 text-sm gap-2 text-stone-700 dark:text-stone-200">
                      {t("inkindSection.browseAll")} <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </Reveal>

              {loading ? (
                <div className="flex justify-center py-20">
                  <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[var(--ck-home-accent,#b04a15)]/20 border-t-[var(--ck-home-accent,#b04a15)]" />
                </div>
              ) : (
                <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
                  {displayedRequests.slice(0, 6).map((req, i) => {
                    const isFeatured = i === 0;
                    const isTall = i === 0 || i === 3;
                    return (
                      <Reveal key={req.id} delay={i * 90} className={isFeatured ? "col-span-2 lg:col-span-1 row-span-2 lg:row-span-1" : ""}>
                        <HoverCard openDelay={300}>
                          <HoverCardTrigger asChild>
                            <Card className={`card-glow inkind-card-featured bg-white dark:bg-zinc-900 rounded-2xl border border-[var(--ck-home-surface,#ffedd5)] dark:border-zinc-800 overflow-hidden flex flex-col cursor-pointer group transition-all duration-300 ${isFeatured ? "lg:min-h-[320px]" : isTall ? "min-h-[280px]" : "min-h-[220px]"}`}>
                              <div className={`relative w-full bg-stone-100 dark:bg-zinc-950 shrink-0 overflow-hidden ${isFeatured ? "h-40 sm:h-52" : "h-28 sm:h-36"}`}>
                                <LandingAttributes><Image src={req.imageUrl || getMobileCardImage(req.category, req.id)} alt={req.title} fill className="object-cover transition-transform duration-700 group-hover:scale-105" sizes="(max-width: 640px) 50vw, 33vw" /></LandingAttributes>
                                {isFeatured && <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />}
                                <div className="absolute top-2 right-2">
                                  <span className={`text-5xs sm:text-4xs font-black px-1.5 py-0.5 rounded-full uppercase border ${req.urgency === "CRITICAL" ? "bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400" : req.urgency === "HIGH" ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400" : "bg-stone-100/90 dark:bg-zinc-800/90 border-stone-200 dark:border-zinc-700 text-stone-500 dark:text-stone-400"}`}>
                                    {tCommon("urgency" + req.urgency.charAt(0) + req.urgency.slice(1).toLowerCase())}
                                  </span>
                                </div>
                                {isFeatured && (
                                  <div className="absolute bottom-3 left-3">
                                    <span className="text-3xs font-black text-white/80 uppercase tracking-wider bg-black/30 backdrop-blur-sm rounded-full px-2.5 py-1"><CategoryName id={req.category} /></span>
                                  </div>
                                )}
                              </div>
                              <CardContent className={`flex flex-col flex-1 gap-2 ${isFeatured ? "p-4 sm:p-5" : "p-3 sm:p-4"}`}>
                                <div>
                                  <h3 className={`font-bold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2 ${isFeatured ? "text-sm sm:text-base" : "text-xs sm:text-sm"}`}>
                                    <TranslatedText text={req.title} />
                                  </h3>
                                  <p className="text-3xs sm:text-xs text-stone-400 font-semibold mt-0.5 truncate"><LandingText>
                                    By </LandingText>{req.doneeName} · <TranslatedText text={req.city} />
                                  </p>
                                </div>
                                {req.description && isFeatured && (
                                  <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 font-medium leading-relaxed line-clamp-2">
                                    <TranslatedText text={req.description} />
                                  </p>
                                )}
                                <div className="mt-auto pt-2 border-t border-[var(--ck-home-surface,#fff7ed)] dark:border-zinc-800 flex justify-between items-center">
                                  <span className="text-3xs sm:text-xs text-stone-400 font-semibold"><LandingText>
                                    Qty: </LandingText><span className="text-stone-700 dark:text-stone-300 font-black"><LandingText>{req.quantity}</LandingText></span>
                                  </span>
                                  <Link href="/requests" className="inline-flex">
                                    <span className="text-[var(--ck-home-ink,#b04a15)] font-extrabold uppercase text-4xs sm:text-3xs tracking-wider hover:underline"><LandingText>Give →</LandingText></span>
                                  </Link>
                                </div>
                              </CardContent>
                            </Card>
                          </HoverCardTrigger>
                          <HoverCardContent side="top" align="center" className="w-80 z-50 p-4 shadow-xl">
                            <div className="space-y-2">
                              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-tight"><TranslatedText text={req.title} /></h4>
                              <p className="text-sm text-stone-500 dark:text-stone-400">{req.description ? <TranslatedText text={req.description} /> : `Requested by ${req.doneeName}. Qty ${req.quantity} needed.`}</p>
                              <div className="text-xs text-[var(--ck-home-ink,#b04a15)] dark:text-[var(--ck-home-ink,#e07b3a)] font-bold"><LandingText>Requested by: </LandingText>{req.doneeName}</div>
                            </div>
                          </HoverCardContent>
                        </HoverCard>
                      </Reveal>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {/* The needs nobody has taken, oldest first. Above "Be the Change" on
            purpose: that section is the argument for giving, and this one is the
            specific unmet request the argument is about. */}
        {rakshaBandhan && (
          <UnclaimedSection
            requests={initialPublicRequests}
            excludeId={longestWaitingRequest?.id ?? null}
          />
        )}


        {/* SECTION 8 — THE PEOPLE BEHIND CAUSEKIND */}
        {(!useNewHome || showGivingHome) && isDesktop !== false && <div className="hidden lg:block"><CreditsSection /></div>}

        {/* SECTION 9 — FINAL CTA (the new home has its own) */}
        {!useNewHome && !isRestoring && <FinalCtaComponent variant="desktop" card={!isGuest} />}
      </div>
      </div>
      )}

      {/* ROLE HOME FOR DESKTOP */}
      {isDonorOrDonee && !isRestoring && isDesktop && !useNewHome && (
        <div className="ck-dw-web max-lg:hidden w-full">
          <RoleHome 
            role={roleStr?.toLowerCase() as "donor" | "donee"} 
            initialPublicRequests={initialPublicRequests} 
            stats={stats} 
          />
        </div>
      )}

      {/* PLACEHOLDER FOR DONOR/DONEE WHILE RESTORING */}
      {isRestoring && (
        <div className="ck-role-restoring-placeholder hidden max-lg:hidden w-full h-[85vh] bg-[var(--ck-role-soft)]" />
      )}

      {/* ════════════════════════════════════════════════════════════
          MOBILE VIEW  (lg:hidden)
          Still inline here — can be extracted to MobileView.tsx
          in a future session if it grows.
      ════════════════════════════════════════════════════════════ */}
      {/* `pt-11` matches this column's own `gap-11`: the join between the hero
          and whatever follows it is a section join like every other one, and at
          `pt-2` it was 8px against 44px everywhere else — the one odd seam on
          the page, and it read as the next section being glued to the hero. */}
      {/* `overflow-x-clip`, never `overflow-x-hidden`. They clip identically,
          but `hidden` on one axis drags the other one with it: CSS will not let
          a box be `hidden` across and `visible` down, so `overflow-y` computes
          to `auto` and this column silently becomes its own scroll container —
          a 100vh-tall one, wrapping the whole mobile page. The footer's `-mb-2`
          then lands 8px past its content box, which is the entire scroll range,
          so a swipe anywhere over this column moved the doors 8px and stopped
          before the page itself would take the gesture. That is what read as
          the donor/donee spine being a separate, separately scrolling page.
          `clip` leaves `overflow-y: visible` alone, so nothing here scrolls and
          the horizontal bleed is still clipped exactly as before. */}
      {/* Below 768px every section pads itself (`.ck-m-section`, with room for
          the bottom dock), so the column's own 44px gap and top pad drop out
          there rather than stacking on top of it. */}
      {isDesktop === false && <div ref={mobileTailRef} data-mobile-tail-ready={mobileTailReady} className="lg:hidden relative min-h-screen px-5 flex flex-col gap-11 max-md:gap-0 overflow-x-clip pt-11 max-md:pt-0 bg-[#fbf9f4] dark:bg-zinc-950">
        {/* Own Suspense boundary: the tail mounts mid-scroll and its sections are
            next/dynamic. Without one, React fell back to loading.tsx and hid the
            whole page while their code downloaded, throwing the scroll (2026-12-12). */}
        {mobileTailReady && <Suspense fallback={null}><>

        {/* Mobile stats ticker — Dark mode fix: bg stays terracotta, text white.

            `-mt-9` pulls it back up against the hero. This bar is chrome, not a
            section — full-bleed terracotta, it belongs flush under the hero
            rather than 44px below it on a strip of cream. It cancels the
            column's `pt-11` back to the 8px this join used to have. Dead today
            (`money` is off) but correct the moment that flag flips. */}
        {FEATURES.money && (
          <div className="overflow-hidden bg-[var(--ck-home-accent,#b04a15)] -mx-5 -mt-9">
            <div className="animate-stats-ticker flex gap-0 whitespace-nowrap py-2">
              {[0, 1].map(copy => (
                <div key={copy} className="flex items-center gap-8 px-4 shrink-0">
                  {statItems.map(item => (
                    <span key={item.label + copy} className="flex items-center gap-2 text-white">
                      <item.icon className="w-3.5 h-3.5 opacity-80" />
                      <span className="text-xs font-bold"><LandingText>{item.value}</LandingText></span>
                      <span className="text-3xs opacity-75 font-medium"><LandingText>{item.label}</LandingText></span>
                      <span className="opacity-40 mx-2">·</span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECTION 5 — CAN I TRUST YOU (not on the new guest home: its five-step story covers this) */}
        {!useNewHome && <div className="-mx-5">
          <TrustSafetySection variant="mobile" seamless={isDoneeHome} />
        </div>}

        {/* FOUNDER'S NOTE */}
        {!useNewHome && <div className="-mx-5">
          <FoundersNoteSection variant="mobile" seamless={isDoneeHome} />
        </div>}

        {useNewHome ? <div className="-mx-5"><FoundersNoteSection variant="mobile" /><HomeTeam /><div id="home-stories-mobile" className="scroll-mt-20"><NewHomeStories initialReviews={initialReviews} /></div></div> : <div className="-mx-5" data-dw-panel>
          <LoadWhenNear name="reviews-mobile" minHeight={REVIEWS_SPACE}><GoogleReviewsSection initial={initialReviews} /></LoadWhenNear>
        </div>}

        {/* Mobile Campaigns horizontal scroll */}
        {FEATURES.money && (
          <>
            <section className="space-y-4 relative">
          {/* One header shape, shared with every other mobile section: a
                short rule, an eyebrow, then a 24px title. This one used to be
                16px while its neighbours were 30px, which is most of why the
                stack read as unrelated pages. */}
          <div>
            <div className="flex items-center gap-2.5">
              <span className="h-0.5 w-[22px] shrink-0 rounded-full bg-[var(--ck-home-accent,#b04a15)]" />
              <span className="text-3xs font-extrabold uppercase tracking-[0.16em] text-[var(--ck-home-ink,#b04a15)]">
                <TranslatedText text="Money campaigns" />
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <h2 className="text-2xl font-black tracking-tight leading-[1.2] text-stone-850 dark:text-stone-100">
                <TranslatedText text="Latest Active Campaigns" />
              </h2>
              <Link href="/campaigns" className="shrink-0 pb-1 text-3xs font-extrabold text-[var(--ck-home-ink,#b04a15)] uppercase tracking-wider hover:underline">
                <TranslatedText text="Browse All" /> →
              </Link>
            </div>
          </div>
          <div className="flex gap-4 overflow-x-auto pb-4 -mr-5 scrollbar-none snap-x snap-mandatory">
            {loading && <div className="flex justify-center py-10 w-full"><div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--ck-home-accent,#b04a15)]/20 border-t-[var(--ck-home-accent,#b04a15)]" /></div>}
            {!loading && campaigns.slice(0, 5).map(campaign => {
              const pct = Math.min(100, Math.round((campaign.amountRaised / campaign.targetAmount) * 100));
              return (
                <div key={campaign.id} className="bg-white dark:bg-zinc-900 rounded-[1.25rem] p-3.5 border border-[var(--ck-home-soft,#e8e2d5)] dark:border-zinc-800 flex gap-3.5 w-[310px] sm:w-[325px] snap-start shrink-0">
                  <div className="w-[100px] flex-shrink-0 flex flex-col justify-start">
                    <div className="relative h-18 w-full rounded-xl overflow-hidden bg-stone-100 dark:bg-zinc-950">
                      <LandingAttributes><Image src={campaign.imageUrl || getMobileCardImage(campaign.category, campaign.id)} alt={campaign.title} fill className="object-contain object-center" sizes="100px" /></LandingAttributes>
                    </div>
                    <p className="text-3xs font-black text-stone-800 dark:text-stone-100 mt-2 line-clamp-2 leading-snug"><TranslatedText text={campaign.title} /></p>
                  </div>
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <h4 className="text-2xs font-black text-stone-850 dark:text-stone-100 leading-snug truncate"><TranslatedText text={campaign.title} /></h4>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {[campaign.city, campaign.category].map(t => (
                        <span key={t} className="bg-[var(--ck-home-surface,#faf1e1)] dark:bg-zinc-850 text-[var(--ck-home-ink,#b04a15)] dark:text-[var(--ck-home-highlight,#fb923c)] font-extrabold text-5xs px-1.5 py-0.5 rounded tracking-wider uppercase"><TranslatedText text={t} /></span>
                      ))}
                    </div>
                    <div className="mt-2.5 space-y-1">
                      <div className="flex justify-between items-center text-4xs font-extrabold text-stone-400 uppercase">
                        <span><LandingText>Progress</LandingText></span><span className="text-[var(--ck-home-ink,#b04a15)]"><LandingText>{pct}</LandingText><LandingText>% Funded</LandingText></span>
                      </div>
                      <div className="w-full bg-stone-100 dark:bg-zinc-800 rounded-full h-1 overflow-hidden">
                        <div className="bg-[var(--ck-home-accent,#b04a15)] h-full rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-4xs text-stone-500 dark:text-stone-400 font-extrabold mt-1">₹{formatINR(campaign.amountRaised)}<LandingText> of ₹</LandingText>{formatINR(campaign.targetAmount)}</p>
                    </div>
                    <Link href={`/campaigns/${campaign.id}`} className="block w-full mt-2.5">
                      <button className="w-full bg-[var(--ck-home-accent,#b04a15)] hover:bg-[var(--ck-home-hover,#963c0d)] text-white font-extrabold py-2 rounded-lg text-4xs tracking-wide uppercase transition-all shadow-sm active:scale-95"><TranslatedText text="Donate Now" /></button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
            </section>
          </>
        )}

        {/* The needs nobody has taken */}
        {rakshaBandhan && (
          <UnclaimedSection
            requests={initialPublicRequests}
            excludeId={longestWaitingRequest?.id ?? null}
          />
        )}

        {/* SECTION 8 — THE PEOPLE BEHIND CAUSEKIND */}
        {(!useNewHome || showGivingHome) && <div className="-mx-5">
          <CreditsSection />
        </div>}

        {/* SECTION 9 — FINAL CTA (guests only: it asks them to join) */}
        {!isRoleHome && !useNewHome && (
          <div className="-mx-5">
            {!isRestoring && <FinalCtaComponent variant="mobile" card={!isGuest} />}
          </div>
        )}

        </></Suspense>}
      </div>}
      {/* Volunteer call to action, right before Contact us (owner, 2026-12-11). */}
      {useNewHome && <HomeVolunteer />}
      {/* Final CTA ("Someone near you is waiting…") under the volunteer section, every width (owner, 2026-12-11). */}
      {useNewHome && <NewHomeFinalCta isLoggedIn={!!user} audience={homeAudience} />}
      {/* Owner, 2026-12-10: the old Get help photo section is now a Contact us form, the last section on the page, for everyone. */}
      {useNewHome && <HomeContact />}
    </div>
  );
}
