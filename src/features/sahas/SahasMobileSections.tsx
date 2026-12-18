"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Gift, HandHeart, Images, LayoutGrid, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import { sahasCampaigns, type SahasCampaignCard, type SahasCampaignDetail } from "@/lib/api";
import { minOf, unitOf, validGift } from "@/features/fundraising/GiftPicker";
import { CampaignTile, Faqs, Proof, SahasDonors, SahasStory, Trust } from "./SahasCampaignSections";
import { usePhaseLabel } from "./sahasUi";
import styles from "./SahasMobileSections.module.css";

export function Heading({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h2 className="m-0 flex items-center gap-2 text-xl font-extrabold tracking-tight">
      <Icon size={20} className="shrink-0 text-[#e07032]" aria-hidden />{children}
    </h2>
  );
}

const card = "flex min-w-0 flex-col gap-3 rounded-2xl border border-[#EADFD3] bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";
const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN");

export function SahasMobileSections({ data, letters }: { data: SahasCampaignDetail; letters?: ReactNode }) {
  const ui = useUiText();
  const [amount, setAmount] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const { card: c, page, donors } = data;
  const story = data.description || c.description || c.summary;
  const summary = c.summary?.trim();
  // A tab tap brings the tabs up under the header (owner, 2026-12-18), as on desktop.
  const jump = () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    root.current?.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
  };
  return (
    <Tabs.Root ref={root} id="campaign-tabs" defaultValue="details" className={styles.tabs}>
      <Tabs.List aria-label={ui("CauseKind Campaigns")} className={styles.bar}>
        <Tabs.Trigger value="details" onClick={jump}><UiText>Details</UiText></Tabs.Trigger>
        <Tabs.Trigger value="impact" onClick={jump}><UiText>Impact</UiText></Tabs.Trigger>
        <Tabs.Trigger value="trust" onClick={jump}><UiText>Why Trust Us</UiText></Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="details" className={styles.panel}>
        {story && <section id="need" className={card}>
          <Heading icon={HandHeart}><UiText>The Need</UiText></Heading>
          <SahasStory text={story} />
        </section>}
        {c.collectsMoney && summary && summary !== story?.trim() && <section className={card}>
          <Heading icon={Wallet}><UiText>Where your money goes</UiText></Heading>
          <SahasStory text={summary} />
        </section>}
        {donors && <div id="donors"><SahasDonors donors={donors} /></div>}
        {!story && !donors && <p className={card}><UiText>Campaign updates will appear here.</UiText></p>}
      </Tabs.Content>

      <Tabs.Content value="impact" className={styles.panel}>
        <GiftOptions data={data} amount={amount} setAmount={setAmount} />
        {letters ?? (page && <Proof page={page} title={c.title}
          galleryHeading={<Heading icon={Images}><UiText>Distribution Photo Gallery</UiText></Heading>} />)}
      </Tabs.Content>

      <Tabs.Content value="trust" className={styles.panel}>
        <section className="grid min-w-0 gap-3">
          {!page?.trustTitle && <Heading icon={ShieldCheck}><UiText>Donation Safety</UiText></Heading>}
          {page?.trust?.some(item => item.title) ? <Trust page={page} /> : (
            <div className={card}>
              <b><UiText>Secured by Razorpay</UiText></b>
              <span className="text-sm"><UiText>Counts confirmed payments only.</UiText></span>
            </div>
          )}
        </section>
      </Tabs.Content>

      <div className={styles.panel}>
        <section className="grid min-w-0 gap-3">
          <Heading icon={LayoutGrid}><UiText>Other Campaigns</UiText></Heading>
          <OtherCampaigns slug={c.slug} />
        </section>
        {page && <Faqs page={page} title={page.faqTitle || ui("FAQ")} />}
      </div>
    </Tabs.Root>
  );
}

export function GiftOptions({ data, amount, setAmount }: {
  data: SahasCampaignDetail; amount: string; setAmount: (value: string) => void;
}) {
  const ui = useUiText();
  const c = data.card;
  const left = Math.floor((c.targetAmount ?? 0) - (c.amountRaised ?? 0));
  const unit = unitOf(c) ?? 1;
  const minimum = Math.ceil(minOf(c) / unit) * unit;
  if (!c.collectsMoney) {
    const item = data.items.find(i => i.quantityLeft > 0);
    return item && c.phase === "OPEN"
      ? <Link className={styles.continue} href={`/sahas/${c.slug}/give/${item.driveId}`}><UiText>Give items</UiText></Link>
      : <p className={card}><UiText>New offers are on hold.</UiText></p>;
  }
  if (!data.moneyOpen || c.phase !== "OPEN" || left < minimum) {
    return <p className={card}>{left <= 0 && c.targetAmount
      ? <UiText>Target reached. Thank you.</UiText> : <UiText>Donations aren&apos;t open right now.</UiText>}</p>;
  }

  // Only show published impacts with a single amount that checkout can accept.
  const choices = new Map<number, string>();
  for (const tier of data.page?.tiers ?? []) {
    const value = Number(tier.amount?.replace(/^\s*₹\s*/, "").replaceAll(",", ""));
    const impact = tier.text?.trim();
    if (impact && Number.isSafeInteger(value) && validGift(c, value)) choices.set(value, impact);
  }
  const value = Number(amount);
  const valid = validGift(c, value);
  const error = !amount || valid ? null : value < minimum
    ? `${ui("Please give")} ${rupees(minimum)} ${ui("or more.")}`
    : value > left ? `${ui("This campaign needs only")} ${rupees(left)}.`
    : `${ui("Give in multiples of")} ${rupees(unit)}.`;

  return (
    <section className="grid min-w-0 gap-3">
      {choices.size > 0 && <>
        <Heading icon={Gift}>{data.page?.helpTitle || <UiText>Donation Impact Table</UiText>}</Heading>
        <div className="overflow-hidden rounded-2xl border border-[#EADFD3] bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className={styles.impactTable} aria-label={ui("Donation Impact Table")}>
            <thead>
              <tr>
                <th scope="col"><UiText>Donation Amount</UiText></th>
                <th scope="col"><UiText>Impact</UiText></th>
              </tr>
            </thead>
            <tbody>
              {[...choices].sort(([a], [b]) => a - b).map(([n, text]) => (
                <tr key={n}>
                  <th scope="row">
                    <button id={`gift-${n}`} type="button" aria-label={rupees(n)} aria-pressed={value === n} aria-describedby={`impact-${n}`}
                      onClick={() => setAmount(String(n))}>
                      {rupees(n)}{value === n && <Check size={16} aria-hidden />}
                    </button>
                  </th>
                  <td id={`impact-${n}`}><label htmlFor={`gift-${n}`}>{text}</label></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      {data.page?.helpNote && <p className="m-0 text-sm text-stone-600 dark:text-stone-300">{data.page.helpNote}</p>}
      <label htmlFor="mobile-gift" className="mt-1 text-sm font-bold"><UiText>Custom Amount</UiText></label>
      <div className="flex min-h-12 items-center gap-2 rounded-xl border border-[#D9C9B8] px-3 focus-within:ring-2 focus-within:ring-[#e07032] dark:border-zinc-700">
        <span aria-hidden>₹</span>
        <input id="mobile-gift" type="text" inputMode="numeric" autoComplete="off" placeholder={ui("Enter an amount")}
          className="min-w-0 flex-1 bg-transparent text-base font-bold outline-none" value={amount} maxLength={9}
          onChange={e => { if (/^\d*$/.test(e.target.value)) setAmount(e.target.value); }}
          aria-invalid={!!error} aria-describedby={error ? "mobile-gift-error" : undefined} />
      </div>
      {error && <p id="mobile-gift-error" role="alert" className="m-0 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {valid ? (
        <Link href={`/sahas/${c.slug}/donate?amount=${value}`} className={styles.continue}>
          <UiText>Donate</UiText> {rupees(value)} <ArrowRight size={18} aria-hidden />
        </Link>
      ) : <button type="button" className={styles.continue} disabled><UiText>Continue</UiText></button>}
    </section>
  );
}

export function OtherCampaigns({ slug, wide }: { slug: string; /** Three across, for the full-width desktop band. */ wide?: boolean }) {
  const ui = useUiText();
  const phase = usePhaseLabel();
  const [campaigns, setCampaigns] = useState<SahasCampaignCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    sahasCampaigns.live().then(cards => {
      if (!cancelled) setCampaigns(cards.filter(c => c.slug !== slug && c.phase !== "PAUSED"));
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [slug, attempt]);

  if (failed) return <div role="alert" className={card}>
    <UiText>Couldn&apos;t load campaigns</UiText>
    <button type="button" className={styles.continue} onClick={() => { setFailed(false); setAttempt(n => n + 1); }}><UiText>Try again</UiText></button>
  </div>;
  if (!campaigns) return <p role="status" className={card}><UiText>Loading campaigns…</UiText></p>;
  if (!campaigns.length) return <p className={card}><UiText>No other campaigns are available right now.</UiText></p>;
  const tiles = campaigns.map(c => <CampaignTile key={c.slug} href={`/sahas/${c.slug}`} title={c.title} image={c.imageUrl} alt={c.coverAltText}
    meta={[phase(c.phase), c.city].filter(Boolean).join(" · ")} raised={c.amountRaised ?? 0} target={c.targetAmount} label={ui("View campaign")} />);
  if (wide && tiles.length > 3) return <CampaignCarousel>{tiles}</CampaignCarousel>;
  return (
    <div className={`grid min-w-0 gap-4 sm:grid-cols-2 ${wide ? "lg:grid-cols-3 lg:gap-6" : ""}`}>
      {tiles}
    </div>
  );
}

/**
 * Other campaigns on desktop (owner, 2026-12-18): three cards at a time that slide on by
 * themselves every few seconds and loop. Hovering or focusing a card pauses it; reduced motion
 * keeps it still. Arrows and dots in the site's orange move it by hand.
 */
function CampaignCarousel({ children }: { children: ReactNode[] }) {
  const ui = useUiText();
  const shown = 3;
  const last = children.length - shown;
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    setStill(!!query?.matches);
  }, []);
  useEffect(() => {
    if (paused || still) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setAt(i => (i >= last ? 0 : i + 1));
    }, 4000);
    return () => window.clearInterval(timer);
  }, [paused, still, last]);
  const go = (i: number) => setAt(i < 0 ? last : i > last ? 0 : i);
  const arrow = "absolute top-[38%] z-10 grid size-11 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-[#E3D6C8] bg-white text-[#1F140D] shadow-[0_6px_18px_-6px_rgba(30,20,10,.35)] transition hover:scale-105 hover:text-[#e07032] dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-100";
  return (
    <div role="group" aria-roledescription="carousel" aria-label={ui("Other Campaigns")} className="relative flex min-w-0 flex-col gap-6"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(at + 1); if (e.key === "ArrowLeft") go(at - 1); }}>
      <div className="overflow-hidden px-1 py-2">
        <div className="flex gap-6 transition-transform duration-700 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
          style={{ transform: `translateX(calc(${-at} * (100% + 1.5rem) / ${shown}))` }}>
          {children.map((tile, i) => (
            <div key={i} aria-hidden={i < at || i >= at + shown} inert={i < at || i >= at + shown}
              className="flex min-w-0 shrink-0 basis-[calc((100%-3rem)/3)] flex-col transition-opacity duration-500 [&>*]:h-full">
              {tile}
            </div>
          ))}
        </div>
      </div>
      <button type="button" aria-label={ui("Previous")} onClick={() => go(at - 1)} className={`${arrow} -start-5`}><ChevronLeft size={20} strokeWidth={2.5} aria-hidden /></button>
      <button type="button" aria-label={ui("Next")} onClick={() => go(at + 1)} className={`${arrow} -end-5`}><ChevronRight size={20} strokeWidth={2.5} aria-hidden /></button>
      <div className="flex items-center justify-center gap-2" dir="ltr">
        {Array.from({ length: last + 1 }, (_, i) => (
          <button key={i} type="button" onClick={() => go(i)} aria-label={`${ui("Show")} ${i + 1}`} aria-pressed={i === at}
            className={`h-2.5 cursor-pointer rounded-full border-0 p-0 transition-all duration-300 ${i === at ? "w-8 bg-[#e07032]" : "w-2.5 bg-[#E3D6C8] hover:bg-[#e8b791] dark:bg-zinc-700"}`} />
        ))}
      </div>
    </div>
  );
}
