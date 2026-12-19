"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import type { SahasCampaignDetail } from "@/lib/api";
import { SahasCampaignPoster } from "@/features/sahas/SahasCampaignPoster";
import { PREVIEW_MESSAGE } from "@/features/sahas/campaignPreview";

/**
 * Shown inside the admin form's phone frame (owner, 2026-12-19): the real campaign page in its
 * phone layout, drawn from whatever the form holds right now, sent by the admin page (same site
 * only). Nothing is fetched or saved here.
 */
export default function CampaignPreviewClient() {
  const locale = useLocale();
  const [data, setData] = useState<SahasCampaignDetail | null>(null);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== PREVIEW_MESSAGE) return;
      setData(e.data.data as SahasCampaignDetail);
    };
    window.addEventListener("message", onMessage);
    // Ask the admin page for the current form, now that this frame is listening.
    window.parent?.postMessage({ type: `${PREVIEW_MESSAGE}:ready` }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  if (!data) return <p className="p-6 text-sm text-stone-500">Loading preview…</p>;
  return <SahasCampaignPoster data={data} locale={locale} mobile />;
}
