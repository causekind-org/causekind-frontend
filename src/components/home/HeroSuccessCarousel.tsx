"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, HeartHandshake } from "lucide-react";
import { NewRequestLink } from "@/components/NewRequestLink";
import { CategoryName } from "@/components/CategoryName";
import { getFulfilledNeedSummaries, getInKindStats } from "@/lib/api";

/**
 * Desktop hero, right side, for DONEES only (owner, 2026-12-02, idea 4).
 *
 * <p>A donee came to ask for help, so the money-asking campaign slider
 * (HeroCampaignCarousel) is replaced for them by proof that asking works:
 * real counts of needs that were met. Only real numbers from the server — no
 * invented names or stories. Slide 1 is the total of confirmed handovers; the
 * rest are the categories with the most met needs. Navy, the donee colour.
 */
type Slide =
  | { key: string; kind: "number"; number: number; category: string | null }
  /** Below MIN_TO_SHOW: name what people received, without a weak-looking count. */
  | { key: string; kind: "kinds"; categories: string[] };

const MAX_SLIDES = 5;
/**
 * Smallest count worth showing as a big number (owner, 2026-12-02: "2 needs"
 * looked bad). Smaller real counts still appear, as a list of what people got.
 */
const MIN_TO_SHOW = 10;
const ROTATE_MS = 6000;

export function HeroSuccessCarousel() {
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      getInKindStats().catch(() => null),
      getFulfilledNeedSummaries().catch(() => []),
    ]).then(([stats, byCategory]) => {
      if (!alive) return;
      const out: Slide[] = [];
      if (stats && stats.verifiedHandovers >= MIN_TO_SHOW) {
        out.push({ key: "total", kind: "number", number: stats.verifiedHandovers, category: null });
      }
      const met = [...byCategory].filter(c => c.needs > 0).sort((a, b) => b.needs - a.needs);
      met.filter(c => c.needs >= MIN_TO_SHOW)
        .slice(0, MAX_SLIDES - out.length)
        .forEach(c => out.push({ key: `c-${c.category}`, kind: "number", number: c.needs, category: c.category }));
      const small = met.filter(c => c.needs < MIN_TO_SHOW).map(c => c.category);
      if (small.length) out.push({ key: "kinds", kind: "kinds", categories: small.slice(0, 4) });
      setSlides(out);
    });
    return () => { alive = false; };
  }, []);

  const count = slides?.length ?? 0;
  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndex(i => (i + 1) % count), ROTATE_MS);
    return () => window.clearInterval(id);
  }, [count, paused]);

  if (slides === null) {
    return <div className="absolute inset-0 animate-pulse bg-[#dfe7f1] dark:bg-slate-800" aria-hidden />;
  }

  const cta = (
    <NewRequestLink href="/requests/new" className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-bold text-[#1e3a60] no-underline shadow-md hover:bg-[#eef4fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
      Ask for what you need
    </NewRequestLink>
  );

  // No numbers yet: an honest, warm message instead of a zero.
  if (count === 0) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-[#1e3a60] pl-[12%] pr-[4%] text-white">
        <div className="max-w-sm text-center">
          <HeartHandshake className="mx-auto size-12 text-[#a9cdf5]" aria-hidden />
          <p className="mt-3 text-2xl font-bold" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>Neighbours helping neighbours</p>
          <p className="mt-2 text-sm text-[#d6e4f5]">Ask for what you need. People near you can see it and offer to help. It is free.</p>
          {cta}
        </div>
      </div>
    );
  }

  return (
    <div
      className="absolute inset-0 bg-[#1e3a60] text-white [--ck-slide-controls:calc(clamp(1.75rem,3.7vh,2.75rem)+1.75rem)]"
      role="region"
      aria-roledescription="carousel"
      aria-label="Needs that were met"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={e => {
        if (count < 2) return;
        if (e.key === "ArrowRight") { e.preventDefault(); setIndex(i => (i + 1) % count); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); setIndex(i => (i - 1 + count) % count); }
      }}
    >
      {slides.map((s, i) => {
        const active = i === index;
        return (
          <div
            key={s.key}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={!active}
            inert={!active ? true : undefined}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${active ? "opacity-100" : "opacity-0"}`}
          >
            <div className="absolute bottom-[calc(var(--ck-slide-controls)+2.25rem+1rem)] left-[12%] right-[4%] flex flex-col items-center text-center">
              <span className="inline-flex items-center rounded-md bg-white/10 px-2 py-0.5 text-[0.68rem] font-semibold ring-1 ring-white/20">
                Real results
              </span>
              {s.kind === "number" ? (<>
                <p className="mt-3 text-[clamp(3rem,6vw,5rem)] font-bold leading-none tabular-nums" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
                  {s.number.toLocaleString("en-IN")}
                </p>
                <p className="mt-2 max-w-[30ch] text-[clamp(1rem,1.25vw,1.3rem)] font-bold leading-snug">
                  {s.category
                    ? <>needs for <CategoryName id={s.category} /> met by people nearby</>
                    : <>items handed over to people who asked, each one confirmed with a code</>}
                </p>
              </>) : (<>
                <p className="mt-3 max-w-[22ch] text-[clamp(1.6rem,2.4vw,2.4rem)] font-bold leading-tight" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
                  People who asked have received
                </p>
                <ul className="mt-4 flex max-w-md flex-wrap justify-center gap-2">
                  {s.categories.map(c => (
                    <li key={c} className="rounded-xl bg-white/12 px-4 py-2 text-sm font-bold ring-1 ring-white/25">
                      <CategoryName id={c} />
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-[#d6e4f5]">from people living near them.</p>
              </>)}
              <p className="mt-1.5 text-xs text-[#a9cdf5]">You can ask too. It is free.</p>
              {cta}
            </div>
          </div>
        );
      })}

      {count > 1 && (
        <div className="absolute bottom-[var(--ck-slide-controls)] left-[12%] right-[4%] z-10 flex items-center justify-center gap-2.5">
          <button type="button" onClick={() => setIndex(i => (i - 1 + count) % count)} aria-label="Previous"
            className="mr-2 grid size-9 place-items-center rounded-lg bg-white/15 ring-1 ring-white/25 hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          {slides.map((s, i) => (
            <button key={s.key} type="button" onClick={() => setIndex(i)} aria-label={`Show ${i + 1}`} aria-current={i === index}
              className={`h-2 rounded-full transition-all duration-300 ${i === index ? "w-7 bg-white" : "w-2 bg-white/45 hover:bg-white/70"}`} />
          ))}
          <button type="button" onClick={() => setIndex(i => (i + 1) % count)} aria-label="Next"
            className="ml-2 grid size-9 place-items-center rounded-lg bg-white/15 ring-1 ring-white/25 hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
