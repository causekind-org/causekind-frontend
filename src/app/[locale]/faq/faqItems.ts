/**
 * The /faq questions, stored once and tagged with their tab. The text lives in
 * messages/en.json under `faq.item{n}Q` / `faq.item{n}A` (other locales fall
 * back to English). "All" renders the whole list; each other tab filters it.
 * The category is only for tabs and is never shown on the page.
 */
export type FaqCategory = "trust" | "giving" | "money" | "ngo";

const CATEGORIES: FaqCategory[] = [
  "trust", "trust", "trust", "trust", "trust",
  "giving", "giving", "giving", "giving", "giving", "giving", "giving", "giving",
  "money", "money", "money", "money", "money", "money", "money",
  "ngo", "ngo", "ngo", "ngo", "ngo", "ngo",
  // 27 onwards: added later, so the numbers above keep their messages.
  "giving", "giving", "trust", "giving", "giving", "giving", "giving", "giving", "money",
];

/** Grouped by category, so later additions sit beside their own topic under "All". */
const CATEGORY_ORDER: readonly FaqCategory[] = ["trust", "giving", "money", "ngo"];

export const FAQ_ITEMS: readonly { category: FaqCategory; q: string; a: string }[] = CATEGORIES.map((category, i) => ({
  category,
  q: `item${i + 1}Q`,
  a: `item${i + 1}A`,
})).sort((x, y) => CATEGORY_ORDER.indexOf(x.category) - CATEGORY_ORDER.indexOf(y.category));

/**
 * Answers that end with a "learn more" link, keyed by the answer's message key.
 * The label is a key under `faq` (English; other languages translate it).
 */
export const FAQ_LINKS: Readonly<Record<string, { href: string; label: string }>> = {
  item19A: { href: "/blog/qr-codes-impact-certificates-and-the-future-of-verified-giving", label: "certificateGuideLink" },
  // The city donor guides are listed on /requests, under the request list.
  item13A: { href: "/requests", label: "cityGuidesLink" },
  item34A: { href: "/blog/how-to-erase-personal-data-before-donation-india", label: "eraseDataGuideLink" },
};

/** Tab order on the page. `null` is the "All" tab. */
export const FAQ_TABS: readonly { id: string; category: FaqCategory | null }[] = [
  { id: "all", category: null },
  { id: "trust-safety", category: "trust" },
  { id: "giving-receiving", category: "giving" },
  { id: "money-tracking", category: "money" },
  { id: "ngo-drives", category: "ngo" },
];
