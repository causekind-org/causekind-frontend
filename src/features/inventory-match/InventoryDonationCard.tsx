"use client";

import Link from "@/components/AppLink";
import { ChevronRight, Clock, PackageCheck } from "lucide-react";
import type { InventoryDonation } from "@/lib/api";
import { UiText, useUiText } from "@/components/UiText";

/** The donor has a courier question to answer. */
export const needsDonor = (d: InventoryDonation) => d.matches.some((m) => m.askCourier && m.pays === null);

/** One line for the donor: where their item is, or what they need to do. */
export function useInventoryDonationStatus() {
  const ui = useUiText();
  return (d: InventoryDonation) => {
    if (d.stage === "CLOSED") return ui("Closed");
    if (d.stage === "DELIVERED") return ui("Delivered to a family");
    if (needsDonor(d)) return ui("We found a family. Please answer one question");
    if (d.matches.some((m) => m.status === "ON_THE_WAY")) return ui("On the way to a family");
    if (d.matches.some((m) => m.status === "MATCHED")) return ui("Matched with a family");
    if (d.stage === "RECEIVED") return ui("At our centre. We are finding a family");
    return d.inboundMethod === "COURIER" ? ui("Approved. Please courier it to our centre") : ui("Approved. Please bring it to our centre");
  };
}

/** On the donor's dashboard, under an item given to CauseKind. The whole card is the link. */
export function InventoryDonationCard({ donation }: { donation: InventoryDonation }) {
  const statusText = useInventoryDonationStatus();
  const action = needsDonor(donation) || donation.stage === "SEND";
  return (
    <Link
      href={`/inventory-donations/${donation.listingId}`}
      className={`group mt-3.5 flex items-center gap-3 rounded-xl border bg-white p-4 transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:bg-zinc-900 dark:hover:bg-zinc-800 ${
        action ? "border-amber-300 dark:border-amber-800" : "border-stone-200 dark:border-zinc-800"
      }`}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--ck-role-soft)] text-[var(--ck-role-accent)]">
        <PackageCheck className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug text-stone-900 dark:text-stone-100">{statusText(donation)}</span>
        <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400"><UiText>Given to the CauseKind centre</UiText></span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
    </Link>
  );
}

/** The same place on the dashboard while our team still checks the item. */
export function InventoryReviewNote() {
  return (
    <p className="mt-3.5 flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs leading-relaxed text-stone-600 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-stone-400">
      <Clock className="mt-0.5 size-4 shrink-0 text-[var(--ck-role-accent)]" aria-hidden />
      <UiText>We are checking this item. Please don&apos;t send it yet. We will give you the centre address as soon as it is approved.</UiText>
    </p>
  );
}
