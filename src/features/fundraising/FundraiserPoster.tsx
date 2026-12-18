"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import { ArrowUpRight, BadgeCheck, ClipboardCheck, FileText, Flag, PieChart } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { fundraisers, type FundraiserDetail, type SahasCampaignDetail, type SahasPageContent } from "@/lib/api";
import { SahasCampaignPoster, H, tile } from "@/features/sahas/SahasCampaignPoster";
import { CampaignKindProvider, type CampaignKind, type OtherTile } from "@/features/sahas/campaignKind";
import { useFundraisingLabels, formatINR } from "@/features/fundraising/ui";

/**
 * The public fundraiser page, built from the CauseKind campaign page (owner, 2026-12-18: "exactly
 * like the campaign page"). The fundraiser's data is read as a campaign's; what only a fundraiser
 * has (the cost breakdown, documents, outcome, what CauseKind checked, the report link) is added
 * as extra tiles in the Details and Why Trust Us tabs.
 */
export function FundraiserPoster({ d }: { d: FundraiserDetail }) {
  const ui = useUiText();
  const fmt = useFundraisingLabels();
  const locale = useLocale();
  const mobile = !useIsDesktop();
  const data = useMemo(() => asCampaign(d, d.card.category ? fmt.category(d.card.category) ?? null : null), [d, fmt]);
  const c = d.card;
  const kind: CampaignKind = {
    organiser: c.organiser || ui("Organiser"),
    logo: <span className="grid size-full place-items-center bg-[#e07032] text-sm font-extrabold text-white">{initials(c.organiser)}</span>,
    listHref: "/fundraisers",
    listLabel: "All fundraisers",
    pageHref: (slug) => `/fundraisers/${slug}`,
    donateHref: (slug, amount) => `/fundraisers/${slug}/donate${amount ? `?amount=${amount}` : ""}`,
    trustRun: "Reviewed by CauseKind",
    trustReceipt: d.taxReceiptOffered ? "80G tax receipt" : "Donation certificate",
    feeNote: "The rest goes to this fundraiser.",
    platformFeePercent: d.platformFeePercent,
    othersTitle: "Other Fundraisers",
    loadOthers: loadOtherFundraisers,
    extraDetails: <FundraiserDetails d={d} />,
    extraTrust: <FundraiserTrust d={d} />,
  };
  return (
    <CampaignKindProvider value={kind}>
      <SahasCampaignPoster data={data} locale={locale} mobile={mobile} />
    </CampaignKindProvider>
  );
}

const initials = (name: string | null) => (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

function loadOtherFundraisers(exclude: string): Promise<OtherTile[]> {
  return fundraisers.live().then((cards) => cards.filter((f) => String(f.id) !== exclude).map((f) => ({
    key: String(f.id), href: `/fundraisers/${f.id}`, title: f.title, image: f.coverUrl, alt: f.coverAltText,
    meta: [f.organiser, f.location].filter(Boolean).join(" · "), raised: f.raised, target: f.target,
  })));
}

const EMPTY_PAGE: SahasPageContent = {
  heroBadge: null, heroStats: null, showDonors: true, proofEyebrow: null, proofTitle: null, proofIntro: null, stats: null,
  gallery: null, videosTitle: null, videos: null, helpTitle: null, tiers: null, helpNote: null,
  trustTitle: null, trustSubtitle: null, trust: null, trustClosing: null,
  moreTitle: null, moreSubtitle: null, showFundraisers: null, moreCards: null,
  shareTitle: null, shareSubtitle: null, shareText: null, faqTitle: null, faqs: null,
};

/** A fundraiser read as a campaign, for the shared page layout. */
export function asCampaign(d: FundraiserDetail, category: string | null): SahasCampaignDetail {
  const c = d.card;
  const phase = d.acceptingDonations ? "OPEN" : d.status === "PAUSED" ? "PAUSED" : "CLOSED";
  const named = d.supporters.filter((s) => s.amount != null);
  return {
    card: {
      slug: String(c.id), title: c.title ?? "Fundraiser", summary: null, city: c.location, state: null,
      imageUrl: c.coverUrl, coverAltText: c.coverAltText, collectsItems: false, collectsMoney: true,
      targetAmount: c.target, amountRaised: c.raised, startDate: null, endDate: c.endDate,
      phase, featured: false, description: d.story, moneyOpen: d.acceptingDonations,
    },
    description: d.story, category, updatedAt: "", items: [], outcome: null, moneyOpen: d.acceptingDonations, campaignId: c.id,
    updates: d.updates.map((u) => ({ id: u.id, version: u.version, title: u.title ?? "", body: u.body ?? "", publishedAt: u.decidedAt ?? u.createdAt, correctedAt: null })),
    page: { ...EMPTY_PAGE, heroBadge: d.taxReceiptOffered ? "80G tax benefit" : null },
    // Supporters come biggest first; the recent list is by date.
    donors: {
      count: c.donationCount,
      top: named.slice(0, 5).map((s) => ({ name: s.name, amount: s.amount! })),
      recent: [...named].sort((a, b) => b.at.localeCompare(a.at)).map((s) => ({ name: s.name, amount: s.amount! })),
    },
  };
}

/** The campaign tile, a little tighter on phones to match the phone cards beside it. */
const ftile = `${tile} max-lg:gap-3 max-lg:rounded-2xl max-lg:p-4`;

const SWATCHES = ["#e07032", "#3d5a80", "#8a5a14", "#6b3f7a", "#2f7f86", "#b04a15"];

/** Details-tab extras: where the money goes, the documents, the outcome. */
function FundraiserDetails({ d }: { d: FundraiserDetail }) {
  const ui = useUiText();
  const fmt = useFundraisingLabels();
  const docLabel = (type: string): string => ({
    MEDICAL_REPORT: ui("Medical report"), TREATMENT_ESTIMATE: ui("Treatment estimate"),
    ENROLMENT_PROOF: ui("Admission or enrolment letter"), FEE_STATEMENT: ui("Fee demand"),
    NEED_PROOF: ui("Proof of need"), INSTITUTION_LETTER: ui("Letter from school or college"),
    EVENT_EVIDENCE: ui("Proof of what happened"), COST_PROOF: ui("Cost proof"), OTHER: ui("Supporting document"),
  } as Record<string, string>)[type] ?? ui("Document");
  const costs = d.costs.filter((r) => r.expense);
  const total = costs.reduce((sum, r) => sum + (r.amount ?? 0), 0) || 1;
  const ends = costs.map((_, i) => costs.slice(0, i + 1).reduce((sum, r) => sum + (r.amount ?? 0), 0) / total * 360);
  const donut = `conic-gradient(${costs.map((_, i) => `${SWATCHES[i % SWATCHES.length]} ${i ? ends[i - 1] : 0}deg ${ends[i]}deg`).join(", ") || "#efe7de 0deg 360deg"})`;
  const docs = d.documents ?? [];
  return <>
    {d.status === "PAUSED" && <p role="status" className="m-0 rounded-2xl border border-[#F1D9A8] bg-[#FFF6E5] p-4 text-sm font-semibold text-[#7A4A0B]">
      {d.pauseNotice || ui("Donations are paused while we review some information.")}</p>}
    {costs.length > 0 && (
      <section id="costs" className={ftile}>
        <H icon={PieChart}><UiText>Where the money goes</UiText></H>
        <div className="flex flex-wrap items-center gap-6">
          <div aria-hidden className="relative grid size-36 shrink-0 place-items-center rounded-full" style={{ background: donut }}>
            <span className="grid size-24 place-items-center rounded-full bg-white text-center text-xs text-[#6B5A4E] dark:bg-zinc-900 dark:text-stone-400">
              <span><b className="block text-[15px] text-[#1F140D] tabular-nums dark:text-stone-100">{formatINR(d.card.target ?? d.totalCosts)}</b><UiText>Raising</UiText></span>
            </span>
          </div>
          <ul className="m-0 flex min-w-[14rem] flex-1 list-none flex-col gap-2 p-0 text-[15px] tabular-nums">
            {costs.map((r, i) => (
              <li key={i} className="flex items-center gap-2.5">
                <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: SWATCHES[i % SWATCHES.length] }} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{r.expense}</span>
                <b>{formatINR(r.amount)}</b>
              </li>
            ))}
            {d.otherHelp > 0 && <li className="flex items-center gap-2.5 text-[#6B5A4E] dark:text-stone-400">
              <span aria-hidden className="size-3 shrink-0" /><span className="flex-1"><UiText>Help from elsewhere</UiText></span><span>−{formatINR(d.otherHelp)}</span></li>}
            <li className="mt-1 flex items-center justify-between border-t border-[#E9E0D8] pt-2 font-bold dark:border-zinc-700"><UiText>Raising</UiText><span>{formatINR(d.card.target)}</span></li>
          </ul>
        </div>
      </section>
    )}
    {docs.length > 0 && (
      <section id="documents" className={ftile}>
        <H icon={FileText}><UiText>Documents</UiText></H>
        <p className="m-0 text-sm text-[#6B5A4E] dark:text-stone-400"><UiText>The documents behind this need, as sent to our team. Identity and family documents stay private.</UiText></p>
        <ul className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 xl:grid-cols-2">
          {docs.map((doc, i) => (
            <li key={i}>
              <a href={doc.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3 rounded-2xl border border-[#E3D6C8] bg-[#FBF7F2] p-3.5 text-[#1F140D] no-underline transition-colors hover:border-[#e07032] dark:border-zinc-700 dark:bg-zinc-950 dark:text-stone-100">
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fbefe4] text-[#e07032] dark:bg-[#2e1d14]"><FileText size={19} /></span>
                <span className="min-w-0 flex-1"><b className="block text-sm">{docLabel(doc.type)}</b>{doc.fileName && <span className="block truncate text-xs text-[#6B5A4E] dark:text-stone-400">{doc.fileName}</span>}</span>
                <ArrowUpRight size={16} aria-hidden className="shrink-0 text-[#b04a15]" /><span className="sr-only"><UiText>Opens in a new tab</UiText></span>
              </a>
            </li>
          ))}
        </ul>
        <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>If a document doesn&apos;t open, reload this page.</UiText></p>
      </section>
    )}
    {d.outcome && (
      <section id="outcome" className="flex min-w-0 flex-col gap-3 rounded-[26px] border border-[#CFE5D8] bg-[#F2F8F4] p-7 max-lg:rounded-2xl max-lg:p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
        <H icon={BadgeCheck}><UiText>Outcome</UiText></H>
        {d.outcome.publishedAt && <p className="m-0 text-xs text-[#24402F] dark:text-emerald-300"><UiText>Published and reviewed on</UiText> {fmt.date(d.outcome.publishedAt)}</p>}
        {d.outcome.moneyUsed && <div><b className="text-sm"><UiText>What the money paid for</UiText></b><p className="m-0 mt-1 whitespace-pre-line">{d.outcome.moneyUsed}</p></div>}
        {d.outcome.currentSituation && <div><b className="text-sm"><UiText>How things are now</UiText></b><p className="m-0 mt-1 whitespace-pre-line">{d.outcome.currentSituation}</p></div>}
        {d.outcome.evidence.length > 0 && <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
          {d.outcome.evidence.map((e, i) => <li key={i}><b>{e.label}</b> · {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="text-[#b04a15]"><UiText>View receipt</UiText></a> : <span className="text-[#6B5A4E]">{e.explanation}</span>}</li>)}
        </ul>}
      </section>
    )}
  </>;
}

/** Why Trust Us extras: what CauseKind checked, and the report link. */
function FundraiserTrust({ d }: { d: FundraiserDetail }) {
  return (
    <section className={ftile}>
      <H icon={ClipboardCheck}><UiText>What CauseKind checked</UiText></H>
      <p className="m-0 text-[15px] leading-relaxed text-[#2E2219] dark:text-stone-200"><UiText>Our team reviewed the organiser&apos;s identity and the documents behind this need, and checked this page against them before it went live. A review is not a guarantee.</UiText></p>
      <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>The total counts only payments our server has confirmed.</UiText></p>
      <Link href={`/fundraisers/${d.card.id}/report`} className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[#b04a15]">
        <Flag size={15} aria-hidden /><UiText>Report this fundraiser</UiText></Link>
    </section>
  );
}
