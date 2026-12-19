"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignCard } from "@/lib/api";
import { Action, Photo, SahasRing, hasMoney, pctOf, useDonate } from "./SahasHubList";
import { serif } from "./sahasUi";

const INTERVAL_MS = 7000;
const EASE = [0.22, 1, 0.36, 1] as const;
const solid = "inline-flex min-h-[54px] items-center justify-center rounded-full bg-[#E07032] px-7 text-base font-extrabold text-[#1c1917] no-underline shadow-[0_0_0_6px_rgba(224,112,50,0.16)] transition-[filter,transform] duration-200 hover:brightness-95 active:scale-[0.98]";

/**
 * /sahas hero, "Cinematic light" (owner pick, 2026-12-19): one large rounded photo
 * panel per active campaign, featured first, crossfading on a loop. Light page around
 * it; the photo keeps a warm veil only where the words sit, so they stay readable.
 * Pauses on hover and focus, has Previous/Next arrows on the photo's sides (owner
 * removed the Pause button, 2026-12-19), and stays still under reduced motion.
 */
export function SahasCinemaHero({ cards }: { cards: SahasCampaignCard[] }) {
  const ui = useUiText();
  const reduce = useReducedMotion();
  const order = useMemo(() => [...cards].sort((a, b) => Number(b.featured) - Number(a.featured)), [cards]);
  const [i, setI] = useState(0);
  const [hovering, setHovering] = useState(false);
  // Once someone taps an arrow they are choosing for themselves: the loop stops for this visit.
  const [stopped, setStopped] = useState(false);
  const n = order.length;
  const running = n > 1 && !stopped && !hovering && !reduce;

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
    <section
      aria-roledescription="carousel"
      aria-label={ui("Campaign stories")}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovering(false); }}
      className="relative"
    >
      <div aria-live={running ? "off" : "polite"} className="grid overflow-hidden rounded-[28px] bg-[#E6D5C3] shadow-[0_40px_80px_-40px_rgba(31,20,13,0.45)] lg:rounded-[32px]">
        {/* Both slides share one grid cell: the next fades in as the last fades out. */}
        <AnimatePresence initial={false}>
          <motion.div
            key={c.slug}
            style={{ gridArea: "1 / 1" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0.2 : 0.9, ease: EASE }}
            aria-roledescription="slide"
            aria-label={`${idx + 1} / ${n}`}
          >
            <Slide c={c} reduce={!!reduce} />
          </motion.div>
        </AnimatePresence>
      </div>

      {n > 1 && (
        <>
          {/* Arrows on the left and right edges of the photo (owner, 2026-12-19). */}
          <button type="button" onClick={() => { setStopped(true); go(-1); }} aria-label={ui("Previous campaign")} className={`${arrow} left-3 lg:left-5`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <button type="button" onClick={() => { setStopped(true); go(1); }} aria-label={ui("Next campaign")} className={`${arrow} right-3 lg:right-5`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          {n > 8 ? (
            <span className="absolute right-4 top-4 rounded-full bg-white/85 px-3 lg:bottom-6 lg:right-8 lg:top-auto py-1.5 text-sm tabular-nums text-[#1F140D] backdrop-blur-md">{idx + 1} / {n}</span>
          ) : (
            <div className="absolute right-4 top-4 flex gap-1 rounded-full bg-white/80 px-2 py-1 backdrop-blur-md lg:bottom-6 lg:right-8 lg:top-auto">
              {order.map((o, k) => (
                <button key={o.slug} type="button" onClick={() => setI(k)} aria-label={`${ui("Campaign")} ${k + 1}`} aria-current={k === idx}
                  className="grid size-6 cursor-pointer place-items-center border-0 bg-transparent p-0">
                  <span className="h-2 rounded-full transition-[width,background-color] duration-500 ease-[cubic-bezier(.22,1,.36,1)]"
                    style={{ width: k === idx ? 18 : 8, background: k === idx ? "#E07032" : "rgba(31,20,13,0.28)" }} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Slide({ c, reduce }: { c: SahasCampaignCard; reduce: boolean }) {
  const ui = useUiText();
  const donate = useDonate(c.slug);
  const raised = c.amountRaised ?? 0;
  const target = c.targetAmount ?? 0;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  return (
    <div className="relative min-h-[600px] lg:min-h-[620px]">
      <motion.div className="absolute inset-0" initial={reduce ? false : { scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 2.4, ease: EASE }}>
        <Photo c={c} className="h-full w-full" sizes="(min-width: 1280px) 1240px, 100vw" priority />
      </motion.div>
      {/* Warm light veil: bottom on phones, left on desktop, where the words are. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(251,247,242,0)_25%,rgba(251,247,242,0.92)_62%,#FBF7F2_100%)] lg:bg-[linear-gradient(90deg,rgba(251,247,242,0.97)_0%,rgba(251,247,242,0.86)_38%,rgba(251,247,242,0)_68%)]" />
      <div className="relative flex min-h-[600px] flex-col justify-end gap-5 p-6 text-[#1F140D] sm:p-10 lg:min-h-[620px] lg:max-w-[640px] lg:justify-center lg:p-16 lg:pl-24">
        <motion.span initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}
          className="self-start rounded-full border border-[#1F140D]/10 bg-white/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-[#6b3410] backdrop-blur-md">
          {c.featured ? <UiText>Featured campaign</UiText> : <UiText>Active campaign</UiText>}{place ? ` · ${place}` : ""}
        </motion.span>
        <motion.h2 initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: reduce ? 0 : 0.08, ease: EASE }}
          className={`${serif} m-0 text-[clamp(36px,5vw,68px)] leading-[1.02] tracking-[-0.025em]`}>
          <Link href={`/sahas/${c.slug}`} className="text-inherit no-underline hover:underline">{c.title}</Link>
        </motion.h2>
        {c.summary && (
          <motion.p initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: reduce ? 0 : 0.16, ease: EASE }}
            className="m-0 max-w-[480px] text-[17px] leading-relaxed text-[#4A3B30] ck-user-text">{c.summary}</motion.p>
        )}
        <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: reduce ? 0 : 0.24, ease: EASE }}
          className="flex flex-wrap items-center gap-4">
          <Action c={c} className={solid} onDonate={donate.start} />
          {hasMoney(c) && (
            <div className="flex items-center gap-3 rounded-[18px] border border-[#1F140D]/10 bg-white/85 px-3.5 py-2.5 backdrop-blur-md">
              <SahasRing pct={pctOf(c)} size={56} stroke={5} />
              <span className="text-sm leading-snug tabular-nums text-[#5c4a3d]"><b className="text-base text-[#1F140D]">₹{raised.toLocaleString("en-IN")}</b><br />{ui("raised of")} ₹{target.toLocaleString("en-IN")}</span>
            </div>
          )}
        </motion.div>
      </div>
      {donate.dialog}
    </div>
  );
}

const arrow = "absolute top-1/2 z-10 grid size-12 -translate-y-1/2 cursor-pointer place-items-center rounded-full border border-[#1F140D]/10 bg-white/85 text-[#1F140D] shadow-[0_8px_24px_-12px_rgba(31,20,13,0.5)] backdrop-blur-md transition-[background-color,transform] duration-200 hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E07032]";
