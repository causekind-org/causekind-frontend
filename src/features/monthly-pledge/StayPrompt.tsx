"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HandHeart, X } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { inr, type CauseSlug } from "./causes";
import { storyFor } from "./causeStories";
import s from "./pledge.module.css";

type Props = {
  open: boolean;
  amount: number | null;
  causeTitle: string;
  slug: CauseSlug;
  onStay: () => void;
  onLeave: () => void;
};

/**
 * Shown when a donor tries to leave the checkout (owner, 2026-12-15). Appreciative, never guilt:
 * no "someone will suffer", no urgency; "Not now" is a plain, equal way out.
 */
export function StayPrompt({ open, amount, causeTitle, slug, onStay, onLeave }: Props) {
  const reduced = useReducedMotion();
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    stayRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onStay(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onStay]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className={s.stayScrim} onClick={onStay}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className={s.stayCard} role="dialog" aria-modal="true" aria-labelledby="stay-h" aria-describedby="stay-p"
            onClick={(e) => e.stopPropagation()}
            initial={reduced ? false : { opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
            <button type="button" className={s.stayClose} onClick={onStay} aria-label="Close"><X size={20} aria-hidden="true" /></button>
            <motion.span className={s.stayIcon} aria-hidden="true"
              animate={reduced ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
              <HandHeart size={40} />
            </motion.span>
            <h2 id="stay-h"><LandingText>Your pledge is almost ready</LandingText></h2>
            <p id="stay-p">
              {amount ? <><strong>{inr(amount)}</strong> <LandingText>a month for</LandingText> </> : <LandingText>Your monthly pledge for</LandingText>}{" "}
              <strong><LandingText>{causeTitle}</LandingText></strong>.{" "}
              <LandingText>{storyFor(slug).whyMonthly}</LandingText>{" "}
              <LandingText>You can pause or stop any time.</LandingText>
            </p>
            <button ref={stayRef} type="button" className={s.solid} onClick={onStay}>
              <LandingText>Finish my pledge</LandingText>
            </button>
            <button type="button" className={s.stayLeave} onClick={onLeave}><LandingText>Not now</LandingText></button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
