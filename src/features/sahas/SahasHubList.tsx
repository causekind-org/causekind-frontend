"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignCard } from "@/lib/api";
import { SahasDonateDialog } from "./SahasDonateDialog";
import { Chip, ItemsBar, PhaseChip, SahasSurplus, formatDate, serif } from "./sahasUi";

/**
 * /sahas campaign list. Redesign 2026-12-19: one card grid for every screen size
 * (replaces "The Register" rows on desktop and "Front Page" on phones).
 */

const rule = "border-[#D9C9B8] dark:border-zinc-800";
const muted = "text-[#5c4a3d] dark:text-stone-400";
const solid = "inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#E07032] px-5 text-sm font-bold text-[#1c1917] no-underline transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.98]";

/**
 * Hosts next/image may optimise (they match images.remotePatterns in
 * next.config.ts). Campaign photos from these are resized for the slot and
 * cached for 31 days instead of loading the full upload; any other host keeps
 * the plain <img>, so an unexpected URL can never break the page.
 */
const OPTIMISABLE_HOSTS = new Set([
  "causekind-item-images.s3.ap-south-1.amazonaws.com",
  "causekind-staging-images.s3.ap-southeast-1.amazonaws.com",
  "images.unsplash.com",
]);

function optimisable(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && OPTIMISABLE_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/**
 * `sizes` is the slot's rendered width. `priority` is for the phone lead
 * card, which is the page's LCP image: it loads first instead of lazily.
 */
export function Photo({ c, className, sizes, priority = false }: { c: SahasCampaignCard; className: string; sizes: string; priority?: boolean }) {
  return (
    <div className={`relative overflow-hidden bg-[#E6D5C3] dark:bg-zinc-800 ${className}`}>
      {c.imageUrl && (optimisable(c.imageUrl) ? (
        <Image src={c.imageUrl} alt={c.coverAltText ?? ""} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.imageUrl} alt={c.coverAltText ?? ""} className="h-full w-full object-cover" loading={priority ? "eager" : "lazy"} />
      ))}
    </div>
  );
}

/** Donate opens the popup; otherwise the campaign's next step is on its own page. */
export function Action({ c, className, onDonate }: { c: SahasCampaignCard; className: string; onDonate: () => void }) {
  const canDonate = c.moneyOpen && (c.amountRaised ?? 0) < (c.targetAmount ?? 0);
  if (canDonate) return <button type="button" onClick={onDonate} className={`${className} cursor-pointer`}><UiText>Donate</UiText></button>;
  return (
    <Link href={`/sahas/${c.slug}`} className={className}>
      {c.collectsItems && c.phase === "OPEN" ? <UiText>Give items</UiText> : <UiText>See campaign</UiText>}
    </Link>
  );
}

export function useDonate(slug: string) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const start = useCallback(() => setOpen(true), []);
  return { start, dialog: open ? <SahasDonateDialog slug={slug} onClose={close} /> : null };
}

function Facts({ c, locale }: { c: SahasCampaignCard; locale: string }) {
  const ui = useUiText();
  const ends = formatDate(c.endDate, locale);
  const place = [c.city, c.state].filter(Boolean).join(", ");
  return <>{[place, ends && `${ui("Ends")} ${ends}`].filter(Boolean).join(" · ")}</>;
}

export function hasMoney(c: SahasCampaignCard) {
  return c.collectsMoney && (c.targetAmount ?? 0) > 0;
}

/** Campaign card (redesign 2026-12-19): photo, title, summary, place and date, still needed, action. One layout for every screen size. */
function CampaignCard({ c, locale, priority = false }: { c: SahasCampaignCard; locale: string; priority?: boolean }) {
  const ui = useUiText();
  const donate = useDonate(c.slug);
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  return (
    <article className={`flex h-full flex-col overflow-hidden rounded-2xl border bg-white transition-shadow duration-300 hover:shadow-[0_8px_30px_rgba(31,20,13,0.08)] dark:bg-zinc-900 ${rule}`}>
      <Photo c={c} className="aspect-[16/10] w-full" sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw" priority={priority} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <p className={`m-0 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide ${muted}`}>
          <span aria-hidden="true" className="size-2 rounded-full bg-[#E07032]" />
          <Facts c={c} locale={locale} />{c.phase !== "OPEN" && <PhaseChip phase={c.phase} />}
        </p>
        <h3 className={`${serif} m-0 text-2xl leading-tight`}>
          <Link href={`/sahas/${c.slug}`} className="text-inherit no-underline hover:underline">{c.title}</Link>
        </h3>
        {c.summary && <p className="m-0 line-clamp-2 text-sm leading-relaxed text-[#4A3B30] dark:text-stone-300 ck-user-text">{c.summary}</p>}
        <div className="mt-auto flex flex-col gap-2 pt-2">
          {hasMoney(c) ? (
            <>
              <p className="m-0 flex items-baseline justify-between gap-2 text-sm">
                <span className={muted}><UiText>Still needed</UiText></span>
                <b className={`${serif} text-xl tabular-nums`}>₹{Math.max(0, target - raised).toLocaleString("en-IN")}</b>
              </p>
              <ItemsBar needed={target} pledged={0} received={raised} label={`₹${raised} / ₹${target}`} />
              <p className={`m-0 text-xs tabular-nums ${muted}`}>₹{raised.toLocaleString("en-IN")} {ui("of")} ₹{target.toLocaleString("en-IN")}</p>
              <SahasSurplus raised={raised} target={target} />
            </>
          ) : <div><Chip><UiText>Items</UiText></Chip></div>}
          <Action c={c} className={`${solid} mt-2 w-full`} onDonate={donate.start} />
        </div>
      </div>
      {donate.dialog}
    </article>
  );
}

export function SahasHubList({ cards, locale }: { cards: SahasCampaignCard[]; locale: string }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  return (
    <ul aria-label={ui("Campaigns")} className="m-0 grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c, i) => (
        <motion.li key={c.slug}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0.15 : 0.5, delay: reduce ? 0 : Math.min(i, 8) * 0.06, ease: [0.22, 1, 0.36, 1] }}>
          <CampaignCard c={c} locale={locale} priority={i === 0} />
        </motion.li>
      ))}
    </ul>
  );
}
