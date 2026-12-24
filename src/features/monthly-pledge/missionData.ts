import type { MissionUpdate, MonthlyMission } from "@/lib/api";
import { DEFAULT_AMOUNT, PRESETS, causeBySlug } from "./causes";
import { storyFor } from "./causeStories";
import { FIELD_PHOTOS } from "./fieldPhotos";

/**
 * What the monthly pledge pages show (owner, 2026-12-24). A mission is written and made live by an admin
 * and has nothing to do with CauseKind Campaigns. Until an admin makes a mission live, donors see nothing of it.
 */
export type Price = { amount: number; text: string };
export type MissionPhoto = { src: string; alt: string; caption: string | null };
export type Mission = {
  slug: string; title: string; image: string | null; imageAlt: string;
  /** open: listed, takes pledges. paused: not listed; its page still opens for the donors already giving. */
  state: "open" | "paused";
  headline: string; message: string; whoFor: string; whyMonthly: string; thanks: string;
  amounts: number[]; prices: Price[]; photos: MissionPhoto[]; faqs: { q: string; a: string }[];
  facts: { figure: string; text: string; source: string | null; href: string | null }[];
  campaignId: number | null; updates: MissionUpdate[];
};

const fieldPhotos = (slug: string): MissionPhoto[] => {
  const c = causeBySlug(slug);
  return c ? (FIELD_PHOTOS[c.slug] ?? []).map((f) => ({ src: f.src, alt: f.alt, caption: f.caption })) : [];
};
const thanksFor = (slug: string) => { const c = causeBySlug(slug); return c ? storyFor(c.slug).thanks : "Thank you for being there every month."; };

/** Everything in the admin form is optional, so a half-filled price, fact or question is left off the page. */
export function toMission(m: MonthlyMission): Mission {
  const c = m.content;
  const photos = c.gallery.filter((g) => g.url && !g.video).map((g) => ({ src: g.url!, alt: g.alt ?? "", caption: g.alt }));
  return {
    slug: m.slug, title: m.name, image: m.imageUrl ?? causeBySlug(m.slug)?.image ?? null, imageAlt: m.imageUrl ? m.imageAlt ?? "" : "",
    state: m.open ? "open" : "paused",
    headline: c.headline ?? m.name, message: c.message ?? "", whoFor: c.whoFor ?? "", whyMonthly: c.whyMonthly ?? "", thanks: thanksFor(m.slug),
    amounts: c.amounts.length ? c.amounts : [...PRESETS], prices: c.prices.flatMap((x) => (x.amount && x.text ? [{ amount: x.amount, text: x.text }] : [])).sort((a, b) => a.amount - b.amount),
    photos: photos.length ? photos : fieldPhotos(m.slug), faqs: c.faqs.flatMap((f) => (f.question && f.answer ? [{ q: f.question, a: f.answer }] : [])),
    facts: c.facts.flatMap((f) => (f.figure && f.text ? [{ figure: f.figure, text: f.text, source: f.source, href: f.href }] : [])),
    campaignId: m.campaignId, updates: m.updates,
  };
}

/** The missions donors are shown, in the admin's order. */
export const liveOnly = (missions: Mission[]): Mission[] => missions.filter((m) => m.state === "open");

/** The amount chosen before the donor touches anything. */
export const firstAmount = (amounts: number[]): number =>
  amounts.includes(DEFAULT_AMOUNT) ? DEFAULT_AMOUNT : amounts[Math.floor(amounts.length / 2)] ?? DEFAULT_AMOUNT;

/** The largest price the amount reaches, or null. Prices are the admin's own; nothing is estimated. */
export const impactFor = (prices: Price[], amount: number | null): Price | null =>
  amount === null ? null : prices.filter((t) => t.amount <= amount).at(-1) ?? null;

export const fmtDay = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;
