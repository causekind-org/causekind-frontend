"use client";

import { useEffect, useRef, useState } from "react";
import { sahasAdmin, type SahasAdminDetail, type SahasCampaignDetail, type SahasPageContent, type SahasUpsert } from "@/lib/api";

/** The message the admin page sends to its phone preview frame. */
export const PREVIEW_MESSAGE = "ck-campaign-preview";
const EDITABLE = ["title", "category", "description", "summary"] as const;
/** The same limits as the form fields. */
/** A Details form field the phone can edit. */
export type DetailField = (typeof EDITABLE)[number];
const LIMITS: Record<DetailField, number> = { title: 120, category: 80, description: 5000, summary: 300 };

const EMPTY_PAGE: SahasPageContent = {
  heroBadge: null, heroStats: null, showDonors: true, proofEyebrow: null, proofTitle: null, proofIntro: null, stats: null,
  gallery: null, videosTitle: null, videos: null, helpTitle: null, tiers: null, helpNote: null,
  trustTitle: null, trustSubtitle: null, trust: null, trustClosing: null,
  moreTitle: null, moreSubtitle: null, showFundraisers: null, moreCards: null,
  shareTitle: null, shareSubtitle: null, shareText: null, faqTitle: null, faqs: null,
};

/** The campaign as the public page would get it, from the saved campaign plus the unsaved form edits. */
export function previewData(d: SahasAdminDetail, f: SahasUpsert, page: SahasPageContent | null): SahasCampaignDetail {
  const v = <K extends keyof SahasUpsert>(k: K) => (k in f ? f[k] : (d as unknown as SahasUpsert)[k]);
  const str = (k: keyof SahasUpsert) => ((v(k) as string | undefined) ?? "").trim() || null;
  const unit = Number(v("donationUnitAmount") ?? 0);
  const min = Number(v("minDonationAmount") ?? 0);
  const description = str("description");
  return {
    card: {
      slug: str("slug") ?? "preview", title: str("title") ?? "Your campaign title", summary: str("summary"),
      city: str("city"), state: str("state"), imageUrl: d.imageUrl, coverAltText: str("coverAltText"),
      collectsItems: Boolean(v("collectsItems")), collectsMoney: Boolean(v("collectsMoney")),
      targetAmount: (v("targetAmount") as number | undefined) ?? null, amountRaised: d.amountRaised ?? 0,
      startDate: str("startDate"), endDate: str("endDate"), phase: "OPEN", featured: Boolean(v("featured")),
      description, moneyOpen: true, donationUnitAmount: unit > 0 ? unit : null, minDonationAmount: min > 0 ? min : null,
    },
    description, category: str("category"), updatedAt: "", items: [], updates: [], outcome: null,
    moneyOpen: true, campaignId: d.id, page: { ...EMPTY_PAGE, ...(page ?? {}) }, donors: { count: 0, top: [], recent: [] },
  };
}

/**
 * The phone preview beside the admin form (owner, 2026-12-19): the real campaign page in its phone
 * layout, inside a 390px frame scaled to fit, updated as the form changes. It loads the campaign's
 * page content once so its sections show too.
 */
export function CampaignPhonePreview({ d, f, onEdit, page: livePage, onEditTier, onEditAmounts }: {
  d: SahasAdminDetail; f: SahasUpsert; onEdit?: (field: DetailField, value: string) => void;
  /** The Page content tab's unsaved sections; without it the saved ones are loaded. */
  page?: SahasPageContent;
  /** An amount card edited in the phone: its row and part, or row -1 for a new card. */
  onEditTier?: (row: number, key: "amount" | "text" | "remove", value: string) => void;
  /** The payment page's amount cards, edited in the phone's donate view. */
  onEditAmounts?: (amounts: number[]) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [page, setPage] = useState<SahasPageContent | null>(null);
  const data = previewData(d, f, livePage ?? page);
  const json = JSON.stringify(data);

  // The page sections are a nicety: if they can't load, the preview just goes without them.
  useEffect(() => {
    if (livePage) return;
    Promise.resolve().then(() => sahasAdmin.page(d.id)).then((r) => setPage(r.content)).catch(() => {});
  }, [d.id, livePage]);

  // Send the latest form whenever it changes, and when the frame says it's ready.
  useEffect(() => {
    const send = () => frame.current?.contentWindow?.postMessage({ type: PREVIEW_MESSAGE, data: JSON.parse(json), editAmounts: !!onEditAmounts }, window.location.origin);
    send();
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data?.type === `${PREVIEW_MESSAGE}:ready`) send();
      // Text edited in the phone goes into the form, as if typed there.
      if (e.data?.type !== `${PREVIEW_MESSAGE}:edit` || typeof e.data.value !== "string") return;
      const field = String(e.data.field);
      if ((EDITABLE as readonly string[]).includes(field)) onEdit?.(field as DetailField, e.data.value.slice(0, LIMITS[field as DetailField]));
      const tier = /^tier:(\d+):(amount|text|remove)$/.exec(field);
      if (tier) onEditTier?.(Number(tier[1]), tier[2] as "amount" | "text" | "remove", e.data.value.slice(0, tier[2] === "text" ? 300 : 40));
      if (field === "tier:add") onEditTier?.(-1, "amount", "");
      if (field === "amounts") onEditAmounts?.(e.data.value.split(",").map(Number).filter((n: number) => Number.isSafeInteger(n) && n > 0).slice(0, 6));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [json, onEdit, onEditTier, onEditAmounts]);

  return (
    <section className="flex flex-col items-center gap-2 rounded-xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <h3 className="m-0 self-start text-base font-bold">Phone preview</h3>
      <p className="m-0 self-start text-xs text-stone-500">Changes show here as you type. Tap any outlined text in the phone to edit it there{onEditTier ? ", including the amount cards under Impact" : ""}{onEditAmounts ? ". Tap Donate Now to see the payment page and edit its amount cards" : ""}. Nothing is saved or public until you save.</p>
      {/* 390 x 780 phone, shown at 78% so it fits the column. */}
      <div className="relative h-[608px] w-[304px] overflow-hidden rounded-[32px] border-[6px] border-stone-800 bg-white shadow-lg">
        <iframe ref={frame} title="Phone preview of the campaign page" src="/preview/campaign"
          className="absolute left-0 top-0 h-[780px] w-[390px] origin-top-left scale-[0.78] border-0" />
      </div>
    </section>
  );
}
