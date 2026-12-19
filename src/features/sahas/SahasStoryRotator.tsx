"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignCard } from "@/lib/api";
import { Action, Photo, hasMoney, useDonate } from "./SahasHubList";
import { serif } from "./sahasUi";

const INTERVAL_MS = 6000;
const EASE = [0.22, 1, 0.36, 1] as const;
const solid = "inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#E07032] px-6 text-sm font-bold text-[#1c1917] no-underline transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.98]";

/**
 * Hero stories on /sahas (redesign, 2026-12-19): loops through the active
 * campaigns, featured ones first. These are Sahas's own campaigns, so an
 * admin-chosen order is fine (unlike fundraisers, which have no featured slot).
 * Crossfades with no gap, pauses on hover and focus, has Pause/Previous/Next
 * (WCAG 2.2.2), and stays still when the reader asks for reduced motion.
 */
export function SahasStoryRotator({ cards }: { cards: SahasCampaignCard[] }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  const order = useMemo(() => [...cards].sort((a, b) => Number(b.featured) - Number(a.featured)), [cards]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const n = order.length;
  const running = n > 1 && !paused && !hovering && !reduce;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % n), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [running, n]);

  const idx = n ? i % n : 0;
  const c = order[idx];
  if (!c) return null;
  const go = (d: number) => setI((x) => (x % n + d + n) % n);

  return (
    <motion.section
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      aria-roledescription="carousel"
      aria-label={ui("Campaign stories")}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovering(false); }}
      className="flex min-w-0 flex-[1_1_420px] flex-col gap-3"
    >
      <div aria-live={running ? "off" : "polite"} className="grid overflow-hidden rounded-[20px] bg-white text-[#1F140D]">
        {/* Both slides share one grid cell: the next fades in as the last fades out. */}
        <AnimatePresence initial={false}>
          <motion.div
            key={c.slug}
            style={{ gridArea: "1 / 1" }}
            className="bg-white"
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
            transition={{ duration: reduce ? 0.2 : 0.7, ease: EASE }}
            aria-roledescription="slide"
            aria-label={`${idx + 1} / ${n}`}
          >
            <Slide c={c} reduce={!!reduce} />
          </motion.div>
        </AnimatePresence>
      </div>

      {n > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => go(-1)} aria-label={ui("Previous campaign")} className={ctrl}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? ui("Play stories") : ui("Pause stories")} aria-pressed={paused} className={ctrl}>
            {paused
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>}
          </button>
          <button type="button" onClick={() => go(1)} aria-label={ui("Next campaign")} className={ctrl}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          {n > 10 ? (
            <span className="ml-2 text-sm tabular-nums text-stone-100">{idx + 1} / {n}</span>
          ) : (
            <div className="ml-2 flex flex-wrap gap-1.5">
              {order.map((o, k) => (
                <button key={o.slug} type="button" onClick={() => setI(k)} aria-label={`${ui("Campaign")} ${k + 1}`} aria-current={k === idx}
                  className="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0">
                  <span className="h-2 rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(.22,1,.36,1)]"
                    style={{ width: k === idx ? 18 : 8, background: k === idx ? "#E07032" : "#78716c" }} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.section>
  );
}

function Slide({ c, reduce }: { c: SahasCampaignCard; reduce: boolean }) {
  const ui = useUiText();
  const donate = useDonate(c.slug);
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  const pct = target ? Math.min(100, Math.round((raised / target) * 100)) : 0;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  return (
    <>
      <div className="overflow-hidden">
        <motion.div initial={reduce ? false : { scale: 1.06 }} animate={{ scale: 1 }} transition={{ duration: 1.2, ease: EASE }}>
          <Photo c={c} className="aspect-[16/9] w-full" sizes="(min-width: 1024px) 560px, 100vw" priority />
        </motion.div>
      </div>
      <div className="flex flex-col gap-2.5 p-5 sm:p-6">
        <p className="m-0 flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
          <span aria-hidden="true" className="size-2 rounded-full bg-[#E07032]" />
          {c.featured ? <UiText>Featured campaign</UiText> : <UiText>Active campaign</UiText>}{place ? ` · ${place}` : ""}
        </p>
        <h2 className={`${serif} m-0 line-clamp-2 min-h-[2.5em] text-2xl leading-tight sm:text-[28px]`}>
          <Link href={`/sahas/${c.slug}`} className="text-inherit no-underline hover:underline">{c.title}</Link>
        </h2>
        <p className="m-0 line-clamp-2 min-h-[3em] text-sm leading-relaxed text-[#4A3B30] ck-user-text">{c.summary ?? " "}</p>
        <div className="min-h-[52px]">
          {hasMoney(c) && (
            <>
              <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={ui("Money raised")}
                className="h-2.5 overflow-hidden rounded-full bg-[#efe7de]">
                <motion.span className="block h-full rounded-full bg-[#E07032]"
                  initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }}
                  transition={{ duration: reduce ? 0 : 1, delay: reduce ? 0 : 0.25, ease: EASE }} />
              </div>
              <p className="m-0 mt-2 text-sm tabular-nums">
                <b>₹{Math.max(0, target - raised).toLocaleString("en-IN")}</b> <UiText>still needed</UiText>
                <span className="text-[#5c4a3d]"> · ₹{raised.toLocaleString("en-IN")} {ui("of")} ₹{target.toLocaleString("en-IN")}</span>
              </p>
            </>
          )}
        </div>
        <Action c={c} className={`${solid} self-start`} onDonate={donate.start} />
      </div>
      {donate.dialog}
    </>
  );
}

const ctrl = "grid size-11 cursor-pointer place-items-center rounded-full border border-stone-600 bg-transparent text-stone-100 transition-colors duration-200 hover:border-stone-400 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E07032]";
