import { useTranslations } from "next-intl";

/**
 * Display label for a fixed category ID ("Medical aid", "Education", …).
 *
 * The ID itself is data — it filters requests, looks up CATEGORY_VISUALS, is
 * what forms submit, and the backend validates it — so it is NEVER renamed.
 * Only what people see changes, from messages/<locale>.json →
 * categoryStrip.categories. Since 2026-12-01 the shown names are plain
 * English: "Medical aid" shows as "Medical help", "Livelihood" as
 * "Work & jobs", "Relief" as "Emergency help" (every language has its own).
 *
 * Matching ignores case and spacing, so older spellings stored in data
 * ("Medical Aid", "medical aid") show the new name too. An unknown value is
 * returned exactly as given.
 */
const CATEGORY_KEYS: Record<string, string> = {
  education: "education",
  clothing: "clothing",
  household: "household",
  furniture: "furniture",
  "medical aid": "medicalAid",
  livelihood: "livelihood",
  relief: "relief",
  electronics: "electronics",
  sports: "sports",
};

/** The messages key for a category ID, or null when it isn't one of the nine. */
export function categoryLabelKey(categoryId: string | null | undefined): string | null {
  if (!categoryId) return null;
  return CATEGORY_KEYS[categoryId.trim().toLowerCase().replace(/\s+/g, " ")] ?? null;
}

export function useCategoryLabel(): (categoryId: string) => string {
  const t = useTranslations("categoryStrip.categories");
  return (categoryId: string) => {
    const key = categoryLabelKey(categoryId);
    return key && t.has(key) ? t(key) : categoryId;
  };
}
