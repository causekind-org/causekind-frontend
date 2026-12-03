"use client";

import { MapPin, Quote } from "lucide-react";

/**
 * "You are giving to…" card (design 1, owner pick 2026-12-02).
 *
 * <p>Keeps the person's need in view on every step of the offer, so the donor
 * answers each question with them in mind. Shows only what the public request
 * page already shows (title, area, the requester's own words) — never a name,
 * address or anything private. Always the donee's blue: it is *their* card.
 */
export type OfferNeed = {
  title: string;
  city?: string | null;
  description?: string | null;
  reasonCannotBuy?: string | null;
  stillNeeded?: number | null;
  /** "NGO" when an organisation asked. */
  requesterType?: "PERSON" | "NGO";
  organizationName?: string | null;
};

export function OfferNeedCard({ need }: { need: OfferNeed }) {
  const who = need.requesterType === "NGO"
    ? (need.organizationName?.trim() || "An NGO")
    : "Someone near you";
  const words = need.description?.trim() || need.reasonCannotBuy?.trim();

  return (
    <aside
      aria-label="Who you are giving to"
      className="rounded-2xl bg-[#1e3a60] p-5 text-white shadow-sm dark:bg-[#16304f]"
    >
      <p className="text-2xs font-black uppercase tracking-wider text-[#a9cdf5]">You are giving to</p>
      <p className="mt-1 text-lg font-bold" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>{who}</p>
      <p className="mt-1 text-sm text-[#d6e4f5]">
        They need: <b className="text-white">{need.title}</b>
        {need.stillNeeded != null && need.stillNeeded > 1 && <> · {need.stillNeeded} still needed</>}
      </p>
      {need.city && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-[#a9cdf5]">
          <MapPin className="h-3.5 w-3.5" aria-hidden /> {need.city}
        </p>
      )}
      {words && (
        <blockquote className="mt-4 border-t border-white/15 pt-3 text-sm leading-relaxed text-[#e6eef8]">
          <Quote className="mb-1 h-4 w-4 text-[#a9cdf5]" aria-hidden />
          <span className="line-clamp-6 [overflow-wrap:anywhere]">{words}</span>
          <span className="mt-1 block text-2xs text-[#a9cdf5]">In their own words</span>
        </blockquote>
      )}
      <p className="mt-4 text-2xs text-[#a9cdf5]">Keep this in mind as you answer. Our team checks every offer.</p>
    </aside>
  );
}
