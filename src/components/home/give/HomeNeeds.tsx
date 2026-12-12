"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import {
  AnimatePresence, MotionConfig, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform,
  type MotionStyle, type Variants,
} from "framer-motion";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Lock, MapPin } from "lucide-react";
import Link from "@/components/AppLink";
import { CategoryName } from "@/components/CategoryName";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import type { PublicItemRequest } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { EASE, RingLink, line, lines } from "./bits";
import s from "./give.module.css";

/** Up to this many sit in a grid; more become a scrolling row. */
const GRID_MAX = 4;
/** The row stops here; the rest wait on /requests, and the footer says how many. */
const ROW_MAX = 12;
/** Below this many needs a category row is bigger than what it filters. */
const MIN_FOR_TABS = 4;
const ALL = "All";

/** The card's lean: light, a little loose. */
const LEAN = { stiffness: 170, damping: 18, mass: 0.6 };
/** The button's pull: quick, with a small overshoot on release. */
const PULL = { stiffness: 260, damping: 14, mass: 0.4 };

const grid: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.09 } } };
/** Cards are dealt onto the table: a slight turn that settles flat. */
const card: Variants = {
  hidden: { opacity: 0, y: 48, rotate: -2.5 },
  show: { opacity: 1, y: 0, rotate: 0, transition: { duration: 0.8, ease: EASE } },
};

/** The paper-cut illustration for a category; every request category has one. */
function art(category: string) {
  return `/images/categories/${category.toLowerCase().replace(/\s+/g, "-")}-v3.webp`;
}

/** Whole days since the request was posted, or null when the date cannot be read (then nothing is said). */
function waitingDays(createdAt: string) {
  const t = Date.parse(createdAt);
  return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86_400_000)) : null;
}

/**
 * "Open needs": the public in-kind board on the new home (2026-12-12).
 * Real, team-checked requests in the give/* look: category tabs with a sliding
 * pill, then cards with the category illustration (a grid up to four, a scrolling
 * row with arrows and a progress bar beyond that). Renders nothing
 * while the board is empty, so the home page never shows an empty showcase.
 */
export function HomeNeeds({ requests, audience }: { requests: PublicItemRequest[]; audience: "guest" | "donor" }) {
  const [category, setCategory] = useState(ALL);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of requests) c.set(r.category, (c.get(r.category) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [requests]);

  // Newest first, always (owner, 2026-12-12); an unreadable date sorts last.
  const newest = useMemo(() => {
    const at = (r: PublicItemRequest) => { const t = Date.parse(r.createdAt); return Number.isFinite(t) ? t : -Infinity; };
    return [...requests].sort((a, b) => at(b) - at(a));
  }, [requests]);
  const pool = category === ALL ? newest : newest.filter((r) => r.category === category);
  const row = pool.length > GRID_MAX;
  const shown = pool.slice(0, ROW_MAX);
  const more = pool.length - shown.length;

  if (!requests.length) return null;

  const isDonor = audience === "donor";
  const listHref = isDonor ? "/items/new" : loginUrlFor("/items/new");

  return (
    <MotionConfig reducedMotion="user">
      <section id="home-needs" className={`${s.root} ${s.needs}`} aria-labelledby="home-needs-h">
        <motion.div className={s.listHead} variants={lines} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.5 }}>
          <motion.div variants={line}>
            {/* Not "near you": the public board has no location and is not sorted by distance. */}
            <span className={s.chip}><LandingText>Open needs</LandingText></span>
            <h2 id="home-needs-h"><LandingText>Real people, real needs.</LandingText><br /><LandingText>Give the exact thing.</LandingText></h2>
            <p className={s.needsLead}>
              <LandingText>Every request here is from a real person or school in India, and our team has checked it. They need things, not money.</LandingText>
            </p>
          </motion.div>
          <motion.div variants={line}><RingLink href="/requests">See all needs</RingLink></motion.div>
        </motion.div>

        {requests.length >= MIN_FOR_TABS && counts.length > 1 && (
          <div className={s.needTabs} role="group" aria-label="Filter needs by category">
            {[[ALL, requests.length] as const, ...counts].map(([id, n]) => {
              const on = id === category;
              return (
                <button key={id} type="button" aria-pressed={on} onClick={() => setCategory(id)}>
                  {on && <motion.span layoutId="home-needs-tab" className={s.tabOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  <span>
                    {id === ALL ? <LandingText>All needs</LandingText> : <CategoryName id={id} />}
                    <span className={s.tabCount}>{n}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {row ? (
          <NeedRow resetKey={category}>
            {shown.map((r) => <NeedCard key={r.id} r={r} isDonor={isDonor} />)}
          </NeedRow>
        ) : (
          // 4 = one row (two on narrower screens); 3 = one row; 2 = two wide cards; 1 = one card.
          <motion.div className={`${s.needGrid} ${shown.length === 1 ? s.needOne : ""} ${shown.length === 2 ? s.needWide : ""} ${shown.length === 4 ? s.needFour : ""}`}
            style={{ "--cols": shown.length } as CSSProperties}
            variants={grid} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>
            <AnimatePresence mode="popLayout" initial={false}>
              {shown.map((r) => <NeedCard key={r.id} r={r} isDonor={isDonor} />)}
            </AnimatePresence>
          </motion.div>
        )}

        <div className={s.needsMore}>
          <div>
            <p><LandingText>Have something you no longer use?</LandingText></p>
            <small><LandingText>List it privately, and we will tell you when someone near you needs it.</LandingText></small>
          </div>
          <div className={s.needsMoreActions}>
            <RingLink href={listHref}>List an item</RingLink>
            <Link href="/requests" className={s.solid}>
              {more > 0
                ? <><LandingText>See</LandingText> {more} <LandingText>{more === 1 ? "more need" : "more needs"}</LandingText></>
                : <LandingText>Browse all needs</LandingText>}
            </Link>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}

/**
 * One need, picked up like paper off a table (2026-12-12). With a mouse: the card
 * tilts toward the pointer on a spring, the illustration drifts the other way
 * (a window, not a sticker), light follows the pointer, the orange thread draws
 * itself round the edge.
 * Pointer values live in motion values, so moving the mouse never re-renders.
 * Touch and reduced motion get the still card.
 */
function NeedCard({ r, isDonor }: { r: PublicItemRequest; isDonor: boolean }) {
  const urgent = r.emergency || r.urgency === "CRITICAL";
  const who = r.requesterType === "NGO" ? r.organizationName : r.doneeFirstName;
  const days = waitingDays(r.createdAt);
  const offerHref = isDonor ? `/requests/${r.id}/offer` : loginUrlFor(`/requests/${r.id}/offer`);
  const reduced = !!useReducedMotion();
  const [on, setOn] = useState(false);

  // 0..1 across the card; springs give the lean its weight.
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, LEAN);
  const sy = useSpring(py, LEAN);
  const tilt = 8;
  const rotateY = useTransform(sx, [0, 1], [-tilt, tilt]);
  const rotateX = useTransform(sy, [0, 1], [tilt * 0.85, -tilt * 0.85]);
  const artX = useTransform(sx, [0, 1], [14, -14]);
  const artY = useTransform(sy, [0, 1], [11, -11]);
  const mx = useTransform(px, (v) => `${v * 100}%`);
  const my = useTransform(py, (v) => `${v * 100}%`);
  // Measured once on entry: the card's own tilt would otherwise skew every reading.
  const box = useRef<DOMRect | null>(null);

  const enter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    box.current = e.currentTarget.getBoundingClientRect();
    setOn(true);
  };
  const track = (e: React.PointerEvent<HTMLDivElement>) => {
    const b = box.current;
    if (e.pointerType !== "mouse" || reduced || !b) return;
    px.set(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)));
  };
  const leave = () => { setOn(false); px.set(0.5); py.set(0.5); box.current = null; };
  const lift = on && !reduced;

  return (
    <motion.article layout variants={card} exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.25 } }}
      className={`${s.needShell} ${on ? s.needOn : ""}`}>
      <motion.div className={s.need}
        onPointerEnter={enter} onPointerMove={track} onPointerLeave={leave}
        onFocus={() => setOn(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOn(false); }}
        style={{ rotateX, rotateY, "--mx": mx, "--my": my } as MotionStyle}
        animate={{ y: lift ? -8 : 0, scale: lift ? 1.012 : 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}>

        {/* The thread: CauseKind's giver-to-receiver line, drawn round the card. */}
        <svg className={s.needThread} aria-hidden="true">
          <motion.rect x="1" y="1" rx="35" initial={false}
            animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
            transition={reduced ? { duration: 0 } : on
              ? { pathLength: { duration: 1.1, ease: EASE }, opacity: { duration: 0.15 } }
              : { pathLength: { duration: 0.35, ease: "easeIn" }, opacity: { duration: 0.3, delay: 0.1 } }} />
        </svg>

        <div className={s.needArt}>
          <motion.div className={s.needPic} style={{ x: artX, y: artY }}
            animate={{ scale: lift ? 1.09 : 1 }} transition={{ duration: 0.9, ease: EASE }}>
            <NeedPicture r={r} />
          </motion.div>
          {urgent && <span className={s.needUrgent}><i aria-hidden="true" /><LandingText>Urgent</LandingText></span>}
          <span className={s.needCat}><CategoryName id={r.category} /></span>
          <span className={`${s.ring} ${s.needPeek}`} aria-hidden="true"><ArrowUpRight size={18} /></span>
        </div>

        <div className={s.needBody}>
        <h3>
          {/* The title link covers the card, so the whole card opens the need. */}
          <Link href={`/requests/${r.id}`} className={s.needLink}><TranslatedText text={r.title} /></Link>
        </h3>
        <p className={s.needMeta}>
          <MapPin size={15} aria-hidden="true" />
          <span><TranslatedText text={r.city} />{who && <> · <LandingText>For</LandingText> {who}</>}</span>
        </p>

        <div className={s.needFoot}>
          <span className={s.needQty}>
            <span><b>{r.quantity}</b> <LandingText>needed</LandingText></span>
            {days !== null && (
              <small suppressHydrationWarning>
                {days === 0 ? <LandingText>Posted today</LandingText> : <><LandingText>Waiting</LandingText> {days} <LandingText>{days === 1 ? "day" : "days"}</LandingText></>}
              </small>
            )}
          </span>
          <Magnetic off={reduced}>
            <Link href={offerHref} className={`${s.solid} ${s.needGive}`}>
              {!isDonor && <Lock size={14} aria-hidden="true" />}
              <LandingText>Give this</LandingText>
              <ArrowRight size={15} className={s.needGiveArrow} aria-hidden="true" />
            </Link>
          </Magnetic>
        </div>
        </div>
      </motion.div>
    </motion.article>
  );
}

/**
 * More than four needs: one row that scrolls sideways (owner, 2026-12-12).
 * Swipe or trackpad scroll it natively; with a mouse, the arrows move it a
 * screen at a time. The bar under it fills as you go. A new category starts
 * it again from the first card.
 */
function NeedRow({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = !!useReducedMotion();
  const { scrollXProgress } = useScroll({ container: ref });
  const [edge, setEdge] = useState({ start: true, end: false });
  const previous = useLandingTranslation("Previous needs");
  const next = useLandingTranslation("Next needs");

  const sync = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Magnitude, so a right-to-left page (negative scrollLeft) reads the same.
    const at = Math.abs(el.scrollLeft);
    setEdge({ start: at <= 4, end: at + el.clientWidth >= el.scrollWidth - 4 });
  }, []);

  useEffect(() => {
    ref.current?.scrollTo?.({ left: 0 });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [resetKey, sync]);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl" ? -1 : 1;
    el.scrollBy({ left: dir * rtl * el.clientWidth * 0.9, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <>
      <motion.div ref={ref} className={s.needRow} onScroll={sync} role="region" aria-label="Open needs" tabIndex={0}
        variants={grid} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}>
        <AnimatePresence mode="popLayout" initial={false}>{children}</AnimatePresence>
      </motion.div>
      {!(edge.start && edge.end) && (
        <div className={s.needNav}>
          <span className={s.needTrack} aria-hidden="true"><motion.span style={{ scaleX: scrollXProgress }} /></span>
          <div className={s.pager}>
            <button type="button" aria-label={previous} disabled={edge.start} onClick={() => go(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
            <button type="button" aria-label={next} disabled={edge.end} onClick={() => go(1)}><ChevronRight size={20} aria-hidden="true" /></button>
          </div>
        </div>
      )}
    </>
  );
}

/** Pulls its child a little toward the mouse, and lets go on a spring. */
function Magnetic({ children, off }: { children: ReactNode; off: boolean }) {
  const x = useSpring(0, PULL);
  const y = useSpring(0, PULL);
  return (
    <motion.span className={s.magnet} style={{ x, y }}
      onPointerMove={(e) => {
        if (off || e.pointerType !== "mouse") return;
        const b = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - b.left - b.width / 2) * 0.25);
        y.set((e.clientY - b.top - b.height / 2) * 0.4);
      }}
      onPointerLeave={() => { x.set(0); y.set(0); }}>
      {children}
    </motion.span>
  );
}

/** The request's own photo when it has one; otherwise, or if it fails, the category illustration. */
function NeedPicture({ r }: { r: PublicItemRequest }) {
  const [broken, setBroken] = useState(false);
  if (r.imageUrl && !broken) {
    // eslint-disable-next-line @next/next/no-img-element -- uploaded photos come from signed links
    return <img src={r.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} />;
  }
  return <Image src={art(r.category)} alt="" fill sizes="(min-width: 900px) 360px, 84vw" />;
}
