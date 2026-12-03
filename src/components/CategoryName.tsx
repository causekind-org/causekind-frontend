"use client";

import { useTranslations } from "next-intl";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { categoryLabelKey } from "@/lib/categoryLabel";

/**
 * Shows a category to people. One of the nine in-kind categories gets its
 * plain, translated name ("Medical aid" → "Medical help"); anything else
 * (a free-text or campaign category) falls back to machine translation, the
 * way these spots rendered it before. The stored ID is never changed.
 */
export function CategoryName({ id }: { id: string | null | undefined }) {
  const t = useTranslations("categoryStrip.categories");
  if (!id) return null;
  const key = categoryLabelKey(id);
  if (key && t.has(key)) return <>{t(key)}</>;
  return <TranslatedText text={id} />;
}
