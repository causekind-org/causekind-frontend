"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Star } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { CategoryName } from "@/components/CategoryName";
import { getFulfilledNeedSummaries, type FulfilledNeedSummary } from "@/lib/api";
import { getReviews, type GoogleReviewsData } from "@/data/googleReviews";

/**
 * Phase 3 Guest Home Stories & Verified Outcomes (2026-12-08):
 * Left: real Google reviews with click/focus/hover pause and reduced-motion safety.
 * Right: real fulfilled-needs counts by category from /api/v1/stats/fulfilled-needs.
 * Hides cleanly if both sources are empty.
 */


export function NewHomeStories({ initialReviews }: { initialReviews: GoogleReviewsData | null }) {
  const [reviews, setReviews] = useState<GoogleReviewsData | null>(initialReviews);
  const [met, setMet] = useState<FulfilledNeedSummary[]>([]);

  useEffect(() => {
    const ac = new AbortController();
    if (!initialReviews) {
      getReviews(ac.signal).then((r) => { if (r) setReviews(r); }).catch(() => {});
    }
    getFulfilledNeedSummaries()
      .then((m) => setMet((m ?? []).filter((x) => x.needs > 0).sort((a, b) => b.needs - a.needs)))
      .catch(() => {});
    return () => ac.abort();
  }, [initialReviews]);

  const list = (reviews?.reviews ?? []).filter((r) => r.text?.trim());
  if (!list.length && !met.length) return null;
  const total = met.reduce((s, m) => s + m.needs, 0);

  const top = met[0];

  return (
    <section
      aria-labelledby="new-stories-h"
      className="mx-auto w-full max-w-[1200px] border-t border-stone-200/80 px-4 py-12 sm:px-6 lg:px-10 lg:py-16 dark:border-zinc-800"
    >
      {/* Big rating hero (owner, 2026-12-09, idea 4): the score on the left,
          reviews drifting slowly upward on the right. Hover/focus pauses;
          reduced motion shows a still list. */}
      <style>{`@keyframes ck-rv-up{from{transform:translateY(0)}to{transform:translateY(-50%)}}
.ck-rv-track{animation:ck-rv-up var(--ck-rv-dur,40s) linear infinite}
.ck-rv-col:hover .ck-rv-track,.ck-rv-col:focus-within .ck-rv-track{animation-play-state:paused}
@media (prefers-reduced-motion:reduce){.ck-rv-track{animation:none}}`}</style>
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--ck-role-accent)" }}>
            <LandingText>What people say</LandingText>
          </span>
          <h2
            id="new-stories-h"
            className="mt-2 text-2xl font-extrabold leading-[1.08] tracking-tight text-stone-900 sm:text-4xl dark:text-stone-50"
          >
            <LandingText>Small things,</LandingText>{" "}
            <span className="font-serif font-medium italic" style={{ color: "var(--ck-role-accent)" }}>
              <LandingText>big next steps.</LandingText>
            </span>
          </h2>
          {reviews && reviews.totalReviews > 0 && (
            <div className="mt-8">
              <div className="flex items-end gap-4">
                <b className="text-[96px] font-extrabold leading-[0.85] tracking-[-0.05em] text-stone-900 sm:text-[128px] dark:text-stone-50">
                  {reviews.overallRating.toFixed(1)}
                </b>
                <div className="pb-2">
                  <span className="flex gap-0.5 text-amber-500" aria-label={`${reviews.overallRating.toFixed(1)} out of 5`}>
                    {Array.from({ length: 5 }, (_, k) => (
                      <Star key={k} className={`size-6 ${k < Math.round(reviews.overallRating) ? "fill-current" : "opacity-30"}`} aria-hidden />
                    ))}
                  </span>
                  <small className="mt-1.5 block text-sm text-stone-500 dark:text-stone-400">
                    <LandingText>From</LandingText> {reviews.totalReviews} <LandingText>Google reviews</LandingText>
                  </small>
                </div>
              </div>
              {reviews.mapsUrl && (
                <a
                  href={reviews.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-bold no-underline transition hover:opacity-90"
                  style={{ borderColor: "var(--ck-role-accent)", color: "var(--ck-role-accent)" }}
                >
                  <LandingText>Read them on Google</LandingText> →
                </a>
              )}
            </div>
          )}
        </div>

        {list.length > 0 && (
          <div
            className="ck-rv-col relative h-[380px] overflow-hidden sm:h-[440px]"
            style={{
              WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 14%, #000 86%, transparent)",
              maskImage: "linear-gradient(to bottom, transparent, #000 14%, #000 86%, transparent)",
              ["--ck-rv-dur" as string]: `${Math.max(24, list.length * 9)}s`,
            }}
          >
            <div className={list.length > 1 ? "ck-rv-track" : undefined}>
              {(list.length > 1 ? [...list, ...list] : list).map((r, i) => (
                <figure
                  key={`${r.id}-${i}`}
                  aria-hidden={i >= list.length || undefined}
                  className="m-0 mb-3 rounded-2xl border border-stone-200 bg-white px-5 py-4 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <figcaption className="flex items-center gap-2.5">
                    <Avatar r={r} size={32} />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-sm text-stone-900 dark:text-stone-50">{r.name}</b>
                      <span className="text-[11px] text-stone-500 dark:text-stone-400">{r.date}</span>
                    </div>
                    <span className="flex gap-0.5 text-amber-500" aria-label={`${r.rating} out of 5`}>
                      {Array.from({ length: 5 }, (_, k) => (
                        <Star key={k} className={`size-3 ${k < r.rating ? "fill-current" : "opacity-30"}`} aria-hidden />
                      ))}
                    </span>
                  </figcaption>
                  <blockquote className="m-0 mt-2.5 line-clamp-4 text-[14px] leading-relaxed text-stone-700 dark:text-stone-200">
                    <TranslatedText text={r.text} />
                  </blockquote>
                </figure>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="mt-10" />
      {met.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#0e1311] px-5 py-3.5 text-[#eef1ee]">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold"
              style={{ background: "var(--ck-role-accent)", color: "var(--ck-role-on-accent)" }}
              aria-hidden
            >
              ✓
            </span>
            <p className="m-0 text-sm">
              <b>
                {total.toLocaleString("en-IN")} <LandingText>{total === 1 ? "need met so far" : "needs met so far"}</LandingText>
              </b>{" "}
              <span className="text-[#a6b0ab]">
                · {top && <CategoryName id={top.category} />}
                {met.length > 1 ? ` +${met.length - 1}` : ""} · <LandingText>confirmed with handover OTP</LandingText>
              </span>
            </p>
          </div>
          <Link
            href="/requests"
            className="inline-flex min-h-10 items-center rounded-xl px-4 text-[13px] font-bold no-underline transition hover:opacity-95"
            style={{ background: "var(--ck-role-accent)", color: "var(--ck-role-on-accent)" }}
          >
            <LandingText>Help meet the next one</LandingText> →
          </Link>
        </div>
      )}
    </section>
  );
}

function Avatar({ r, size }: { r: { name: string; avatarUrl?: string | null }; size: number }) {
  return r.avatarUrl ? (
    <Image src={r.avatarUrl} alt="" width={size} height={size} className="shrink-0 rounded-full" unoptimized />
  ) : (
    <span
      className="grid shrink-0 place-items-center rounded-full text-xs font-bold"
      style={{ width: size, height: size, background: "var(--ck-role-accent)", color: "var(--ck-role-on-accent)" }}
    >
      {r.name.slice(0, 1)}
    </span>
  );
}
