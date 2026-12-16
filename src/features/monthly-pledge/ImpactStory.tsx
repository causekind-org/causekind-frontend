"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BadgeCheck, Info } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { inr, type PledgeCause } from "./causes";
import { artSrc, bandFor, storyFor, verifiedUnits } from "./causeStories";
import { CauseIcon } from "./CauseIcon";
import s from "./pledge.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Top of the checkout: the cause's photo, its headline and line, and its three-step journey.
 * Cross-fades when the donor switches cause.
 */
export function CauseBanner({ cause }: { cause: PledgeCause }) {
  const reduced = !!useReducedMotion();
  const story = storyFor(cause.slug);
  const fade = reduced
    ? { initial: false as const, animate: { opacity: 1 } }
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.5, ease: EASE } };
  const rise = (i: number) => (reduced ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.55, delay: 0.08 + i * 0.07, ease: EASE } });
  return (
    <section className={s.banner} aria-labelledby="pf-banner-h">
      <AnimatePresence initial={false}>
        {cause.image && (
          <motion.img key={cause.slug} src={cause.image} alt="" className={s.bannerImg} {...fade} />
        )}
      </AnimatePresence>
      <span className={s.bannerShade} aria-hidden="true" />
      <div key={cause.slug} className={s.bannerBody}>
        <motion.p className={s.bannerTag} {...rise(0)}>
          <CauseIcon slug={cause.slug} size={15} /><LandingText>Your monthly pledge</LandingText> · <LandingText>{cause.title}</LandingText>
        </motion.p>
        <motion.h1 id="pf-banner-h" {...rise(1)}><LandingText>{story.headline}</LandingText></motion.h1>
        <motion.p className={s.bannerLine} {...rise(2)}><LandingText>{story.checkoutLine}</LandingText></motion.p>
        <motion.ol className={s.bannerJourney} aria-label={story.journeyName} {...rise(3)}>
          {story.journey.map(({ Icon, label }, i) => (
            <li key={label}>
              <span className={s.bannerStep} aria-hidden="true"><Icon size={22} /></span>
              <span><LandingText>{label}</LandingText></span>
              {i < 2 && <span className={s.bannerArrow} aria-hidden="true" />}
            </li>
          ))}
        </motion.ol>
      </div>
    </section>
  );
}

/**
 * What the chosen amount can help with: the band's line and three illustrated tiles. A count
 * ("about 3 school kits") appears only from a verified NGO cost in VERIFIED_IMPACT.
 */
export function ImpactTiles({ cause, amount }: { cause: PledgeCause; amount: number | null }) {
  const reduced = !!useReducedMotion();
  const story = storyFor(cause.slug);
  const band = bandFor(amount);
  const tier = story.amounts[band];
  const verified = verifiedUnits(cause.slug, amount);
  return (
    <div className={s.tiles} aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={`${cause.slug}-${band}`}
          {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.2 } })}>
          <p className={s.tilesKicker}>
            <LandingText>What</LandingText> {amount ? <b>{inr(amount)}</b> : null} <LandingText>a month can help with</LandingText>
          </p>
          <p className={s.tilesTitle}><LandingText>{tier.title}</LandingText></p>
          {verified && (
            <p className={s.tileCount}>
              <strong>{verified.units}</strong>
              <span>
                {verified.units === 1 ? verified.figure.unit : verified.figure.unitPlural} {verified.figure.period}
                <small><BadgeCheck size={12} aria-hidden="true" /> <LandingText>Verified by</LandingText> {verified.figure.ngo} · {verified.figure.source}</small>
              </span>
            </p>
          )}
          <ul className={s.tileGrid}>
            {tier.supports.map(({ art, label }, i) => (
              <motion.li key={label}
                {...(reduced ? {} : { initial: { opacity: 0, y: 12, scale: 0.96 }, animate: { opacity: 1, y: 0, scale: 1 }, transition: { duration: 0.4, delay: 0.05 + i * 0.07, ease: EASE } })}>
                <span className={s.tileArt} aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element -- small static 3D object */}
                  <img src={artSrc(art)} alt="" width={256} height={256} loading="lazy" decoding="async" />
                </span>
                <span className={s.tileLabel}><LandingText>{label}</LandingText></span>
              </motion.li>
            ))}
          </ul>
          {story.caveat && <p className={s.caveat}><Info size={14} aria-hidden="true" /><LandingText>{story.caveat}</LandingText></p>}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
