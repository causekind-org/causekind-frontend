"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { fundraisers, type FundraiserCard } from "@/lib/api";
import { FEATURES } from "@/lib/features";
import { formatINR } from "@/features/fundraising/ui";
import { Cover, EASE, RingLink, line, lines } from "./bits";
import s from "./give.module.css";

const SHOWN = 7;
/** Phones list this many; the rest are behind "See all fundraisers". */
const PHONE_ROWS = 5;
const DWELL_MS = 5000;

/**
 * Live fundraisers as a list of people beside one pinned photo. One row is always
 * open; the photo wipes to that person. Hidden while nothing is live (owner, 2026-12-10).
 */
export function HomeFundraiserStories() {
  const [cards, setCards] = useState<FundraiserCard[]>([]);
  useEffect(() => {
    if (!FEATURES.fundraising) return;
    let live = true;
    fundraisers.live().then((c) => { if (live) setCards((c ?? []).slice(0, SHOWN)); }).catch(() => {});
    return () => { live = false; };
  }, []);
  // Dev only: with no live fundraisers, sample ones so the design can be seen.
  // Never shown on staging or production.
  const shown = cards.length ? cards : process.env.NODE_ENV !== "production" ? PREVIEW_FUNDRAISERS : [];
  return shown.length ? <StoryList cards={shown} /> : null;
}

const PREVIEW_FUNDRAISERS: FundraiserCard[] = [
  { id: -1, title: "Knee surgery for Asha", coverUrl: "/images/money-donation/healthcare.webp", location: "Virar, Maharashtra", raised: 62400, target: 90000 },
  { id: -2, title: "College fees for Imran", coverUrl: "/images/money-donation/education.webp", location: "Vasai, Maharashtra", raised: 18000, target: 45000 },
  { id: -3, title: "Heart care for Raju", coverUrl: "/images/medical-2.webp", location: "Nalasopara, Maharashtra", raised: 35500, target: 60000 },
  { id: -4, title: "A sewing machine for Meena's tailoring", coverUrl: "/images/money-donation/empowerment.webp", location: "Palghar, Maharashtra", raised: 9200, target: 14000 },
  { id: -5, title: "Rations for the Pawar family this winter", coverUrl: "/images/money-donation/nutrition.webp", location: "Boisar, Maharashtra", raised: 4100, target: 12000 },
  { id: -6, title: "School books and bag for Kavya", coverUrl: "/images/stories/education.webp", location: "Vasai Road, Maharashtra", raised: 2600, target: 3500 },
  { id: -7, title: "Rebuilding a roof after the rains", coverUrl: "/images/money-donation/community.webp", location: "Dahanu, Maharashtra", raised: 21000, target: 75000 },
].map((c) => ({ coverAltText: null, category: null, organiser: null, endDate: null, donationCount: 0, ...c }));

function StoryList({ cards }: { cards: FundraiserCard[] }) {
  const n = cards.length;
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const inView = useInView(grid, { amount: 0.4 });
  const reduced = !!useReducedMotion();

  useEffect(() => {
    if (n < 2 || paused || reduced || !inView) return;
    const t = setTimeout(() => setAt((v) => (v + 1) % n), DWELL_MS);
    return () => clearTimeout(t);
  }, [at, n, paused, reduced, inView]);

  // The photo we are leaving stays visible under the new one while it wipes in.
  const [shown, setShown] = useState({ at, prev: at });
  if (shown.at !== at) setShown({ at, prev: shown.at });

  return (
    <section className={`${s.root} ${s.list}`} aria-labelledby="home-fundraisers-h">
      <motion.div className={s.listHead} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.5 }}>
        <motion.div variants={line}>
          <span className={s.chip}><LandingText>Fundraisers</LandingText></span>
          <h2 id="home-fundraisers-h"><LandingText>One person. One need.</LandingText><br /><LandingText>You can help.</LandingText></h2>
        </motion.div>
        <motion.div variants={line}><RingLink href="/fundraisers">See all fundraisers</RingLink></motion.div>
      </motion.div>

      <div ref={grid} className={s.listGrid}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") setPaused(true); }} onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
        <ul className={s.rows}>
          {cards.map((c, i) => {
            const on = i === at;
            const pct = c.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : null;
            return (
              <li key={c.id} className={`${s.row} ${on ? s.rowOn : ""} ${i >= PHONE_ROWS ? s.rowExtra : ""}`}
                // Real mouse movement only: rows slide under a still pointer when one opens.
                onPointerMove={(e) => { if (!on && e.pointerType === "mouse" && (e.movementX || e.movementY)) setAt(i); }}>
                <h3>
                  <button type="button" className={s.rowTop} aria-expanded={on} aria-controls={`home-fundraiser-${c.id}`} onClick={() => { setAt(i); setPaused(true); }}>
                    {/* Phones: a small round photo, and a thin progress line under the name. */}
                    <span className={s.rowThumb} aria-hidden="true"><Cover src={c.coverUrl} alt="" /></span>
                    <span className={s.rowName}>
                      <b>{c.title && <TranslatedText text={c.title} />}</b>
                      {pct !== null && <span className={s.rowLine} aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>}
                      <small>{c.location ? <TranslatedText text={c.location} /> : <LandingText>Checked by the CauseKind team</LandingText>}</small>
                    </span>
                    <span className={s.rowSum}>{formatINR(c.raised)}<small><LandingText>raised</LandingText></small></span>
                  </button>
                </h3>
                <div id={`home-fundraiser-${c.id}`} className={s.fold}>
                  <div>
                    <div className={s.foldIn}>
                      <div className={s.foldPhoto}><Cover src={c.coverUrl} alt={c.coverAltText ?? c.title ?? ""} /></div>
                      {pct !== null && (
                        <>
                          <span className={s.bar} role="progressbar" aria-label={c.title ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                            <motion.span initial={false} animate={{ scaleX: on && (inView || reduced) ? pct / 100 : 0 }} transition={{ duration: reduced ? 0 : 1, ease: EASE, delay: on && !reduced ? 0.2 : 0 }} />
                          </span>
                          <span className={s.foldLine}>
                            <span>{formatINR(c.raised)} <LandingText>of</LandingText> {formatINR(c.target)}</span>
                            <span>{pct}%</span>
                          </span>
                        </>
                      )}
                      <div className={s.foldActions}>
                        <Link href={`/fundraisers/${c.id}/donate`} className={s.solid}><LandingText>Donate</LandingText></Link>
                        <RingLink href={`/fundraisers/${c.id}`}>Read the story</RingLink>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* The same photo is in the open row on phones, so this one is for sighted desktop visitors. */}
        <div className={s.pinned} aria-hidden="true">
          {/* Every photo is loaded up front and stays mounted, so a switch never waits
              on a download: the chosen one wipes in on top, the last one waits under it. */}
          {cards.map((c, i) => {
            const on = i === at;
            const under = i === shown.prev && !on;
            const open = on || under;
            return (
              <motion.div key={c.id} className={s.pinnedPic} style={{ zIndex: on ? 2 : under ? 1 : 0 }}
                initial={false}
                animate={{ clipPath: open ? "inset(0% 0% 0% 0%)" : "inset(100% 0% 0% 0%)" }}
                transition={{ duration: reduced || !on ? 0 : 0.55, ease: EASE }}>
                <motion.div initial={false} animate={{ scale: open || reduced ? 1 : 1.1 }} transition={{ duration: reduced || !on ? 0 : 0.8, ease: EASE }}>
                  <Cover src={c.coverUrl} alt="" eager />
                </motion.div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
