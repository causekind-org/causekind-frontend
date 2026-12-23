"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { useLocale } from "next-intl";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { sahasCampaigns, type SahasCampaignCard } from "@/lib/api";
import { UiText, useUiText } from "@/components/UiText";
import { SAHAS_NAME, serif, tabOf, type SahasTab } from "@/features/sahas/sahasUi";
import { SahasHubList } from "@/features/sahas/SahasHubList";
import { SahasCinemaHero } from "@/features/sahas/SahasCinemaHero";
import { motion, useReducedMotion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

const TABS: SahasTab[] = ["active", "upcoming", "completed"];

/**
 * /sahas — the CauseKind Campaigns hub. "Cinematic light" (owner pick, 2026-12-19):
 * a light page, a large rounded photo hero rotating through active campaigns, tall
 * photo cards with progress rings, a "why give" panel, and the approved intro and
 * explainer text kept word for word.
 */
export default function SahasHubPage({ intro, outro }: { intro?: ReactNode; outro?: ReactNode }) {
  if (!FEATURES.sahas) notFound();
  return <SahasHub intro={intro} outro={outro} />;
}

function SahasHub({ intro, outro }: { intro?: ReactNode; outro?: ReactNode }) {
  const ui = useUiText();
  const locale = useLocale();
  const [cards, setCards] = useState<SahasCampaignCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<SahasTab>("active");
  const reduce = useReducedMotion();

  // The tab lives in the URL (?status=) so a shared link opens the same list.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("status");
    if (q && (TABS as string[]).includes(q)) setTab(q as SahasTab);
  }, []);
  const pick = (t: SahasTab) => {
    setTab(t);
    const url = new URL(window.location.href);
    if (t === "active") url.searchParams.delete("status"); else url.searchParams.set("status", t);
    window.history.replaceState(null, "", url);
  };

  const load = useCallback(() => {
    setFailed(false);
    setCards(null);
    sahasCampaigns.live().then(setCards).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const c = { active: 0, upcoming: 0, completed: 0 };
    for (const x of cards ?? []) c[tabOf(x.phase)]++;
    return c;
  }, [cards]);
  const shown = (cards ?? []).filter((c) => tabOf(c.phase) === tab);
  const active = useMemo(() => (cards ?? []).filter((c) => tabOf(c.phase) === "active"), [cards]);
  const tabLabel: Record<SahasTab, string> = {
    active: ui("Active", "sahas hub tab"), upcoming: ui("Upcoming", "sahas hub tab"), completed: ui("Completed", "sahas hub tab"),
  };

  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#1F140D] dark:bg-zinc-950 dark:text-stone-100">
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-6 px-4 pt-6 sm:px-8 lg:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <div className="flex flex-col gap-2">
            <nav aria-label={ui("Breadcrumb")} className="text-sm text-[#6B5A4E] dark:text-stone-400">
              <Link href="/" className="text-inherit hover:underline"><UiText>Home</UiText></Link> › <UiText>CauseKind Campaigns</UiText>
            </nav>
            <h1 className={`${serif} m-0 text-[clamp(34px,4.4vw,52px)] leading-[1.05] tracking-[-0.02em]`}><UiText>CauseKind Campaigns</UiText></h1>
          </div>
          <div className="flex max-w-[460px] flex-col gap-2 pb-1">
            <p className="m-0 text-[15px] leading-relaxed text-[#4A3B30] dark:text-stone-300">
              <UiText>Things people need right now. Give the items on the list, and see what was received and given out.</UiText>
            </p>
            <p className="m-0 text-xs font-semibold text-[#6b3410] dark:text-[#f3a273]"><UiText>Organised by</UiText> {SAHAS_NAME} · 12A &amp; 80G</p>
          </div>
        </div>
        {active.length > 0 && <SahasCinemaHero cards={active} />}
      </div>

      <div id="campaigns" className="mx-auto flex w-full max-w-[1320px] scroll-mt-20 flex-col gap-6 px-4 py-12 sm:px-8 lg:py-16">
        {/* Server-rendered intro (from page.tsx), visible without JS. */}
        {intro}

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="m-0 mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#6b3410] dark:text-[#f3a273]"><UiText>Campaigns</UiText></p>
            <h2 className={`${serif} m-0 text-[clamp(30px,3.6vw,44px)] leading-tight tracking-[-0.02em]`}><UiText>More campaigns from Sahas</UiText></h2>
          </div>
        <div role="tablist" aria-label={ui("Campaign status")} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-[#D9C9B8] bg-white p-1 dark:border-zinc-700 dark:bg-zinc-900">
          {TABS.map((t) => {
            const on = tab === t;
            return (
              <button key={t} type="button" role="tab" aria-selected={on} onClick={() => pick(t)}
                className={`relative min-h-[44px] cursor-pointer whitespace-nowrap rounded-full border-0 bg-transparent px-5 text-sm font-semibold transition-colors duration-300 ${on ? "text-white dark:text-[#1c1917]" : "text-[#5c4a3d] hover:text-[#1F140D] dark:text-stone-400"}`}>
                {on && <motion.span layoutId="sahas-tab" aria-hidden="true" className="absolute inset-0 rounded-full bg-[#1c1917] dark:bg-stone-100"
                  transition={{ duration: reduce ? 0 : 0.4, ease: EASE }} />}
                <span className="relative">{tabLabel[t]}{cards ? ` ${counts[t]}` : ""}</span>
              </button>
            );
          })}
        </div>
        </div>

        {failed ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-[#D9C9B8] p-6">
            <b><UiText>Couldn&apos;t load campaigns</UiText></b>
            <span className="text-sm text-[#4A3B30] dark:text-stone-300"><UiText>Check your connection and try again.</UiText></span>
            <button type="button" onClick={load} className="min-h-[44px] rounded-full border border-[#1F140D] px-5 text-sm font-semibold text-[#1F140D] dark:border-stone-300 dark:text-stone-100">
              <UiText>Try again</UiText>
            </button>
          </div>
        ) : cards === null ? (
          <div aria-busy="true" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="h-80 animate-pulse rounded-2xl bg-[#EFE4D8] motion-reduce:animate-none dark:bg-zinc-900" />)}
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D9C9B8] p-6 text-sm leading-relaxed text-[#4A3B30] dark:text-stone-300">
            {tab === "active" ? (
              <>
                <b className="block text-[15px] text-[#1F140D] dark:text-stone-100"><UiText>No active campaigns</UiText></b>
                <UiText>There&apos;s no CauseKind campaign open right now. See what earlier campaigns did, or give to Sahas directly.</UiText>{" "}
                <Link href="/donate" className="font-semibold text-[#1F140D] underline underline-offset-2 dark:text-stone-100"><UiText>Donate</UiText></Link>
              </>
            ) : tab === "upcoming" ? <UiText>No upcoming campaigns yet.</UiText> : <UiText>No completed campaigns yet.</UiText>}
          </div>
        ) : (
          <SahasHubList key={tab} cards={shown} locale={locale} />
        )}

        {/* Server-rendered explainer below the list (page.tsx), visible without JS. */}
        <section aria-label={ui("Why give through CauseKind Campaigns")} className="mt-6 grid grid-cols-1 gap-6 rounded-[28px] border border-[#E6D9CB] bg-white/80 p-7 backdrop-blur-md sm:grid-cols-2 sm:p-10 lg:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900/80">
          <h2 className={`${serif} m-0 text-[28px] leading-tight sm:col-span-2 lg:col-span-4`}><UiText>Why give through CauseKind Campaigns</UiText></h2>
          {[
            [ui("Registered charity"), ui("Run by Sahas Charitable Trust, Palghar, with 12A and 80G approval.")],
            [ui("80G tax receipt"), ui("Tick the box and add your PAN and address on the donation form.")],
            [ui("A certificate for you"), ui("Every donor gets a thank-you certificate by email.")],
            [ui("See where it went"), ui("Each campaign shows what was received and given out.")],
          ].map(([h, t]) => (
            <div key={h} className="flex flex-col gap-2">
              <span aria-hidden="true" className="size-2.5 rounded-full bg-[#E07032]" />
              <b className="text-[17px]">{h}</b>
              <span className="text-sm leading-relaxed text-[#5c4a3d] dark:text-stone-400">{t}</span>
            </div>
          ))}
        </section>

        {outro}
      </div>
    </div>
  );
}
