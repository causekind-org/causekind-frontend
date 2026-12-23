"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import type { SahasCampaignDetail } from "@/lib/api";
import { SahasCampaignPoster } from "@/features/sahas/SahasCampaignPoster";
import { SahasDonateForm } from "@/features/sahas/SahasDonateForm";
import { PREVIEW_MESSAGE } from "@/features/sahas/campaignPreview";
import { PreviewEditProvider, type PreviewField } from "@/features/sahas/previewEdit";

/**
 * Shown inside the admin form's phone frame (owner, 2026-12-19): the real campaign page in its
 * phone layout, drawn from whatever the form holds right now, sent by the admin page (same site
 * only). The title, category, The Need and Where your money goes can be edited here; each edit goes
 * back to the form. Donate Now opens the payment page here, where the amount cards can be edited
 * too. Nothing is saved or paid here.
 */
export default function CampaignPreviewClient() {
  const locale = useLocale();
  const [data, setData] = useState<SahasCampaignDetail | null>(null);
  const [editAmounts, setEditAmounts] = useState(false);
  const [donate, setDonate] = useState(false);
  // A preview never leaves itself: a donate link shows the payment page here (owner, 2026-12-19),
  // and every other link does nothing.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      if (/\/donate(?:[?#]|$)/.test(link.getAttribute("href") ?? "")) {
        setDonate(true);
        window.scrollTo(0, 0);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.type !== PREVIEW_MESSAGE) return;
      setData(e.data.data as SahasCampaignDetail);
      setEditAmounts(e.data.editAmounts === true);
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
      {donate ? <>
        <button type="button" onClick={() => { setDonate(false); window.scrollTo(0, 0); }}
          className="sticky top-0 z-[60] w-full bg-stone-900 px-4 py-2.5 text-start text-sm font-semibold text-white">
          ← Back to the campaign page
        </button>
        {/* The amount cards are edited here only where the form can keep them (the Page content tab). */}
        <PreviewEditProvider value={editAmounts ? edit : null}>
          <SahasDonateForm slug={data.card.slug} preview={data} />
        </PreviewEditProvider>
      </> : <SahasCampaignPoster data={data} locale={locale} mobile />}
    </PreviewEditProvider>
  );
}
