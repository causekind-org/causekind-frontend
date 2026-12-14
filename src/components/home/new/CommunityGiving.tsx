"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Trophy, X } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { fundraisers, type TopDonor } from "@/lib/api";
import styles from "./GuestHomeHero.module.css";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

/**
 * "Community giving" pill (owner, 2026-12-09): a click grows it, in place, into a card listing the
 * top donors and what each has given across all fundraisers. Click outside, Esc or × closes it.
 */
export function CommunityGiving({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [donors, setDonors] = useState<TopDonor[] | null>(null);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || donors || failed) return;
    fundraisers.topDonors(5).then((rows) => setDonors(rows ?? [])).catch(() => setFailed(true));
  }, [open, donors, failed]);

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
        layoutId="community-giving"
        transition={spring}
        type="button"
        className={`${styles.proof} ${styles.proofButton}`}
        onClick={() => setOpen(true)}
        aria-expanded={open}
        style={{ borderRadius: 999, visibility: open ? "hidden" : "visible" }}
      >
        {children}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            layoutId="community-giving"
            transition={spring}
            className={styles.givingCard}
            style={{ borderRadius: 22 }}
            role="dialog"
            aria-label="Top donors"
          >
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.12 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
              <div className={styles.givingHead}>
                <span className={styles.givingTrophy}><Trophy size={16} aria-hidden="true" /></span>
                <strong><LandingText>Top donors</LandingText></strong>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className={styles.givingClose}><X size={16} /></button>
              </div>
              {donors === null && !failed && <p className={styles.givingNote}><LandingText>Loading…</LandingText></p>}
              {(failed || donors?.length === 0) && <p className={styles.givingNote}><LandingText>No donations yet. Be the first to give.</LandingText></p>}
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
