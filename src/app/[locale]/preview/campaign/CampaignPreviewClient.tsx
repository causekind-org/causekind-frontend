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
  const [blocked, setBlocked] = useState(false);
  // A preview must not navigate: Donate Now and every other link stay put, with a short note.
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout>;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      setBlocked(true);
      clearTimeout(hide);
      hide = setTimeout(() => setBlocked(false), 2200);
    };
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clearTimeout(hide); };
  }, []);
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
  return (
    <PreviewEditProvider value={edit}>
      <SahasCampaignPoster data={data} locale={locale} mobile />
      {blocked && <p role="status" className="fixed inset-x-4 bottom-4 z-[200] m-0 rounded-xl bg-stone-900/90 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg">Buttons and links don&apos;t open in the preview.</p>}
    </PreviewEditProvider>
  );
}
