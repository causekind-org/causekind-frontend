"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { FlowProgress } from "./FlowProgress";
import { adminGetMatches, type ItemMatch } from "@/lib/api";
import { inView, statusName, type StatusView } from "@/features/admin-console/adminStatuses";

const BADGE: Record<string, string> = {
  WAITING_DONOR: "bg-amber-50 text-amber-700", ACTIVE: "bg-sky-50 text-sky-700",
  DONE: "bg-emerald-50 text-emerald-700", STOPPED: "bg-red-50 text-red-700",
};

/**
 * Read-only views for the admin Matches tab beyond the approval queue. Before this, a match
 * left the tab the moment it was approved, and the only way to follow it was the Match
 * History report.
 */
export function MatchHistoryList({ view }: { view: StatusView }) {
  const [rows, setRows] = useState<ItemMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setRows(null); setError(null);
    adminGetMatches(undefined, { excludeNgo: true })
      .then((r) => { if (live) setRows(r.filter((m) => inView(view, m.status))); })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Could not load matches"); });
    return () => { live = false; };
  }, [view]);

  if (error) return <p className="py-16 text-center text-xs text-red-600">{error}</p>;
  if (!rows) return <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-stone-300" /></div>;
  if (rows.length === 0) return <p className="py-16 text-center text-xs text-stone-400">{view.empty ?? "No matches here."}</p>;

  return (
    <ul className="space-y-3">
      {rows.map((m) => (
        <li key={m.id} className="rounded-2xl border border-stone-200 bg-white px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold text-stone-900 min-w-0 truncate">
              {m.requestTitle ?? m.listingTitle ?? `Match #${m.id}`}
            </p>
            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-2xs font-black uppercase tracking-wide ${BADGE[view.key] ?? "bg-stone-100 text-stone-600"}`}>
              {statusName(m.status)}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Donor {m.donorName} ({m.donorCity ?? "—"}) → Donee {m.doneeName ?? "—"} ({m.doneeCity ?? "—"})
          </p>
          <div className="mt-2"><FlowProgress kind="match" status={m.status} /></div>
        </li>
      ))}
    </ul>
  );
}
