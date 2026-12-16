"use client";

import Link from "@/components/AppLink";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, HandHeart, Home, Sprout } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { SwipeHint } from "@/components/home/SwipeHint";
import { CAUSES, DEFAULT_AMOUNT, checkoutHref, pledgeTargets } from "./causes";
import { CauseIcon } from "./CauseIcon";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import s from "./pledge.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const WHY = [
  { Icon: HandHeart, title: "Creates lasting impact",
    text: "Your consistent support helps communities overcome everyday challenges and creates meaningful, lasting change in people's lives." },
  { Icon: Home, title: "Helps NGOs plan better",
    text: "Regular contributions allow NGOs to plan ahead, manage resources effectively and provide uninterrupted support to the people who need it." },
  { Icon: Sprout, title: "Builds long-term solutions",
    text: "Monthly support goes beyond immediate relief. It helps organisations develop sustainable solutions and build a better future." },
];

function useReveal() {
  const reduced = !!useReducedMotion();
  return (i: number) => (reduced ? {} : {
    initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 }, transition: { duration: 0.7, delay: i * 0.08, ease: EASE },
  });
}

/** Section 2. */
export function WhyMonthly() {
  const reveal = useReveal();
  return (
    <section className={s.why} aria-labelledby="why-h">
      <motion.div className={s.whyHead} {...reveal(0)}>
        <p><LandingText>Steady help, lasting change</LandingText></p>
        <h2 id="why-h"><LandingText>Why donate</LandingText> <span className={s.accent}><LandingText>monthly?</LandingText></span></h2>
      </motion.div>
      <div className={s.whyGrid}>
        {WHY.map(({ Icon, title, text }, i) => (
          <motion.article key={title} className={s.whyCard} {...reveal(i + 1)}>
            <span className={s.whyNum} aria-hidden="true">0{i + 1}</span>
            <span className={s.whyIcon}><Icon size={26} aria-hidden="true" /></span>
            <h3><LandingText>{title}</LandingText></h3>
            <p><LandingText>{text}</LandingText></p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

/** Section 3: one card per cause. "Donate monthly" opens the checkout with that cause chosen. */
export function MonthlyMissions() {
  const reveal = useReveal();
  const campaigns = useMonthlyCampaigns();
  return (
    <section className={s.missions} aria-labelledby="missions-h">
      <motion.div className={s.missionsHead} {...reveal(0)}>
        <span className={s.chip}><LandingText>Your support can change lives</LandingText></span>
        <h2 id="missions-h"><LandingText>Join our</LandingText> <span className={s.accent}><LandingText>monthly missions</LandingText></span></h2>
        <p><LandingText>Choose a cause that matters to you and become a part of someone&apos;s journey towards a better tomorrow.</LandingText></p>
      </motion.div>
      <div className={s.rail}>
        <ul className={s.missionGrid} aria-label="Monthly causes">
          {CAUSES.map((c, i) => {
            // Until the campaign list arrives (or if it fails) every card links; the checkout says what is open.
            const closed = campaigns.status === "ready" && pledgeTargets(c.slug, campaigns.data.campaigns, campaigns.data.categories).list.length === 0;
            return (
              <motion.li key={c.slug} className={s.mission} {...reveal(i % 3)}>
                <div className={s.missionImg}>
                  {c.image
                    // eslint-disable-next-line @next/next/no-img-element -- owner-supplied photos, any size
                    ? <img src={c.image} alt="" loading="lazy" />
                    : <span className={s.placeholder}><span><CauseIcon slug={c.slug} size={38} strokeWidth={1.6} /></span></span>}
                  <span className={s.missionBadge} aria-hidden="true"><CauseIcon slug={c.slug} size={16} /></span>
                </div>
                <div className={s.missionBody}>
                  <h3><LandingText>{c.title}</LandingText></h3>
                  <p><LandingText>{c.blurb}</LandingText></p>
                  {closed
                    ? <span className={s.soon}><LandingText>Opening soon</LandingText></span>
                    : <Link href={checkoutHref(c.slug, DEFAULT_AMOUNT)} className={s.solid} aria-label={`Donate monthly to ${c.title}`}>
                        <LandingText>Donate monthly</LandingText><ArrowRight size={16} aria-hidden="true" />
                      </Link>}
                </div>
              </motion.li>
            );
          })}
        </ul>
        <SwipeHint />
      </div>
    </section>
  );
}

/** Section 5: one short line before the site footer. */
export function ImpactLine() {
  const reveal = useReveal();
  return (
    <section className={s.impact} aria-labelledby="impact-h">
      <motion.div className={s.impactInner} {...reveal(0)}>
        <div>
          <h2 id="impact-h">
            <span><LandingText>Every month.</LandingText></span>
            <span><LandingText>Every contribution.</LandingText></span>
            <span><LandingText>Every life.</LandingText></span>
          </h2>
          <p><LandingText>Change doesn&apos;t happen overnight. It happens when people come together, one contribution at a time.</LandingText></p>
        </div>
        <a href="#pledge" className={s.solid}><LandingText>Start your pledge</LandingText><ArrowRight size={18} aria-hidden="true" /></a>
      </motion.div>
    </section>
  );
}
