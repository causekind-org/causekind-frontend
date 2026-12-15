"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, ReceiptText, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import type { SahasCampaignDetail } from "@/lib/api";
import { quickAmountsOf } from "@/features/sahas/SahasDonateForm";

/**
 * Pick an amount on the campaign page, then Donate opens the donate form with it filled in
 * (owner, 2026-12-15), as on fundraisers. Green "secure" palette, like every payment step.
 * Only amounts the donate form accepts are offered; tapping the picked one again clears it.
 */
export function SahasQuickDonate({ data }: { data: SahasCampaignDetail }) {
  const ui = useUiText();
  const quick = quickAmountsOf(data).slice(0, 6);
  const [pick, setPick] = useState<number | null>(quick[0] ?? null);
  const chosen = pick != null && quick.includes(pick) ? pick : null;
  const slug = data.card.slug;

  return (
    <div className="flex flex-col gap-3">
      {quick.length > 0 && (
        <div className={`grid gap-2 ${quick.length % 3 === 0 ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
          {quick.map((a) => (
            <button key={a} type="button" aria-pressed={chosen === a} onClick={() => setPick(chosen === a ? null : a)}
              className={`relative isolate min-h-[48px] cursor-pointer rounded-xl border-[1.5px] bg-transparent text-[15px] font-extrabold tabular-nums transition-colors ${chosen === a ? "border-[#1e6b50] text-white" : "border-[#D9C9B8] text-[#1F140D] hover:border-[#8cc7a7] dark:border-zinc-700 dark:text-stone-100"}`}>
              {chosen === a && <motion.span layoutId={`sahas-quick-${slug}`} aria-hidden className="absolute -inset-[1.5px] -z-10 rounded-xl bg-[#1e6b50]" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              ₹{a.toLocaleString("en-IN")}
            </button>
          ))}
        </div>
      )}
      <Link href={`/sahas/${slug}/donate${chosen ? `?amount=${chosen}` : ""}`}
        className="group flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[#1e6b50] px-5 text-base font-extrabold text-white no-underline shadow-[0_14px_26px_-14px_rgba(30,107,80,.85)] transition-colors hover:bg-[#175a43]">
        {chosen ? <>{ui("Donate")} ₹{chosen.toLocaleString("en-IN")}</> : <UiText>Donate money</UiText>}
        <ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
      </Link>
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#e9f3ec] px-2 py-3 text-center text-[11.5px] font-semibold leading-tight text-[#1F140D] dark:bg-[#183a2d] dark:text-stone-100">
        <span className="flex flex-col items-center gap-1"><ShieldCheck size={19} aria-hidden className="text-[#1e6b50]" /><UiText>Secured by Razorpay</UiText></span>
        <span className="flex flex-col items-center gap-1"><BadgeCheck size={19} aria-hidden className="text-[#1e6b50]" /><UiText>Run by Sahas Charitable Trust</UiText></span>
        <span className="flex flex-col items-center gap-1"><ReceiptText size={19} aria-hidden className="text-[#1e6b50]" /><UiText>80G receipt available</UiText></span>
      </div>
    </div>
  );
}
