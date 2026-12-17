"use client";
import { LandingText, LandingAttributes } from "@/components/LandingTranslation";


import { useEffect, useRef, useState } from "react";
import { getImageProps } from "next/image";
import Link from "@/components/AppLink";
import { NewRequestLink } from "@/components/NewRequestLink";
import { DonateNowButton } from "@/components/donate/DonateNowButton";
import { MotionConfig } from "framer-motion";
import { ArrowRight, Heart, MapPin, UsersRound } from "lucide-react";
import { useTranslations } from "next-intl";

import { CategoryStrip } from "@/components/home/CategoryStrip";
import { TrustBand } from "@/components/home/TrustBand";
import { HeroCampaignCarousel } from "@/components/home/HeroCampaignCarousel";
import { HeroSuccessCarousel } from "@/components/home/HeroSuccessCarousel";
import { useAuth } from "@/hooks/useAuth";
import { useNavratriCampaign } from "@/hooks/useNavratriCampaign";
import { registerUrlPreserving } from "@/lib/postAuthDestination";

/** Navratri hero copy (11–20 Oct 2026, see src/lib/navratri.ts). Same for every role. */
const NAVRATRI_COPY = {
  headlineTop: "This Navratri,",
  headlineAccent: "Let Kindness Shine.",
  subtext:
    "Celebrate the spirit of giving. Connect with someone nearby and make this festive season brighter through meaningful donations.",
  alt: "Illustration of a woman and a man dancing garba with dandiya sticks",
};

/**
 * Festive accents floating around the dancers: marigold petals and diya
 * sparkles, drawn here rather than shipped as images. Positions are percent of
 * the dancers' own box, so they can never drift over the copy. Desktop only.
 */
const NAVRATRI_ACCENTS = [
  { kind: "petal", top: "6%", left: "8%", size: 14, rotate: -24, delay: 0 },
  { kind: "spark", top: "18%", left: "-3%", size: 12, rotate: 0, delay: 0.6 },
  { kind: "petal", top: "44%", left: "-5%", size: 12, rotate: 38, delay: 1.3 },
  { kind: "spark", top: "3%", left: "62%", size: 10, rotate: 0, delay: 2.1 },
  { kind: "petal", top: "30%", left: "97%", size: 13, rotate: 112, delay: 0.9 },
  { kind: "spark", top: "60%", left: "100%", size: 11, rotate: 0, delay: 1.8 },
  { kind: "petal", top: "74%", left: "3%", size: 11, rotate: -70, delay: 2.6 },
] as const;

function NavratriAccent({ kind, size }: { kind: "petal" | "spark"; size: number }) {
  return kind === "petal" ? (
    <svg viewBox="0 0 20 28" width={size} height={size * 1.4}>
      <path d="M10 1C15 7 18 13 17 18c-1 5-4 8-7 9-3-1-6-4-7-9C2 13 5 7 10 1Z" fill="#f28c1b" />
      <path d="M10 5c2 5 2 13 0 19" stroke="#ffd27a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" width={size} height={size}>
      <path d="M10 0c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10C6 9 9 6 10 0Z" fill="#f5b52e" />
    </svg>
  );
}

/** A 1x1 transparent GIF: the <picture> source for the breakpoint that must not fetch. */
const BLANK_PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * The phone and tablet Navratri ground: the portrait illustration in the normal
 * mobile hero's own photo shell, so the scrim, the seam fade, the transparent
 * header and every button style are the photo hero's, untouched. Hidden from
 * lg, where NavratriArt takes over, and the blank source keeps a desktop from
 * fetching it.
 */
function NavratriMobilePhoto() {
  const { props } = getImageProps({
    src: "/images/navratri-hero-mobile.webp",
    alt: NAVRATRI_COPY.alt,
    fill: true,
    loading: "eager",
    fetchPriority: "high",
    sizes: "(max-width: 1023px) 100vw, 1px",
  });
  return (
    <div className="ck-hero-photo-shell absolute inset-0 z-0 min-w-0 lg:hidden">
      <div className="ck-hero-photo-clip absolute inset-0 overflow-hidden bg-[#2a0f14]">
        <picture>
          <source media="(min-width: 1024px)" srcSet={BLANK_PIXEL} />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- alt is in props */}
          <LandingAttributes><img {...props} className="ck-hero-photo-image ck-navratri-mobile-photo object-cover" /></LandingAttributes>
        </picture>
      </div>
    </div>
  );
}

/**
 * The Navratri illustration. Layered: the floral borders and cream are the
 * stage's own background (CSS, desktop only, with the slow drift), and the
 * dancers are a transparent cut-out in front of them — sized from the room the
 * copy leaves, so they grow as large as the hero allows without touching the
 * buttons (styles.css, "Navratri hero"). One image for every width: next/image
 * serves phones a small rendition from the srcset, and there is no preload, so
 * a phone never fetches a desktop-sized file. Loops pause while the hero is
 * off screen.
 */
function NavratriArt() {
  const artRef = useRef<HTMLDivElement>(null);
  const { props: desktopProps } = getImageProps({
    src: "/images/navratri-hero-dancers.webp",
    alt: NAVRATRI_COPY.alt,
    width: 1290,
    height: 1280,
    loading: "eager",
    fetchPriority: "high",
    sizes: "(min-width: 1024px) 48vw, 1px",
  });

  useEffect(() => {
    const art = artRef.current;
    if (!art || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) delete art.dataset.offscreen;
      else art.dataset.offscreen = "";
    });
    io.observe(art);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={artRef} className="ck-navratri-art">
      <div className="ck-navratri-figure">
        <picture>
          {/* Below lg this layer is hidden and the portrait photo is the hero
              (NavratriMobilePhoto); the blank source keeps phones from
              fetching the desktop cut-out at all. */}
          <source media="(max-width: 1023px)" srcSet={BLANK_PIXEL} />
          {/* eslint-disable-next-line jsx-a11y/alt-text -- alt is in desktopProps */}
          <LandingAttributes><img {...desktopProps} className="ck-navratri-dancers" /></LandingAttributes>
        </picture>
        <span className="ck-navratri-accents" aria-hidden>
          {NAVRATRI_ACCENTS.map((a, i) => (
            <span
              key={i}
              className="ck-navratri-accent"
              style={{ top: a.top, left: a.left, rotate: `${a.rotate}deg`, animationDelay: `${a.delay}s` }}
            >
              <NavratriAccent kind={a.kind} size={a.size} />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

/**
 * Keep the reference's primary orange CTA useful for every auth state. During
 * hydration it keeps its space but is deliberately inert, preventing a guest
 * registration link from flashing for someone who is already signed in.
 */
function usePrimaryAction() {
  const t = useTranslations("hero");
  const { user, isRestoring } = useAuth();
  const role = user?.role.replace(/^ROLE_/, "");

  if (isRestoring) {
    return { href: null, label: t("ctaStartGiving") };
  }

  if (role === "DONOR") {
    return { href: "/items/new", label: t("ctaListItem") };
  }

  if (role === "DONEE") {
    return { href: "/requests/new", label: t("ctaRequestItem") };
  }

  if (role === "ADMIN") {
    return { href: "/admin/dashboard", label: t("ctaOpenDashboard") };
  }

  if (role === "SUPER_ADMIN") {
    return { href: "/admin/dashboard", label: t("ctaOpenDashboard") };
  }

  return {
    href: registerUrlPreserving("/items/new"),
    label: t("ctaStartGiving"),
  };
}

/** One responsive DOM tree keeps routes, tour anchors and auth behavior aligned. */
export function HeroSection() {
  const t = useTranslations("hero");
  const primaryAction = usePrimaryAction();
  const { user, isRestoring } = useAuth();
  const navratri = useNavratriCampaign();
  const headlineTop = navratri ? NAVRATRI_COPY.headlineTop : t("headlineTop");
  const headlineAccent = navratri ? NAVRATRI_COPY.headlineAccent : t("headlineAccent");
  const subtext = navratri ? NAVRATRI_COPY.subtext : t("subtext");
  const { props: mobilePhotoProps } = getImageProps({
    src: "/images/causekind-mobile-hero-v1.webp",
    alt: t("photoAlt"),
    fill: true,
    loading: "eager",
    fetchPriority: "high",
    sizes: "100vw",
  });

  return (
    <MotionConfig reducedMotion="user">
      <section
        data-tour="guest-hero"
        aria-labelledby="causekind-hero-title"
        className={`${navratri ? "ck-hero-navratri" : ""} ck-showcase-hero relative isolate overflow-hidden bg-[var(--surface-cream)] px-3 pb-3 pt-3 text-[#100c06] dark:text-stone-100 sm:px-5 sm:pb-4 sm:pt-4 lg:px-[clamp(2rem,3.4vw,5.5rem)] lg:pt-0`}
      >
        <div className="ck-hero-dot-field pointer-events-none absolute inset-x-0 bottom-0 h-[42%] opacity-55 dark:opacity-15" aria-hidden />

        <div className="ck-hero-frame relative z-10 mx-auto min-w-0 w-full max-w-[1920px]">
          {/* Below lg the photograph becomes the hero's ground rather than a
              cell beside the copy: the shell goes absolute, a scrim gives the
              copy a contrast floor, and the copy settles on the bottom edge
              where a thumb is. From lg it is the two-column stage it has always
              been.

              Restyled in place rather than as a second `lg:hidden` block, on
              purpose — this component keeps ONE responsive tree (see the note
              on HeroSection), and a parallel block would put a second copy of
              every CTA in the DOM at every width with only CSS hiding one.

              No height of its own: `.ck-showcase-hero` already stands the
              section at 100svh minus the header, so the stage only has to grow
              into it. Setting a second height here fought that one. */}
          <div className="ck-lead-hero-stage relative flex min-w-0 flex-1 flex-col bg-[#241b14] dark:bg-[#1a1512] lg:grid lg:flex-none lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:bg-[var(--surface-cream)] dark:lg:bg-[var(--surface-cream)]">
            {/* Heaviest at the foot where the copy lands, lifted again at the
                top so the header stays legible over a bright frame. */}
            <div
              className="pointer-events-none absolute inset-0 z-[6] bg-[linear-gradient(to_top,rgba(20,14,9,0.93)_0%,rgba(20,14,9,0.66)_38%,rgba(20,14,9,0.12)_70%,rgba(20,14,9,0.38)_100%)] lg:hidden"
              aria-hidden
            />

            <div className="ck-hero-copy relative z-10 mt-auto flex min-w-0 flex-col px-5 pb-[calc(var(--ck-bottom-chrome,5rem)+1rem)] pt-10 sm:px-7 lg:mt-0 lg:justify-center lg:px-0 lg:pb-[clamp(2.6rem,5vh,5.5rem)] lg:pl-[clamp(0.75rem,1.2vw,1.75rem)] lg:pr-[clamp(3rem,6vw,8rem)] lg:pt-[clamp(1.2rem,2.4vh,2.5rem)]">
              {/* The flanking rules here and the heart divider below are
                  desktop ornament: on a phone the two pairs cost roughly 70px
                  of an 844px screen and say nothing. */}
              {/* Desktop eyebrow is a microscopic pill (high-end pass,
                  2026-10-05) — it replaced the flanking-rule treatment. */}
              <div className="ck-hero-eyebrow hidden w-max items-center gap-2 rounded-md bg-[var(--ck-home-accent,#b04a15)]/[0.07] px-2.5 py-1 text-[var(--ck-home-ink,#c54805)] ring-1 ring-[var(--ck-home-accent,#b04a15)]/15 lg:flex dark:bg-white/5 dark:text-[var(--ck-home-highlight,#f29a65)] dark:ring-white/10">
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                <p className="text-[0.8rem] font-semibold tracking-[0.01em]">
                  {t("eyebrow")}
                </p>
              </div>

              {/* The phone composition gets its own compact signature. Desktop
                  already has a full eyebrow and divider treatment; duplicating
                  that there would make the two layouts compete. */}
              <div className="ck-mobile-hero-badge lg:hidden">
                <Heart className="size-3 fill-current" strokeWidth={0} aria-hidden />
                <span>{t("badge")}</span>
              </div>

              <h1
                id="causekind-hero-title"
                className="ck-hero-headline text-[#fdf5ed] lg:mt-[clamp(0.8rem,2vh,1.65rem)] lg:text-[#100c06] dark:text-stone-50"
              >
                {/* Mobile copy wraps naturally with the bundled condensed font;
                    desktop retains the existing two-line composition. */}
                <span className="block lg:whitespace-nowrap"><LandingText>{headlineTop}</LandingText></span>
                <span className={`ck-hero-headline-accent text-[var(--ck-home-highlight,#f0a06a)] lg:whitespace-nowrap lg:text-[var(--ck-home-ink,#c54805)] dark:text-[var(--ck-home-highlight,#ef8f54)] block`}>
                  <LandingText>{headlineAccent}</LandingText>
                </span>
              </h1>

              <p className="ck-hero-subtext mt-3.5 max-w-[30ch] text-[0.95rem] font-medium leading-relaxed text-[#fdf5ed]/80 [text-wrap:pretty] lg:mt-[clamp(0.7rem,1.8vh,1.4rem)] lg:text-sm lg:text-[#34322f] dark:text-stone-300 lg:max-w-[25rem] lg:text-[clamp(0.98rem,1.2vw,1.32rem)] lg:leading-[1.55]">
                <LandingText>{subtext}</LandingText>
              </p>

              <div data-guest={!user ? "true" : undefined} className="ck-hero-actions mt-6 flex w-full flex-col gap-3 lg:mt-[clamp(1rem,2.6vh,2.2rem)] lg:w-max lg:flex-row lg:flex-nowrap lg:gap-3">
                {primaryAction.href ? (
                  <NewRequestLink
                    href={primaryAction.href}
                    className="ck-hero-primary-cta ck-cta-live group relative isolate order-2 inline-flex min-h-11 min-w-0 w-full items-center justify-center gap-1.5 rounded-[0.8rem] bg-transparent px-2 text-[0.84rem] font-semibold leading-tight text-[#fdf5ed]/70 shadow-none lg:order-1 lg:min-h-12 lg:bg-[var(--ck-home-accent,#b04a15)] lg:text-[0.58rem] lg:font-extrabold lg:uppercase lg:tracking-[0.035em] lg:text-white lg:shadow-[0_11px_25px_rgba(var(--ck-home-shadow-rgb,176,74,21),0.27)] transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-[var(--ck-home-hover,#c45520)] hover:shadow-[0_15px_30px_rgba(var(--ck-home-shadow-rgb,176,74,21),0.33)] active:translate-y-0 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-role-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fdf5ed] dark:focus-visible:ring-[var(--ck-home-highlight,#f29a65)] dark:focus-visible:ring-offset-[#1a1512] lg:min-h-14 lg:w-auto lg:shrink-0 lg:gap-3 lg:whitespace-nowrap lg:rounded-full lg:px-6 sm:text-xs sm:tracking-[0.045em]"
                  >
                    <MapPin className="ck-hero-cta-icon relative z-[1] hidden size-4 shrink-0 lg:block" strokeWidth={2} aria-hidden />
                    {!user && !isRestoring && <span aria-hidden="true" className="ck-hero-signup-prompt lg:hidden"><LandingText>{t.has("givingPrompt") ? t("givingPrompt") : "Have something to give?"}</LandingText></span>}
                    <span className="relative z-[1] min-w-0 text-center"><LandingText>{primaryAction.label}</LandingText></span>
                    <ArrowRight className="ck-hero-action-arrow relative z-[1] size-4 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1 sm:size-5" aria-hidden />
                  </NewRequestLink>
                ) : (
                  <span
                    aria-hidden
                    className="ck-hero-auth-placeholder ck-hero-primary-cta inline-flex min-h-12 min-w-0 w-full items-center justify-center gap-1.5 rounded-[0.8rem] bg-[var(--ck-home-accent,#b04a15)]/70 px-2 text-[0.58rem] font-extrabold uppercase leading-tight tracking-[0.035em] text-white/80 lg:min-h-14 lg:w-auto lg:shrink-0 lg:gap-3 lg:whitespace-nowrap lg:rounded-full lg:px-6 sm:text-xs sm:tracking-[0.045em]"
                  >
                    <MapPin className="size-4 shrink-0 sm:size-5" />
                    <span className="min-w-0 text-center"><LandingText>{primaryAction.label}</LandingText></span>
                    <ArrowRight className="ck-hero-action-arrow size-4 shrink-0 sm:size-5" />
                  </span>
                )}

                {/* Donees do not browse other people's needs: no board link for them. */}
                {user?.role !== "DONEE" && (
                <Link
                  href="/requests"
                  className="ck-hero-secondary-cta group relative isolate order-1 inline-flex min-h-14 min-w-0 w-full items-center justify-center gap-1.5 rounded-[0.8rem] bg-[#fdf5ed] px-5 text-[0.95rem] font-extrabold leading-tight text-[#1a130d] shadow-none lg:order-2 lg:min-h-12 lg:bg-transparent lg:px-2 lg:text-[0.56rem] lg:uppercase lg:tracking-[0.02em] lg:text-[var(--ck-home-ink,#b04a15)] lg:shadow-[inset_0_0_0_1.5px_rgba(var(--ck-home-shadow-rgb,176,74,21),0.62)] transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-white/55 hover:shadow-[inset_0_0_0_1.5px_rgba(var(--ck-home-shadow-rgb,176,74,21),0.82),0_10px_22px_rgba(var(--ck-home-shadow-rgb,176,74,21),0.11)] active:translate-y-0 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-home-accent,#b04a15)] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fdf5ed] dark:text-[var(--ck-home-ink,#e07b3a)] dark:hover:bg-white/5 dark:focus-visible:ring-offset-[#1a1512] lg:min-h-14 lg:w-auto lg:shrink-0 lg:gap-3 lg:whitespace-nowrap lg:rounded-full lg:px-6 lg:text-xs lg:tracking-[0.04em]"
                >
                  <UsersRound className="ck-hero-cta-icon relative z-[1] hidden size-4 shrink-0 lg:block" strokeWidth={2} aria-hidden />
                  <span className="relative z-[1] min-w-0 text-center">{t("ctaBrowse")}</span>
                  <ArrowRight className="ck-hero-action-arrow relative z-[1] size-4 shrink-0 transition-transform duration-200 ease-out group-hover:translate-x-1 sm:size-5" aria-hidden />
                </Link>
                )}

                {/* Phone/tablet only: on desktop the Donate button lives on each hero campaign slide. */}
                <DonateNowButton
                  size="sm"
                  className="ck-hero-donate-cta order-3 w-full lg:hidden"
                />
              </div>
              <div className="ck-mobile-hero-trust lg:hidden">
                <TrustBand />
              </div>
            </div>

            {navratri ? <><NavratriMobilePhoto /><NavratriArt /></> : <><div className="ck-hero-photo-shell absolute inset-0 z-0 min-w-0 lg:relative lg:inset-auto lg:min-h-[clamp(10.5rem,24vh,14rem)]">
              <div className="ck-hero-photo-clip absolute inset-0 overflow-hidden bg-[var(--ck-home-highlight,#e9c69d)]">
                {/* Phone/tablet keep the photo as the hero ground; the blank
                    desktop source stops lg from fetching it. */}
                <picture className="lg:hidden">
                <source media="(min-width: 1024px)" srcSet={BLANK_PIXEL} />
                <LandingAttributes><img {...mobilePhotoProps} className="ck-hero-photo-image object-cover object-center" /></LandingAttributes>
                </picture>
                {/* Desktop: live campaigns rotate inside the curve (grey band
                    from ::before stays), each with its own Donate button. */}
                <div className="absolute inset-0 hidden lg:block">
                  {/* Donees came to ask, not to give (owner, 2026-12-02): they see
                      real met-needs counts instead of money-asking campaigns. */}
                  {user?.role?.replace(/^ROLE_/, "") === "DONEE" ? <HeroSuccessCarousel /> : <HeroCampaignCarousel />}
                </div>
              </div>
            </div></>}

            {/* Melts the hero's bottom edge into the section below it, so the
                photograph and the cream read as one surface rather than two
                stacked blocks with a cut between them. Mobile only — on desktop
                the hero already ends on cream.

                Markup rather than a `::after` on the hero: that was tried, it
                computed correctly and never painted, buried under one of the
                hero's own opaque layers. A real element can be proven to be on
                top. Its height keeps it clear of the trust band — see the note
                in styles.css for why that matters. */}
            <div className="ck-hero-seam-fade pointer-events-none absolute inset-x-0 bottom-0 z-20 lg:hidden" aria-hidden />
          </div>

          <div className="ck-hero-category-rail relative z-30 -mt-3 lg:-mt-[clamp(1.75rem,3.7vh,2.75rem)]">
            <CategoryStrip />
          </div>

          <div className="ck-hero-trust-rail relative z-20 hidden lg:block lg:mt-[clamp(1.25rem,2.4vh,1.65rem)]">
            <TrustBand />
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
