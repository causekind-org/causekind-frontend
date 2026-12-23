"use client";

import { useMemo, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, BadgeCheck, BookOpen, FileSearch, FileText, Flag, LayoutGrid, Megaphone, MessageSquareText, PieChart, ShieldCheck, Users } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { fundraisers, type FundraiserDetail, type SahasCampaignDetail, type SahasPageContent } from "@/lib/api";
import { Donors, H, SahasCampaignPoster, tile } from "@/features/sahas/SahasCampaignPoster";
import { StoryBody, plainStory, storyPhotos } from "@/features/fundraising/storyPhotos";
import { isIllustrativePhoto } from "./stagingPhotos";
import { Faqs, SahasDonors } from "@/features/sahas/SahasCampaignSections";
import { OtherCampaigns } from "@/features/sahas/SahasMobileSections";
import { CampaignKindProvider, SAHAS_KIND, type CampaignKind, type OtherTile } from "@/features/sahas/campaignKind";
import { useFundraisingLabels, formatINR } from "@/features/fundraising/ui";

const SUPPORT_EMAIL = "support@causekind.com";

/**
 * The public fundraiser page, built from the CauseKind campaign page (owner, 2026-12-18). Below the
 * hero and donate card, in this order: Story and Updates tabs (the documents sit under the story),
 * the "Don't worry" donation-safety section, other fundraisers and CauseKind campaigns, then the FAQ.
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
    sections: {
      tabs: [
        { value: "story", label: ui("Story"), icon: BookOpen, content: <StoryTab d={d} donors={data.donors ?? null} /> },
        { value: "updates", label: ui("Updates"), icon: Megaphone, content: <UpdatesTab d={d} /> },
      ],
      afterTabs: <DonationSafety id={c.id} />,
      band: <Band slug={String(c.id)} />,
    },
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

/** A fundraiser read as a campaign, for the shared page layout. Updates are shown by the Updates tab. */
export function asCampaign(d: FundraiserDetail, category: string | null): SahasCampaignDetail {
  const c = d.card;
  const phase = d.acceptingDonations ? "OPEN" : d.status === "PAUSED" ? "PAUSED" : "CLOSED";
  const named = d.supporters.filter((s) => s.amount != null);
  return {
    card: {
      slug: String(c.id), title: c.title ?? "Fundraiser", summary: null, city: c.location, state: null,
      imageUrl: c.coverUrl, coverAltText: c.coverAltText, collectsItems: false, collectsMoney: true,
      targetAmount: c.target, amountRaised: c.raised, startDate: null, endDate: c.endDate,
      phase, featured: false, description: plainStory(d.story), moneyOpen: d.acceptingDonations,
    },
    description: plainStory(d.story), category, updatedAt: "", items: [], outcome: null, moneyOpen: d.acceptingDonations, campaignId: c.id,
    updates: [],
    page: {
      ...EMPTY_PAGE, heroBadge: isIllustrativePhoto(c.coverUrl) ? "Illustrative images" : d.taxReceiptOffered ? "80G tax benefit" : null,
      gallery: storyPhotos(d.story)
        .filter(p => !isIllustrativePhoto(p.url) || p.url !== c.coverUrl)
        .map((p) => ({ file: null, url: p.url, caption: null, altText: p.alt || null })),
    },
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

/** Story tab: the story with its documents right under it, then the costs, outcome and donors. */
function StoryTab({ d, donors }: { d: FundraiserDetail; donors: SahasCampaignDetail["donors"] | null }) {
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
    <section id="story" className={ftile}>
      <H icon={BookOpen}>{d.beneficiary ? `${ui("The story of")} ${d.beneficiary}` : <UiText>Story</UiText>}</H>
      {d.story ? <StoryBody story={d.story} /> : <p className="m-0 text-[#6B5A4E]"><UiText>The organiser hasn&apos;t written a story yet.</UiText></p>}
      {docs.length > 0 && (
        <div id="documents" className="flex flex-col gap-3 border-t border-[#EFE7DE] pt-5 dark:border-zinc-800">
          <h3 className="m-0 flex items-center gap-2 text-[17px] font-extrabold"><FileText size={18} aria-hidden className="text-[#e07032]" /><UiText>Documents</UiText></h3>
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
        </div>
      )}
    </section>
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
    {donors && <>
      <div id="donors" className="lg:hidden"><SahasDonors donors={donors} /></div>
      <section className={`${ftile} max-lg:hidden`}>
        <H icon={Users} extra={donors.count > 0 && <span className="rounded-full bg-[#fbefe4] px-2.5 py-0.5 text-sm font-bold text-[#e07032] dark:bg-[#2e1d14]">{donors.count}</span>}><UiText>Donors</UiText></H>
        <Donors donors={donors} />
        <p className="m-0 text-[13px] leading-normal text-[#6B5A4E] dark:text-stone-400"><UiText>Only confirmed donations appear here. Tick “Don’t show my name publicly” when donating and you’ll show as Anonymous.</UiText></p>
      </section>
    </>}
  </>;
}

/** Updates tab: the organiser's approved updates, or a way to ask for one. */
function UpdatesTab({ d }: { d: FundraiserDetail }) {
  const ui = useUiText();
  const fmt = useFundraisingLabels();
  if (!d.updates.length) {
    // No update request service yet: the button writes to CauseKind support, who follow up with the organiser.
    const subject = `${ui("Update request")}: ${d.card.title ?? ""}`;
    const body = `${ui("Please ask the organiser for an update on this fundraiser:")}\n${typeof window === "undefined" ? "" : window.location.origin}/fundraisers/${d.card.id}`;
    return (
      <section className={`${ftile} items-center py-12 text-center max-lg:py-8`}>
        <span aria-hidden className="grid size-16 place-items-center rounded-full bg-[#fbefe4] text-[#e07032] dark:bg-[#2e1d14]"><MessageSquareText size={30} /></span>
        <h2 className="m-0 text-[22px] font-extrabold tracking-tight"><UiText>No updates yet</UiText></h2>
        <p className="m-0 max-w-[34rem] text-[15px] leading-relaxed text-[#4A3B30] dark:text-stone-300"><UiText>The organiser hasn&apos;t posted an update yet. You can request one, and we&apos;ll ask them to share how things are going.</UiText></p>
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
          className="mt-1 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-[#b04a15] px-6 text-[15px] font-extrabold text-white no-underline shadow-md transition-colors hover:bg-[#9a3f10]">
          <Megaphone size={18} aria-hidden /><UiText>Ask for Update</UiText></a>
      </section>
    );
  }
  return (
    <section id="updates" className={ftile}>
      <H icon={Megaphone}><UiText>Updates</UiText></H>
      <ol className="m-0 flex list-none flex-col gap-5 border-s-2 border-[#f6d3b8] p-0 ps-5">
        {d.updates.map((u) => (
          <li key={u.id} className="relative">
            <span aria-hidden className="absolute -start-[27px] top-1.5 h-3 w-3 rounded-full border-[3px] border-white bg-[#e07032] dark:border-zinc-900" />
            <span className="text-xs text-[#6B5A4E] dark:text-stone-400">{fmt.date(u.decidedAt ?? u.createdAt)}</span>
            {u.title && <b className="mt-0.5 block ck-user-text">{u.title}</b>}
            {u.body && <p className="m-0 mt-1 whitespace-pre-line text-sm text-[#4A3B30] dark:text-stone-300 ck-user-text">{u.body}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** "Don't worry" (owner, 2026-12-18, from a reference): why a donation here is safe. */
function DonationSafety({ id }: { id: number }) {
  const points: [typeof ShieldCheck, string][] = [
    [ShieldCheck, "This campaign has passed our internal compliance checks."],
    [MessageSquareText, "Get 100% updates on WhatsApp and email from order to delivery."],
    [FileSearch, "All fund transfers are made after verifying estimates, bills and invoices."],
  ];
  return (
    <section aria-labelledby="safety-h" className="relative overflow-hidden rounded-[26px] border border-[#f2d7c2] bg-gradient-to-br from-[#fff7f0] to-[#fbefe4] p-7 max-lg:rounded-2xl max-lg:p-5 dark:border-zinc-800 dark:from-zinc-900 dark:to-[#2e1d14]">
      <ShieldCheck aria-hidden className="absolute -end-6 -top-6 size-40 text-[#e07032]/10" />
      <h2 id="safety-h" className="relative m-0 font-[family-name:var(--campaign-heading)] text-[34px] font-extrabold leading-tight tracking-tight text-[#1F140D] max-lg:text-[28px] dark:text-stone-100"><UiText>Don&apos;t worry.</UiText></h2>
      <p className="relative m-0 mt-1 text-lg font-semibold text-[#b04a15] dark:text-orange-300"><UiText>Your donation is safe with us.</UiText></p>
      <ul className="relative m-0 mt-6 grid list-none grid-cols-1 gap-3 p-0 xl:grid-cols-3">
        {points.map(([Icon, text]) => (
          <li key={text} className="flex gap-3 rounded-2xl bg-white/80 p-4 shadow-[0_6px_18px_-12px_rgba(90,40,10,.35)] xl:flex-col dark:bg-zinc-900/80">
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#e07032] text-white"><Icon size={21} /></span>
            <p className="m-0 text-[15px] font-semibold leading-snug text-[#2E2219] dark:text-stone-200"><UiText>{text}</UiText></p>
          </li>
        ))}
      </ul>
      <p className="relative m-0 mt-6 text-[17px] font-extrabold text-[#1F140D] dark:text-stone-100"><UiText>At CauseKind, trust isn&apos;t a promise. It&apos;s a practice.</UiText></p>
      <Link href={`/fundraisers/${id}/report`} className="relative mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#b04a15]">
        <Flag size={13} aria-hidden /><UiText>Report this fundraiser</UiText></Link>
    </section>
  );
}

/** Other fundraisers, then CauseKind campaigns, then the FAQ (reusing the site FAQ's money questions). */
function Band({ slug }: { slug: string }) {
  const ui = useUiText();
  const t = useTranslations("faq");
  // Not item 14 ("CauseKind is free"): this page takes a platform fee.
  const faqs = [15, 16, 17, 18, 19, 20].map((n) => ({ question: t(`item${n}Q`), answer: t(`item${n}A`) }));
  const heading = (title: string) => (
    <h2 className="m-0 flex items-center justify-center gap-2.5 text-[28px] font-extrabold tracking-tight max-lg:justify-start max-lg:text-xl">
      <LayoutGrid size={24} aria-hidden className="text-[#e07032] max-lg:size-5" /><UiText>{title}</UiText>
    </h2>
  );
  const group = (title: string, list: ReactNode) => (
    <section className="flex min-w-0 flex-col gap-6 max-lg:gap-3">{heading(title)}<div className="w-full">{list}</div></section>
  );
  return <>
    {group("Other Fundraisers", <OtherCampaigns slug={slug} wide />)}
    {group("CauseKind Campaigns", <CampaignKindProvider value={SAHAS_KIND}><OtherCampaigns slug="" wide /></CampaignKindProvider>)}
    <section className="mx-auto w-full max-w-[860px] rounded-[26px] border border-[#E3D6C8] bg-white p-8 max-lg:rounded-2xl max-lg:p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <Faqs page={{ ...EMPTY_PAGE, faqs }} title={ui("FAQ")} />
    </section>
  </>;
}
