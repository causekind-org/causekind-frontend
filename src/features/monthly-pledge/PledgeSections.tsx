"use client";

import { useState } from "react";
import Link from "@/components/AppLink";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { CauseIcon } from "./CauseIcon";
import { liveOnly } from "./missionData";
import { useMonthlyMissions } from "./useMonthlyMissions";
import s from "./pledge.module.css";

const EASE = [0.22, 1, 0.36, 1] as const;

const WHY = [
  { title: "Creates lasting impact",
    text: "Your consistent support helps communities overcome everyday challenges and creates meaningful, lasting change in people's lives." },
  { title: "Helps NGOs plan better",
    text: "Regular contributions allow NGOs to plan ahead, manage resources effectively and provide uninterrupted support to the people who need it." },
  { title: "Builds long-term solutions",
    text: "Monthly support goes beyond immediate relief. It helps organisations develop sustainable solutions and build a better future." },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Illustrative shapes (% of the chart height), not real figures. */
const ONE_TIME = [92, 8, 14, 2, 70, 6, 2, 22, 4, 100, 12, 2];
const MONTHLY = [62, 62, 64, 64, 66, 66, 68, 68, 70, 70, 72, 74];

function useReveal() {
  const reduced = !!useReducedMotion();
  return (i: number) => (reduced ? {} : {
    initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 }, transition: { duration: 0.7, delay: i * 0.08, ease: EASE },
  });
}

/** Section 2: one-time vs monthly giving, as a 12-month chart the visitor can switch. */
export function WhyMonthly() {
  const reveal = useReveal();
  const [monthly, setMonthly] = useState(true);
  const bars = monthly ? MONTHLY : ONE_TIME;
  return (
    <section className={s.why} aria-labelledby="why-h">
      <div className={s.whyLayout}>
        <motion.div {...reveal(0)}>
          <div className={s.whyHead}>
            <p><LandingText>Steady help, lasting change</LandingText></p>
            <h2 id="why-h"><LandingText>Why donate</LandingText> <span className={s.accent}><LandingText>monthly?</LandingText></span></h2>
          </div>
          <div className={s.chartCard}>
            <div className={s.chartTop}>
              <p className={s.chartTitle}><LandingText>What an NGO receives, month by month</LandingText></p>
              <div className={s.toggle}>
                <button type="button" aria-pressed={!monthly} onClick={() => setMonthly(false)}><LandingText>One-time gifts</LandingText></button>
                <button type="button" aria-pressed={monthly} onClick={() => setMonthly(true)}><LandingText>Monthly gifts</LandingText></button>
              </div>
            </div>
            <div className={s.chart} role="img" aria-label={monthly ? "Monthly gifts: an even, slowly rising amount every month" : "One-time gifts: large in a few months, near zero in others"}>
              {bars.map((h, i) => (
                <div key={MONTHS[i]} className={s.barCol}>
                  <span className={monthly ? s.bar : s.barFaint} style={{ height: `${h}%` }} />
                </div>
              ))}
            </div>
            <div className={s.months} aria-hidden="true">
              {MONTHS.map((m) => <span key={m}>{m}</span>)}
            </div>
            <p className={s.chartNote} aria-live="polite">
              <LandingText>{monthly
                ? "Monthly gifts arrive every month, so the NGO knows what it can promise next month."
                : "One-time gifts come in bursts around festivals and appeals, then go quiet."}</LandingText>
            </p>
          </div>
        </motion.div>
        <ol className={s.whyList}>
          {WHY.map(({ title, text }, i) => (
            <motion.li key={title} {...reveal(i + 1)}>
              <span className={s.whyNum} aria-hidden="true">0{i + 1}</span>
              <div>
                <h3><LandingText>{title}</LandingText></h3>
                <p><LandingText>{text}</LandingText></p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** A few words per cause, so the mosaic reads at a glance (the full blurb stays on the checkout). */
const TAGS: Record<string, string> = {
  "child-education": "Keep a child in class",
  healthcare: "Care when it is needed",
  "food-hunger": "No empty plates",
  "elderly-care": "Nobody grows old alone",
  "disability-support": "Life on their own terms",
  "child-protection": "A safe home for every child",
  homelessness: "A roof and a blanket",
  "animal-welfare": "Strays, fed and treated",
};

/** Section 3: the causes as a photo mosaic. A whole tile opens the checkout with that cause chosen. */
export function MonthlyMissions() {
  const reveal = useReveal();
  // Only what an admin has made live (owner, 2026-12-24); with nothing live there is no section.
  const missions = liveOnly(useMonthlyMissions().missions);
  if (missions.length === 0) return null;
  return (
    <section className={s.missions} aria-labelledby="missions-h">
      <motion.div className={s.missionsHead} {...reveal(0)}>
        <span className={s.chip}><LandingText>Your support can change lives</LandingText></span>
        <h2 id="missions-h"><LandingText>Join our</LandingText> <span className={s.accent}><LandingText>monthly missions</LandingText></span></h2>
      </motion.div>
      <ul className={s.mosaic} data-n={missions.length} aria-label="Monthly causes">
        {missions.map((c, i) => (
          <motion.li key={c.slug} className={s.tile} {...reveal(i % 4)}>
            <Link href={`/monthly-pledge/${c.slug}`} className={s.tileInner} aria-label={`Donate monthly to ${c.title}`}>
              {c.image
                // eslint-disable-next-line @next/next/no-img-element -- owner-supplied photos, any size
                ? <img src={resolveMediaUrl(c.image) ?? undefined} alt="" loading="lazy" decoding="async" />
                : <span className={s.placeholder}><span><CauseIcon slug={c.slug} size={38} strokeWidth={1.6} /></span></span>}
              <span className={s.tileText}>
                <span>
                  <span className={s.tileTitle}><LandingText>{c.title}</LandingText></span>
                  {(TAGS[c.slug] || c.headline !== c.title) && <span className={s.tileTag}><LandingText>{TAGS[c.slug] ?? c.headline}</LandingText></span>}
                </span>
                <span className={s.tileGo} aria-hidden="true"><ArrowRight size={18} /></span>
              </span>
            </Link>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

/** Section 5: one short line before the site footer. */
export function ImpactLine() {
  const reveal = useReveal();
  const canGive = liveOnly(useMonthlyMissions().missions).length > 0;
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
        {canGive && <a href="#pledge" className={s.solid}><LandingText>Start your pledge</LandingText><ArrowRight size={18} aria-hidden="true" /></a>}
      </motion.div>
    </section>
  );
}
