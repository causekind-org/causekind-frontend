"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { HandHeart, X } from "lucide-react";
import { UiText, useUiText } from "@/components/UiText";
import { formatINR } from "./ui";
import k from "./donate.module.css";

type Props = {
  open: boolean;
  amount: number | null;
  title: string;
  onStay: () => void;
  onLeave: () => void;
  /** Page-specific wording; the defaults suit a single fundraiser or campaign. */
  heading?: React.ReactNode;
  body?: React.ReactNode;
  /** Accent for the button and icon, to match the page (default: the CauseKind theme). */
  accent?: { main: string; hover: string; soft: string };
};

/**
 * Shown when a donor tries to leave the fundraiser donate page (owner, 2026-12-15), like the
 * monthly-pledge StayPrompt. Appreciative, never guilt or urgency; "Not now" is a plain way out.
 */
export function LeavePrompt({ open, amount, title, onStay, onLeave, heading, body, accent }: Props) {
  const ui = useUiText();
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
        <motion.div className={k.stayScrim} onClick={onStay}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <motion.div className={k.stayCard} role="dialog" style={accent ? ({ "--ac": accent.main, "--ac-hover": accent.hover, "--soft": accent.soft } as React.CSSProperties) : undefined} aria-modal="true" aria-labelledby="leave-h" aria-describedby="leave-p"
            onClick={(e) => e.stopPropagation()}
            initial={reduced ? false : { opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
            <button type="button" className={k.stayClose} onClick={onStay} aria-label={ui("Close")}><X size={20} aria-hidden="true" /></button>
            <motion.span className={k.stayIcon} aria-hidden="true"
              animate={reduced ? undefined : { scale: [1, 1.08, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}>
              <HandHeart size={40} />
            </motion.span>
            <h2 id="leave-h">{heading ?? <UiText>Your donation is almost done</UiText>}</h2>
            <p id="leave-p">{body ?? <>
              {amount ? <><strong>{formatINR(amount)}</strong> {ui("for")} </> : <>{ui("Your donation for")} </>}
              <strong>{title}</strong>. <UiText>It only takes a minute to finish, and you can come back to it any time.</UiText>
            </>}</p>
            <button ref={stayRef} type="button" className={k.next} style={{ width: "100%" }} onClick={onStay}><UiText>Finish my donation</UiText></button>
            <button type="button" className={k.stayLeave} onClick={onLeave}><UiText>Not now</UiText></button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
