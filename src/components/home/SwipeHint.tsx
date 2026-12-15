"use client";

/*
 * Phones: a hint on sections you use by touch (owner's pick, 2026-12-14:
 * the "pointer bubble" of six styles). A tutorial hand in a white circle swings
 * side to side (swipe) or presses (tap), with "Swipe to see more" / "Tap to see
 * the next" under it.
 *
 * Put it as the last child of the swipe/tap area; the area must be
 * position: relative. While the area is half on screen it shows for 3 s every 2 s,
 * pauses while the visitor touches the area (back 3 s after the last touch), and never blocks touches
 * (pointer-events: none). It sits above every card in the area (the Open needs
 * coverflow stacks its tickets up to z-index 100). Phones only; none with reduced motion.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { Pointer } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";

const SHOW_MS = 3000;
/** Pause between showings while the area stays on screen. */
const GAP_MS = 2000;
/** After a touch of the area, how long until the hint loops again. */
const AFTER_TOUCH_MS = 3000;

export function SwipeHint({ kind = "swipe" }: { kind?: "swipe" | "tap" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  const reduced = !!useReducedMotion();
  const [on, setOn] = useState(false);

  // While the area is on screen (owner, 2026-12-14): show SHOW_MS, hide GAP_MS,
  // again. A touch of the area hides it at once and pauses it; it comes back
  // AFTER_TOUCH_MS after the last touch (owner: it should keep showing after a swipe).
  useEffect(() => {
    if (!inView || reduced) { setOn(false); return; }
    const area = ref.current?.parentElement;
    let t = 0, live = true;
    const show = () => { if (!live) return; setOn(true); t = window.setTimeout(hide, SHOW_MS); };
    const hide = () => { setOn(false); if (live) t = window.setTimeout(show, GAP_MS); };
    const touched = () => { window.clearTimeout(t); setOn(false); t = window.setTimeout(show, AFTER_TOUCH_MS); };
    t = window.setTimeout(show, 500);
    area?.addEventListener("pointerdown", touched);
    return () => { live = false; window.clearTimeout(t); area?.removeEventListener("pointerdown", touched); setOn(false); };
  }, [inView, reduced]);

  const swipe = kind === "swipe";
  return (
    <span ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-[300] md:hidden">
      <AnimatePresence>
        {on && (
          <motion.span className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-1.5"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
            <motion.span className="grid size-14 place-items-center rounded-full bg-white text-[var(--ck-role-accent,#b04a15)] shadow-[0_12px_28px_-10px_rgb(40_25_10/0.55)]"
              animate={swipe ? { x: [-26, 26, -26], rotate: [-10, 10, -10] } : { scale: [1, 0.86, 1] }}
              transition={{ duration: swipe ? 1.6 : 0.9, repeat: Infinity, ease: "easeInOut" }}>
              <Pointer className="size-7" strokeWidth={1.8} />
            </motion.span>
            <span className="rounded-full bg-white/90 px-3 py-1 text-[12px] font-bold text-stone-800 shadow-sm">
              <LandingText>{swipe ? "Swipe to see more" : "Tap to see the next"}</LandingText>
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  );
}
