"use client";

import { useCallback, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignCard } from "@/lib/api";
import { SahasDonateDialog } from "./SahasDonateDialogLazy";
import { Chip, PhaseChip, SahasSurplus, formatDate, serif } from "./sahasUi";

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

/** Progress ring (Cinematic light, 2026-12-19): share of the money goal raised. */
export function SahasRing({ pct, size = 52, stroke = 4, track = "rgba(31,20,13,0.12)" }: { pct: number; size?: number; stroke?: number; track?: string }) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  return (
    <div className="relative flex-none" style={{ width: size, height: size }} role="img" aria-label={`${pct}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E07032" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={circ} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          initial={reduce ? false : { strokeDashoffset: circ }} animate={{ strokeDashoffset: circ * (1 - pct / 100) }}
          transition={{ duration: reduce ? 0 : 1.2, delay: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-bold tabular-nums" style={{ fontSize: Math.round(size / 4.4) }}>{pct}%</span>
    </div>
  );
}

export function pctOf(c: SahasCampaignCard) {
  const target = c.targetAmount ?? 0;
  return target > 0 ? Math.min(100, Math.max(0, Math.round(((c.amountRaised ?? 0) / target) * 100))) : 0;
}

/** Tall photo card (Cinematic light): photo fills the card, title and ring sit on a light veil at the bottom. */
function CampaignCard({ c, locale, priority = false }: { c: SahasCampaignCard; locale: string; priority?: boolean }) {
  const ui = useUiText();
  const donate = useDonate(c.slug);
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  return (
    <article className="group relative flex h-[440px] flex-col justify-end overflow-hidden rounded-[22px] bg-[#E6D5C3] shadow-[0_1px_2px_rgba(31,20,13,0.06)] transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(.22,1,.36,1)] hover:-translate-y-1 hover:shadow-[0_24px_48px_-20px_rgba(31,20,13,0.35)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="absolute inset-0 transition-transform duration-[1200ms] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
        <Photo c={c} className="h-full w-full" sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 85vw" priority={priority} />
      </div>
      <div className="relative m-3 flex flex-col gap-3 rounded-[18px] bg-white/90 p-4 text-[#1F140D] backdrop-blur-md">
        <p className={`m-0 flex flex-wrap items-center gap-2 text-xs font-semibold ${muted.replace(" dark:text-stone-400", "")}`}>
          <Facts c={c} locale={locale} />{c.phase !== "OPEN" && <PhaseChip phase={c.phase} />}
        </p>
        <h3 className={`${serif} m-0 line-clamp-2 text-[22px] leading-tight`}>
          <Link href={`/sahas/${c.slug}`} className="text-inherit no-underline after:absolute after:inset-0 after:content-['']">{c.title}</Link>
        </h3>
        {hasMoney(c) ? (
          <div className="flex items-center gap-3">
            <SahasRing pct={pctOf(c)} />
            <span className="text-[13px] leading-snug tabular-nums text-[#5c4a3d]"><b className="text-[#1F140D]">₹{raised.toLocaleString("en-IN")}</b><br />{ui("of")} ₹{target.toLocaleString("en-IN")}</span>
          </div>
        ) : <div><Chip><UiText>Items</UiText></Chip></div>}
        <SahasSurplus raised={raised} target={target} />
        <Action c={c} className={`${solid} relative z-10 w-full`} onDonate={donate.start} />
      </div>
      {donate.dialog}
    </article>
  );
}

export function SahasHubList({ cards, locale }: { cards: SahasCampaignCard[]; locale: string }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  return (
    <ul aria-label={ui("Campaigns")} className="m-0 -mx-4 flex list-none snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
      {cards.map((c, i) => (
        <motion.li key={c.slug} className="w-[82%] flex-none snap-start sm:w-auto"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0.15 : 0.5, delay: reduce ? 0 : Math.min(i, 8) * 0.06, ease: [0.22, 1, 0.36, 1] }}>
          <CampaignCard c={c} locale={locale} priority={i === 0} />
        </motion.li>
      ))}
    </ul>
  );
}
