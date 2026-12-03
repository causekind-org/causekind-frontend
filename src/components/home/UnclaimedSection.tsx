"use client";
import { LandingText } from "@/components/LandingTranslation";


import { useId } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import type { PublicItemRequest } from "@/lib/api";
import { daysWaiting, longestWaiting, waitingLabel } from "@/lib/raksha-bandhan";
import { CategoryName } from "@/components/CategoryName";

/**
 * "The Unclaimed" — the needs that have waited longest with nobody behind them.
 *
 * <p><b>This is the inversion of every other list on the site.</b> The board,
 * the carousels and the category pages all lead with the newest request, which
 * is the ordinary and correct default: it is fresh, it is likely still relevant,
 * and it rewards a donee for posting. The cost of that default is that a request
 * nobody took slides down the list a little further every day, and the ones most
 * in need of a champion become the least visible. Once a year is a reasonable
 * time to turn the list upside down.
 *
 * <p>Everything here is already unclaimed by construction — see
 * `longestWaiting()` for why the public board and "nobody has taken this" are
 * the same fact rather than an inference.
 */

/** How many to show. Enough to read as a list, few enough to read at all. */
const SHOWN = 6;

export function UnclaimedSection({
  requests,
  /** The one already shown in the hero, so it is not repeated immediately below it. */
  excludeId = null,
}: {
  requests: readonly PublicItemRequest[] | null;
  excludeId?: number | null;
}) {
  const pool = excludeId === null
    ? requests
    : (requests ?? []).filter(r => r.id !== excludeId);

  const items = longestWaiting(pool, SHOWN);

  // No section at all rather than a section with an empty state. "Nothing is
  // waiting" is a claim this page cannot make: the list can be empty because the
  // board is empty, because the fetch failed, or because the hero took the only
  // row. A heading over nothing invites the first reading and the other two are
  // just as likely.
  // Rendered in both responsive trees, so the heading id has to be per
  // instance — see the same note in LiveNeedsSection.
  const headingId = useId();

  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="w-full px-0 py-0 lg:px-12 lg:py-20"
    >
      <div className="mx-auto w-full max-w-[1440px]">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="h-[3px] w-10 shrink-0 rounded-full"
            style={{
              background:
                "repeating-linear-gradient(90deg, #c9962f 0px, #c9962f 5px, transparent 5px, transparent 9px)",
            }}
          />
          <span className="text-[11px] font-black uppercase tracking-[0.18em] text-[#9a6b12] dark:text-[#e8b45a]"><LandingText>
            Raksha Bandhan
          </LandingText></span>
        </div>

        <h2
          id={headingId}
          className="mt-4 max-w-2xl font-jakarta text-2xl font-extrabold leading-tight tracking-tight text-stone-900 dark:text-white lg:text-5xl lg:font-semibold lg:[font-family:var(--font-source-serif-4),Georgia,serif] lg:tracking-[-0.035em]"
          style={{ textWrap: "balance" }}
        ><LandingText>
          No one has tied a thread here yet
        </LandingText></h2>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-600 dark:text-stone-300 sm:text-base"><LandingText>
          Every request below went out to be matched privately, found no one, and
          was put on the open board. These are the ones that have waited longest.
        </LandingText></p>

        {/* Double-bezel tray at lg; a plain block below it. */}
        <div className="mt-6 lg:mt-9 lg:rounded-[2rem] lg:bg-black/[0.03] lg:p-1.5 lg:ring-1 lg:ring-black/[0.05] dark:lg:bg-white/[0.04] dark:lg:ring-white/10">
        <ul className="grid grid-cols-1 gap-px overflow-hidden rounded-[1.25rem] lg:rounded-[calc(2rem-0.375rem)] border border-[var(--ck-home-soft,#e8e2d5)] bg-[var(--ck-home-soft,#e8e2d5)] lg:border-stone-200 lg:bg-stone-200 dark:border-stone-800 dark:bg-stone-800 sm:grid-cols-2 lg:grid-cols-3">
          {items.map(request => {
            const days = daysWaiting(request.createdAt);

            return (
              <li key={request.id} className="bg-white dark:bg-zinc-900 lg:bg-[#fbf9f4]">
                <Link
                  href={`/requests/${request.id}/offer`}
                  className="group flex h-full flex-col gap-3 p-4 lg:p-6 transition-colors hover:bg-white focus-visible:outline focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#9a6b12] dark:hover:bg-zinc-800/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[10px] font-black uppercase tracking-[0.14em] text-stone-500 dark:text-stone-400">
                      <CategoryName id={request.category} />
                    </span>
                    {days !== null && (
                      <span className="shrink-0 text-[11px] font-bold tabular-nums text-[#9a6b12] dark:text-[#e8b45a]">
                        <LandingText>{waitingLabel(days)}</LandingText>
                      </span>
                    )}
                  </div>

                  <p className="font-jakarta text-lg font-extrabold leading-snug tracking-tight text-stone-900 dark:text-white">
                    <LandingText>{request.title}</LandingText>
                  </p>

                  <p className="text-sm font-semibold text-stone-600 dark:text-stone-300">
                    {request.doneeFirstName} · <LandingText>{request.city}</LandingText>
                  </p>

                  <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-[#9a6b12] dark:text-[#e8b45a]"><LandingText>
                    Tie a thread
                    </LandingText><ArrowRight
                      aria-hidden="true"
                      className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        </div>

        <Link
          href="/requests"
          className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-[#9a6b12]/35 px-5 py-2.5 text-sm font-bold text-[#9a6b12] transition-[color,background-color,transform] duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] hover:bg-[#9a6b12] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a6b12] dark:text-[#e8b45a] dark:hover:text-stone-900"
        ><LandingText>
          See every open need
          </LandingText><ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </section>
  );
}
