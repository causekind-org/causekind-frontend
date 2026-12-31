"use client";

import { SwipeHint } from "@/components/home/SwipeHint";
import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { sahasCampaigns, type SahasCampaignCard } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { SahasDonateDialog } from "@/features/sahas/SahasDonateDialogLazy";
import { formatINR } from "@/features/fundraising/ui";
import { Cover, EASE, SectionHead } from "./bits";
import s from "./give.module.css";

/** Height kept free under the big photo for its details card. */
const DETAILS = 148;
const GAP = 16;
const SIDE = 0.76;
const DWELL_MS = 2000; // slide included; was 3000 (owner, 2026-12-26)

/**
 * CauseKind campaigns as a photo strip: the middle one is big, the
 * rest small, all in full colour (owner, 2026-12-26). Hidden until at least one campaign is open (owner, 2026-12-10).
 */
export function HomeCampaignStrip() {
  const [cards, setCards] = useState<SahasCampaignCard[]>([]);
  useEffect(() => {
    if (!FEATURES.sahas) return;
    let live = true;
    sahasCampaigns.live()
      .then((all) => { if (live) setCards((all ?? []).filter((c) => c.phase === "OPEN" || c.phase === "UPCOMING")); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return cards.some((c) => c.phase === "OPEN") ? <Strip cards={cards} /> : null;
}

function Strip({ cards }: { cards: SahasCampaignCard[] }) {
  const n = cards.length;
  // Always goes round for ever: `at` keeps counting and wraps onto a card (owner, 2026-12-29).
  // Up to three cards a side, fewer when there are not enough to avoid showing one twice;
  // one hidden card waits past each edge so the next one slides in.
  const reach = Math.min(3, Math.floor((n - 1) / 2));
  const [at, setAt] = useState(0);
  const [width, setWidth] = useState(1200);
  const [paused, setPaused] = useState(false);
  const [donating, setDonating] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const inView = useInView(stage, { amount: 0.4 });
  const reduced = !!useReducedMotion();
  const previous = useLandingTranslation("Previous campaign");
  const next = useLandingTranslation("Next campaign");

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (by: number) => setAt((v) => v + by);

  useEffect(() => {
    if (n < 2 || paused || donating || reduced || !inView) return;
    const t = setTimeout(() => setAt((v) => v + 1), DWELL_MS);
    return () => clearTimeout(t);
  }, [at, n, paused, donating, reduced, inView]);

  const big = Math.min(350, width * 0.72);
  const small = big * SIDE;
  const edge = n > 1 ? reach + 1 : 0;
  const slots = Array.from({ length: edge * 2 + 1 }, (_, i) => at - edge + i);
  const move = { duration: reduced ? 0 : 0.6, ease: EASE };

  return (
    <section className={`${s.root} ${s.stories}`} aria-labelledby="home-campaigns-h">
      <SectionHead id="home-campaigns-h" chip="CauseKind campaigns" link={{ href: "/sahas", label: "See all campaigns" }}>
        <LandingText>Help people</LandingText><br /><LandingText>in your community</LandingText>
      </SectionHead>

      <motion.div ref={stage} className={s.stage} style={{ height: big + DETAILS + GAP }}
        // Keeps moving under the mouse and after a tap (owner, 2026-12-26); only tabbing to a card holds it still.
        onKeyUp={(e) => { if (e.key === "Tab") setPaused(true); }} onBlur={() => setPaused(false)}
        onPanStart={() => { dragged.current = true; }}
        onPanEnd={(_, info) => {
          if (n > 1 && Math.abs(info.offset.x) > 40 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) go(info.offset.x < 0 ? 1 : -1);
          setTimeout(() => { dragged.current = false; }, 0);
        }}
        onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}>
        {slots.map((slot) => {
          const d = slot - at;
          const card = cards[((slot % n) + n) % n];
          const on = d === 0;
          const hidden = Math.abs(d) > reach;
          const x = on ? 0 : Math.sign(d) * (big / 2 + GAP + small / 2 + (Math.abs(d) - 1) * (small + GAP));
          const raised = card.amountRaised ?? 0;
          const target = card.collectsMoney ? card.targetAmount ?? 0 : 0;
          const pct = target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : null;
          const place = [card.city, card.state].filter(Boolean).join(", ");
          const canDonate = card.moneyOpen && (target === 0 || raised < target);
          return (
            <motion.div key={slot} className={s.slot} style={{ width: big, height: big + DETAILS + GAP, marginLeft: -big / 2, zIndex: on ? 2 : 1 }}
              initial={false} animate={{ x, opacity: hidden ? 0 : 1 }} transition={move} aria-hidden={on ? undefined : true}
              {...(hidden ? { inert: true } : {})}>
              <motion.div className={s.details} style={{ height: DETAILS }} initial={false}
                animate={{ y: on ? 0 : -70, opacity: on ? 1 : 0 }} transition={{ ...move, opacity: { duration: 0.3, delay: on ? 0.12 : 0 } }}>
                <b><TranslatedText text={card.title} /></b>
                <small>{place ? <TranslatedText text={place} /> : <LandingText>Run by Sahas Charitable Trust</LandingText>}</small>
                {pct !== null && (
                  <span className={s.bar} role="progressbar" aria-label={card.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                    <motion.span initial={false} animate={{ scaleX: on && (inView || reduced) ? pct / 100 : 0 }} transition={{ duration: reduced ? 0 : 1, ease: EASE, delay: on && !reduced ? 0.25 : 0 }} />
                  </span>
                )}
                {pct !== null && <span className={s.raised}><span><b>{formatINR(raised)}</b> <LandingText>of</LandingText> {formatINR(target)}</span><span>{pct}%</span></span>}
              </motion.div>

              <motion.div className={s.photo} style={{ height: big, originX: 0.5, originY: 1 }} initial={false}
                animate={{ scale: on ? 1 : SIDE, y: on ? -(DETAILS + GAP) : 0 }} transition={move}>
                <Cover src={card.imageUrl} alt={card.coverAltText ?? card.title} />
                {on ? (
                  <motion.span className={s.photoActions} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, delay: 0.1 }}>
                    {canDonate
                      ? <button type="button" className={s.solid} onClick={() => setDonating(card.slug)}><LandingText>Donate</LandingText></button>
                      : <Link href={`/sahas/${card.slug}`} className={s.solid}><LandingText>See campaign</LandingText></Link>}
                    <Link href={`/sahas/${card.slug}`} className={s.glassRing}>
                      <span className="sr-only"><LandingText>See campaign</LandingText></span><ArrowUpRight size={19} aria-hidden="true" />
                    </Link>
                  </motion.span>
                ) : <button type="button" tabIndex={-1} className={s.pick} onClick={() => setAt(slot)} aria-label={card.title} />}
              </motion.div>
            </motion.div>
          );
        })}
        {n > 1 && <SwipeHint />}
      </motion.div>

      {n > 1 && (
        <div className={s.pager}>
          <button type="button" aria-label={previous} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
          <button type="button" aria-label={next} onClick={() => go(1)}><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      )}
      {donating && <SahasDonateDialog slug={donating} onClose={() => setDonating(null)} />}
    </section>
  );
}
