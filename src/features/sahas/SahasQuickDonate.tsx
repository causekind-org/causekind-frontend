"use client";

import { ArrowRight, BadgeCheck, HandHeart, ReceiptText, Share2, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { UiText, useUiText } from "@/components/UiText";
import styles from "./SahasCampaignPoster.module.css";
import { MAIN_DONATE_ID } from "@/features/sahas/SahasCampaignSections";
import { useCampaignKind } from "@/features/sahas/campaignKind";

export function SahasQuickDonate({ href, onShare }: { href: string; onShare: () => void }) {
  const ui = useUiText();
  const kind = useCampaignKind();
  return (
    <div className="flex flex-col gap-3">
      <div className={styles.actions}>
        <Link id={MAIN_DONATE_ID} href={href}
          className="group flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#b04a15] px-5 py-3 text-center text-base font-extrabold text-white no-underline shadow-md transition-colors hover:bg-[#9a3f10] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b04a15] active:bg-[#83360e] dark:focus-visible:outline-[#f0954f]">
          <HandHeart size={22} aria-hidden className="shrink-0 lg:hidden" />
          <UiText>Donate Now</UiText>
          <ArrowRight size={18} aria-hidden className="hidden shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 rtl:rotate-180 lg:block" />
        </Link>
        <button type="button" aria-label={ui("Share this campaign")} onClick={onShare} className="grid shrink-0 place-items-center border lg:hidden">
          <Share2 size={21} aria-hidden />
        </button>
      </div>
      <div className={`grid ${kind.trustReceipt ? "grid-cols-3" : "grid-cols-2"} gap-1.5 rounded-2xl bg-[#fbefe4] px-2 py-3 text-center text-[11.5px] font-semibold leading-tight text-[#1F140D] dark:bg-[#2e1d14] dark:text-stone-100`}>
        <span className="flex flex-col items-center gap-1"><ShieldCheck size={19} aria-hidden className="text-[#e07032]" /><UiText>Secured by Razorpay</UiText></span>
        <span className="flex flex-col items-center gap-1"><BadgeCheck size={19} aria-hidden className="text-[#e07032]" /><UiText>{kind.trustRun}</UiText></span>
        {kind.trustReceipt && <span className="flex flex-col items-center gap-1"><ReceiptText size={19} aria-hidden className="text-[#e07032]" /><UiText>{kind.trustReceipt}</UiText></span>}
      </div>
    </div>
  );
}
