"use client";

import { useEffect, useState, type RefObject } from "react";
import { LandingText } from "@/components/LandingTranslation";
import { inr } from "./causes";
import p from "./pledgeSite.module.css";

/**
 * Phones and tablets: the pledge button stays at the bottom of the screen. It steps aside while the
 * summary card, which has the same button, is on screen. Desktop keeps that card in view instead.
 */
export function PledgeBar({ card, title, total, onPledge }: { card: RefObject<HTMLElement | null>; title: string; total: number; onPledge: () => void }) {
  const [cardSeen, setCardSeen] = useState(false);
  useEffect(() => {
    const el = card.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setCardSeen(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [card]);
  return (
    <div className={p.bar} data-on={!cardSeen}>
      <span>
        <b>{total > 0 ? <>{inr(total)} <LandingText>a month</LandingText></> : <LandingText>Monthly pledge</LandingText>}</b>
        <small><LandingText>{title}</LandingText></small>
      </span>
      <button type="button" onClick={onPledge}><LandingText>Donate monthly</LandingText></button>
    </div>
  );
}
