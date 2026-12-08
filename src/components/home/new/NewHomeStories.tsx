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

const DONOR = "#b04a15";
const NGO = "#1e6b4f";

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

  const list = (reviews?.reviews ?? []).filter((r) => r.text?.trim()).slice(0, 3);

  useEffect(() => {
    if (list.length < 2 || paused || reduceMotion) return;
    const id = setTimeout(() => setOpen((o) => (o + 1) % list.length), 6000);
    return () => clearTimeout(id);
  }, [open, list.length, paused, reduceMotion]);

  if (!list.length && !met.length) return null;
  const total = met.reduce((s, m) => s + m.needs, 0);
  const max = Math.max(1, ...met.map((m) => m.needs));

  return (
    <section
      aria-labelledby="new-stories-h"
      className="mx-auto w-full max-w-[1440px] border-t border-stone-200/80 px-4 py-14 sm:px-6 lg:px-10 lg:py-20 dark:border-zinc-800"
    >
      <span className="text-xs font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--ck-role-accent)" }}>
        <LandingText>What people say</LandingText>
      </span>
      <h2
        id="new-stories-h"
        className="mt-2.5 text-3xl font-extrabold leading-[1.06] tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50"
      >
        <LandingText>Small things,</LandingText>{" "}
        <span className="font-serif font-medium italic" style={{ color: "var(--ck-role-accent)" }}>
          <LandingText>big next steps.</LandingText>
        </span>
      </h2>

      <div className={`mt-8 grid gap-4 ${list.length && met.length ? "lg:grid-cols-[1.35fr_0.65fr]" : ""}`}>
        {list.length > 0 && (
          <div
            className="grid content-start gap-3"
            onPointerEnter={() => setPaused(true)}
            onPointerLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            {list.map((r, i) => {
              const on = i === open;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-expanded={on}
                  className={`grid rounded-2xl border p-4 text-left transition ${
                    on
                      ? "border-stone-300 bg-white shadow-[0_24px_50px_-34px_rgba(18,16,14,0.35)] dark:border-zinc-700 dark:bg-zinc-900"
                      : "border-stone-200/80 bg-white/75 dark:border-zinc-800 dark:bg-zinc-900/70"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {r.avatarUrl ? (
                      <Image src={r.avatarUrl} alt="" width={40} height={40} className="rounded-full" unoptimized />
                    ) : (
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
                        style={{ background: DONOR }}
                      >
                        {r.name.slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <b className="block truncate text-[15px] text-stone-900 dark:text-stone-50">{r.name}</b>
                      <span className="flex items-center gap-0.5 text-amber-500" aria-label={`${r.rating} out of 5`}>
                        {Array.from({ length: 5 }, (_, k) => (
                          <Star
                            key={k}
                            className={`size-3.5 ${k < r.rating ? "fill-current" : "opacity-30"}`}
                            aria-hidden
                          />
                        ))}
                        <span className="ml-2 text-xs text-stone-500 dark:text-stone-400">{r.date}</span>
                      </span>
                    </div>
                  </div>
                  <p
                    className={`mt-2.5 font-serif text-[15px] leading-relaxed sm:text-base text-stone-800 dark:text-stone-100 ${
                      on ? "" : "line-clamp-2"
                    }`}
                  >
                    &ldquo;<TranslatedText text={r.text} />&rdquo;
                  </p>
                </button>
              );
            })}
            {reviews?.mapsUrl && (
              <a
                href={reviews.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1.5 px-1 pt-1 text-sm font-semibold no-underline hover:underline"
                style={{ color: "var(--ck-role-accent)" }}
              >
                <LandingText>Read all</LandingText> {reviews.totalReviews}{" "}
                <LandingText>reviews on Google</LandingText> · {reviews.overallRating.toFixed(1)} ★
              </a>
            )}
          </div>
        )}

        {met.length > 0 && (
          <aside className="flex flex-col self-start rounded-3xl bg-[#0e1311] p-6 text-[#eef1ee]">
            <b className="text-lg"><LandingText>Needs met so far</LandingText></b>
            <p className="mt-1 text-sm text-[#a6b0ab]">
              <LandingText>Items confirmed delivered with handover OTP.</LandingText>
            </p>
            <p className="mt-3 text-4xl font-extrabold tracking-tight">{total.toLocaleString("en-IN")}</p>
            <ul className="mt-4 grid list-none gap-2.5 p-0">
              {met.slice(0, 6).map((m) => (
                <li key={m.category} className="grid grid-cols-[110px_1fr_36px] items-center gap-2 text-[13px]">
                  <span className="truncate"><CategoryName id={m.category} /></span>
                  <span className="h-1.5 overflow-hidden rounded-full bg-[#26302c]">
                    <span
                      className="block h-full rounded-full"
                      style={{ width: `${(m.needs / max) * 100}%`, background: "var(--ck-role-highlight)" }}
                    />
                  </span>
                  <em className="text-right not-italic text-[#a6b0ab]">{m.needs}</em>
                </li>
              ))}
            </ul>
            <Link
              href="/requests"
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl text-sm font-bold text-white no-underline transition hover:opacity-95"
              style={{ background: NGO }}
            >
              <LandingText>Help meet the next one</LandingText> →
            </Link>
          </aside>
        )}
      </div>
    </section>
  );
}
