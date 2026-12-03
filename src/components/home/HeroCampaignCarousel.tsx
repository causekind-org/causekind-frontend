"use client";

import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import { DonateNowButton } from "@/components/donate/DonateNowButton";
import { FEATURES } from "@/lib/features";
import { fundraisers, sahasCampaigns } from "@/lib/api";
import { tabOf } from "@/features/sahas/sahasUi";
import { formatINR } from "@/features/fundraising/ui";
import { useTranslations } from "next-intl";

/**
 * Desktop hero, right side: live campaigns rotating inside the curved panel
 * (the grey band behind it is `.ck-hero-photo-shell::before`, untouched).
 * Sahas campaigns that take money first, then live fundraisers. Each slide
 * carries its own Donate button, straight to that campaign's donate page.
 */
type Slide = {
  key: string;
  kind: string;
  title: string;
  place: string | null;
  image: string | null;
  alt: string;
  raised: number;
  target: number | null;
  href: string;
  donateHref: string;
};

const MAX_SLIDES = 6;
const ROTATE_MS = 6000;

export function HeroCampaignCarousel() {
  const t = useTranslations("hero");
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let alive = true;
    const sahasP = FEATURES.sahas
      ? sahasCampaigns.live().then((cards) =>
          cards
            .filter((c) => tabOf(c.phase) === "active" && c.collectsMoney && c.moneyOpen)
            .map<Slide>((c) => ({
              key: `s-${c.slug}`,
              kind: "sahas",
              title: c.title,
              place: [c.city, c.state].filter(Boolean).join(", ") || null,
              image: c.imageUrl,
              alt: c.coverAltText ?? "",
              raised: c.amountRaised ?? 0,
              target: c.targetAmount,
              href: `/sahas/${c.slug}`,
              donateHref: `/sahas/${c.slug}/donate`,
            })),
        ).catch(() => [] as Slide[])
      : Promise.resolve([] as Slide[]);
    const fundP = FEATURES.fundraising
      ? fundraisers.live().then((cards) =>
          cards.map<Slide>((c) => ({
            key: `f-${c.id}`,
            kind: "fundraiser",
            title: c.title ?? t("campaignFundraiser"),
            place: c.location,
            image: c.coverUrl,
            alt: c.coverAltText ?? "",
            raised: c.raised,
            target: c.target,
            href: `/fundraisers/${c.id}`,
            donateHref: `/fundraisers/${c.id}/donate`,
          })),
        ).catch(() => [] as Slide[])
      : Promise.resolve([] as Slide[]);
    Promise.all([sahasP, fundP]).then(([s, f]) => {
      if (alive) setSlides([...s, ...f].slice(0, MAX_SLIDES));
    });
    return () => { alive = false; };
  }, []);

  const count = slides?.length ?? 0;
  useEffect(() => {
    if (count < 2 || paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [count, paused]);

  // Loading: a quiet warm panel, no layout jump.
  if (slides === null) {
    return <div className="absolute inset-0 animate-pulse bg-[#efe4d8] dark:bg-stone-800" aria-hidden />;
  }

  if (count === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-end bg-[#f3e7da] pr-[8%] dark:bg-stone-800">
        <div className="max-w-sm text-right">
          <p className="text-2xl font-extrabold text-[#1f140d] dark:text-stone-100">{t("campaignsSoonTitle")}</p>
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">{t("campaignsSoonBody")}</p>
          <DonateNowButton size="md" className="mt-5" />
        </div>
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 [--ck-slide-controls:calc(clamp(1.75rem,3.7vh,2.75rem)+1.75rem)]"
      role="region"
      aria-roledescription="carousel"
      aria-label={t("campaignsLabel")}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (count < 2) return;
        if (e.key === "ArrowRight") { e.preventDefault(); setIndex((i) => (i + 1) % count); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); setIndex((i) => (i - 1 + count) % count); }
      }}
    >
      {slides!.map((s, i) => {
        const active = i === index;
        const pct = s.target ? Math.min(100, Math.round((s.raised / s.target) * 100)) : null;
        return (
          <div
            key={s.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}: ${s.title}`}
            aria-hidden={!active}
            inert={!active ? true : undefined}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${active ? "opacity-100" : "opacity-0"}`}
          >
            <div className="absolute inset-0 bg-[#e9d6c2] dark:bg-stone-800">
              {s.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={s.image}
                  alt={s.alt}
                  className={`h-full w-full object-cover transition-transform duration-[7000ms] ease-out ${active ? "scale-105" : "scale-100"}`}
                  loading={i === 0 ? "eager" : "lazy"}
                />
              )}
            </div>
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1a0f08]/85 via-[#1a0f08]/25 to-transparent" aria-hidden />

            {/* Card sits right of the curve, so the ellipse never cuts it. Its foot
                clears the controls row below (--ck-slide-controls), which in turn
                clears the category rail that overlaps the hero's bottom edge. */}
            <div className="absolute bottom-[calc(var(--ck-slide-controls)+2.25rem+2rem)] left-[12%] right-[4%] flex flex-col items-center text-center text-white">
              <span className="inline-flex items-center rounded-md bg-black/35 px-2 py-0.5 text-[0.68rem] font-semibold text-white ring-1 ring-white/20 backdrop-blur-sm">
                {s.kind === "sahas" ? t("campaignSahas") : t("campaignFundraiser")}
              </span>
              <Link href={s.href} className="mt-2 block max-w-[32ch] mx-auto text-[clamp(1rem,1.25vw,1.3rem)] font-bold leading-snug text-white no-underline">
                {s.title}
              </Link>
              {s.place && (
                <p className="mt-1.5 flex items-center justify-center gap-1 text-xs text-white/80">
                  <MapPin className="size-3.5" aria-hidden /> {s.place}
                </p>
              )}
              <div className="mt-3.5">
                <div className="mx-auto w-[18rem] max-w-full">
                  {pct !== null && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% raised`}>
                      <span className="block h-full rounded-full bg-[var(--ck-home-highlight,#f0a06a)]" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                  <p className="mt-1.5 text-xs tabular-nums text-white/90">
                    {s.target
                      ? t.rich("campaignCollected", { raised: formatINR(s.raised), target: formatINR(s.target), b: (c) => <strong className="text-white">{c}</strong> })
                      : t.rich("campaignCollectedNoTarget", { raised: formatINR(s.raised), b: (c) => <strong className="text-white">{c}</strong> })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* Controls row: arrows and dots, then the Donate button for the slide
          on screen (it follows the slide as it changes). */}
      <div className="absolute bottom-[var(--ck-slide-controls)] left-[12%] right-[4%] z-10 flex items-center justify-center gap-2.5">
        {count > 1 && (<>
          <button
            type="button"
            onClick={() => setIndex((i) => (i - 1 + count) % count)}
            aria-label={t("campaignPrev")}
            className="mr-2 grid size-9 place-items-center rounded-lg bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          {slides!.map((s, i) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Show campaign ${i + 1}`}
              aria-current={i === index}
              className={`h-2 rounded-full transition-all duration-300 ${i === index ? "w-7 bg-white" : "w-2 bg-white/45 hover:bg-white/70"}`}
            />
          ))}
          <button
            type="button"
            onClick={() => setIndex((i) => (i + 1) % count)}
            aria-label={t("campaignNext")}
            className="ml-2 grid size-9 place-items-center rounded-lg bg-white/15 text-white ring-1 ring-white/25 backdrop-blur-sm transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </>)}
        <DonateNowButton
          key={slides![index]?.key}
          size="sm"
          href={slides![index]?.donateHref ?? "/donate"}
          direct
          className={`ck-hero-donate-cta ck-hero-slide-donate shrink-0 ${count > 1 ? "ml-4" : ""}`}
        />
      </div>
    </div>
  );
}
