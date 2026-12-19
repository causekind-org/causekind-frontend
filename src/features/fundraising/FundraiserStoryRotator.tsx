"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTranslations } from "next-intl";
import Link from "@/components/AppLink";
import type { FundraiserCard, FundraisingCategory } from "@/lib/api";
import { formatINR } from "@/features/fundraising/ui";
import { UiText, useUiText } from "@/components/UiText";
import s from "./fundraising.module.css";

const INTERVAL_MS = 6000;

/** Fisher-Yates on a copy. Shuffled once per visit so no fundraiser is always shown first. */
function shuffled<T>(xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Story-led hero (Fundraisers page, Option C, 2026-12-19): cycles through every
 * live fundraiser on a loop. Not a "featured" slot: the page promises no featured
 * or paid placement, so all live fundraisers take turns in a random order.
 * Pauses on hover and keyboard focus, has a Pause button (WCAG 2.2.2), and does
 * not move on its own when the reader asks for reduced motion.
 */
export function FundraiserStoryRotator({ cards, categoryLabel }: {
  cards: FundraiserCard[];
  categoryLabel: (c: FundraisingCategory) => string;
}) {
  const ui = useUiText();
  const t = useTranslations("fundraisersList");
  const reduce = useReducedMotion();
  // Cards arrive from a client-side fetch, so shuffling here never differs from server markup.
  const order = useMemo(() => shuffled(cards), [cards]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const n = order.length;
  const running = n > 1 && !paused && !hovering && !reduce;

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setI((x) => (x + 1) % n), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [running, n]);

  const idx = n ? i % n : 0;
  const c = order[idx];
  const pct = useMemo(() => (c?.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : 0), [c]);
  if (!c) return null;
  const go = (d: number) => setI((x) => (x % n + d + n) % n);

  return (
    <section
      aria-roledescription="carousel"
      aria-label={ui("Stories from live fundraisers")}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={() => setHovering(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHovering(false); }}
      style={{ flex: "1 1 400px", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}
    >
      <div aria-live={running ? "off" : "polite"} style={{ position: "relative", borderRadius: 20, overflow: "hidden", background: "#fff", color: "#1f140c", minHeight: 400 }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={c.id}
            initial={reduce ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24 }}
            transition={{ duration: reduce ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            aria-roledescription="slide"
            aria-label={`${idx + 1} / ${n}`}
          >
            <Link href={`/fundraisers/${c.id}`} style={{ display: "block", textDecoration: "none", color: "inherit" }}>
              {c.coverUrl
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={c.coverUrl} alt={c.coverAltText ?? ""} style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", display: "block" }} />
                : <div style={{ aspectRatio: "16 / 9", background: "#e4dbd0" }} />}
              <div style={{ padding: 22, display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#1f140c", display: "flex", alignItems: "center", gap: 8 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: "#E07032" }} />
                  {c.category ? categoryLabel(c.category) : ui("Fundraiser")}{c.location ? ` · ${c.location}` : ""}
                </span>
                <h2 style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}>{c.title}</h2>
                {c.organiser && <p className={`${s.small} ${s.muted}`}>{t("byOrganiser", { organiser: c.organiser })}</p>}
                <div className={s.prog} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("progressLabel", { pct })}>
                  <motion.span style={{ background: "#E07032" }} initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: reduce ? 0 : 0.9, ease: "easeOut" }} />
                </div>
                <p className={`${s.small} ${s.tabular}`}>{t.rich("raisedOfTarget", { raised: formatINR(c.raised), target: formatINR(c.target), strong: (chunks) => <strong>{chunks}</strong> })}</p>
              </div>
            </Link>
          </motion.div>
        </AnimatePresence>
      </div>

      {n > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => go(-1)} aria-label={ui("Previous story")} style={ctrl}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? ui("Play stories") : ui("Pause stories")} aria-pressed={paused} style={ctrl}>
            {paused
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" /></svg>}
          </button>
          <button type="button" onClick={() => go(1)} aria-label={ui("Next story")} style={ctrl}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          {n > 10 ? (
            <span className={`${s.small} ${s.tabular}`} style={{ marginLeft: 8, color: "#f5f5f4" }}>{idx + 1} / {n}</span>
          ) : (
          <div style={{ display: "flex", gap: 6, marginLeft: 8, flexWrap: "wrap" }}>
            {order.map((o, k) => (
              <button key={o.id} type="button" onClick={() => setI(k)} aria-label={`${ui("Story")} ${k + 1}`} aria-current={k === idx}
                style={{ width: 24, height: 24, padding: 0, border: 0, background: "transparent", cursor: "pointer", display: "grid", placeItems: "center" }}>
                <span style={{ width: k === idx ? 18 : 8, height: 8, borderRadius: 99, background: k === idx ? "#E07032" : "#78716c", transition: "width .3s" }} />
              </button>
            ))}
          </div>
          )}
          <span className={s.small} style={{ marginLeft: "auto", color: "#d6d3d1" }}><UiText>All live fundraisers take turns</UiText></span>
        </div>
      )}
    </section>
  );
}

const ctrl: React.CSSProperties = {
  width: 44, height: 44, borderRadius: 999, border: "1px solid #57534e", background: "transparent",
  color: "#f5f5f4", display: "grid", placeItems: "center", cursor: "pointer",
};
