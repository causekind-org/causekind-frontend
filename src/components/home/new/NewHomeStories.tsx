"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Star } from "lucide-react";
import { useReducedMotion } from "framer-motion";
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
  const reduceMotion = useReducedMotion();
  const [reviews, setReviews] = useState<GoogleReviewsData | null>(initialReviews);
  const [met, setMet] = useState<FulfilledNeedSummary[]>([]);
  const [open, setOpen] = useState(0);
  const [paused, setPaused] = useState(false);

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
  const PAGE = 3;
  const pageStart = Math.floor(open / PAGE) * PAGE;
  const pageItems = list.slice(pageStart, pageStart + PAGE);
  const pages = Math.ceil(list.length / PAGE);

  useEffect(() => {
    if (list.length < 2 || paused || reduceMotion) return;
    const id = setTimeout(() => setOpen((o) => (o + 1) % list.length), 6000);
    return () => clearTimeout(id);
  }, [open, list.length, paused, reduceMotion]);

  if (!list.length && !met.length) return null;
  const total = met.reduce((s, m) => s + m.needs, 0);

  const cur = list[Math.min(open, list.length - 1)];
  const top = met[0];

  return (
    <section
      aria-labelledby="new-stories-h"
      className="mx-auto w-full max-w-[1200px] border-t border-stone-200/80 px-4 py-12 sm:px-6 lg:px-10 lg:py-16 dark:border-zinc-800"
    >
      <div className="flex flex-wrap items-end justify-between gap-5">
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
        </div>
        {reviews && reviews.totalReviews > 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <b className="text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">
              {reviews.overallRating.toFixed(1)}
            </b>
            <div className="leading-tight">
              <span className="text-sm text-amber-500" aria-hidden>★★★★★</span>
              <small className="block text-xs text-stone-500 dark:text-stone-400">
                {reviews.totalReviews} <LandingText>Google reviews</LandingText>
              </small>
              {reviews.mapsUrl && (
                <a
                  href={reviews.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold no-underline hover:underline"
                  style={{ color: "var(--ck-role-accent)" }}
                >
                  <LandingText>Read them on Google</LandingText> →
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {cur && (
        <div
          className="mt-7"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <figure
            className="relative m-0 rounded-3xl border border-stone-200 bg-white px-6 py-6 shadow-[0_24px_50px_-38px_rgba(18,16,14,0.35)] sm:px-8 sm:py-7 dark:border-zinc-800 dark:bg-zinc-900"
            aria-live="polite"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute left-5 top-1 font-serif text-[80px] leading-none opacity-15"
              style={{ color: "var(--ck-role-accent)" }}
            >
              &ldquo;
            </span>
            <blockquote className="relative m-0 font-serif text-base leading-relaxed text-stone-800 sm:text-[17px] dark:text-stone-100">
              <TranslatedText text={cur.text} />
            </blockquote>
            <figcaption className="mt-4 flex items-center gap-2.5">
              <Avatar r={cur} size={36} />
              <div className="min-w-0">
                <b className="block truncate text-sm text-stone-900 dark:text-stone-50">{cur.name}</b>
                <span className="flex items-center gap-0.5 text-amber-500" aria-label={`${cur.rating} out of 5`}>
                  {Array.from({ length: 5 }, (_, k) => (
                    <Star key={k} className={`size-3 ${k < cur.rating ? "fill-current" : "opacity-30"}`} aria-hidden />
                  ))}
                  <span className="ml-2 text-[11px] text-stone-500 dark:text-stone-400">{cur.date}</span>
                </span>
              </div>
            </figcaption>
          </figure>

          {list.length > 1 && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {pageItems.map((r, j) => {
                const i = pageStart + j;
                const on = i === open;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setOpen(i)}
                    aria-pressed={on}
                    className="flex min-w-0 items-center gap-2.5 rounded-2xl border bg-white px-3 py-2.5 text-left transition dark:bg-zinc-900"
                    style={{
                      borderColor: on ? "var(--ck-role-accent)" : undefined,
                      boxShadow: on ? "inset 0 0 0 1px var(--ck-role-accent)" : undefined,
                    }}
                  >
                    <Avatar r={r} size={30} />
                    <div className="min-w-0 flex-1">
                      <b className="block truncate text-[13px] text-stone-900 dark:text-stone-50">{r.name}</b>
                      <small className="block truncate text-[11px] text-stone-500 dark:text-stone-400">{r.text}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {pages > 1 && (
            <div className="mt-3 flex justify-center gap-1.5" aria-label="Review pages">
              {Array.from({ length: pages }, (_, k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setOpen(k * PAGE)}
                  aria-label={`Reviews ${k * PAGE + 1}–${Math.min(list.length, k * PAGE + PAGE)}`}
                  aria-current={k * PAGE === pageStart}
                  className="h-1.5 rounded-full transition-all"
                  style={{
                    width: k * PAGE === pageStart ? 20 : 6,
                    background: k * PAGE === pageStart ? "var(--ck-role-accent)" : "rgba(120,113,108,0.35)",
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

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
