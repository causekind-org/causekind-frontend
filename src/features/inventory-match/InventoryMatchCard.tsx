"use client";

import Link from "@/components/AppLink";
import { ChevronRight, PackageCheck } from "lucide-react";
import type { InventoryMatch } from "@/lib/api";
import { useUiText } from "@/components/UiText";
import { isClosed, isReceived, needsDonee } from "./inventoryMatch";

/** One line for the donee: what is happening, or what they need to do. */
export function useInventoryStatusText() {
  const ui = useUiText();
  return (m: InventoryMatch) => {
    switch (m.status) {
      case "ASSIGNED": return ui("We found an item for you. Do you want it?");
      case "AWAITING_ADDRESS": return ui("Add your delivery address");
      case "READY_TO_SHIP": return ui("We are packing your item");
      case "SHIPPED":
      case "AWAITING_PHOTO": return ui("On the way. Add a photo when you receive it");
      case "DELIVERED": return ui("Received");
      case "DECLINED": return ui("You said no to this item");
      case "CANCELLED": return ui("This match was cancelled");
      default: return ui("In progress");
    }
  };
}

/** Dashboard row for an item sent from the CauseKind centre. The whole card is the link. */
export function InventoryMatchCard({ match }: { match: InventoryMatch }) {
  const ui = useUiText();
  const statusText = useInventoryStatusText();
  const action = needsDonee(match);
  const tone = action
    ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200"
    : isReceived(match)
      ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
      : isClosed(match)
        ? "bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-stone-300"
        : "bg-[#eef4fc] text-[#1e3a60] dark:bg-slate-800 dark:text-blue-200";

  return (
    <Link
      href={`/inventory-matches/${match.id}`}
      className={`group flex items-center gap-3 rounded-2xl border bg-white p-4 shadow-sm transition-colors hover:border-[#1e3a60]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] sm:gap-4 sm:p-5 dark:bg-zinc-900 dark:hover:border-blue-400/50 ${
        action ? "border-amber-300 dark:border-amber-800" : "border-stone-200 dark:border-zinc-800"
      }`}
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#eef4fc] text-[#1e3a60] dark:bg-slate-800 dark:text-blue-200">
        <PackageCheck className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-bold text-stone-900 dark:text-stone-100">
          {match.quantity} × {match.itemName}
        </span>
        <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400">{ui("From the CauseKind centre")}</span>
        <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{statusText(match)}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-stone-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
    </Link>
  );
}
