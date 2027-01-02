"use client";

import { SwipeHint } from "@/components/home/SwipeHint";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { animate, motion, useInView, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { ArrowUpRight, Building2, ChevronLeft, ChevronRight, Gift, HandCoins, HandHelping, MessageCircle, type LucideIcon } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { FEATURES } from "@/lib/features";
import { loginUrlFor } from "@/lib/safeRedirect";
import { EASE, SectionHead } from "./bits";
import { XmasLid } from "@/components/home/christmas/XmasDecor";
import s from "./give.module.css";

type Card = { href: string; icon: LucideIcon; title: string; text: string; photos?: string[]; foot: string[] };

/** Christmas lids for the cards, in order: red with gold, green with red, gold with deep red. */
const LIDS = [
  { lid: "#b3181d", bow: "#e9c46a", bowShade: "#b8902f" },
  { lid: "#1d6b4f", bow: "#d6373c", bowShade: "#8f1418" },
  { lid: "#d9a93f", bow: "#a4161a", bowShade: "#6f0e11" },
];

const PHOTOS = ["/images/stories/education.webp", "/images/stories/clothing.webp", "/images/stories/household.webp"];

const give: Card = {
  href: "/requests", icon: Gift, title: "Give an item",
  text: "Have old clothes, books or toys you no longer use? Donate them in kind to someone near you and hand them over yourself.",
  photos: PHOTOS, foot: ["See what people need"],
};
const money: Card | null = FEATURES.fundraising
  ? { href: "/fundraisers", icon: HandCoins, title: "Give money", text: "Help one person pay for treatment, school fees or an urgent need. Our team checks each one.", foot: ["# Medical", "# School fees"] }
  : FEATURES.sahas
    ? { href: "/sahas", icon: HandCoins, title: "Give money", text: "Support food, school and relief help run by Sahas Charitable Trust.", foot: ["# Food", "# Relief"] }
    : null;

function cardsFor(audience: "guest" | "donor" | "donee"): Card[] {
  const isDonee = audience === "donee";
  const ask: Card = {
    href: isDonee ? "/requests/new" : loginUrlFor("/requests/new"),
    icon: HandHelping, title: isDonee ? "Ask for an item" : "Get help",
    text: "Tell us what you need. We check it once, and people near you can offer it. It is free.",
    photos: isDonee ? PHOTOS : undefined,
    foot: isDonee ? ["Post what you need"] : ["# Books", "# Clothes"],
  };
  const startFundraiser: Card | null = FEATURES.fundraising
    ? { href: "/fundraising/start", icon: HandCoins, title: "Start a fundraiser", text: "Need help with a hospital bill, fees or rent? Ask for money support. It is free to start.", foot: ["# Medical", "# School fees"] }
    : null;
  const talk: Card = { href: "/contact", icon: MessageCircle, title: "Talk to us", text: "Not sure what to do, or stuck somewhere? Our team will help you step by step.", foot: ["We are here for you"] };
  const ngo: Card | null = FEATURES.ngoDrives
    ? { href: "/drives", icon: Building2, title: "Help an NGO", text: "Checked NGOs collect many items for one cause. Give as much or as little as you can.", foot: ["# Food", "# School kits"] }
    : null;
  const cards = isDonee ? [ask, startFundraiser, talk] : audience === "donor" ? [give, money, ngo] : [give, money, ask];
  return cards.filter((c): c is Card => !!c);
}

/** One card's face: icon, title, words, then photos or tags and the ring arrow. */
function CardLink({ c, tabIndex }: { c: Card; tabIndex?: number }) {
  return (
    <Link href={c.href} className={s.whatCard} tabIndex={tabIndex} draggable={false}>
      <span className={s.whatIcon}><c.icon size={21} aria-hidden="true" /></span>
      <h3><LandingText>{c.title}</LandingText></h3>
      <p><LandingText>{c.text}</LandingText></p>
      <span className={s.whatFoot}>
        {c.photos && (
          <span className={s.faces} aria-hidden="true">
            {c.photos.map((p) => <span key={p}><Image src={p} alt="" fill sizes="48px" draggable={false} /></span>)}
          </span>
        )}
        <span className={s.tags}>{c.foot.map((f) => <span key={f}><LandingText>{f}</LandingText></span>)}</span>
        <span className={s.ring}><ArrowUpRight size={19} aria-hidden="true" /></span>
      </span>
    </Link>
  );
}

/** "What we do": big cards. On hover the role colour washes in from the top. Phones get a deck. */
export function HomeWhatWeDo({ audience }: { audience: "guest" | "donor" | "donee" }) {
  const cards = cardsFor(audience);
  return (
    <section className={`${s.root} ${s.what}`} aria-labelledby="home-what-h">
      <SectionHead id="home-what-h" chip="What we do" link={{ href: "/about", label: "About CauseKind" }}>
        {audience === "donee"
          ? <><LandingText>Ask for what you need.</LandingText><br /><LandingText>We will help you get it.</LandingText></>
          : <><LandingText>Give what you can.</LandingText><br /><LandingText>Get what you need.</LandingText></>}
      </SectionHead>
      {/* 640px and up: the grid. Below: the deck. Both are in the HTML; CSS shows one. */}
      <div className={s.whatGrid} style={{ "--n": cards.length } as CSSProperties}>
        {cards.map((c, i) => (
          <motion.div key={c.title} initial={{ opacity: 0, y: 56 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.8, ease: EASE, delay: i * 0.1 }}>
            <XmasLid {...LIDS[i % LIDS.length]} />
            <CardLink c={c} />
          </motion.div>
        ))}
      </div>
      <Deck cards={cards} />
    </section>
  );
}

const SETTLE = { type: "spring", stiffness: 260, damping: 26 } as const;
/** How far (px) a drag must travel, or how fast, to flick the card away. */
const FLICK_PX = 90;
const FLICK_SPEED = 500;

/**
 * Phones (< 640px), owner 2026-12-12: the cards as a fanned deck. Flick the top
 * card left or right (or use the arrows): it flies off and tucks in at the back,
 * and the card under it rises to the front. While you drag, the card tilts with
 * your finger and the next one already starts to lift. The first time the deck
 * comes into view the top card nudges once, to show it can be swiped. Reduced
 * motion: plain swaps. Page scrolling still works (only sideways drags move cards).
 */
function Deck({ cards }: { cards: Card[] }) {
  const n = cards.length;
  const [order, setOrder] = useState(() => cards.map((_, i) => i));
  const reduced = !!useReducedMotion();
  const topX = useMotionValue(0);
  // 0..1: how far the top card has been pulled; lifts the next card with it.
  const pull = useTransform(topX, (v) => Math.min(1, Math.abs(v) / 160));
  const busy = useRef(false);
  const dragged = useRef(false);
  const stack = useRef<HTMLDivElement>(null);
  const seen = useInView(stack, { once: true, amount: 0.6 });
  const previous = useLandingTranslation("Previous card");
  const next = useLandingTranslation("Next card");
  const deckLabel = useLandingTranslation("What we do, swipe the cards");

  // A different set of cards (signed in as someone else) starts a fresh deck.
  const key = cards.map((c) => c.title).join("|");
  const [deckKey, setDeckKey] = useState(key);
  if (deckKey !== key) { setDeckKey(key); setOrder(cards.map((_, i) => i)); }

  // The one-time nudge that says "swipe me".
  useEffect(() => {
    if (!seen || reduced || n < 2) return;
    const a = animate(topX, [0, -54, 18, 0], { duration: 1.2, delay: 0.35, ease: "easeInOut" });
    return () => a.stop();
  }, [seen, reduced, n, topX]);

  const away = () => (typeof window === "undefined" ? 500 : window.innerWidth + 80);

  /** The top card leaves toward `dir` and goes to the back. */
  const flick = (dir: 1 | -1) => {
    if (busy.current || n < 2) return;
    busy.current = true;
    const done = () => { setOrder((o) => [...o.slice(1), o[0]]); topX.set(0); busy.current = false; };
    if (reduced) return done();
    animate(topX, dir * away(), { duration: 0.38, ease: [0.4, 0, 0.2, 1] }).then(done);
  };
  /** The back card comes in from the left to the front. */
  const back = () => {
    if (busy.current || n < 2) return;
    setOrder((o) => [o[n - 1], ...o.slice(0, n - 1)]);
    if (reduced) return;
    busy.current = true;
    topX.set(-away());
    animate(topX, 0, { ...SETTLE }).then(() => { busy.current = false; });
  };

  const top = order[0];
  return (
    <div className={s.deck} role="region" aria-roledescription="carousel" aria-label={deckLabel}>
      <div ref={stack} className={s.deckStack}>
        {order.map((ci, p) => (
          <DeckCard key={cards[ci].title} c={cards[ci]} p={p} n={n} topX={topX} pull={pull} reduced={reduced}
            dragged={dragged}
            onRelease={(dx, vx) => {
              if (Math.abs(dx) > FLICK_PX || Math.abs(vx) > FLICK_SPEED) flick(dx > 0 ? 1 : -1);
              else animate(topX, 0, SETTLE);
            }} />
        ))}
        <SwipeHint />
      </div>
      <div className={s.deckNav}>
        <button type="button" aria-label={previous} onClick={back}><ChevronLeft size={20} aria-hidden="true" /></button>
        <span className={s.deckDots} aria-hidden="true">
          {cards.map((c, i) => <span key={c.title} data-on={i === top || undefined} />)}
        </span>
        <button type="button" aria-label={next} onClick={() => flick(-1)}><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      <p className="sr-only" aria-live="polite">{top + 1} / {n}</p>
    </div>
  );
}

function DeckCard({ c, p, n, topX, pull, reduced, dragged, onRelease }: {
  c: Card; p: number; n: number; topX: MotionValue<number>; pull: MotionValue<number>; reduced: boolean;
  dragged: React.MutableRefObject<boolean>; onRelease: (dx: number, vx: number) => void;
}) {
  const isTop = p === 0;
  const tilt = useTransform(topX, [-240, 0, 240], [-14, 0, 14]);
  // The card under the top one lifts toward the front as the top one is pulled away.
  const liftScale = useTransform(pull, [0, 1], [1, 1 / 0.94]);
  const liftY = useTransform(pull, [0, 1], [0, -14]);
  // Fanned: each card further back sits lower, smaller and turned a little.
  const place = { y: p * 14, scale: 1 - p * 0.06, rotate: p === 0 ? 0 : p % 2 ? -3.5 : 3 };

  return (
    <motion.div className={s.deckSlot} style={{ zIndex: n - p }} initial={false} animate={place}
      transition={reduced ? { duration: 0 } : SETTLE} aria-hidden={isTop ? undefined : true}>
      <motion.div className={s.deckLift} style={p === 1 ? { scale: liftScale, y: liftY } : undefined}>
        <motion.div className={s.deckDrag} style={isTop ? { x: topX, rotate: tilt } : undefined}
          drag={isTop ? "x" : false} dragMomentum={false} dragElastic={1}
          onDragStart={() => { dragged.current = true; }}
          onDragEnd={(_, info) => { onRelease(info.offset.x, info.velocity.x); setTimeout(() => { dragged.current = false; }, 0); }}
          onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}>
          <CardLink c={c} tabIndex={isTop ? 0 : -1} />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
