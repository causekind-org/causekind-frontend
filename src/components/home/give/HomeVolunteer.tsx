"use client";

import { useRef } from "react";
import { VolunteerPhone } from "./VolunteerPhone";
import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { getLenis } from "@/lib/lenisInstance";
import { EASE, RingLink, line, lines } from "./bits";
import s from "./give.module.css";

/**
 * "Join us in making a difference" — volunteer call to action (owner, 2026-12-11).
 *
 * The volunteer portal is being built separately (Prachi). Until it exists,
 * "Volunteer now" scrolls to the Contact us form with "Volunteering" already picked.
 * When the portal is ready, set VOLUNTEER_PORTAL_HREF and the button links there instead.
 */
export const VOLUNTEER_PORTAL_HREF: string | null = null;

/** Tells HomeContact to pick this topic. */
export const CONTACT_TOPIC_EVENT = "ck:contact-topic";

// Real CauseKind drive photos. Position (% of the section), size (px at desktop), drift speed.
const PHOTOS = [
  { src: "/images/drive-volunteer-team.webp", x: 6, y: 10, size: 120, speed: 40 },
  { src: "/images/drive-ration-handover.webp", x: 1, y: 38, size: 190, speed: -30 },
  { src: "/images/drive-children-notebooks.webp", x: 10, y: 66, size: 230, speed: 60 },
  { src: "/images/drive-group-photo.webp", x: 73, y: 0, size: 210, speed: -50 },
  { src: "/images/drive-mother-child-ration.webp", x: 83, y: 38, size: 165, speed: 35 },
  { src: "/images/drive-volunteers-bench.webp", x: 80, y: 66, size: 110, speed: -25 },
];

function Bubble({ p, i, progress, reduced }: { p: (typeof PHOTOS)[number]; i: number; progress: MotionValue<number>; reduced: boolean }) {
  const y = useTransform(progress, [0, 1], reduced ? [0, 0] : [p.speed, -p.speed]);
  return (
    <motion.div className={s.volBubble} aria-hidden="true"
      style={{ left: `${p.x}%`, top: `${p.y}%`, width: `clamp(64px, ${p.size / 14}vw, ${p.size}px)`, y }}
      initial={reduced ? false : { opacity: 0, scale: 0.6 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.8, delay: 0.1 + i * 0.08, ease: EASE }}>
      <Image src={p.src} alt="" fill sizes="240px" />
    </motion.div>
  );
}

export function HomeVolunteer() {
  const section = useRef<HTMLElement>(null);
  const reduced = !!useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });

  function goToContact() {
    window.dispatchEvent(new CustomEvent(CONTACT_TOPIC_EVENT, { detail: "VOLUNTEER" }));
    const el = document.getElementById("contact");
    if (!el) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(el, { offset: -40 });
    else el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  const action = VOLUNTEER_PORTAL_HREF
    ? <Link href={VOLUNTEER_PORTAL_HREF} className={s.solid}><LandingText>Volunteer now</LandingText></Link>
    : <button type="button" className={s.solid} onClick={goToContact}><LandingText>Volunteer now</LandingText></button>;

  return (
    <>
    {/* Phones: two moving rows of drive photos (VolunteerPhone); this section from 761px. */}
    <VolunteerPhone photos={PHOTOS.map((p) => p.src)} action={action} />
    <section ref={section} id="volunteer" className={`${s.root} ${s.vol} max-[760px]:hidden`} aria-labelledby="home-volunteer-h">
      {PHOTOS.map((p, i) => <Bubble key={p.src} p={p} i={i} progress={scrollYProgress} reduced={reduced} />)}
      <motion.div className={s.volInner} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.4 }}>
        <motion.span variants={line} className={s.chip}><LandingText>Take action</LandingText></motion.span>
        <motion.h2 variants={line} id="home-volunteer-h"><LandingText>Join us in making</LandingText><br /><LandingText>a difference</LandingText></motion.h2>
        <motion.p variants={line}><LandingText>Give a few hours to pick up, sort or hand over things to people who need them.</LandingText></motion.p>
        <motion.div variants={line} className={s.volActions}>
          {VOLUNTEER_PORTAL_HREF
            ? <Link href={VOLUNTEER_PORTAL_HREF} className={s.solid}><LandingText>Volunteer now</LandingText></Link>
            : <button type="button" className={s.solid} onClick={goToContact}><LandingText>Volunteer now</LandingText></button>}
          <RingLink href="/about">About our work</RingLink>
        </motion.div>
      </motion.div>
    </section>
    </>
  );
}
