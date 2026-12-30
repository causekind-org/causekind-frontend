"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Trophy, X } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { fundraisers, type TopDonor } from "@/lib/api";
import styles from "./GuestHomeHero.module.css";

/** How long the card stays open when it opens by itself (phones). */
const AUTO_MS = 3000;
/** Pause between automatic openings while the pill stays on screen (phones). */
const GAP_MS = 2000;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/**
 * "Community giving" pill (owner, 2026-12-09): a click grows it, in place, into a card listing the
 * top donors and what each has given across fundraisers, CauseKind campaigns and direct Trust donations. Click outside, Esc or × closes it.
 * On phones it also opens by itself for a few seconds whenever it comes into view.
 */
export function CommunityGiving({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [donors, setDonors] = useState<TopDonor[] | null>(null);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  // Phones (owner, 2026-12-14): while the pill is on screen the card opens by itself
  // every GAP_MS, stays AUTO_MS, then folds back. A touch on the card keeps it open.
  const inView = useInView(wrap, { amount: 0.8 });
  const reduced = !!useReducedMotion();
  const kept = useRef(false);

  useEffect(() => {
    if (!inView || reduced || !window.matchMedia("(max-width: 767px)").matches) return;
    kept.current = false;
    // Open AUTO_MS, closed GAP_MS, again, for as long as the pill is on screen.
    // A touch on the card stops the loop and leaves it open.
    let t = 0;
    const show = () => { if (kept.current) return; setOpen(true); t = window.setTimeout(hide, AUTO_MS); };
    const hide = () => { if (kept.current) return; setOpen(false); t = window.setTimeout(show, GAP_MS); };
    t = window.setTimeout(show, 400);
    return () => { window.clearTimeout(t); if (!kept.current) setOpen(false); };
  }, [inView, reduced]);

  useEffect(() => {
    if (!(open || inView) || donors || failed) return;
    fundraisers.topDonors(5).then((rows) => setDonors(rows ?? [])).catch(() => setFailed(true));
  }, [open, inView, donors, failed]);


  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const spring = { type: "spring" as const, stiffness: 380, damping: 34 };

  return (
    <div ref={wrap} className={styles.giving}>
      <motion.button
        type="button"
        className={`${styles.proof} ${styles.proofButton}`}
        onClick={() => { setFailed(false); setOpen(true); }} // a click also tries again after a failed load
        aria-expanded={open}
        style={{ borderRadius: 999 }}
        initial={false}
        animate={{ opacity: open ? 0 : 1, scale: open ? 0.96 : 1 }}
        transition={{ duration: 0.2 }}
      >
        {children}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            className={styles.givingCard}
            style={{ borderRadius: 22, transformOrigin: "100% 100%" }}
            initial={{ opacity: 0, scale: 0.6, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7, y: 6, transition: { duration: 0.18 } }}
            transition={spring}
            role="dialog"
            aria-label="Top donors"
            onPointerDown={() => { kept.current = true; }}
          >
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.08 } }}>
              <div className={styles.givingHead}>
                <span className={styles.givingTrophy}><Trophy size={16} aria-hidden="true" /></span>
                <strong><LandingText>Top donors</LandingText></strong>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className={styles.givingClose}><X size={16} /></button>
              </div>
              {donors === null && !failed && <p className={styles.givingNote}><LandingText>Loading…</LandingText></p>}
              {failed && <p className={styles.givingNote}><LandingText>We could not load the donors. Please try again.</LandingText></p>}
              {donors?.length === 0 && <p className={styles.givingNote}><LandingText>No donations yet. Be the first to give.</LandingText></p>}
              {donors && donors.length > 0 && (
                <ol className={styles.givingList}>
                  {donors.map((d, i) => (
                    <motion.li key={`${d.name}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.05 } }}>
                      <span className={styles.givingRank}>{i + 1}</span>
                      <span className={styles.givingAvatar}>{initials(d.name)}</span>
                      <span className={styles.givingName}>{d.name}</span>
                      <b>{inr(d.total)}</b>
                    </motion.li>
                  ))}
                </ol>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
