import type { SahasCampaignCard, SahasCampaignDetail, SahasPageMedia, SahasUpdate } from "@/lib/api";
import { CAUSES, campaignLeft, categoryCause, pledgeTargets, type CauseSlug, type PledgeCause } from "./causes";
import type { MonthlyCampaigns } from "./useMonthlyCampaigns";

/**
 * Live figures for the monthly pledge screens (redesign, 2026-12-22). Everything here comes from the
 * public Sahas campaign API; nothing is estimated. A figure the API does not give is null, and the
 * screens leave it out rather than show a guess.
 */
export type CauseMission = {
  cause: PledgeCause;
  /** Open money campaigns of this cause; with `fallback`, the open campaigns of every cause. */
  campaigns: SahasCampaignCard[];
  fallback: boolean;
  raised: number | null;
  target: number | null;
  /** 0–100, or null when no campaign of this cause has a target. */
  pct: number | null;
  /** Confirmed donations across the cause's own campaigns; null when no campaign shows its donor list. */
  donors: number | null;
};

export function causeMission(slug: CauseSlug, data: MonthlyCampaigns): CauseMission {
  const cause = CAUSES.find((c) => c.slug === slug) ?? CAUSES[0];
  const t = pledgeTargets(cause.slug, data.campaigns, data.categories);
  // A fallback cause borrows other causes' campaigns: their progress is not this cause's, so none is shown.
  const own = t.fallback ? [] : t.list;
  const withTarget = own.filter((c) => (c.targetAmount ?? 0) > 0);
  const target = withTarget.length ? withTarget.reduce((n, c) => n + (c.targetAmount ?? 0), 0) : null;
  const raised = withTarget.length ? withTarget.reduce((n, c) => n + (c.amountRaised ?? 0), 0) : null;
  const pct = target ? Math.min(100, Math.round(((raised ?? 0) / target) * 100)) : null;
  const counts = own.map((c) => data.details[c.slug]?.donors?.count).filter((n): n is number => typeof n === "number");
  return { cause, campaigns: t.list, fallback: t.fallback, raised, target, pct, donors: counts.length ? counts.reduce((a, b) => a + b, 0) : null };
}

/** This cause's own campaign that has already reached its goal, so the page can say so instead of only "none open". */
export function fundedCampaign(slug: CauseSlug, data: MonthlyCampaigns): SahasCampaignCard | null {
  return data.campaigns.find((c) => campaignLeft(c) === 0 && categoryCause(data.categories[c.slug] ?? null) === slug) ?? null;
}

/** The campaign a pledge of `amount` goes to: the first with room for it, as the checkout picks. */
export function campaignFor(list: SahasCampaignCard[], amount: number | null): SahasCampaignCard | null {
  const fits = (c: SahasCampaignCard) => { const l = campaignLeft(c); return l === null || amount === null || amount <= l; };
  return list.find(fits) ?? list[0] ?? null;
}

/** Causes with a campaign of their own first, so the hero's four chips are the ones that can be followed. */
export function heroCauses(data: MonthlyCampaigns | null, n = 4): PledgeCause[] {
  if (!data) return CAUSES.slice(0, n);
  const own = CAUSES.filter((c) => !pledgeTargets(c.slug, data.campaigns, data.categories).fallback);
  return [...own, ...CAUSES.filter((c) => !own.includes(c))].slice(0, n);
}

const digits = (s: string | null | undefined) => {
  const m = (s ?? "").replace(/[,\s]/g, "").match(/\d+/);
  return m ? Number(m[0]) : null;
};

/**
 * What an amount does, in the campaign's own words: the largest "how you can help" tier the admin
 * wrote that the amount reaches. Null when the campaign lists none, so no number is ever invented.
 */
export function impactFor(detail: SahasCampaignDetail | null | undefined, amount: number | null): { amount: number; text: string } | null {
  if (!detail?.page?.tiers || amount === null) return null;
  const tiers = detail.page.tiers
    .map((t) => ({ amount: digits(t.amount), text: (t.text ?? "").trim() }))
    .filter((t): t is { amount: number; text: string } => t.amount !== null && t.amount > 0 && t.text !== "")
    .sort((a, b) => b.amount - a.amount);
  return tiers.find((t) => t.amount <= amount) ?? null;
}

/** "₹1.26L" from 1 lakh up, else "₹45,000". */
export function shortInr(n: number): string {
  if (n >= 100000) return `₹${(n / 100000).toFixed(2).replace(/\.?0+$/, "")}L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export const fmtDay = (iso: string | null | undefined, year = true) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : null;

/** Published updates, newest first. */
export function updatesOf(detail: SahasCampaignDetail | null | undefined): SahasUpdate[] {
  return [...(detail?.updates ?? [])].filter((u) => u.publishedAt)
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

/** Gallery pictures that have a url, across the given details, in order. */
export function photosOf(details: (SahasCampaignDetail | null | undefined)[]): SahasPageMedia[] {
  return details.flatMap((d) => d?.page?.gallery ?? []).filter((m) => !!m.url);
}

