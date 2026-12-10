"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ChevronDown } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { useDynamicTranslations } from "@/hooks/useDynamicTranslation";
import { ALL_REQUEST_CATEGORIES } from "@/lib/categoryVisuals";
import { loginUrlFor } from "@/lib/safeRedirect";
import { line, lines } from "./bits";
import s from "./give.module.css";

const WHEN = [
  { value: "NORMAL", label: "In a few weeks" },
  { value: "HIGH", label: "This week" },
  { value: "CRITICAL", label: "Right away" },
];

/** Full-screen photo with a see-through form. It opens the request form with the choices filled in. */
export function HomeGetHelp({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [category, setCategory] = useState("Education");
  const [when, setWhen] = useState("NORMAL");
  const section = useRef<HTMLElement>(null);
  const reduced = !!useReducedMotion();
  const names = useDynamicTranslations(ALL_REQUEST_CATEGORIES);
  const whenLabel = useLandingTranslation("How soon do you need it?");
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? ["0%", "0%"] : ["-6%", "6%"]);

  const path = `/requests/new?category=${encodeURIComponent(category)}&urgency=${when}`;
  return (
    <section ref={section} className={`${s.root} ${s.help}`} aria-labelledby="home-help-h">
      <motion.div className={s.helpPhoto} style={{ y }}>
        <Image src="/images/causekind-hero-handoff.webp" alt="" fill sizes="100vw" />
      </motion.div>
      <motion.div className={s.helpInner} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.35 }}>
        <motion.span variants={line} className={s.helpChip}><LandingText>Get help</LandingText></motion.span>
        <motion.h2 variants={line} id="home-help-h"><LandingText>We are with you</LandingText><br /><LandingText>at every step</LandingText></motion.h2>

        {/* A plain div would break the line-by-line chain, so this one passes it on. */}
        <motion.div variants={lines} className={s.helpForm}>
          <motion.h3 variants={line}><LandingText>What do you need?</LandingText></motion.h3>
          <motion.label variants={line} className={s.field}>
            <span><LandingText>Type of item</LandingText></span>
            <span className={s.glass}>
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {ALL_REQUEST_CATEGORIES.map((c, i) => <option key={c} value={c}>{names[i] ?? c}</option>)}
              </select>
              <ChevronDown size={18} aria-hidden="true" />
            </span>
          </motion.label>
          <motion.div variants={line} className={s.field}>
            <span>{whenLabel}</span>
            <div className={`${s.glass} ${s.segments}`} role="group" aria-label={whenLabel}>
              {WHEN.map((w) => (
                <button key={w.value} type="button" aria-pressed={when === w.value} onClick={() => setWhen(w.value)}>
                  {when === w.value && <motion.span layoutId="home-help-when" className={s.segmentOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  <span><LandingText>{w.label}</LandingText></span>
                </button>
              ))}
            </div>
          </motion.div>
          <motion.div variants={line} className={s.helpActions}>
            <Link href={isLoggedIn ? path : loginUrlFor(path)} className={s.white}><LandingText>Ask for help</LandingText></Link>
            <small><LandingText>Free, always.</LandingText></small>
          </motion.div>
        </motion.div>
      </motion.div>
    </section>
  );
}
