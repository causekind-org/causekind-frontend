"use client";

import { motion } from "framer-motion";
import { Repeat } from "lucide-react";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";

const spring = { type: "spring" as const, stiffness: 480, damping: 36 };

/**
 * One-time / monthly choice on the home Donate card (owner's pick of five,
 * 2026-12-14): a segmented pill, "One-time | Monthly", with a white thumb that
 * slides to the picked half. One line at every width.
 */
export function OftenSwitch({ monthly, onPick }: { monthly: boolean; onPick: (m: boolean) => void }) {
  const label = useLandingTranslation("Give every month");
  return (
    <div role="radiogroup" aria-label={label} className="relative mx-auto grid w-full max-w-[320px] grid-cols-2 rounded-full bg-stone-900/[0.06] p-1 text-[14px] font-bold dark:bg-white/10">
      {[false, true].map((m) => (
        <button key={String(m)} type="button" role="radio" aria-checked={monthly === m} onClick={() => onPick(m)}
          className={`relative z-10 flex min-h-11 items-center justify-center gap-1.5 rounded-full transition-colors ${monthly === m ? "text-stone-900" : "text-stone-500 dark:text-stone-400"}`}>
          {monthly === m && <motion.span layoutId="often-thumb" transition={spring} className="absolute inset-0 -z-10 rounded-full bg-white shadow-[0_4px_14px_-6px_rgb(40_25_10/0.4)]" />}
          {m ? <><Repeat size={15} aria-hidden /><LandingText>Monthly</LandingText></> : <LandingText>One-time</LandingText>}
        </button>
      ))}
    </div>
  );
}
