import type { SahasCampaignCard } from "@/lib/api";

/**
 * Monthly pledge page (owner, 2026-12-14). The visitor picks one of eight causes; the money
 * itself goes to a live Sahas campaign, because monthly autopay (`monthlyGifts.start`) is
 * keyed by campaign. A cause with no open money campaign says so instead of quietly sending
 * the gift somewhere else.
 *
 * To pin a campaign to a cause, set the campaign's category (admin) to the cause title or
 * slug, e.g. "Elderly Care" or "elderly-care". Otherwise campaigns are matched by words in
 * their title and summary.
 */
export type CauseSlug =
  | "child-education" | "healthcare" | "food-hunger" | "elderly-care"
  | "disability-support" | "child-protection" | "homelessness" | "animal-welfare";

export type PledgeCause = {
  slug: CauseSlug;
  title: string;
  blurb: string;
  /** The card photo. Null until the owner supplies the pictures; the card shows a placeholder. */
  image: string | null;
  /** Word starts matched against a campaign's title and summary. */
  words: string[];
};

export const CAUSES: PledgeCause[] = [
  { slug: "child-education", title: "Child Education", image: "/images/monthly-pledge/child-education.webp?v=2026-12-14d",
    blurb: "School fees, books and a steady place to learn, so a child can stay in class.",
    words: ["educat", "school", "student", "study", "studies", "notebook", "book", "stationer", "tuition", "scholar", "learn", "college"] },
  { slug: "healthcare", title: "Healthcare & Medical Support", image: "/images/monthly-pledge/healthcare.webp?v=2026-12-14d",
    blurb: "Medicines, check-ups and treatment for families who cannot afford them.",
    words: ["health", "medic", "hospital", "treatment", "surgery", "clinic", "doctor", "patient", "therapy"] },
  { slug: "food-hunger", title: "Food & Hunger Relief", image: "/images/monthly-pledge/food-hunger.webp?v=2026-12-14d",
    blurb: "Rations and warm meals for families who do not know where the next one comes from.",
    words: ["food", "hunger", "hungry", "meal", "ration", "nutrition", "grocer", "kitchen"] },
  { slug: "elderly-care", title: "Elderly Care", image: "/images/monthly-pledge/elderly-care.webp?v=2026-12-14d",
    blurb: "Care, company and dignity for older people living alone or left behind.",
    words: ["elder", "senior", "old age", "old-age", "aged", "grandparent", "vriddh"] },
  { slug: "disability-support", title: "Disability Support", image: "/images/monthly-pledge/disability-support.webp?v=2026-12-14d",
    blurb: "Aids, therapy and skills that help people with disabilities live on their own terms.",
    words: ["disab", "differently", "wheelchair", "special need", "blind", "deaf", "hearing aid", "prosthe"] },
  { slug: "child-protection", title: "Child Protection & Orphan Care", image: "/images/monthly-pledge/child-protection.webp?v=2026-12-14d",
    blurb: "A safe home, food and care for children without one.",
    words: ["orphan", "child protection", "abandoned", "children's home", "childrens home", "foster", "trafficking", "abuse"] },
  { slug: "homelessness", title: "Homelessness & Poverty Relief", image: "/images/monthly-pledge/homelessness.webp?v=2026-12-14d",
    blurb: "Shelter, blankets and basics for people living on the street.",
    words: ["homeless", "poverty", "shelter", "blanket", "slum", "destitute", "street"] },
  { slug: "animal-welfare", title: "Animal Welfare", image: "/images/monthly-pledge/animal-welfare.webp?v=2026-12-14d",
    blurb: "Food, treatment and care for stray and rescued animals.",
    words: ["animal", "stray", "dog", "cat", "puppies", "puppy", "pet", "veterin", "cattle", "cow", "bird"] },
];

export const PRESETS = [1000, 3000, 5000] as const;
export const DEFAULT_AMOUNT = 3000;
/** "Support CauseKind": a share of the monthly gift, added on top. No "No, thanks" option (owner, 2026-12-14):
 *  a donor who types ₹0 under "Other" is asked once to give 5% instead, and may still say no. */
export const TIP_PERCENTS = [5, 10, 15] as const;
export const DEFAULT_TIP_PERCENT = 5;
/** Whole rupees, rounded to the nearest rupee. */
export const tipFor = (amount: number | null, percent: number) => (amount ? Math.round((amount * percent) / 100) : 0);
/** The backend's monthly limits (MonthlyGiftService.MIN / MAX). */
export const MONTHLY_MIN = 10;
export const MONTHLY_MAX = 100000;

export const causeBySlug = (slug: string | null | undefined): PledgeCause | null =>
  CAUSES.find((c) => c.slug === slug) ?? null;

export const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Whole rupees only; anything else (blank, decimals, letters) is null. */
export function parseAmount(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,7}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n > 0 ? n : null;
}

/** Why an amount can't be pledged, or null when it can. */
export function amountProblem(amount: number | null): string | null {
  if (amount === null) return "Enter a monthly amount.";
  if (amount < MONTHLY_MIN) return "Please enter ₹10 or more.";
  if (amount > MONTHLY_MAX) return "The most you can pledge is ₹1,00,000 a month.";
  return null;
}

export function checkoutHref(cause: CauseSlug, amount: number | null): string {
  // The pledge form lives on the mission page (owner, 2026-12-23); /monthly-pledge/checkout redirects here.
  return amount !== null ? `/monthly-pledge/${cause}?amount=${amount}` : `/monthly-pledge/${cause}`;
}

/** What the campaign still needs; null when it has no target. The backend refuses a monthly gift above it. */
export const campaignLeft = (c: SahasCampaignCard): number | null =>
  c.targetAmount ? Math.max(0, Math.floor(c.targetAmount - (c.amountRaised ?? 0))) : null;

const takesMoney = (c: SahasCampaignCard) => c.collectsMoney && c.moneyOpen && c.phase === "OPEN" && campaignLeft(c) !== 0;
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hits = (text: string, words: string[]) =>
  words.reduce((n, w) => n + (text.match(new RegExp(`\\b${escape(w)}`, "gi"))?.length ?? 0), 0);

/**
 * The open campaigns that serve a cause. A campaign whose category names a cause belongs to
 * that cause only; otherwise it goes to the cause(s) its words match best, so "meals for stray
 * animals" lands in Animal Welfare, not Food.
 */
export function campaignsFor(slug: CauseSlug, campaigns: SahasCampaignCard[], categories: Record<string, string | null> = {}): SahasCampaignCard[] {
  return campaigns.filter(takesMoney).filter((c) => {
    const pinned = categoryCause(categories[c.slug] ?? null);
    if (pinned) return pinned === slug;
    const text = `${c.title} ${c.title} ${c.summary ?? ""}`;
    const scores = CAUSES.map((cause) => hits(text, cause.words));
    const best = Math.max(...scores);
    return best > 0 && scores[CAUSES.findIndex((x) => x.slug === slug)] === best;
  });
}

/** A campaign category that names one of the causes, by title or slug. */
export function categoryCause(category: string | null): CauseSlug | null {
  if (!category) return null;
  const k = category.trim().toLowerCase();
  return CAUSES.find((c) => c.slug === k || c.title.toLowerCase() === k)?.slug ?? null;
}

/** "Street name, area, city" + pincode, inside the backend's 300-character address limit. */
export function billingAddress(address: string, pincode: string): string {
  return `${address.trim().replace(/\s+/g, " ")}, PIN ${pincode.trim()}`.slice(0, 300);
}

export const PINCODE = /^[1-9]\d{5}$/;
export const PHONE = /^(\+?91)?[6-9]\d{9}$/;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

/**
 * Owner (2026-12-14): every cause stays open. A cause with no campaign of its own falls back to
 * all open money campaigns; `fallback` lets the page say plainly where the gift goes.
 */
export function pledgeTargets(slug: CauseSlug, campaigns: SahasCampaignCard[], categories: Record<string, string | null> = {}) {
  const own = campaignsFor(slug, campaigns, categories);
  return own.length ? { list: own, fallback: false } : { list: campaigns.filter(takesMoney), fallback: true };
}
