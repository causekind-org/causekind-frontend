"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { EditableText, usePreviewEdit } from "@/features/sahas/previewEdit";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, animate, motion, useReducedMotion } from "framer-motion";
import { Roboto_Condensed } from "next/font/google";
import { toast } from "@/lib/toast";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, Gift, HandHeart, Heart, Images, LayoutGrid, ListChecks, MapPin, Megaphone, Package, Quote, Share2, ShieldCheck, Sparkles, Truck, Users, Wallet, X } from "lucide-react";
import styles from "./SahasCampaignPoster.module.css";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignDetail, SahasItemLine } from "@/lib/api";
import { GiftOptions, OtherCampaigns, SahasMobileSections } from "./SahasMobileSections";
import { Faqs, LinkOut, Proof, SahasFloatingDonate } from "@/features/sahas/SahasCampaignSections";
import { SahasQuickDonate } from "@/features/sahas/SahasQuickDonate";
import { formatDate, itemTotals, serif, usePhaseLabel } from "@/features/sahas/sahasUi";
import { useCampaignKind, type CampaignKind } from "@/features/sahas/campaignKind";

const mobileHeading = Roboto_Condensed({
  subsets: ["latin"], weight: "800", variable: "--campaign-heading", preload: false,
});

type Photo = { url: string; alt: string };
const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? "100%" : "-100%" }),
  center: { x: "0%" },
  exit: (direction: number) => ({ x: direction > 0 ? "-100%" : "100%" }),
};

function SlidingPhoto({ photo, index, direction, contain = false }: {
  photo: Photo; index: number; direction: number; contain?: boolean;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false} custom={direction}>
      <motion.img key={index} src={photo.url} alt={photo.alt}
        className={`absolute inset-0 h-full w-full ${contain ? "object-contain" : "object-cover"}`}
        custom={direction} variants={slideVariants} initial="enter" animate="center" exit="exit"
        transition={{ type: "tween", duration: reduce ? 0 : 0.36, ease: [0.22, 0.72, 0.22, 1] }} />
    </AnimatePresence>
  );
}

/**
 * The full CauseKind campaign page, "poster" layout (owner, 2026-12-15: "make it best, surprise me").
 * A cinematic photo banner with the title on it, a donate card overlapping it, then a bento of
 * tiles: the need, at a glance, items with progress rings, updates, a donor podium. Everything the old
 * page showed is still here; Secret Santa keeps its own page. All motion stops with reduced motion.
 */
export function SahasCampaignPoster({ data, locale, mobile }: { data: SahasCampaignDetail; locale: string; mobile: boolean }) {
  const ui = useUiText();
  const kind = useCampaignKind();
  const editing = !!usePreviewEdit();
  const phaseLabel = usePhaseLabel();
  const reduce = useReducedMotion();
  const c = data.card;
  const items = data.items;
  const totals = itemTotals(items);
  const open = c.phase === "OPEN";
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  // No target (some fundraisers): open until the page closes.
  const takingMoney = c.collectsMoney && data.moneyOpen && (c.targetAmount == null || raised < target);
  const pct = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;
  const [now] = useState(() => Date.now());
  const daysLeft = open && c.endDate ? Math.max(0, Math.ceil((new Date(`${c.endDate}T23:59:59`).getTime() - now) / 86_400_000)) : null;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  const dates = [formatDate(c.startDate, locale), formatDate(c.endDate, locale)].filter(Boolean).join(" – ");
  const firstOpen = items.find((i) => i.quantityLeft > 0);

  // Keep the requested direction when swiping across the first/last photo boundary.
  const photos = [
    ...(c.imageUrl ? [{ url: c.imageUrl, alt: c.coverAltText || c.title }] : []),
    ...(data.page?.gallery ?? []).filter((g) => g.url).map((g, i) => ({ url: g.url as string, alt: g.altText || g.caption || `${c.title}: photo ${i + 1}` })),
  ];
  const [{ shown, direction }, setSlide] = useState({ shown: 0, direction: 1 });
  const setShown = (index: number) => setSlide(current => index === current.shown ? current
    : { shown: index, direction: Math.sign(index - current.shown) });
  const photo = photos[shown] ?? photos[0];
  const viewer = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const step = (delta: number) => setSlide(current => ({
    shown: (current.shown + delta + photos.length) % photos.length, direction: delta,
  }));
  const swipe = {
    // Override the global button touch action so horizontal swipes stay in the gallery.
    style: { touchAction: "pan-y pinch-zoom" },
    onTouchCancel() { start.current = null; },
    onTouchStart(e: React.TouchEvent) {
      const touch = e.touches[0];
      start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
    },
    onTouchEnd(e: React.TouchEvent) {
      const from = start.current;
      start.current = null;
      if (!from || photos.length < 2) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) > Math.max(44, Math.abs(dy) * 1.5)) step(dx < 0 ? 1 : -1);
    },
  };
  useEffect(() => {
    const rail = strip.current;
    const thumb = rail?.children[shown];
    if (!rail || !thumb) return;
    const bounds = rail.getBoundingClientRect();
    const rect = thumb.getBoundingClientRect();
    if (rect.left < bounds.left || rect.right > bounds.right) {
      rail.scrollBy({ left: rect.left - bounds.left + (rect.width - bounds.width) / 2, behavior: reduce ? "instant" : "smooth" });
    }
  }, [shown, reduce]);

  const donors = data.donors;
  const reveal = (i = 0) => (reduce ? {} : {
    initial: { opacity: 0, y: 26 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.55, delay: 0.06 * i, ease: [0.22, 1, 0.36, 1] as const },
  });
  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    if (navigator.share) {
      try {
        await navigator.share({ title: c.title, text: data.page?.shareText || undefined, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(ui("Link copied"));
    } catch {
      window.prompt(ui("Copy link"), url);
    }
  };
  const glance = ([
    [ui("Organised by"), kind.organiser],
    [ui("Location"), place || null],
    [ui("Status"), phaseLabel(c.phase)],
    ...(c.collectsMoney && target > 0 ? [[ui("Target"), `₹${target.toLocaleString("en-IN")}`]] : []),
  ] as [string, string | null][]).filter((r): r is [string, string] => !!r[1]);
  const dateFmt = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

  return (
    <div data-no-dock className={`${styles.campaign} ${mobileHeading.variable} min-h-screen bg-[#FBF7F2] lg:bg-[#F6F2EA] pb-[calc(var(--ck-bottom-chrome)+2rem)] text-[#1F140D] lg:pb-20 dark:bg-zinc-950 dark:text-stone-100`}>
      {/* ── Banner ─────────────────────────────────────── */}
      <header className={`${styles.banner} lg:hidden relative isolate flex flex-col overflow-hidden lg:text-white lg:min-h-[520px] lg:flex-row lg:items-end lg:bg-gradient-to-br lg:from-[#3b2418] lg:via-[#24402f] lg:to-[#5c3420]`}>
        {photo && (
          <div className="relative w-full aspect-[4/3] overflow-hidden max-sm:max-h-[max(15rem,65vw,36svh)] max-lg:bg-[#E6D5C3] sm:aspect-[16/9] lg:absolute lg:inset-0 lg:-z-20 lg:aspect-auto">
            <SlidingPhoto photo={photo} index={shown} direction={direction} />
            <button type="button" aria-label={ui("Photos")} aria-haspopup="dialog" className="absolute inset-0 lg:hidden"
              {...swipe} onClick={() => viewer.current?.showModal()} />
            {data.page?.heroBadge && <span className={styles.badge}><BadgeCheck size={16} aria-hidden className="shrink-0" />{data.page.heroBadge}</span>}
            {(data.category || editing) && <span className={styles.category}><EditableText field="category" value={data.category ?? ""} className="pointer-events-auto empty:before:text-stone-400 empty:before:content-['Tap_to_write']">{data.category}</EditableText></span>}
          </div>
        )}
        <div aria-hidden className="absolute inset-0 -z-10 max-lg:hidden bg-[linear-gradient(90deg,rgba(14,9,5,.82)_0%,rgba(14,9,5,.42)_55%,rgba(14,9,5,.12)_100%),linear-gradient(180deg,transparent_45%,rgba(14,9,5,.6)_100%)]" />
        {/* Soft light leaks that drift, for depth on wide screens. */}
        {!reduce && <motion.span aria-hidden className="absolute max-lg:hidden -right-24 -top-24 -z-10 h-80 w-80 rounded-full bg-[#f0954f]/25 blur-3xl"
          animate={{ x: [0, -30, 0], y: [0, 20, 0] }} transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }} />}

        <div className="max-lg:relative mx-auto w-full max-w-[1480px] flex flex-col px-4 sm:px-8 lg:pt-8 lg:pb-16 lg:pe-[calc(2rem+440px+40px)]">
          <motion.div className="relative flex flex-col gap-3 max-lg:mt-5 lg:gap-4" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
            <nav className="max-lg:hidden" aria-label={ui("Breadcrumb")}>
              <Link href={kind.listHref} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold text-white no-underline backdrop-blur-md transition-colors hover:bg-white/25">
                <ArrowLeft size={15} aria-hidden /><UiText>{kind.listLabel}</UiText></Link>
            </nav>
            <div className={`flex flex-wrap items-center gap-2 ${photo ? "max-lg:hidden" : ""}`}>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-bold ${open ? "bg-[#E6F2EC] text-[#1E5B42] lg:bg-[#f6d3b8] lg:text-[#5a2508]" : c.phase === "PAUSED" ? "bg-[#FFF1DB] text-[#7A4A0B]" : "bg-white/90 text-[#2a1d14]"}`}>
                {open && <span className="relative flex h-2 w-2"><span className={`absolute h-full w-full rounded-full bg-[#1E5B42] lg:bg-[#e07032] opacity-60 ${reduce ? "" : "animate-ping"}`} /><span className="relative h-2 w-2 rounded-full bg-[#1E5B42] lg:bg-[#e07032]" /></span>}
                {phaseLabel(c.phase)}</span>
              {c.collectsMoney && <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEE8] max-lg:dark:bg-zinc-800 max-lg:dark:text-stone-300 lg:bg-white/90 px-3 py-1 text-[13px] font-semibold text-[#2a1d14]"><HandHeart size={14} aria-hidden /><UiText context="sahas contribution type">Money</UiText></span>}
              {c.collectsItems && <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EEE8] max-lg:dark:bg-zinc-800 max-lg:dark:text-stone-300 lg:bg-white/90 px-3 py-1 text-[13px] font-semibold text-[#2a1d14]"><Package size={14} aria-hidden /><UiText context="sahas contribution type">Items</UiText></span>}
              {data.page?.heroBadge && <span className="rounded-full bg-[var(--brand-terra)] px-3 py-1 text-[13px] font-semibold text-white lg:bg-[#e07032]">{data.page.heroBadge}</span>}
            </div>
            <h1 className={`${styles.title} ${serif} m-0 [overflow-wrap:anywhere] lg:[text-wrap:balance] lg:max-w-[20ch] lg:leading-[1.04] lg:[text-shadow:0_2px_24px_rgba(0,0,0,.35)] lg:text-[64px]`}><EditableText field="title" value={c.title}>{c.title}</EditableText></h1>
            <p className="m-0 hidden flex-wrap items-center gap-x-3 gap-y-2 text-[17px] text-white/90 lg:inline-flex">
              <span className="inline-flex items-center gap-1.5"><BadgeCheck size={17} aria-hidden className="text-[#f6d3b8]" /><UiText>Organised by</UiText> <b className="text-white">{kind.organiser}</b></span>
              {dates && <span className="inline-flex items-center gap-1.5"><CalendarDays size={16} aria-hidden />{dates}</span>}
            </p>
          </motion.div>
          {photos.length > 1 && (
            <div ref={strip} className={`${styles.strip} flex overflow-x-auto lg:mt-6 lg:gap-2 lg:py-1`}>
              {photos.map((p, i) => (
                <button key={p.url} type="button" onClick={() => setShown(i)} aria-pressed={i === shown} aria-label={`${ui("Show photo")} ${i + 1}`}
                  className={`shrink-0 cursor-pointer p-0 lg:h-14 lg:w-20 lg:overflow-hidden lg:rounded-xl lg:border-2 ${i === shown ? "lg:scale-105 lg:border-white" : "lg:border-white/30 lg:opacity-70 lg:hover:opacity-100"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="hidden h-full w-full object-cover lg:block" />
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {photo && <dialog ref={viewer} aria-label={ui("Photos")} className={styles.viewer}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
        }}>
        <button type="button" className="self-end" aria-label={ui("Close")} onClick={() => viewer.current?.close()}><X /></button>
        <div className="relative min-h-0 w-full flex-1 overflow-hidden" {...swipe}>
          <SlidingPhoto photo={photo} index={shown} direction={direction} contain />
        </div>
        {photos.length > 1 && <div className="flex items-center justify-center gap-6">
          <button type="button" aria-label={ui("Previous photo")} onClick={() => step(-1)}><ArrowLeft /></button>
          <span aria-live="polite" dir="ltr" className="tabular-nums">{shown + 1} / {photos.length}</span>
          <button type="button" aria-label={ui("Next photo")} onClick={() => step(1)}><ArrowRight /></button>
        </div>}
      </dialog>}

      {/* ── Body ───────────────────────────────────────── */}
      <div className="mx-auto grid w-full max-w-[1480px] lg:max-w-[1204px] grid-cols-1 items-start gap-6 px-4 pt-5 sm:px-8 lg:pt-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-10">
        <aside aria-label={ui("Choose how to help")} className="relative z-10 flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(var(--ck-nav-h,5rem)+16px)] lg:order-2">
          {!c.collectsMoney && <div className="rounded-2xl border border-[#E3D6C8] bg-white p-4 lg:hidden dark:border-zinc-800 dark:bg-zinc-900">
            <Organizer place={place} phase={phaseLabel(c.phase)} />
          </div>}
          {c.collectsMoney && <MoneyCard data={data} share={share} place={place} phase={phaseLabel(c.phase)} pct={pct} daysLeft={daysLeft} takingMoney={takingMoney} donorCount={donors?.count ?? null} />}
          {mobile && <SahasMobileSections key={c.slug} data={data} />}
          {c.collectsItems && (
            <section className="flex flex-col gap-3 rounded-[28px] border border-[#E3D6C8] bg-white p-6 shadow-[0_30px_60px_-36px_rgba(30,40,30,.5)] dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className={`${serif} m-0 flex items-center gap-2 text-2xl`}><Gift size={22} aria-hidden className="text-[#e07032]" /><UiText>Give items</UiText></h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                {([[totals.received, ui("received")], [totals.pledged, ui("pledged")], [totals.needed, ui("needed")]] as const).map(([v, l]) => (
                  <div key={l} className="rounded-2xl bg-[#F6F2EA] py-2.5 dark:bg-zinc-950"><b className="block text-lg tabular-nums">{v}</b><span className="text-xs text-[#6B5A4E] dark:text-stone-400">{l}</span></div>
                ))}
              </div>
              <SplitBar needed={totals.needed} pledged={totals.pledged} received={totals.received}
                label={`${totals.received} ${ui("received")}, ${totals.pledged} ${ui("pledged")}, ${totals.needed} ${ui("needed")}`} />
              <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>Light segment: pledged, not yet received.</UiText></p>
              {open && firstOpen ? (
                <Link href={`/sahas/${c.slug}/give/${firstOpen.driveId}`}
                  className="group flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#e07032] px-5 text-base font-extrabold text-white no-underline transition-colors hover:bg-[#c95d22]">
                  <UiText>Give items</UiText><ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <p className="m-0 rounded-2xl bg-[#F6F2EA] p-3 text-sm text-[#4A3B30] dark:bg-zinc-950 dark:text-stone-300">
                  {c.phase === "UPCOMING" ? <UiText>This campaign isn&apos;t open yet.</UiText>
                    : c.phase === "PAUSED" ? <UiText>This campaign is paused. New offers are on hold.</UiText>
                      : c.phase === "CLOSED" ? <UiText>This campaign has closed.</UiText>
                        : <UiText>Everything on the list is pledged. Thank you.</UiText>}
                </p>
              )}
            </section>
          )}
          <button type="button" onClick={share}
            className={`${takingMoney ? "max-lg:hidden" : ""} flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[#D9C9B8] bg-white text-[15px] font-semibold text-[#1F140D] transition-colors hover:border-[#e07032] hover:text-[#e07032] dark:bg-zinc-900 dark:text-stone-100`}>
            <Share2 size={17} aria-hidden /><UiText>Share this campaign</UiText>
          </button>
        </aside>

        <div className="flex min-w-0 flex-col gap-5 lg:order-1">
          {!mobile && <DesktopHero title={c.title} badge={data.page?.heroBadge ?? null} category={data.category ?? null}
            photos={photos} shown={shown} direction={direction} setShown={setShown} step={step} openViewer={() => viewer.current?.showModal()} />}

          {!mobile ? kind.sections ? <KindTabs sections={kind.sections} /> : <DesktopSections data={data} glance={glance} dateFmt={dateFmt} locale={locale} /> : <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            {!mobile && data.description && (
              <motion.section {...reveal()} id="need" className="relative scroll-mt-[calc(var(--ck-nav-h,5rem)+80px)] overflow-hidden rounded-[26px] border border-[#E3D6C8] bg-white p-6 sm:p-8 md:col-span-4 dark:border-zinc-800 dark:bg-zinc-900">
                <Quote aria-hidden className="absolute end-6 top-6 h-14 w-14 text-[#fbefe4] dark:text-[#2e1d14]" />
                <p className="relative m-0 mb-3 text-xs font-extrabold uppercase tracking-[0.14em] text-[#e07032]"><UiText>The need</UiText></p>
                <Story text={data.description} />
              </motion.section>
            )}

            <motion.section {...reveal(1)} id="campaign-details" aria-label={ui("At a glance")} className={`max-md:hidden scroll-mt-[calc(var(--ck-nav-h,5rem)+16px)] self-start overflow-hidden rounded-[26px] border border-[#E3D6C8] bg-white text-[#1F140D] dark:border-zinc-800 dark:bg-zinc-900 dark:text-stone-100 ${!mobile && data.description ? "md:col-span-2" : "md:col-span-6"}`}>
              <header className="flex items-center gap-3 bg-[#38251B] px-5 py-4 text-white">
                <span aria-hidden className="h-5 w-1 shrink-0 rounded-full bg-[#e07032]" />
                <h2 className={`m-0 ${serif} text-xl font-semibold leading-tight`}><UiText>At a glance</UiText></h2>
              </header>
              <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-5 px-5 pb-2">
                {([
                  [ui("Organised by"), kind.organiser],
                  [ui("Location"), place || null],
                  [ui("Dates"), dates || null],
                  [ui("Status"), phaseLabel(c.phase)],
                  ...(c.collectsMoney && target > 0 ? [[ui("Target"), `₹${target.toLocaleString("en-IN")}`]] : []),
                  ...(daysLeft != null ? [[ui("days left"), String(daysLeft)]] : []),
                ] as [string, string | null][]).filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="min-w-0 border-t border-[#E9E0D8] py-3 first:col-span-full first:border-0 dark:border-zinc-700">
                    <dt className="text-xs font-medium text-[#695C52] dark:text-stone-400">{k}</dt>
                    <dd className="m-0 mt-1 text-[15px] font-semibold leading-snug tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
            </motion.section>


            {items.length > 0 && (
              <motion.section {...reveal()} id="items" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+80px)] flex-col gap-4 rounded-[26px] border border-[#E3D6C8] bg-white p-6 sm:p-8 md:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className={`${serif} m-0 text-[26px]`}><UiText>Items needed</UiText></h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((i) => <ItemCard key={i.driveId} i={i} slug={c.slug} open={open} />)}
                </div>
                <Handover items={items} />
              </motion.section>
            )}

            {data.outcome && (
              <motion.section {...reveal()} id="delivered" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+80px)] flex-col gap-3 rounded-[26px] border border-[#CFE5D8] bg-[#F2F8F4] p-6 sm:p-8 md:col-span-6 dark:border-emerald-900 dark:bg-emerald-950/30">
                <DeliveredBody outcome={data.outcome} dateFmt={dateFmt} />
              </motion.section>
            )}

            {data.updates.length > 0 && (
              <motion.section {...reveal()} id="updates" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+80px)] flex-col gap-4 rounded-[26px] border border-[#E3D6C8] bg-white p-6 sm:p-8 md:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className={`${serif} m-0 text-[26px]`}><UiText>Updates</UiText></h2>
                <UpdatesList updates={data.updates} dateFmt={dateFmt} locale={locale} />
              </motion.section>
            )}

            {!mobile && donors && (
              <motion.section {...reveal()} id="donors" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+80px)] flex-col gap-4 rounded-[26px] border border-[#E3D6C8] bg-white p-6 sm:p-8 md:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
                <h2 className={`${serif} m-0 flex items-center gap-2 text-[26px]`}><Users size={22} aria-hidden className="text-[#e07032]" /><UiText>Donors</UiText>
                  {donors.count > 0 && <span className="rounded-full bg-[#fbefe4] px-2.5 py-0.5 text-sm font-bold text-[#e07032]">{donors.count}</span>}</h2>
                <Donors donors={donors} />
                <p className="m-0 text-[13px] leading-normal text-[#6B5A4E] dark:text-stone-400"><UiText>Only confirmed donations appear here. Tick “Don’t show my name publicly” when donating and you’ll show as Anonymous.</UiText></p>
              </motion.section>
            )}
          </div>}
        </div>
      </div>

      {/* Outside the tabs and below the two columns, so they always show, centred, and the
          donate card stops following the page here (owner, 2026-12-18). */}
      {!mobile && kind.sections && (
        <div className="mx-auto flex w-full max-w-[1204px] flex-col gap-14 px-8 pt-16 max-lg:hidden">{kind.sections.band}</div>
      )}
      {!mobile && !kind.sections && (
        <div className="mx-auto flex w-full max-w-[1204px] flex-col gap-14 px-8 pt-16 max-lg:hidden">
          <section className="flex min-w-0 flex-col items-center gap-6">
            <h2 className="m-0 flex items-center gap-2.5 text-[28px] font-extrabold tracking-tight">
              <LayoutGrid size={24} aria-hidden className="text-[#e07032]" /><UiText>{kind.othersTitle}</UiText>
            </h2>
            <div className="w-full"><OtherCampaigns slug={c.slug} wide /></div>
          </section>
          {data.page && <section className="mx-auto w-full max-w-[860px] rounded-[26px] border border-[#E3D6C8] bg-white p-8 empty:hidden dark:border-zinc-800 dark:bg-zinc-900">
            <Faqs page={data.page} title={data.page.faqTitle || ui("FAQ")} />
          </section>}
        </div>
      )}

      {takingMoney && <SahasFloatingDonate mobile={mobile} href={kind.donateHref(c.slug)} />}
    </div>
  );
}

export const tile = "flex min-w-0 scroll-mt-[calc(var(--ck-nav-h,5rem)+96px)] flex-col gap-4 rounded-[26px] border border-[#E3D6C8] bg-white p-7 dark:border-zinc-800 dark:bg-zinc-900";

export function H({ icon: Icon, children, extra }: { icon: typeof Gift; children: ReactNode; extra?: ReactNode }) {
  return (
    <h2 className="m-0 flex items-center gap-2.5 text-[22px] font-extrabold tracking-tight">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#fbefe4] text-[#e07032] dark:bg-[#2e1d14]"><Icon size={19} /></span>
      {children}{extra}
    </h2>
  );
}

/** A page's own tabs on desktop (see CampaignKind.sections), styled like the campaign tabs, then what follows them. */
function KindTabs({ sections }: { sections: NonNullable<CampaignKind["sections"]> }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const jump = () => root.current?.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
  return (
    <div className="flex min-w-0 flex-col gap-10">
      <Tabs.Root ref={root} defaultValue={sections.tabs[0].value} className="flex min-w-0 scroll-mt-[calc(var(--ck-nav-h,5rem)+4px)] flex-col gap-6 pt-2">
        <Tabs.List aria-label={ui("Sections")}
          className="sticky top-[calc(var(--ck-nav-h,5rem)+12px)] z-20 flex gap-1 rounded-2xl bg-[#f8e8dc] p-1.5 shadow-[0_0_0_6px_#F6F2EA] dark:bg-[#35241c] dark:shadow-[0_0_0_6px_#09090b]">
          {sections.tabs.map(({ value, label, icon: Icon }) => (
            <Tabs.Trigger key={value} value={value} onClick={jump}
              className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-transparent px-3 text-[15px] font-extrabold tracking-tight text-[#64361d] transition-colors hover:bg-white/60 data-[state=active]:bg-[#e07032] data-[state=active]:text-white data-[state=active]:shadow-[0_4px_14px_-4px_rgba(224,112,50,.55)] dark:text-[#ffe1cd] dark:hover:bg-white/5">
              <Icon size={17} aria-hidden />{label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {sections.tabs.map((t) => <Tabs.Content key={t.value} value={t.value} className="flex min-w-0 flex-col gap-5 outline-none">{t.content}</Tabs.Content>)}
      </Tabs.Root>
      {sections.afterTabs}
    </div>
  );
}

/**
 * Desktop body under the hero (owner, 2026-12-18): the phone layout's tabs (Details, Impact,
 * Why Trust Us, plus Updates when there are any); Other Campaigns and the FAQ sit below the page. Each tab
 * holds desktop versions of the tiles that used to stack here. Phones keep their own layout.
 */
function DesktopSections({ data, glance, dateFmt, locale }: { data: SahasCampaignDetail; glance: [string, string][]; dateFmt: (iso: string) => string; locale: string }) {
  const ui = useUiText();
  const [amount, setAmount] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const { card: c, page, donors, items } = data;
  const open = c.phase === "OPEN";
  const story = data.description || c.description || c.summary;
  const summary = c.summary?.trim();
  const moneyGoes = c.collectsMoney && summary && summary !== story?.trim() ? summary : null;
  const hasUpdates = data.updates.length > 0;
  const reduce = useReducedMotion();
  // A tab click brings its section up under the header, scrolling the hero away (owner, 2026-12-18).
  const jump = () => root.current?.scrollIntoView({ block: "start", behavior: reduce ? "instant" : "smooth" });
  const trust = (page?.trust ?? []).filter((t) => t.title);
  const kind = useCampaignKind();
  const tabs: [string, string, typeof Gift][] = [
    ["details", ui("Details"), ListChecks],
    ["impact", ui("Impact"), Sparkles],
    ...(hasUpdates ? [["updates", ui("Updates"), Megaphone] as [string, string, typeof Gift]] : []),
    ["trust", ui("Why Trust Us"), ShieldCheck],
  ];
  return (
    <Tabs.Root ref={root} defaultValue="details" className="flex min-w-0 scroll-mt-[calc(var(--ck-nav-h,5rem)+4px)] flex-col gap-6 pt-2">
      <Tabs.List aria-label={ui("Campaign sections")}
        className="sticky top-[calc(var(--ck-nav-h,5rem)+12px)] z-20 flex gap-1 rounded-2xl bg-[#f8e8dc] p-1.5 shadow-[0_0_0_6px_#F6F2EA] dark:bg-[#35241c] dark:shadow-[0_0_0_6px_#09090b]">
        {tabs.map(([value, label, Icon]) => (
          <Tabs.Trigger key={value} value={value} onClick={jump}
            className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 bg-transparent px-3 text-[15px] font-extrabold tracking-tight text-[#64361d] transition-colors hover:bg-white/60 data-[state=active]:bg-[#e07032] data-[state=active]:text-white data-[state=active]:shadow-[0_4px_14px_-4px_rgba(224,112,50,.55)] dark:text-[#ffe1cd] dark:hover:bg-white/5">
            <Icon size={17} aria-hidden />{label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <Tabs.Content value="details" className="flex min-w-0 flex-col gap-5 outline-none">
        {story && (
          <section id="need" className={`${tile} relative overflow-hidden`}>
            <Quote aria-hidden className="absolute end-7 top-7 h-14 w-14 text-[#fbefe4] dark:text-[#2e1d14]" />
            <H icon={HandHeart}><UiText>The Need</UiText></H>
            <Story text={story} />
          </section>
        )}
          {moneyGoes && (
            <section className={tile}>
              <H icon={Wallet}><UiText>Where your money goes</UiText></H>
              <p className="m-0 whitespace-pre-line text-[16px] leading-relaxed text-[#2E2219] dark:text-stone-200 ck-user-text">{moneyGoes}</p>
            </section>
          )}
          <section id="campaign-details" aria-label={ui("At a glance")} className="min-w-0 overflow-hidden rounded-[26px] border border-[#E3D6C8] bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <header className="flex items-center gap-3 bg-[#38251B] px-6 py-4 text-white">
              <span aria-hidden className="h-5 w-1 shrink-0 rounded-full bg-[#e07032]" />
              <h2 className="m-0 text-lg font-extrabold leading-tight tracking-tight"><UiText>At a glance</UiText></h2>
            </header>
            <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-x-5 px-6 py-2">
              {glance.map(([k, v]) => (
                <div key={k} className="min-w-0 py-3">
                  <dt className="text-xs font-medium text-[#695C52] dark:text-stone-400">{k}</dt>
                  <dd className="m-0 mt-1 text-[15px] font-semibold leading-snug tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        {items.length > 0 && (
          <section id="items" className={tile}>
            <H icon={Package}><UiText>Items needed</UiText></H>
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
              {items.map((i) => <ItemCard key={i.driveId} i={i} slug={c.slug} open={open} />)}
            </div>
            <Handover items={items} />
          </section>
        )}
        {kind.extraDetails}
        {donors && (
          <section id="donors" className={tile}>
            <H icon={Users} extra={donors.count > 0 && <span className="rounded-full bg-[#fbefe4] px-2.5 py-0.5 text-sm font-bold text-[#e07032] dark:bg-[#2e1d14]">{donors.count}</span>}><UiText>Donors</UiText></H>
            <Donors donors={donors} />
            <p className="m-0 text-[13px] leading-normal text-[#6B5A4E] dark:text-stone-400"><UiText>Only confirmed donations appear here. Tick “Don’t show my name publicly” when donating and you’ll show as Anonymous.</UiText></p>
          </section>
        )}
      </Tabs.Content>

      <Tabs.Content value="impact" className="flex min-w-0 flex-col gap-5 outline-none">
        <section className={tile}><GiftOptions data={data} amount={amount} setAmount={setAmount} /></section>
        {/* Proof's small value-and-label stat tiles stay off desktop (owner, 2026-12-18). */}
        {page && <section className={`${tile} empty:hidden`}>
          <Proof page={{ ...page, stats: [] }} title={c.title} carousel galleryHeading={<H icon={Images}><UiText>Distribution Photo Gallery</UiText></H>} />
        </section>}
        {data.outcome && (
          <section id="delivered" className="flex min-w-0 flex-col gap-3 rounded-[26px] border border-[#CFE5D8] bg-[#F2F8F4] p-7 dark:border-emerald-900 dark:bg-emerald-950/30">
            <DeliveredBody outcome={data.outcome} dateFmt={dateFmt} />
          </section>
        )}
      </Tabs.Content>

      {hasUpdates && (
        <Tabs.Content value="updates" className="flex min-w-0 flex-col gap-5 outline-none">
          <section id="updates" className={tile}>
            <H icon={Megaphone}><UiText>Updates</UiText></H>
            <UpdatesList updates={data.updates} dateFmt={dateFmt} locale={locale} />
          </section>
        </Tabs.Content>
      )}

      <Tabs.Content value="trust" className="flex min-w-0 flex-col gap-5 outline-none">
        <section className={tile}>
          {!page?.trustTitle && <H icon={ShieldCheck}><UiText>Donation Safety</UiText></H>}
          {trust.length > 0 ? <>
            {(page?.trustTitle || page?.trustSubtitle) && <div>
              {page?.trustTitle && <H icon={ShieldCheck}>{page.trustTitle}</H>}
              {page?.trustSubtitle && <p className="m-0 mt-2 text-[16px] text-[#4A3B30] dark:text-stone-300">{page.trustSubtitle}</p>}
            </div>}
            <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 xl:grid-cols-2">
              {trust.map((t) => (
                <li key={t.title} className="flex gap-3 rounded-2xl bg-[#FBF7F2] p-4 dark:bg-zinc-950">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#E6F2EC] text-[#1E5B42] dark:bg-emerald-950"><BadgeCheck size={18} /></span>
                  <div className="min-w-0 text-[15px] leading-normal text-[#2E2219] dark:text-stone-200"><b className="block">{t.title}</b>{t.text} <LinkOut l={t} className="text-[#b04a15]" /></div>
                </li>
              ))}
            </ul>
            {page?.trustClosing && <p className="m-0 text-[16px] font-semibold">{page.trustClosing}</p>}
          </> : (
            <div className="flex flex-col gap-1 rounded-2xl bg-[#fbefe4] p-4 dark:bg-[#2e1d14]">
              <b><UiText>Secured by Razorpay</UiText></b>
              <span className="text-sm"><UiText>Counts confirmed payments only.</UiText></span>
            </div>
          )}
        </section>
        {kind.extraTrust}
      </Tabs.Content>

    </Tabs.Root>
  );
}

function DeliveredBody({ outcome, dateFmt }: { outcome: NonNullable<SahasCampaignDetail["outcome"]>; dateFmt: (iso: string) => string }) {
  const data = { outcome };
  return <>
                <h2 className={`${serif} m-0 flex items-center gap-2 text-[26px]`}><BadgeCheck size={24} aria-hidden className="text-[#e07032]" /><UiText>What was delivered</UiText></h2>
                {data.outcome.summary && <p className="m-0 whitespace-pre-line text-[16px] leading-relaxed ck-user-text">{data.outcome.summary}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] border-collapse text-sm">
                    <thead><tr className="text-left text-xs uppercase tracking-[0.05em] text-[#24402F]">
                      <th className="py-2 pe-3 font-semibold"><UiText>Item</UiText></th>
                      <th className="py-2 pe-3 font-semibold"><UiText>Received</UiText></th>
                      <th className="py-2 pe-3 font-semibold"><UiText>Handed out</UiText></th>
                      <th className="py-2 font-semibold"><UiText>Left over</UiText></th>
                    </tr></thead>
                    <tbody>
                      {data.outcome.lines.map((l) => (
                        <tr key={l.driveId} className="border-t border-[#CFE5D8] dark:border-emerald-900">
                          <td className="py-2 pe-3 font-semibold">{l.itemName}</td>
                          <td className="py-2 pe-3">{l.received}</td>
                          <td className="py-2 pe-3">{l.distributed ?? "—"}</td>
                          <td className="py-2">{l.distributed == null ? "—" : l.received - l.distributed}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.outcome.leftoverNote && <p className="m-0 text-sm text-[#24402F] dark:text-emerald-200 ck-user-text">{data.outcome.leftoverNote}</p>}
                {data.outcome.approvedAt && <p className="m-0 text-xs text-[#24402F] dark:text-emerald-300"><UiText>Checked and published by Sahas on</UiText> {dateFmt(data.outcome.approvedAt)}</p>}
  </>;
}

function UpdatesList({ updates, dateFmt, locale }: { updates: SahasCampaignDetail["updates"]; dateFmt: (iso: string) => string; locale: string }) {
  const data = { updates };
  return (
<ol className="m-0 flex list-none flex-col gap-5 border-s-2 border-[#f6d3b8] p-0 ps-5">
                  {data.updates.map((u) => (
                    <li key={u.id} className="relative">
                      <span aria-hidden className="absolute -start-[27px] top-1.5 h-3 w-3 rounded-full border-[3px] border-white bg-[#e07032] dark:border-zinc-900" />
                      <span className="text-xs text-[#6B5A4E] dark:text-stone-400">
                        {u.publishedAt && dateFmt(u.publishedAt)}
                        {u.correctedAt && <> · <UiText>corrected</UiText> {new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(u.correctedAt))}</>}
                      </span>
                      <b className="mt-0.5 block ck-user-text">{u.title}</b>
                      <p className="m-0 mt-1 whitespace-pre-line text-sm text-[#4A3B30] dark:text-stone-300 ck-user-text">{u.body}</p>
                    </li>
                  ))}
                </ol>
  );
}

/**
 * Desktop hero (owner, 2026-12-18, from a reference): a rounded photo slider with the tax badge,
 * category tag, dots and arrows, then the title in the condensed heading face. The donate card
 * sits beside it in the right column. Phones keep the full-bleed banner above.
 */
function DesktopHero({ title, badge, category, photos, shown, direction, setShown, step, openViewer }: {
  title: string; badge: string | null; category: string | null; photos: Photo[]; direction: number;
  shown: number; setShown: (i: number) => void; step: (delta: number) => void; openViewer: () => void;
}) {
  const ui = useUiText();
  const photo = photos[shown] ?? photos[0];
  const arrow = "absolute top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-0 bg-white text-[#1F140D] shadow-[0_4px_14px_rgba(0,0,0,.18)] transition-transform hover:scale-105";
  return (
    <section aria-label={ui("Campaign")} className="flex max-h-[calc(100svh-var(--ck-nav-h,5.5rem)-3rem)] flex-col gap-6 max-lg:hidden">
      {/* Photo and title share one screen: on a short window the photo gives up the height a
          two-line title needs (owner, 2026-12-18), never going under 320px. */}
      {photo && (
        <div className="relative aspect-[4/3] min-h-[320px] shrink overflow-hidden rounded-[20px] bg-[#E6D5C3] dark:bg-zinc-800">
          <SlidingPhoto photo={photo} index={shown} direction={direction} />
          <button type="button" aria-label={ui("Photos")} aria-haspopup="dialog" onClick={openViewer} className="absolute inset-0 cursor-zoom-in border-0 bg-transparent p-0" />
          {badge && <span className="absolute end-0 top-0 inline-flex items-center gap-1.5 rounded-bl-2xl bg-[#e07032] px-4 py-1.5 text-sm font-bold text-white">
            <BadgeCheck size={15} aria-hidden />{badge}</span>}
          {category && <span className="absolute bottom-12 start-0 rounded-e-md bg-white px-5 py-1.5 text-[15px] font-semibold text-[#c95d22] shadow-[0_2px_10px_rgba(0,0,0,.12)] dark:bg-zinc-900 dark:text-orange-300">{category}</span>}
          {photos.length > 1 && <>
            {shown > 0 && <button type="button" aria-label={ui("Previous photo")} onClick={() => step(-1)} className={`${arrow} start-5`}><ChevronLeft size={18} strokeWidth={2.5} aria-hidden /></button>}
            <button type="button" aria-label={ui("Next photo")} onClick={() => step(1)} className={`${arrow} end-5`}><ChevronRight size={18} strokeWidth={2.5} aria-hidden /></button>
            <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-2" dir="ltr">
              {photos.map((p, i) => (
                <button key={p.url} type="button" onClick={() => setShown(i)} aria-pressed={i === shown} aria-label={`${ui("Show photo")} ${i + 1}`}
                  className={`h-3.5 cursor-pointer rounded-full border-2 p-0 transition-all ${i === shown ? "w-11 border-[#2a2a2a] bg-[#2a2a2a]" : "w-3.5 border-[#2a2a2a] bg-white/80"}`} />
              ))}
            </div>
          </>}
        </div>
      )}
      <h1 className="m-0 font-[family-name:var(--campaign-heading)] text-[46px] font-extrabold leading-[1.3] tracking-tight text-[#2a2a2a] [text-wrap:balance] dark:text-stone-100">{title}</h1>
    </section>
  );
}

function Organizer({ place, phase }: { place: string; phase: string }) {
  const kind = useCampaignKind();
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#fbf7f2]">{kind.logo}</span>
      <div className="min-w-0 flex-1">
        <b className="block text-[clamp(1rem,4.4vw,1.25rem)] leading-snug tracking-tight">{kind.organiser}</b>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#a34710] dark:text-orange-300"><span className="size-2 rounded-full bg-[var(--campaign-orange)] ring-2 ring-orange-400/20" />{phase}</span>
          {place && <span className="inline-flex min-w-0 items-center gap-1 text-[#695c52] dark:text-stone-300"><MapPin size={13} className="shrink-0" aria-hidden />{place}</span>}
        </div>
      </div>
    </div>
  );
}

/** Campaign progress and a direct link to the donation form. */
function MoneyCard({ data, pct, daysLeft, takingMoney, donorCount, share, place, phase }: { share: () => void; place: string; phase: string; data: SahasCampaignDetail; pct: number; daysLeft: number | null; takingMoney: boolean; donorCount: number | null }) {
  const ui = useUiText();
  const kind = useCampaignKind();
  const reduce = useReducedMotion();
  const c = data.card;
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  const surplus = target > 0 ? raised - target : 0;
  const of = target > 0 ? `${ui("of")} ₹${target.toLocaleString("en-IN")}` : ui("raised");
  const facts: [string | number, string][] = [
    [`${pct}%`, ui("funded")],
    ...(donorCount != null ? [[donorCount, ui("donors")] as [number, string]] : []),
  ];
  return (
    <section className="flex min-w-0 flex-col gap-4 lg:rounded-[28px] lg:border lg:border-[#E3D6C8] lg:bg-white lg:p-6 lg:shadow-[0_30px_60px_-34px_rgba(30,40,30,.55)] lg:dark:border-zinc-800 lg:dark:bg-zinc-900">
      <h2 className="sr-only"><UiText>Donate money</UiText></h2>
      <div className="rounded-2xl border border-[#E3D6C8] bg-white px-[clamp(1rem,5vw,1.5rem)] pt-4 pb-1 shadow-sm lg:hidden dark:border-zinc-700 dark:bg-zinc-900">
        <Organizer place={place} phase={phase} />
        <div className="mt-3 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-[#E3D6C8] pt-2.5 tabular-nums dark:border-zinc-700">
          <div className="min-w-0">
            <b className="block text-[clamp(1.25rem,5.2vw,1.5rem)] font-extrabold tracking-tight [overflow-wrap:anywhere]">₹{raised.toLocaleString("en-IN")}</b>
            <span className="text-[13px] text-[#695c52] dark:text-stone-300"><span className="sr-only"><UiText>Raised so far</UiText> </span>{of}</span>
          </div>
          {donorCount != null && <div className="text-end">
            <b className="block text-[clamp(1.25rem,5.2vw,1.5rem)] font-extrabold tracking-tight">{donorCount.toLocaleString("en-IN")}</b>
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--brand-terra)] dark:text-orange-300"><Heart size={13} fill="currentColor" aria-hidden /><UiText>Donors</UiText></span>
          </div>}
        </div>
        <div role="progressbar" aria-valuenow={pct} aria-label={ui("funded")} className="relative mt-5 mb-2 h-2 rounded-full bg-[#f0e8e0] dark:bg-zinc-700" dir="ltr">
          <div className="h-full rounded-full bg-[var(--campaign-orange)]" style={{ width: `${pct}%` }} />
          <span className={styles.marker} style={{ left: `clamp(14px, ${pct}%, 100% - 14px)` }}><Heart size={15} fill="currentColor" aria-hidden /></span>
        </div>
        <a href="#campaign-details" className="max-md:pointer-events-none max-md:no-underline flex min-h-11 flex-wrap items-center justify-center gap-x-2 text-[13px] font-semibold text-[var(--brand-terra)] underline underline-offset-4 dark:text-orange-300">
          <span className="sr-only"><UiText>View details</UiText> </span>
          <span>{pct}% {ui("funded")}</span>
          {daysLeft != null && <><span aria-hidden>·</span><span>{daysLeft} {ui("days left")}</span></>}
        </a>
        {surplus > 0 && <p className="mt-1 text-sm"><UiText>Surplus</UiText> ₹{surplus.toLocaleString("en-IN")}</p>}
      </div>
      <div className="hidden lg:contents">
        <div>
          <p className="m-0 text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-[#6B5A4E] dark:text-stone-400"><UiText>Raised so far</UiText></p>
          <b className="block text-[42px] font-extrabold leading-none tracking-tight tabular-nums"><CountUp value={raised} /></b>
          <p className="m-0 mt-1 text-sm text-[#4A3B30] dark:text-stone-300">{of}</p>
          {surplus > 0 && <p className="m-0 mt-1 text-sm font-semibold text-[#e07032]"><UiText>Surplus</UiText> ₹{surplus.toLocaleString("en-IN")}</p>}
        </div>
        <div className="relative pt-8" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`₹${raised} / ₹${target}`}>
          <motion.span className="absolute top-0 -translate-x-1/2 rounded-full bg-[#5c3420] px-2.5 py-0.5 text-xs font-extrabold text-white tabular-nums after:absolute after:left-1/2 after:top-full after:-ml-[5px] after:border-[5px] after:border-transparent after:border-t-[#5c3420]"
            initial={reduce ? false : { left: "0%" }} animate={{ left: `${Math.min(92, Math.max(8, pct))}%` }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}>{pct}%</motion.span>
          <div className="relative h-3 rounded-full bg-[#EFE7DE] dark:bg-zinc-800">
            <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]"
              initial={reduce ? false : { width: 0 }} animate={{ width: `${Math.max(pct, raised > 0 ? 2 : 0)}%` }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1], delay: 0.2 }} />
            {[25, 50, 75].map((m) => <span key={m} aria-hidden className="absolute top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/20" style={{ left: `${m}%` }} />)}
          </div>
        </div>
        {facts.length > 0 && (
          <div className="grid rounded-2xl border border-[#E3D6C8] dark:border-zinc-800" style={{ gridTemplateColumns: `repeat(${facts.length}, minmax(0, 1fr))` }}>
            {facts.map(([v, l], i) => (
              <div key={l} className={`px-3 py-2.5 ${i ? "border-s border-[#E3D6C8] dark:border-zinc-800" : ""}`}><b className="block text-[17px] tabular-nums">{v}</b><span className="text-xs text-[#6B5A4E] dark:text-stone-400">{l}</span></div>
            ))}
          </div>
        )}
      </div>
      {takingMoney
        ? <SahasQuickDonate href={kind.donateHref(c.slug)} onShare={share} />
        : <p className="m-0 rounded-2xl bg-[#F6F2EA] p-3 text-sm dark:bg-zinc-950">{target > 0 && raised >= target ? <UiText>Target reached. Thank you.</UiText> : <UiText>Donations aren&apos;t open right now.</UiText>}</p>}
      <p className="m-0 text-xs leading-relaxed text-[#6B5A4E] dark:text-stone-400"><UiText>Counts confirmed payments only.</UiText> {ui("Platform fee:")} {kind.platformFeePercent}% {ui("is deducted from your donation")}. <UiText>{kind.feeNote}</UiText> <UiText>Donations can&apos;t be refunded.</UiText></p>
    </section>
  );
}

/** Counts up from zero the first time it shows. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    const controls = animate(0, value, { duration: 1.4, ease: [0.22, 1, 0.36, 1], onUpdate: (n) => { el.textContent = `₹${Math.round(n).toLocaleString("en-IN")}`; } });
    return () => controls.stop();
  }, [value, reduce]);
  return <span ref={ref}>₹{value.toLocaleString("en-IN")}</span>;
}

/** Received (solid) and pledged (light) on one bar. */
function SplitBar({ needed, pledged, received, label }: { needed: number; pledged: number; received: number; label: string }) {
  const p = (n: number) => (needed > 0 ? Math.min(100, (n / needed) * 100) : 0);
  const got = received > 0 ? Math.max(3, p(received)) : 0;
  return (
    <div role="img" aria-label={label} className="flex h-2.5 overflow-hidden rounded-full bg-[#EFE7DE] dark:bg-zinc-800">
      <i className="block h-full bg-gradient-to-r from-[#e07032] to-[#f0954f]" style={{ width: `${got}%` }} />
      <i className="block h-full bg-[#f6d3b8]" style={{ width: `${Math.min(100 - got, p(pledged))}%` }} />
    </div>
  );
}

/** One item as a card with a progress ring: received of needed, with what is still open. */
function ItemCard({ i, slug, open }: { i: SahasItemLine; slug: string; open: boolean }) {
  const ui = useUiText();
  const done = i.quantityNeeded > 0 ? Math.min(100, Math.round(((i.quantityReceived + i.quantityPledged) / i.quantityNeeded) * 100)) : 0;
  const got = i.quantityNeeded > 0 ? Math.min(100, (i.quantityReceived / i.quantityNeeded) * 100) : 0;
  const ring = `conic-gradient(#e07032 0 ${got * 3.6}deg, #f6d3b8 ${got * 3.6}deg ${done * 3.6}deg, #EFE7DE ${done * 3.6}deg 360deg)`;
  const canGive = open && i.quantityLeft > 0;
  return (
    <article className="flex flex-col gap-3 rounded-2xl border border-[#E3D6C8] bg-[#FCFAF7] p-4 transition-shadow hover:shadow-[0_14px_30px_-22px_rgba(30,40,30,.6)] dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center gap-3">
        <div aria-hidden className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full" style={{ background: ring }}>
          <span className="absolute inset-[6px] rounded-full bg-[#FCFAF7] dark:bg-zinc-950" />
          <b className="relative text-[13px] tabular-nums">{done}%</b>
        </div>
        <div className="min-w-0">
          {canGive
            ? <Link href={`/sahas/${slug}/give/${i.driveId}`} className="block font-bold text-[#1F140D] no-underline underline-offset-2 hover:underline dark:text-stone-100 ck-user-text">{i.itemName}</Link>
            : <b className="block ck-user-text">{i.itemName}</b>}
          {(i.itemCondition || i.unit) && <span className="text-xs text-[#6B5A4E] dark:text-stone-400">{[i.itemCondition, i.unit].filter(Boolean).join(" · ")}</span>}
        </div>
      </div>
      <dl className="m-0 grid grid-cols-3 gap-1 text-center text-xs">
        {([[i.quantityNeeded, ui("Needed")], [i.quantityPledged, ui("Pledged")], [i.quantityReceived, ui("Received")]] as const).map(([v, l]) => (
          <div key={l} className="rounded-xl bg-white py-1.5 dark:bg-zinc-900"><dd className="m-0 text-[15px] font-bold tabular-nums">{v}</dd><dt className="text-[#6B5A4E] dark:text-stone-400">{l}</dt></div>
        ))}
      </dl>
      <div className="mt-auto flex items-center gap-2">
        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${i.quantityLeft > 0 ? "bg-[#F3EEE8] text-[#4A3B30]" : "bg-[#E6F2EC] text-[#1E5B42]"}`}>
          {i.quantityLeft > 0 ? `${i.quantityLeft} ${ui("left")}` : ui("Fully pledged")}</span>
        {canGive && <Link href={`/sahas/${slug}/give/${i.driveId}`} aria-label={`${ui("Give items")}: ${i.itemName}`}
          className="group ms-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-[1.5px] border-[#e07032] px-3.5 text-sm font-bold text-[#e07032] no-underline transition-colors hover:bg-[#e07032] hover:text-white">
          <UiText>Give</UiText><ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></Link>}
      </div>
    </article>
  );
}

/** Drop-off points and pickup areas, one card per distinct arrangement. */
function Handover({ items }: { items: SahasItemLine[] }) {
  const ui = useUiText();
  const drops = [...new Set(items.filter((i) => i.handoverMode !== "PICKUP" && i.dropOffAddress).map((i) => `${i.dropOffAddress}${i.availableDays ? ` · ${i.availableDays}` : ""}`))];
  const pickups = items.filter((i) => i.handoverMode !== "DROP_OFF" && i.pickupRadiusKm);
  if (!drops.length && !pickups.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {drops.length > 0 && (
        <div className="flex gap-3 rounded-2xl bg-[#fbefe4] p-4 dark:bg-[#2e1d14]">
          <MapPin size={20} aria-hidden className="mt-0.5 shrink-0 text-[#e07032]" />
          <div><b><UiText>Drop off</UiText></b>{drops.map((d) => <p key={d} className="m-0 mt-1 text-sm text-[#2E2219] dark:text-stone-300">{d}</p>)}</div>
        </div>
      )}
      {pickups.length > 0 && (
        <div className="flex gap-3 rounded-2xl bg-[#fbefe4] p-4 dark:bg-[#2e1d14]">
          <Truck size={20} aria-hidden className="mt-0.5 shrink-0 text-[#e07032]" />
          <div><b><UiText>Pickup</UiText></b>
            {pickups.map((i) => (
              <p key={i.driveId} className="m-0 mt-1 text-sm text-[#2E2219] dark:text-stone-300">
                {i.itemName}: {ui("within")} {i.pickupRadiusKm} km{i.locationCity ? ` ${ui("of")} ${i.locationCity}` : ""}. <UiText>Sahas confirms a slot after review.</UiText>
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Top three on a podium, then the latest donors. */
export function Donors({ donors }: { donors: NonNullable<SahasCampaignDetail["donors"]> }) {
  const ui = useUiText();
  const name = (n: string | null) => n ?? ui("Anonymous");
  const initials = (n: string | null) => (n ?? "A").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  const tones = ["#e07032", "#e07032", "#3d5a80"];
  if (donors.count === 0) {
    return <div className="rounded-2xl bg-[#fbefe4] p-6 text-center dark:bg-[#2e1d14]">
      <b><UiText>Be the first to support this campaign</UiText></b>
      <p className="m-0 mt-1 text-sm text-[#4A3B30] dark:text-stone-300"><UiText>Your name appears here once your payment is confirmed.</UiText></p>
    </div>;
  }
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div>
        <p className="m-0 mb-2 text-xs font-extrabold uppercase tracking-[0.12em] text-[#6B5A4E]"><UiText>Top donors</UiText></p>
        <ol className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-3">
          {donors.top.slice(0, 3).map((d, i) => (
            <li key={i} className={`relative flex flex-col items-start gap-2 overflow-hidden rounded-2xl border p-4 ${i === 0 ? "border-[#bcd9c6] bg-gradient-to-br from-[#fbefe4] to-white dark:from-[#2e1d14] dark:to-zinc-900" : "border-[#E3D6C8] bg-[#FCFAF7] dark:border-zinc-800 dark:bg-zinc-950"}`}>
              <span aria-hidden className="pointer-events-none absolute -bottom-5 end-2 text-[78px] font-black leading-none text-black/[.06] dark:text-white/[.06]">{i + 1}</span>
              <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full text-sm font-extrabold text-white" style={{ background: tones[i] }}>{initials(d.name)}</span>
              <span className="min-w-0 truncate text-sm font-semibold ck-user-text" style={{ maxWidth: "100%" }}><span className="sr-only">{`${ui("Rank")} ${i + 1}: `}</span>{name(d.name)}</span>
              <b className="text-lg tabular-nums">₹{d.amount.toLocaleString("en-IN")}</b>
            </li>
          ))}
        </ol>
        {donors.top.length > 3 && (
          <ol start={4} className="m-0 mt-2 list-none p-0">
            {donors.top.slice(3).map((d, i) => (
              <li key={i} className="flex items-center gap-2.5 border-b border-[#EFE7DE] py-2 text-sm last:border-0 dark:border-zinc-800">
                <span className="w-5 font-bold text-[#6B5A4E] tabular-nums">{i + 4}</span>
                <span className="min-w-0 flex-1 truncate ck-user-text">{name(d.name)}</span><b className="tabular-nums">₹{d.amount.toLocaleString("en-IN")}</b>
              </li>
            ))}
          </ol>
        )}
      </div>
      {donors.recent.length > 0 && (
        <div>
          <p className="m-0 mb-2 text-xs font-extrabold uppercase tracking-[0.12em] text-[#6B5A4E]"><UiText>Recent donors</UiText></p>
          <ul className="m-0 list-none rounded-2xl border border-[#E3D6C8] p-0 px-4 dark:border-zinc-800">
            {donors.recent.map((d, i) => (
              <li key={i} className="flex items-center justify-between gap-2.5 border-b border-[#EFE7DE] py-2.5 text-sm last:border-0 dark:border-zinc-800">
                <span className="inline-flex min-w-0 items-center gap-2"><span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-[#f0954f]" /><span className="truncate ck-user-text">{name(d.name)}</span></span>
                <b className="text-[#e07032] tabular-nums">₹{d.amount.toLocaleString("en-IN")}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Long stories fold on phones with Read more; wider screens always show all of it. */
export function Story({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 500;
  return <>
    <p className={`relative m-0 whitespace-pre-line text-[18px] leading-[1.75] text-[#2E2219] dark:text-stone-200 ck-user-text ${long && !open ? "max-sm:line-clamp-[12]" : ""}`}>{text}</p>
    {long && (
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="relative mt-2 min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-[15px] font-semibold text-[#e07032] sm:hidden">
        {open ? <UiText>Read less</UiText> : <UiText>Read more</UiText>}
      </button>
    )}
  </>;
}

