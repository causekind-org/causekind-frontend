"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, Heart } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import s from "./give.module.css";

/** Quick start, soft stop: the one easing these sections share. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Children appear one after another, top to bottom. */
export const lines: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
export const line: Variants = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

/** Words, then a ring with an arrow that fills with the role colour on hover. */
export function RingLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className={s.ringLink}>
      <span className={s.ringLabel}><LandingText>{children}</LandingText></span>
      <span className={s.ring}><ArrowUpRight size={18} aria-hidden="true" /></span>
    </Link>
  );
}

export function SectionHead({ id, chip, children, link }: { id: string; chip: string; children: ReactNode; link?: { href: string; label: string } }) {
  return (
    <motion.div className={s.head} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.5 }}>
      <motion.span variants={line} className={s.chip}><LandingText>{chip}</LandingText></motion.span>
      <motion.h2 variants={line} id={id}>{children}</motion.h2>
      {link && <motion.div variants={line}><RingLink href={link.href}>{link.label}</RingLink></motion.div>}
    </motion.div>
  );
}

/** A card photo. A missing or broken picture shows a heart instead of the browser's broken-image text. */
export function Cover({ src, alt, eager }: { src: string | null; alt: string; eager?: boolean }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || broken === src) return <span className={s.noPhoto} role="img" aria-label={alt}><Heart size={64} strokeWidth={1.4} aria-hidden="true" /></span>;
  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link
  return <img src={src} alt={alt} draggable={false} loading={eager ? "eager" : "lazy"} onError={() => setBroken(src)} />;
}
