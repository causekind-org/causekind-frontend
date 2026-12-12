"use client";

import { useEffect, useState } from "react";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { fundraisers, sahasCampaigns, type FundraiserCard, type SahasCampaignCard } from "@/lib/api";
import { SahasCard, tabOf } from "@/features/sahas/sahasUi";
import { formatINR } from "@/features/fundraising/ui";

/**
 * Live causes under a blog post: the open Sahas campaigns or the live
 * fundraisers, linked to their own pages. Shows nothing while loading, on an
 * error, when the feature is off, or when nothing is live, so the post never
 * shows an empty box.
 */
export type LiveCauseKind = "sahas" | "fundraisers";

const MAX = 3;
const linkCls = "font-semibold text-[#b04a15] dark:text-orange-400 hover:underline";

export function BlogLiveCauses({ kind, locale }: { kind: LiveCauseKind; locale: string }) {
  const enabled = kind === "sahas" ? FEATURES.sahas : FEATURES.fundraising;
  const [sahas, setSahas] = useState<SahasCampaignCard[]>([]);
  const [funds, setFunds] = useState<FundraiserCard[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (kind === "sahas") {
      sahasCampaigns.live()
        .then((cards) => { if (alive) setSahas(cards.filter((c) => tabOf(c.phase) === "active").slice(0, MAX)); })
        .catch(() => {});
    } else {
      fundraisers.live()
        .then((cards) => { if (alive) setFunds(cards.slice(0, MAX)); })
        .catch(() => {});
    }
    return () => { alive = false; };
  }, [enabled, kind]);

  const count = kind === "sahas" ? sahas.length : funds.length;
  if (!enabled || count === 0) return null;

  const heading = kind === "sahas" ? "Live CauseKind campaigns" : "Live fundraisers on CauseKind";
  const allHref = kind === "sahas" ? "/sahas" : "/fundraisers";
  const allText = kind === "sahas" ? "See all CauseKind campaigns" : "See all fundraisers";

  return (
    <section aria-labelledby="live-causes" className="mt-12 rounded-3xl border border-[#b04a15]/15 dark:border-[#e07b3a]/20 bg-white/70 dark:bg-stone-900/60 p-5 sm:p-7 shadow-sm">
      <h2 id="live-causes" className="font-sans text-xs font-bold uppercase tracking-[0.18em] text-[#b04a15] dark:text-[#e07b3a]">
        {heading}
      </h2>
      <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
        {kind === "sahas"
          ? "Open right now. Give items from the list or donate money with an 80G receipt."
          : "Each one was reviewed by our team before it went public. Totals count only confirmed payments."}
      </p>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {kind === "sahas"
          ? sahas.map((c) => <SahasCard key={c.slug} c={c} locale={locale} compact />)
          : funds.map((c) => {
              const pct = c.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : 0;
              return (
                <Link
                  key={c.id}
                  href={`/fundraisers/${c.id}`}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#EADFD3] bg-white text-[#1F140D] no-underline transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:text-stone-100"
                >
                  <div className="h-36 bg-[#EFE4D8] dark:bg-zinc-800">
                    {c.coverUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.coverUrl} alt={c.coverAltText || c.title || ""} className="h-full w-full object-cover" loading="lazy" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2 p-4">
                    <h3 className="text-base font-bold leading-snug">{c.title}</h3>
                    {c.location && <p className="text-xs text-stone-500 dark:text-stone-400">{c.location}</p>}
                    <div className="h-2 overflow-hidden rounded-full bg-[#EFE4D8] dark:bg-zinc-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% raised`}>
                      <span className="block h-full rounded-full bg-[#b04a15]" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-sm tabular-nums">
                      <strong>{formatINR(c.raised)}</strong>
                      {c.target ? <> raised of {formatINR(c.target)}</> : " raised"}
                    </p>
                  </div>
                </Link>
              );
            })}
      </div>

      <p className="mt-5 text-sm">
        <Link href={allHref} className={linkCls}>{allText} →</Link>
      </p>
    </section>
  );
}
