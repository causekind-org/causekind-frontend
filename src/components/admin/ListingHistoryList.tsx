"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { FlowProgress } from "./FlowProgress";
import { adminGetItemListings, type ItemListing } from "@/lib/api";
import { inView, LISTING_VIEWS, statusName, type StatusView } from "@/features/admin-console/adminStatuses";
import { displayReason } from "@/lib/rejectionReason";

const BADGE: Record<string, string> = {
  AI_CHECKING: "bg-sky-50 text-sky-700", WAITING: "bg-amber-50 text-amber-700", APPROVED: "bg-emerald-50 text-emerald-700",
  MATCHED: "bg-sky-50 text-sky-700", DONATED: "bg-emerald-50 text-emerald-700", REJECTED: "bg-red-50 text-red-700",
  NEEDS_REVIEW: "bg-amber-50 text-amber-700",
};
const badgeFor = (status: string) =>
  BADGE[LISTING_VIEWS.find((v) => v.statuses.includes(status))?.key ?? ""] ?? "bg-stone-100 text-stone-600";

/**
 * Read-only views for the admin Listings tab beyond the pending queue. Every listing
 * status belongs to one of the LISTING_VIEWS, so a listing never leaves the admin panel.
 */
export function ListingHistoryList({ view }: { view: StatusView }) {
  const [rows, setRows] = useState<ItemListing[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setRows(null); setError(null);
    // One status is asked for by name; a view of several is picked out of the full list.
    adminGetItemListings(view.statuses.length === 1 ? view.statuses[0] : undefined, { excludeNgo: true })
      .then((r) => { if (live) setRows((r as ItemListing[]).filter((l) => inView(view, l.status))); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Could not load listings"); });
    return () => { live = false; };
  }, [view]);

  if (error) return <p className="py-16 text-center text-xs text-red-600">{error}</p>;
  if (!rows) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-stone-300" /></div>;
  if (rows.length === 0) return <p className="py-16 text-center text-xs text-stone-400">{view.empty ?? "No listings here."}</p>;
  return (
    <ul className="space-y-3">
      {rows.map((l) => {
        const cover = l.photoUrls?.[0] ?? l.imageUrl;
        return (
          <li key={l.id} className="flex gap-4 rounded-xl border border-stone-200 bg-white px-4 py-4">
            {cover
              ? <img src={cover} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover bg-stone-100" />
              : <div className="h-16 w-16 shrink-0 rounded-xl bg-stone-100" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="font-bold text-stone-900 truncate">{l.title}</p>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-2xs font-black uppercase tracking-wide ${badgeFor(l.status)}`}>{statusName(l.status)}</span>
              </div>
              <div className="mt-2"><FlowProgress kind="listing" status={l.status} /></div>
              <p className="text-xs text-stone-500 mt-1">
                {[l.donorName, l.city, l.category, `Qty ${l.quantity}`, l.condition].filter(Boolean).join(" · ")}
              </p>
              {l.status === "REJECTED" && l.rejectionReason && (
                <p className="text-xs text-red-700 mt-1">{displayReason(l.rejectionReason)}</p>
              )}
              {l.submittedAt && (
                <p className="text-xs text-stone-400 mt-1">
                  Submitted {new Date(l.submittedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
