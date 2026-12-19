"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditableText, usePreviewEdit } from "./previewEdit";
import * as Tabs from "@radix-ui/react-tabs";
import { animate, motion, useAnimationFrame, useMotionValue, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Gift, HandHeart, Images, LayoutGrid, ShieldCheck, Wallet, type LucideIcon } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import { sahasCampaigns, type SahasCampaignCard, type SahasCampaignDetail } from "@/lib/api";
import { minOf, unitOf, validGift } from "@/features/fundraising/GiftPicker";
import { CampaignTile, Faqs, Proof, SahasDonors, SahasStory, Trust } from "./SahasCampaignSections";
import { usePhaseLabel } from "./sahasUi";
import { useCampaignKind, type OtherTile } from "./campaignKind";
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
  const kind = useCampaignKind();
  const editing = !!usePreviewEdit();
  const { card: c, page, donors } = data;
  const story = data.description || c.description || c.summary;
  const summary = c.summary?.trim();
  // A tab tap brings the tabs up under the header (owner, 2026-12-18), as on desktop.
  const jump = () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    root.current?.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
  };
  if (kind.sections) {
    const { tabs, afterTabs, band } = kind.sections;
    return (
      <Tabs.Root ref={root} id="campaign-tabs" defaultValue={tabs[0].value} className={styles.tabs}>
        <Tabs.List aria-label={ui("Sections")} className={styles.bar} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => <Tabs.Trigger key={t.value} value={t.value} onClick={jump}>{t.label}</Tabs.Trigger>)}
        </Tabs.List>
        {tabs.map((t) => <Tabs.Content key={t.value} value={t.value} className={styles.panel}>{t.content}</Tabs.Content>)}
        <div className={styles.panel}>{afterTabs}{band}</div>
      </Tabs.Root>
    );
  }
  return (
    <Tabs.Root ref={root} id="campaign-tabs" defaultValue="details" className={styles.tabs}>
      <Tabs.List aria-label={ui("CauseKind Campaigns")} className={styles.bar}>
        <Tabs.Trigger value="details" onClick={jump}><UiText>Details</UiText></Tabs.Trigger>
        <Tabs.Trigger value="impact" onClick={jump}><UiText>Impact</UiText></Tabs.Trigger>
        <Tabs.Trigger value="trust" onClick={jump}><UiText>Why Trust Us</UiText></Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="details" className={styles.panel}>
        {(story || editing) && <section id="need" className={card}>
          <Heading icon={HandHeart}><UiText>The Need</UiText></Heading>
          <EditableText field="description" value={data.description ?? ""} multiline className="text-[17px] leading-relaxed empty:before:text-stone-400 empty:before:content-['Tap_to_write']"><SahasStory text={story ?? ""} /></EditableText>
        </section>}
        {c.collectsMoney && (editing || (summary && summary !== story?.trim())) && <section className={card}>
          <Heading icon={Wallet}><UiText>Where your money goes</UiText></Heading>
          <EditableText field="summary" value={c.summary ?? ""} multiline className="text-[17px] leading-relaxed empty:before:text-stone-400 empty:before:content-['Tap_to_write']"><SahasStory text={summary ?? ""} /></EditableText>
        </section>}
        {kind.extraDetails}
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
        {kind.extraTrust}
      </Tabs.Content>

      <div className={styles.panel}>
        <section className="grid min-w-0 gap-3">
          <Heading icon={LayoutGrid}><UiText>{kind.othersTitle}</UiText></Heading>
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
  const kind = useCampaignKind();
  const editPreview = usePreviewEdit();
  const c = data.card;
  const left = c.targetAmount == null ? Infinity : Math.floor(c.targetAmount - (c.amountRaised ?? 0));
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

  // In the admin's phone preview: every amount card as typed, editable in place (owner, 2026-12-19).
  if (editPreview) {
    const tiers = data.page?.tiers ?? [];
    return (
      <section className="grid min-w-0 gap-3">
        <Heading icon={Gift}>{data.page?.helpTitle || <UiText>Donation Impact Table</UiText>}</Heading>
        <div className="overflow-hidden rounded-2xl border border-[#EADFD3] bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className={styles.impactTable} aria-label={ui("Donation Impact Table")}>
            <thead><tr><th scope="col"><UiText>Donation Amount</UiText></th><th scope="col"><UiText>Impact</UiText></th></tr></thead>
            <tbody>
              {tiers.map((t, i) => (
                <tr key={i}>
                  <th scope="row" className="p-3"><EditableText field={`tier:${i}:amount`} value={t.amount ?? ""} className="font-bold empty:before:text-stone-400 empty:before:content-['Tap_to_write']">{t.amount}</EditableText></th>
                  <td className="p-3"><EditableText field={`tier:${i}:text`} value={t.text ?? ""} multiline className="empty:before:text-stone-400 empty:before:content-['Tap_to_write']">{t.text}</EditableText></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" className="min-h-11 cursor-pointer rounded-xl border-[1.5px] border-dashed border-[#E07032] bg-[#fff8f2] text-sm font-bold text-[#963b10]" onClick={() => editPreview("tier:add", "")}>
          + <UiText>Add amount</UiText>
        </button>
        <p className="m-0 text-xs text-stone-500"><UiText>Write amounts like ₹500. Cards show to donors when the amount is one the donate form accepts.</UiText></p>
      </section>
    );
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
        <Link href={kind.donateHref(c.slug, value)} className={styles.continue}>
          <UiText>Donate</UiText> {rupees(value)} <ArrowRight size={18} aria-hidden />
        </Link>
      ) : <button type="button" className={styles.continue} disabled><UiText>Continue</UiText></button>}
    </section>
  );
}

export function OtherCampaigns({ slug, wide }: { slug: string; /** Three across, for the full-width desktop band. */ wide?: boolean }) {
  const ui = useUiText();
  const phase = usePhaseLabel();
  const kind = useCampaignKind();
  const [campaigns, setCampaigns] = useState<OtherTile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const load = kind.loadOthers;
  useEffect(() => {
    let cancelled = false;
    (load ? load(slug) : sahasCampaigns.live().then(cards => cards.filter(c => c.slug !== slug && c.phase !== "PAUSED").map((c: SahasCampaignCard): OtherTile => ({
      key: c.slug, href: `/sahas/${c.slug}`, title: c.title, image: c.imageUrl, alt: c.coverAltText,
      meta: [phase(c.phase), c.city].filter(Boolean).join(" · "), raised: c.amountRaised ?? 0, target: c.targetAmount,
    })))).then(tiles => {
      if (!cancelled) setCampaigns(tiles);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- phase labels only change with the language
  }, [slug, attempt, load]);

  if (failed) return <div role="alert" className={card}>
    <UiText>Couldn&apos;t load campaigns</UiText>
    <button type="button" className={styles.continue} onClick={() => { setFailed(false); setAttempt(n => n + 1); }}><UiText>Try again</UiText></button>
  </div>;
  if (!campaigns) return <p role="status" className={card}><UiText>Loading campaigns…</UiText></p>;
  if (!campaigns.length) return <p className={card}><UiText>No other campaigns are available right now.</UiText></p>;
  const tiles = campaigns.map(c => <CampaignTile key={c.key} href={c.href} title={c.title} image={c.image} alt={c.alt}
    meta={c.meta} raised={c.raised} target={c.target} label={ui("View campaign")} />);
  if (wide && tiles.length > 3) return <CampaignCarousel>{tiles}</CampaignCarousel>;
  return (
    <div className={`grid min-w-0 gap-4 sm:grid-cols-2 ${wide ? "lg:grid-cols-3 lg:gap-6" : ""}`}>
      {tiles}
    </div>
  );
}

/**
 * Other campaigns on desktop (owner, 2026-12-18: "make it move by itself, animated"): an endless
 * row that glides right to left. Hovering slows it rather than stopping it; arrows push it along
 * with a spring. Cards lift with a warm glow and their photo slowly zooms. Reduced motion keeps
 * it still, as a row you can scroll.
 */
function CampaignCarousel({ children }: { children: ReactNode[] }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const speed = useRef(1);
  const want = useRef(1);
  const busy = useRef(false);
  // One copy's width; the track holds two copies, so shifting by it is seamless.
  const span = () => (track.current?.scrollWidth ?? 0) / 2;
  const wrap = (v: number) => {
    const w = span();
    if (!w) return v;
    return ((v % w) - w) % w;
  };
  useAnimationFrame((_, delta) => {
    if (reduce || busy.current || document.hidden) return;
    speed.current += (want.current - speed.current) * 0.06;
    x.set(wrap(x.get() - 0.055 * Math.min(delta, 64) * speed.current));
  });
  const push = (dir: 1 | -1) => {
    const card = (track.current?.firstElementChild as HTMLElement | null)?.offsetWidth ?? 360;
    busy.current = true;
    animate(x, x.get() - dir * card, {
      type: "spring", stiffness: 120, damping: 20,
      onComplete: () => { x.set(wrap(x.get())); busy.current = false; },
    });
  };
  const arrow = "absolute top-[40%] z-10 grid size-12 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-[#E3D6C8] bg-white/95 text-[#1F140D] shadow-[0_10px_24px_-10px_rgba(90,40,10,.45)] backdrop-blur transition hover:scale-110 hover:border-[#e07032] hover:bg-[#e07032] hover:text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-100";
  const copy = (key: string, hidden: boolean) => children.map((tile, i) => (
    <motion.div key={`${key}${i}`} aria-hidden={hidden || undefined} inert={hidden || undefined}
      whileHover={reduce ? undefined : { y: -10, scale: 1.02 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}
      className="w-[340px] shrink-0 pe-6 [&>article]:h-full [&>article]:transition-shadow [&>article]:duration-500 hover:[&>article]:shadow-[0_28px_50px_-24px_rgba(224,112,50,.55)] [&_article>div:first-child]:overflow-hidden [&_article_img]:transition-transform [&_article_img]:duration-[1.2s] hover:[&_article_img]:scale-110">
      {tile}
    </motion.div>
  ));
  return (
    <div role="group" aria-roledescription="carousel" aria-label={ui("Other Campaigns")} className="relative min-w-0"
      onMouseEnter={() => { want.current = 0.18; }} onMouseLeave={() => { want.current = 1; }}
      onFocus={() => { want.current = 0; }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) want.current = 1; }}>
      <div className={`py-4 [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)] ${reduce ? "overflow-x-auto" : "overflow-hidden"}`}>
        <motion.div ref={track} style={reduce ? undefined : { x }} className="flex w-max">
          {copy("a", false)}
          {!reduce && copy("b", true)}
        </motion.div>
      </div>
      {!reduce && <>
        <button type="button" aria-label={ui("Previous")} onClick={() => push(-1)} className={`${arrow} -start-2 sm:-start-6`}><ChevronLeft size={22} strokeWidth={2.5} aria-hidden /></button>
        <button type="button" aria-label={ui("Next")} onClick={() => push(1)} className={`${arrow} -end-2 sm:-end-6`}><ChevronRight size={22} strokeWidth={2.5} aria-hidden /></button>
      </>}
    </div>
  );
}
