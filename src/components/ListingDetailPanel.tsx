"use client";

import { serverDate } from "@/lib/serverTime";
import { useEffect } from "react";
import Image from "next/image";
import Link from "@/components/AppLink";
import {
  X, CheckCircle2, AlertCircle, Clock, Circle,
  MapPin, Package, Wrench, Tag, Layers, FileText,
  Truck, CalendarDays, Box, Info, ChevronRight,
} from "lucide-react";
import type { ItemListing, ItemMatch } from "@/lib/api";
import { displayReason, missingInfoLines } from "@/lib/rejectionReason";
import { canWithdrawListing, canDeleteListing } from "@/lib/listingActions";
import { useTranslations } from "next-intl";
import { UiText, useUiText } from "@/components/UiText";
import { CategoryName } from "@/components/CategoryName";

// Translation boundary (handoffs/Translation Coverage Plan.md): this panel's static
// interface copy is translated; everything the donor typed (title, description,
// brand, defects, locality…) and admin-written reasons are shown as written.

// ── Journey phases ────────────────────────────────────────────────────────────
// Stage keys only; the copy is built inside the component (ui() needs literals at
// the call site), see usePhaseCopy().
const PHASES = [
  { key: "DRAFT" },
  { key: "SUBMITTED" },
  { key: "AI_SCREENING" },
  { key: "ELIGIBLE_FOR_MATCHING" },
  { key: "SOFT_RESERVED" },
  { key: "MATCHED" },
  { key: "HANDOVER" },
  { key: "DONATED" },
] as const;
type PhaseKey = (typeof PHASES)[number]["key"];
type PhaseCopy = { label: string; done: string; current: string; upcoming: string; problem?: string; review?: string };

function usePhaseCopy(): Record<PhaseKey, PhaseCopy> {
  const ui = useUiText();
  return {
    DRAFT: {
      label: ui("Draft Created"),
      done: ui("You started your listing."),
      current: ui("Your listing is saved as a draft. Complete all steps and submit."),
      upcoming: ui("Create a listing by clicking List an Item."),
    },
    SUBMITTED: {
      label: ui("Submitted for Review"),
      done: ui("Your listing was submitted to CauseKind."),
      current: ui("Your listing is queued for screening."),
      upcoming: ui("After you submit, it enters our review pipeline."),
    },
    AI_SCREENING: {
      label: ui("AI Safety Check"),
      done: ui("Automated check passed — images and description look good."),
      current: ui("Our automated system is checking your images and description now."),
      upcoming: ui("An automated check verifies the item, images and description match."),
      problem: ui("The automated check flagged an issue with your listing."),
      review: ui("Passed to our team for manual review (usually 24–48 hours)."),
    },
    ELIGIBLE_FOR_MATCHING: {
      label: ui("Live — Matching"),
      done: ui("Your item entered the matching pool."),
      current: ui("Your item is live. The system is scanning for compatible requests."),
      upcoming: ui("Once approved, your item is matched with verified recipient requests."),
    },
    SOFT_RESERVED: {
      label: ui("Match Found — Confirming"),
      done: ui("A match was found and you confirmed availability."),
      current: ui("A potential recipient was identified. We need you to confirm the item is still available."),
      upcoming: ui("When a request matches your item, we ask you to reconfirm availability before the recipient sees it."),
    },
    MATCHED: {
      label: ui("Approved by CauseKind"),
      done: ui("CauseKind admin verified and approved the match."),
      current: ui("Both parties have agreed. Our team is doing a final review."),
      upcoming: ui("After mutual consent, a CauseKind admin does a final check before enabling contact."),
    },
    HANDOVER: {
      label: ui("Handover Hub"),
      done: ui("Delivery was coordinated through the Handover Hub."),
      current: ui("You can now coordinate delivery through the Handover Hub. Use the OTP for verified handover."),
      upcoming: ui("After admin approval, the Handover Hub opens for scheduling, masked communication and OTP-verified delivery."),
    },
    DONATED: {
      label: ui("Donated 🎉"),
      done: ui("Item successfully donated. Your Donation Certificate has been issued."),
      current: ui("Donation verified. Your certificate is being generated."),
      upcoming: ui("After verified handover, your Donation Certificate is issued."),
    },
  };
}

// Map listing status → phase index + variant
type PhaseVariant = "done" | "current" | "problem" | "review" | "upcoming";

/** Codes for the context notes; their copy is translated in the component. */
type ContextCode = "matchFailed" | "needsInfo" | "manualReview" | "paused";

interface PhaseResult {
  state: PhaseVariant;
  contextMessage?: ContextCode;
}

// Once a match exists, its own status is the more reliable signal for phases 5–7
// (listing.status collapses to the ambiguous RESERVED value for the whole handover
// stretch — see [[Decisions and Gotchas]] on the tracker previously stalling at
// "Approved by CauseKind"). Index into PHASES (5=MATCHED, 6=HANDOVER, 7=DONATED).
const MATCH_STATUS_IDX: Record<string, number> = {
  PENDING_APPROVAL: 4,
  AWAITING_DONEE_CONFIRMATION: 5,
  DONEE_ACCEPTED: 5,
  BOTH_PARTIES_ACCEPTED: 6,
  LOGISTICS_CONFIRMED: 6,
  TRANSPORT_DISCUSSION: 6,
  ARRANGEMENT_AGREED: 6,
  PICKUP_SCHEDULED: 6,
  PICKED_UP: 6,
  IN_TRANSIT: 6,
  DELIVERY_ATTEMPTED: 6,
  DELIVERED_PENDING_CONFIRMATION: 6,
  COMPLETED: 7,
  FULFILLED: 7,
};
const MATCH_PROBLEM_STATUSES = new Set(["CANCELLED", "FAILED", "DONOR_REJECTED", "REJECTED"]);

function getPhaseResults(status: string, match?: ItemMatch | null): PhaseResult[] {
  if (match && MATCH_STATUS_IDX[match.status] !== undefined) {
    const idx = MATCH_STATUS_IDX[match.status];
    const isDone = match.status === "COMPLETED" || match.status === "FULFILLED";
    return PHASES.map((_, i) => {
      if (i < idx) return { state: "done" };
      if (i === idx) return { state: isDone ? "done" : "current" };
      return { state: "upcoming" };
    });
  }
  if (match && MATCH_PROBLEM_STATUSES.has(match.status)) {
    return PHASES.map((_, i) => {
      if (i < 5) return { state: "done" };
      if (i === 5) return { state: "problem", contextMessage: "matchFailed" };
      return { state: "upcoming" };
    });
  }
  return getListingOnlyPhaseResults(status);
}

function getListingOnlyPhaseResults(status: string): PhaseResult[] {
  // Special statuses that sit between phases
  if (status === "NEEDS_INFORMATION") {
    return PHASES.map((_, i) => {
      if (i < 2) return { state: "done" };
      if (i === 2) return {
        state: "problem",
        contextMessage: "needsInfo",
      };
      return { state: "upcoming" };
    });
  }

  if (status === "MANUAL_REVIEW") {
    return PHASES.map((_, i) => {
      if (i < 2) return { state: "done" };
      if (i === 2) return {
        state: "review",
        contextMessage: "manualReview",
      };
      return { state: "upcoming" };
    });
  }

  if (status === "PAUSED") {
    return PHASES.map((_, i) => {
      if (i < 3) return { state: "done" };
      if (i === 3) return {
        state: "current",
        contextMessage: "paused",
      };
      return { state: "upcoming" };
    });
  }

  // Normal status → phase index map
  const STATUS_IDX: Record<string, number> = {
    DRAFT: 0,
    SUBMITTED: 1,
    AI_SCREENING: 2,
    ELIGIBLE_FOR_MATCHING: 3,
    AVAILABLE: 3,
    SOFT_RESERVED: 4,
    MATCHED: 5,
    PARTIALLY_DONATED: 6,
    DONATED: 7,
    FULFILLED: 7,
    REJECTED: -1,
    EXPIRED: -1,
    WITHDRAWN: -1,
  };

  const currentIdx = STATUS_IDX[status] ?? -1;

  return PHASES.map((_, i) => {
    if (currentIdx < 0) return { state: "upcoming" };
    if (i < currentIdx) return { state: "done" };
    if (i === currentIdx) return { state: "current" };
    return { state: "upcoming" };
  });
}

// ── Phase icon ────────────────────────────────────────────────────────────────

function PhaseIcon({ state }: { state: PhaseVariant }) {
  if (state === "done")
    return <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />;
  if (state === "current")
    return <div className="w-5 h-5 rounded-full border-2 border-[#1e3a60] bg-[#1e3a60]/10 shrink-0 flex items-center justify-center"><div className="w-2 h-2 rounded-full bg-[#1e3a60] animate-pulse" /></div>;
  if (state === "problem")
    return <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />;
  if (state === "review")
    return <Clock className="w-5 h-5 text-amber-400 shrink-0 animate-spin" style={{ animationDuration: "3s" }} />;
  return <Circle className="w-5 h-5 text-stone-300 dark:text-zinc-600 shrink-0" />;
}

// ── Detail row helper ─────────────────────────────────────────────────────────

function Detail({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex items-start gap-2">
      <Icon className="w-3.5 h-3.5 text-stone-400 mt-0.5 shrink-0" />
      <div>
        <span className="text-3xs text-stone-400 uppercase tracking-wide block">{label}</span>
        <span className="text-xs text-stone-700 dark:text-stone-300 font-medium">{value}</span>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface Props {
  listing: ItemListing | null;
  match?: ItemMatch | null;
  onClose: () => void;
  onAction: (id: number, action: "pause" | "resume" | "withdraw") => Promise<void>;
  onWithdrawPrompt?: (id: number) => void;
  onDelete?: (id: number) => Promise<void>;
  actionLoading: number | null;
}

export function ListingDetailPanel({ listing, match, onClose, onAction, onWithdrawPrompt, onDelete, actionLoading }: Props) {
  const ui = useUiText();
  const t = useTranslations("listingPanel");
  const phaseCopy = usePhaseCopy();
  const contextCopy: Record<ContextCode, string> = {
    matchFailed: ui("This match did not go through. Check your matches for details."),
    needsInfo: ui("Action needed: your listing was flagged for missing or unclear information. Update your listing and resubmit."),
    manualReview: ui("Your listing is being reviewed by our team manually. This usually takes 24–48 hours."),
    paused: ui("Your listing is paused and not visible to the matching engine. Resume it when you're ready."),
  };

  // Lock body scroll while open
  useEffect(() => {
    if (listing) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [listing]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  if (!listing) return null;

  const photos = listing.photoUrls?.length ? listing.photoUrls : [
    listing.imageUrl,
    ...(listing.imageUrls ? listing.imageUrls.split("|") : []),
  ].filter(Boolean) as string[];

  // An item given to the CauseKind centre is never live for matching: after the check, its own page shows the steps.
  const inventory = listing.handoverRoute === "INVENTORY";
  const approved = inventory && ["SOFT_RESERVED", "MATCHED", "PARTIALLY_DONATED", "DONATED"].includes(listing.status);
  const phases = inventory ? PHASES.slice(0, 3) : PHASES;
  const phaseResults = getPhaseResults(listing.status, match);
  const statusMeta: Record<string, { label: string; color: string }> = {
    DRAFT:                 { label: ui("Draft"),            color: "text-stone-500 bg-stone-100 border-stone-300" },
    SUBMITTED:             { label: ui("Under Review"),     color: "text-blue-700 bg-blue-50 border-blue-200" },
    AI_SCREENING:          { label: ui("AI Screening"),     color: "text-blue-700 bg-blue-50 border-blue-200" },
    NEEDS_INFORMATION:     { label: ui("More Info Needed"), color: "text-amber-700 bg-amber-50 border-amber-300" },
    MANUAL_REVIEW:         { label: ui("Manual Review"),    color: "text-amber-700 bg-amber-50 border-amber-300" },
    ELIGIBLE_FOR_MATCHING: { label: ui("Live — Matching"),  color: "text-green-700 bg-green-50 border-green-300" },
    AVAILABLE:             { label: ui("Live — Matching"),  color: "text-green-700 bg-green-50 border-green-300" },
    SOFT_RESERVED:         { label: ui("Match Found"),      color: "text-teal-700 bg-teal-50 border-teal-300" },
    MATCHED:               { label: ui("Matched"),          color: "text-emerald-700 bg-emerald-50 border-emerald-300" },
    PAUSED:                { label: ui("Paused"),           color: "text-stone-600 bg-stone-100 border-stone-300" },
    PARTIALLY_DONATED:     { label: ui("Partially Donated"),color: "text-emerald-700 bg-emerald-50 border-emerald-300" },
    DONATED:               { label: ui("Donated"),          color: "text-emerald-700 bg-emerald-50 border-emerald-300" },
    FULFILLED:             { label: ui("Fulfilled"),        color: "text-emerald-700 bg-emerald-50 border-emerald-300" },
    EXPIRED:               { label: ui("Expired"),          color: "text-red-600 bg-red-50 border-red-300" },
    WITHDRAWN:             { label: ui("Withdrawn"),        color: "text-red-600 bg-red-50 border-red-300" },
    REJECTED:              { label: ui("Rejected"),         color: "text-red-600 bg-red-50 border-red-300" },
  };
  const meta = inventory && listing.status === "SOFT_RESERVED" ? { ...statusMeta.SOFT_RESERVED, label: ui("Approved") } : statusMeta[listing.status] ?? { label: listing.status, color: "text-stone-500 bg-stone-100 border-stone-200" };

  const isNeedsInfo = listing.status === "NEEDS_INFORMATION";
  const isEligible  = listing.status === "ELIGIBLE_FOR_MATCHING" || listing.status === "AVAILABLE";
  const isPaused    = listing.status === "PAUSED";
  const isTerminal  = ["DONATED", "FULFILLED", "REJECTED", "WITHDRAWN", "EXPIRED"].includes(listing.status);

  // Find first context message across phases
  const contextPhase = phaseResults.find(r => r.contextMessage);

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 transition-opacity duration-200"
        onClick={onClose}
      />

      {/* Panel — slides from right on desktop, from bottom on mobile */}
      <div className="fixed z-50 inset-x-0 bottom-0 lg:inset-y-0 lg:right-0 lg:left-auto lg:w-[460px] flex flex-col bg-white dark:bg-zinc-950 shadow-2xl
        rounded-t-2xl lg:rounded-none
        max-h-[92vh] lg:max-h-full
        animate-in slide-in-from-bottom lg:slide-in-from-right duration-300">

        {/* Handle bar (mobile) */}
        <div className="lg:hidden flex justify-center pt-2 pb-1">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-stone-100 dark:border-zinc-800">
          <div className="min-w-0">
            <p className="font-extrabold text-stone-900 dark:text-stone-50 text-base leading-tight truncate">{listing.title}</p>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className={`text-3xs font-bold px-2 py-0.5 rounded-full border ${meta.color}`}>{meta.label}</span>
              {listing.category && <span className="text-3xs text-stone-400"><CategoryName id={listing.category} />{listing.subcategory ? ` · ${listing.subcategory}` : ""}</span>}
              <span className="text-3xs text-stone-400">{t("qty", { count: listing.quantity })}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ui("Close listing details")}
            className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 transition-colors mt-0.5"
          >
            <X className="w-4 h-4 text-stone-500" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body.
            The panel is pinned to bottom-0, but the floating mobile dock sits
            ~92px up from that edge and paints over it — so the last rows were
            unreadable behind the nav. --ck-bottom-chrome is the dock's full
            height (float + safe-area inset + bar) and resolves to 0 at lg,
            where there is no dock and this is a right-hand rail.

            The clearance belongs to whichever element actually touches the
            viewport bottom. When the action bar renders it is a flex sibling
            BELOW this scroller, so it — not this — is the last element, and
            carrying the padding here as well would only add dead space at the
            end of the scroll content while leaving the buttons under the dock. */}
        <div className={`flex-1 overflow-y-auto ${isTerminal ? "pb-[calc(var(--ck-bottom-chrome)+1rem)]" : "pb-4"}`}>

          {/* Photos */}
          {photos.length > 0 && (
            <div className="flex gap-2 px-5 py-3 overflow-x-auto scrollbar-none border-b border-stone-100 dark:border-zinc-800">
              {photos.map((src, i) => (
                <div key={i} className="relative w-24 h-24 shrink-0 rounded-xl overflow-hidden bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700">
                  <Image src={src} alt={t("photoAlt", { n: i + 1 })} fill className="object-cover" unoptimized />
                  {i === 0 && <span className="absolute bottom-1 left-1 text-4xs bg-[#1e3a60] text-white rounded px-1 py-0.5 font-bold"><UiText>MAIN</UiText></span>}
                </div>
              ))}
            </div>
          )}

          {/* ── Journey Timeline ─────────────────────────────────────────── */}
          <div className="px-5 py-4 border-b border-stone-100 dark:border-zinc-800">
            <p className="text-3xs font-black uppercase tracking-widest text-stone-400 mb-4"><UiText>Donation Journey</UiText></p>
            {approved && (
              <Link href={`/inventory-donations/${listing.id}`}
                className="mb-4 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-stone-200 px-4 py-2 text-sm font-bold text-[#1e3a60] hover:bg-stone-50 dark:border-zinc-700 dark:text-blue-200 dark:hover:bg-zinc-800">
                <UiText>See where your item is</UiText> <ChevronRight className="size-4 shrink-0" aria-hidden />
              </Link>
            )}

            <div className="space-y-0">
              {phases.map((phase, i) => {
                const result = phaseResults[i];
                const state = result.state;
                const isDone    = state === "done";
                const isReview = state === "review";
                const isCurrent = state === "current" || isReview;
                const isProblem = state === "problem";
                const isUpcoming = state === "upcoming";
                const isLast = i === phases.length - 1;

                const copy = phaseCopy[phase.key];
                let bodyText = copy.upcoming;
                if (isDone)    bodyText = copy.done;
                if (isCurrent) bodyText = copy.current;
                if (isProblem) bodyText = copy.problem ?? copy.current;
                if (isReview) bodyText = copy.review ?? copy.current;

                return (
                  <div key={phase.key} className="flex gap-3">
                    {/* Connector column */}
                    <div className="flex flex-col items-center">
                      <PhaseIcon state={state} />
                      {!isLast && (
                        <div className={`w-0.5 flex-1 mt-1 mb-1 min-h-[24px] rounded-full ${isDone ? "bg-green-300 dark:bg-green-700" : "bg-stone-200 dark:bg-zinc-700"}`} />
                      )}
                    </div>

                    {/* Content */}
                    <div className={`pb-4 flex-1 min-w-0 ${isLast ? "pb-0" : ""}`}>
                      <p className={`text-sm font-bold leading-tight ${
                        isDone    ? "text-stone-700 dark:text-stone-300" :
                        isReview ? "text-amber-600 dark:text-amber-400" :
                        isCurrent ? "text-[#1e3a60] dark:text-blue-300" :
                        isProblem ? "text-amber-700 dark:text-amber-400" :
                        "text-stone-400 dark:text-zinc-500"
                      }`}>
                        {copy.label}
                        {(isCurrent || isProblem) && (
                          <span className={`ml-2 text-4xs font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full ${
                            isProblem ? "bg-amber-100 text-amber-700 border border-amber-300" :
                            isReview ? "bg-amber-50 text-amber-600 border border-amber-200" :
                            "bg-[#1e3a60]/10 text-[#1e3a60] border border-[#1e3a60]/20"
                          }`}>
                            {isProblem ? ui("Action Needed") : isReview ? ui("In Review") : ui("Now")}
                          </span>
                        )}
                      </p>
                      <p className={`text-xs mt-0.5 leading-relaxed ${
                        isUpcoming ? "text-stone-300 dark:text-zinc-600" : "text-stone-500 dark:text-stone-400"
                      }`}>
                        {bodyText}
                      </p>

                      {/* Handover Hub link — this phase is driven by the match, not the listing */}
                      {phase.key === "HANDOVER" && match && (isCurrent || isDone) && (
                        <Link
                          href={`/matches/${match.id}/handover`}
                          className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#1e3a60] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#162d4a] transition-colors"
                        >
                          <UiText>Go to Handover Hub</UiText> <ChevronRight className="w-3.5 h-3.5" />
                        </Link>
                      )}

                      {/* Context message for this phase */}
                      {result.contextMessage && (
                        <div className={`mt-2 text-xs rounded-lg p-2.5 leading-relaxed font-medium flex items-start gap-1.5 ${
                          isProblem ? "bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800" :
                          "bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800"
                        }`}>
                          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          {contextCopy[result.contextMessage]}
                        </div>
                      )}

                      {/* What still needs doing, on the NEEDS_INFORMATION phase.
                          Rendered as lines rather than the raw `missingFlags`
                          string, which is `|`-joined and mixes internal flags
                          with the adjudicator's own sentence. */}
                      {isProblem && listing.rejectionReason && (
                        <div className="mt-1.5 text-xs rounded-lg p-2 bg-amber-100 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-medium">
                          {(() => {
                            const lines = missingInfoLines(listing.rejectionReason);
                            if (lines.length <= 1) {
                              return <>{t("stillNeeded", { reason: lines[0] ?? displayReason(listing.rejectionReason) })}</>;
                            }
                            return (
                              <>
                                <p><UiText>Still needed:</UiText></p>
                                <ul className="mt-1 list-disc space-y-0.5 ps-4 font-normal">
                                  {lines.map(line => <li key={line}>{line}</li>)}
                                </ul>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Item Details ─────────────────────────────────────────────── */}
          <div className="px-5 py-4 border-b border-stone-100 dark:border-zinc-800">
            <p className="text-3xs font-black uppercase tracking-widest text-stone-400 mb-3"><UiText>Item Details</UiText></p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Detail icon={Tag}      label={ui("Condition")}      value={listing.condition} />
              <Detail icon={Layers}   label={ui("Item age")}       value={listing.approximateAge} />
              <Detail icon={Wrench}   label={ui("Working Status")} value={listing.workingStatus?.replace(/_/g, " ")} />
              <Detail icon={Package}  label={ui("Quantity")}       value={String(listing.quantity)} />
              {listing.brand && <Detail icon={Tag}   label={ui("Brand")}  value={listing.brand} />}
              {listing.model && <Detail icon={Tag}   label={ui("Model")}  value={listing.model} />}
              {listing.dimensions && <Detail icon={Box}  label={ui("Dimensions")}  value={listing.dimensions} />}
              {listing.approximateWeight && <Detail icon={Box} label={ui("Weight")} value={listing.approximateWeight} />}
            </div>

            {listing.knownDefects && listing.knownDefects !== "NONE" && (
              <div className="mt-3 text-xs text-stone-600 dark:text-stone-400">
                <span className="font-bold text-stone-700 dark:text-stone-300">{t("labelPrefix", { label: ui("Known defects") })}</span>
                {listing.knownDefects}
              </div>
            )}
            {listing.accessoriesIncluded && (
              <div className="mt-1.5 text-xs text-stone-600 dark:text-stone-400">
                <span className="font-bold text-stone-700 dark:text-stone-300">{t("labelPrefix", { label: ui("Accessories") })}</span>
                {listing.accessoriesIncluded}
              </div>
            )}
            {listing.description && (
              <div className="mt-3">
                <p className="text-3xs font-black uppercase tracking-widest text-stone-400 mb-1"><UiText>Description</UiText></p>
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">{listing.description}</p>
              </div>
            )}
          </div>

          {/* ── Location & Delivery ──────────────────────────────────────── */}
          <div className="px-5 py-4 border-b border-stone-100 dark:border-zinc-800">
            <p className="text-3xs font-black uppercase tracking-widest text-stone-400 mb-3"><UiText>Location &amp; Delivery</UiText></p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <Detail icon={MapPin}      label={ui("City")}      value={listing.city?.split(",")[0]} />
              <Detail icon={MapPin}      label={ui("PIN Code")}  value={listing.pincode ?? undefined} />
              {listing.locality && <Detail icon={MapPin} label={ui("Locality")} value={listing.locality} />}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {listing.pickupDays && (
                <span className="text-3xs bg-stone-100 dark:bg-zinc-800 border border-stone-200 dark:border-zinc-700 text-stone-600 dark:text-stone-400 rounded-full px-2 py-0.5 font-semibold">
                  {t("pickup", { days: listing.pickupDays.split(",").slice(0, 3).join(", ") + (listing.pickupDays.split(",").length > 3 ? "…" : "") })}
                </span>
              )}
              {listing.donorDropOffAvailable && (
                <span className="text-3xs bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-400 rounded-full px-2 py-0.5 font-semibold flex items-center gap-1">
                  <Truck className="w-3 h-3" /> {listing.maxTravelDistance ? t("dropOffWithin", { km: listing.maxTravelDistance }) : ui("Drop-off available")}
                </span>
              )}
              {listing.packagingAvailable === "YES" && (
                <span className="text-3xs bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 rounded-full px-2 py-0.5 font-semibold">
                  Packaging available
                </span>
              )}
              {listing.specialHandling && listing.specialHandling.split("|").slice(0, 2).map(h => (
                <span key={h} className="text-3xs bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 rounded-full px-2 py-0.5 font-semibold">
                  {h}
                </span>
              ))}
            </div>
            {listing.preferredHandoverDate && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                <CalendarDays className="w-3.5 h-3.5" />
                {t("labelPrefix", { label: ui("Earliest handover") })}<span className="font-semibold">{listing.preferredHandoverDate}</span>
              </div>
            )}
          </div>

          {/* Listing submitted date */}
          {listing.submittedAt && (
            <div className="px-5 py-3 border-b border-stone-100 dark:border-zinc-800">
              <p className="text-3xs text-stone-400">
                {t("submittedOn", { date: serverDate(listing.submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) })}
              </p>
            </div>
          )}
        </div>

        {/* ── Action bar ───────────────────────────────────────────────────
            Not sticky — a flex child in normal flow at the bottom of a panel
            that is itself pinned to bottom-0. That distinction is the whole bug:
            it means this row lands exactly in the floating dock's band, where
            Pause and Withdraw showed through the dock's translucent glass and
            could not be tapped. The extra pb clears it; the row's own background
            extends behind the dock so there is no gap. --ck-bottom-chrome is 0
            at lg, where this resolves to the py-4 it has always had. */}
        {(canWithdrawListing(listing.status) || canDeleteListing(listing.status) || isNeedsInfo || isEligible || isPaused) && (
          <div className="border-t border-stone-100 dark:border-zinc-800 px-5 py-4 pb-[calc(var(--ck-bottom-chrome)+1rem)] flex flex-wrap gap-2 bg-white dark:bg-zinc-950">
            {listing.status === "DRAFT" && (
              <Link href={`/items/new?draft=${listing.id}`} className="flex-1">
                <button className="w-full bg-[var(--ck-role-accent)] hover:brightness-110 text-white text-sm font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-all">
                  <UiText>Continue Listing</UiText> <ChevronRight className="w-4 h-4" />
                </button>
              </Link>
            )}
            {isNeedsInfo && (
              <Link href={`/items/${listing.id}/edit`} className="flex-1">
                <button className="w-full bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 transition-colors">
                  <UiText>Edit &amp; Resubmit</UiText> <ChevronRight className="w-4 h-4" />
                </button>
              </Link>
            )}
            {isEligible && (
              <button
                onClick={() => onAction(listing.id, "pause")}
                disabled={actionLoading === listing.id}
                className="flex-1 text-sm font-semibold py-2.5 px-4 rounded-xl border border-stone-300 dark:border-zinc-600 text-stone-600 dark:text-stone-400 hover:bg-stone-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
              >
                {actionLoading === listing.id ? ui("Pausing…") : ui("Pause")}
              </button>
            )}
            {isPaused && (
              <button
                onClick={() => onAction(listing.id, "resume")}
                disabled={actionLoading === listing.id}
                className="flex-1 text-sm font-semibold py-2.5 px-4 rounded-xl border border-green-400 text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/20 transition-colors disabled:opacity-50"
              >
                {actionLoading === listing.id ? ui("Resuming…") : ui("Resume Listing")}
              </button>
            )}
            {canWithdrawListing(listing.status) && (
              <button
                onClick={() => {
                  if (onWithdrawPrompt) {
                    onWithdrawPrompt(listing.id);
                  } else if (confirm(ui("Withdraw this listing? This cannot be undone."))) {
                    onAction(listing.id, "withdraw");
                  }
                }}
                disabled={actionLoading === listing.id}
                className="text-sm font-semibold py-2.5 px-4 rounded-xl border border-red-300 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors disabled:opacity-50"
              >
                <UiText>Withdraw</UiText>
              </button>
            )}
            {canDeleteListing(listing.status) && onDelete && (
              <button
                onClick={() => onDelete(listing.id)}
                disabled={actionLoading === listing.id}
                className="text-sm font-semibold py-2.5 px-4 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors disabled:opacity-50"
              >
                {listing.status === "DRAFT" ? ui("Discard Draft") : ui("Delete Listing")}
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
