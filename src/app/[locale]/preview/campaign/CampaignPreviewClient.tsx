"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import type { SahasCampaignDetail } from "@/lib/api";
import { SahasCampaignPoster } from "@/features/sahas/SahasCampaignPoster";
import { PREVIEW_MESSAGE } from "@/features/sahas/campaignPreview";
import { PreviewEditProvider, type PreviewField } from "@/features/sahas/previewEdit";

/**
 * Shown inside the admin form's phone frame (owner, 2026-12-19): the real campaign page in its
 * phone layout, drawn from whatever the form holds right now, sent by the admin page (same site
 * only). The title, category, The Need and Where your money goes can be edited here; each edit goes
 * back to the form. Nothing is fetched or saved here.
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
  // Text tapped and changed here goes back to the admin form, which owns the values.
  const edit = (field: PreviewField, value: string) =>
    window.parent?.postMessage({ type: `${PREVIEW_MESSAGE}:edit`, field, value }, window.location.origin);
  return <PreviewEditProvider value={edit}><SahasCampaignPoster data={data} locale={locale} mobile /></PreviewEditProvider>;
}
