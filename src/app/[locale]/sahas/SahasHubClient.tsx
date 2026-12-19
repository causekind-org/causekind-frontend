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
import { SahasStoryRotator } from "@/features/sahas/SahasStoryRotator";
import { motion, useReducedMotion } from "framer-motion";

const EASE = [0.22, 1, 0.36, 1] as const;

const TABS: SahasTab[] = ["active", "upcoming", "completed"];

/**
 * /sahas — the CauseKind Campaigns hub. Redesign 2026-12-19, same story-led look as
 * /fundraisers: a dark hero with rotating active campaigns, the approved intro, status
 * tabs, a card grid, then the approved explainer.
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
  const toList = () => document.getElementById("campaigns")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const tabLabel: Record<SahasTab, string> = {
    active: ui("Active", "sahas hub tab"), upcoming: ui("Upcoming", "sahas hub tab"), completed: ui("Completed", "sahas hub tab"),
  };

  return (
    <div className="min-h-screen bg-[#FBF7F2] text-[#1F140D] dark:bg-zinc-950 dark:text-stone-100">
      <section className="bg-[#1c1917] text-stone-100">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-10 px-4 py-10 sm:px-10 lg:gap-14 lg:py-14">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-5">
            <nav aria-label={ui("Breadcrumb")} className="text-sm text-stone-400">
              <Link href="/" className="text-inherit hover:text-stone-200 hover:underline"><UiText>Home</UiText></Link> › <UiText>CauseKind Campaigns</UiText>
            </nav>
            <p className="m-0 text-xs font-bold uppercase tracking-[0.08em] text-[#E07032]">
              <UiText>Organised by</UiText> {SAHAS_NAME}
            </p>
            <h1 className={`${serif} m-0 text-[clamp(40px,6vw,64px)] leading-[1.03] text-white`}><UiText>CauseKind Campaigns</UiText></h1>
            <p className="m-0 max-w-[520px] text-lg leading-relaxed text-stone-300">
              <UiText>Things people need right now. Give the items on the list, and see what was received and given out.</UiText>
            </p>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-[13px] text-stone-200">
              {[ui("12A and 80G approved"), ui("Thank-you certificate by email"), ui("UPI, card, net banking or wallet")].map((t) => (
                <li key={t} className="flex items-center gap-2 rounded-full border border-stone-700 px-3 py-1.5">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E07032" strokeWidth="2.5" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>{t}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3">
              <a href="#campaigns" onClick={(e) => { e.preventDefault(); toList(); }}
                className="inline-flex min-h-12 items-center rounded-full bg-[#E07032] px-6 font-bold text-[#1c1917] no-underline transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.98]">
                <UiText>See all campaigns</UiText>
              </a>
              <Link href="/donate" className="inline-flex min-h-12 items-center rounded-full border border-stone-600 px-6 font-semibold text-stone-100 no-underline transition-colors duration-200 hover:border-stone-400">
                <UiText>Give to Sahas directly</UiText>
              </Link>
            </div>
          </div>
          {active.length > 0 && <SahasStoryRotator cards={active} />}
        </div>
      </section>

      <div id="campaigns" className="mx-auto flex w-full max-w-7xl scroll-mt-20 flex-col gap-6 px-4 py-10 sm:px-10 lg:py-14">
        {/* Server-rendered intro (from page.tsx), visible without JS. */}
        {intro}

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
        {outro}
      </div>
    </div>
  );
}
