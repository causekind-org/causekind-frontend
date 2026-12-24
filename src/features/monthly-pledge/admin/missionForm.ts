import type { MissionAdminDetail, MissionInput, MissionMedia } from "@/lib/api";
import { factsFor } from "../causeFacts";
import { CAUSES, PRESETS } from "../causes";
import { storyFor } from "../causeStories";
import { toMission, type Mission } from "../missionData";

/** The admin form for one mission. Amounts stay text while they are typed. */
export type MissionForm = {
  name: string; slug: string; sortOrder: string; imageAlt: string; photoConsent: boolean;
  headline: string; message: string; whoFor: string; whyMonthly: string;
  amounts: string[];
  prices: { amount: string; text: string }[];
  facts: { figure: string; text: string; source: string; href: string }[];
  gallery: MissionMedia[];
  faqs: { question: string; answer: string }[];
};

export const slugify = (t: string) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
const rupees = (s: string) => Number(s.replace(/\D/g, "")) || 0;

/** A new draft for one of the eight causes, filled with the text its page shows today. */
export function draftFor(slug: string): MissionInput | null {
  const cause = CAUSES.find((c) => c.slug === slug);
  if (!cause) return null;
  const story = storyFor(cause.slug);
  return {
    name: cause.title, slug: cause.slug, sortOrder: CAUSES.indexOf(cause) + 1,
    content: {
      headline: story.headline, message: story.message, whoFor: story.whoBenefits, whyMonthly: story.whyMonthly, amounts: [...PRESETS],
      facts: factsFor(cause.slug).map(({ figure, text, source, href }) => ({ figure, text, source, href })),
    },
  };
}

export function formOf(d: MissionAdminDetail): MissionForm {
  const c = d.content;
  return {
    name: d.name, slug: d.slug, sortOrder: String(d.sortOrder), imageAlt: d.imageAlt ?? "", photoConsent: d.photoConsent,
    headline: c.headline ?? "", message: c.message ?? "", whoFor: c.whoFor ?? "", whyMonthly: c.whyMonthly ?? "",
    amounts: c.amounts.map(String), prices: c.prices.map((p) => ({ amount: p.amount ? String(p.amount) : "", text: p.text ?? "" })),
    facts: c.facts.map((x) => ({ figure: x.figure ?? "", text: x.text ?? "", source: x.source ?? "", href: x.href ?? "" })), gallery: c.gallery,
    faqs: c.faqs.map((x) => ({ question: x.question ?? "", answer: x.answer ?? "" })),
  };
}

/** Nothing is compulsory. Rows left completely empty are dropped; half-filled ones are kept here and left off the page. */
export function inputOf(f: MissionForm, version: number): MissionInput {
  const filled = <T extends object>(rows: T[]) => rows.filter((r) => Object.values(r).some((v) => typeof v === "string" && v.trim() !== ""));
  return {
    name: f.name, slug: f.slug, sortOrder: rupees(f.sortOrder), imageAlt: f.imageAlt, photoConsent: f.photoConsent, version,
    content: {
      headline: f.headline, message: f.message, whoFor: f.whoFor, whyMonthly: f.whyMonthly,
      amounts: f.amounts.map(rupees).filter((n) => n > 0),
      prices: filled(f.prices).map((p) => ({ amount: rupees(p.amount) || null, text: p.text })),
      facts: filled(f.facts), gallery: f.gallery, faqs: filled(f.faqs),
    },
  };
}

/** What donors would see with the form as it is now, saved or not. */
export function previewOf(d: MissionAdminDetail, f: MissionForm): Mission {
  const content = inputOf(f, d.version).content!;
  return toMission({
    slug: f.slug, campaignId: 0, name: f.name, open: d.status === "LIVE" || d.status === "DRAFT", imageUrl: d.imageUrl, imageAlt: f.imageAlt,
    content: { headline: null, message: null, whoFor: null, whyMonthly: null, amounts: [], prices: [], facts: [], gallery: [], faqs: [], ...content },
    raised: d.raised, monthlyDonors: d.activePledges, updates: d.updates,
  });
}

export const MAX_PHOTOS = 6;
export const MAX_VIDEO_MB = 10;
export const MAX_PHOTO_MB = 5;

/** Why a chosen file can't be added, or null. The server checks again. */
export function fileProblem(file: { type: string; size: number }, have: { video: boolean }[], limits: { photos: number; videos: number }): string | null {
  if (file.type.startsWith("video/")) {
    if (limits.videos === 0) return "Only photos can be added here.";
    if (file.type !== "video/mp4") return "Videos must be MP4 files.";
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return `Videos can be up to ${MAX_VIDEO_MB} MB.`;
    return have.filter((m) => m.video).length >= limits.videos ? "One update can have 1 video." : null;
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return "Photos must be JPG, PNG or WebP.";
  if (file.size > MAX_PHOTO_MB * 1024 * 1024) return `Photos can be up to ${MAX_PHOTO_MB} MB each.`;
  return have.filter((m) => !m.video).length >= limits.photos ? `You can add up to ${limits.photos} photos.` : null;
}
