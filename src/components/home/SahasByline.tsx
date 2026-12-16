"use client";

import { useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from "framer-motion";
import { SahasLogo } from "@/components/money-donation/SahasLogo";
import { LandingText } from "@/components/LandingTranslation";

/**
 * Phones (< 768px), owner's pick 2026-12-14: "An initiative by Sahas Charitable
 * Trust" as a byline under the header, like a newspaper's. It is there at the top
 * and whenever the visitor scrolls up, and slips away while they scroll down to
 * read, so it is seen on every part of the page without ever covering content.
 * A warm accent band, the logo on a white disc, and a light sheen that crosses it
 * each time it comes back. Desktop keeps SahasInitiativeBadge.
 */
export function SahasByline() {
  const { scrollY } = useScroll();
  const reduced = !!useReducedMotion();
  const [shown, setShown] = useState(true);
  const [pass, setPass] = useState(0);
  const last = useRef(0);

  useMotionValueEvent(scrollY, "change", (y) => {
    const d = y - last.current;
    if (Math.abs(d) < 6) return;
    const next = d < 0 || y < 80;
    if (next && !shown) setPass((p) => p + 1); // a fresh sheen each time it returns
    setShown(next);
    last.current = y;
  });

  return (
    <motion.aside aria-label="An initiative by Sahas Charitable Trust"
      className="fixed inset-x-0 z-30 overflow-hidden border-b bg-[color-mix(in_srgb,var(--ck-role-accent,#b04a15)_13%,#fffaf3)] md:hidden dark:bg-[color-mix(in_srgb,var(--ck-role-accent,#b04a15)_24%,#15100c)]"
      style={{ top: "var(--ck-nav-h, 56px)", borderColor: "color-mix(in srgb, var(--ck-role-accent, #b04a15) 28%, transparent)" }}
      initial={false} animate={{ y: shown ? 0 : -40, opacity: shown ? 1 : 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
      <div className="relative flex h-9 items-center justify-center gap-2.5 px-4 text-[12.5px] font-semibold text-stone-700 dark:text-stone-200">
        <span className="grid size-[24px] shrink-0 place-items-center rounded-full bg-white shadow-[0_2px_6px_rgb(60_30_10/0.18)]">
          <SahasLogo size={18} />
        </span>
        <span>
          <LandingText>An initiative by</LandingText>{" "}
          <b className="font-extrabold" style={{ color: "var(--ck-role-accent, #b04a15)" }}>Sahas Charitable Trust</b>
        </span>
        {!reduced && (
          <motion.span key={pass} aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
            initial={{ x: "-120%" }} animate={{ x: "380%" }} transition={{ duration: 1.4, delay: 0.25, ease: "easeInOut" }} />
        )}
      </div>
    </motion.aside>
  );
}
