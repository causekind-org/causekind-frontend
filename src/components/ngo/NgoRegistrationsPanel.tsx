"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import {
  getNgoRegistrations,
  type NgoRegistrationList,
  type NgoRegistrationRow,
  type NgoRegistrationStage,
} from "@/lib/api";
import { saTheme } from "@/components/super-admin/saTheme";
import { serverDate } from "@/lib/serverTime";

/**
 * NGO registration progress — every NGO account and where it is: registered, on a step
 * of the 6-step wizard, submitted, under review, needs information, approved or rejected.
 * Shared by the admin dashboard and the super-admin console (same data, two routes).
 */

const STAGES: { key: NgoRegistrationStage; label: string }[] = [
  { key: "REGISTERED", label: "Registered" },
  { key: "IN_WIZARD", label: "In wizard" },
  { key: "PENDING_VERIFICATION", label: "Verifying email" },
  { key: "UNDER_REVIEW", label: "Under review" },
  { key: "NEEDS_INFORMATION", label: "Needs information" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
];

const STAGE_TONE: Record<NgoRegistrationStage, string> = {
  REGISTERED: "bg-stone-500/15 text-stone-300 border-stone-500/30",
  IN_WIZARD: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  PENDING_VERIFICATION: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  UNDER_REVIEW: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  NEEDS_INFORMATION: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  APPROVED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  REJECTED: "bg-red-500/15 text-red-300 border-red-500/30",
};

const STAGE_TONE_LIGHT: Record<NgoRegistrationStage, string> = {
  REGISTERED: "bg-stone-100 text-stone-700 border-stone-300",
  IN_WIZARD: "bg-sky-50 text-sky-700 border-sky-200",
  PENDING_VERIFICATION: "bg-indigo-50 text-indigo-700 border-indigo-200",
  UNDER_REVIEW: "bg-amber-50 text-amber-800 border-amber-200",
  NEEDS_INFORMATION: "bg-orange-50 text-orange-800 border-orange-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

function when(v: string | null) {
  if (!v) return "—";
  return serverDate(v).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Badge plus a 6-segment bar; the bar fills to the wizard step, or fully once submitted. */
export function NgoProgressBadge({ row, isDark = true }: { row: Pick<NgoRegistrationRow, "stage" | "progress" | "step">; isDark?: boolean }) {
  const filled = row.stage === "REGISTERED" ? 0
    : row.step != null ? row.step
    : row.stage === "IN_WIZARD" ? 1 : 6;
  const tone = (isDark ? STAGE_TONE : STAGE_TONE_LIGHT)[row.stage] ?? "";
  return (
    <div className="flex flex-col gap-1">
      <span className={`inline-flex w-fit rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{row.progress}</span>
      <div className="flex gap-0.5" aria-label={`${filled} of 6 wizard steps`}>
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`h-1 w-4 rounded-full ${i < filled
            ? (row.stage === "REJECTED" ? "bg-red-400" : row.stage === "APPROVED" ? "bg-emerald-400" : "bg-sky-400")
            : (isDark ? "bg-white/10" : "bg-stone-200")}`} />
        ))}
      </div>
    </div>
  );
}

export function NgoRegistrationsPanel({
  scope, isDark = true, onOpenUser,
}: {
  scope: "admin" | "super-admin";
  isDark?: boolean;
  /** Optional: open the NGO's full profile (User 360 in super-admin). */
  onOpenUser?: (userId: number) => void;
}) {
  const t = saTheme(isDark);
  const [stage, setStage] = useState<NgoRegistrationStage | "">("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<NgoRegistrationList | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [city, setCity] = useState("");
  const [since, setSince] = useState("");

  useEffect(() => {
    let live = true;
    setLoading(true);
    setFailed(false);
    getNgoRegistrations(scope, stage || undefined, query || undefined)
      .then((d) => { if (live) setData(d); })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [scope, stage, query, reloadKey]);

  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;
  const cities = data ? Array.from(new Set(data.rows.map((r) => r.city).filter((c): c is string => !!c))).sort() : [];
  const rows = (data?.rows ?? []).filter((r) => {
    if (city && r.city !== city) return false;
    if (since) {
      const t = r.lastActivityAt ? serverDate(r.lastActivityAt).getTime() : NaN;
      if (Number.isNaN(t) || Date.now() - t > Number(since) * 86_400_000) return false;
    }
    return true;
  });
  const th = `px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider ${t.dim}`;

  return (
    <div className="space-y-3">
      <div>
        <h2 className={`text-lg font-bold ${t.heading}`}>NGO registrations</h2>
        <p className={`text-xs ${t.muted}`}>Every NGO account and where it is — signed up, on a wizard step, or waiting for review.</p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setStage("")}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stage === "" ? t.chipActive : t.chipInactive}`}>
          All {data ? `(${total})` : ""}
        </button>
        {STAGES.map((s) => (
          <button key={s.key} type="button" onClick={() => setStage(s.key)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stage === s.key ? t.chipActive : t.chipInactive}`}>
            {s.label} {data ? `(${data.counts[s.key] ?? 0})` : ""}
          </button>
        ))}
      </div>

      <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
        <div className="relative flex-1">
          <Search className={`absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 ${t.dim}`} aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone, city…"
            aria-label="Search NGO registrations"
            className={`w-full rounded-lg border py-1.5 pl-8 pr-3 text-sm ${t.input}`} />
        </div>
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City"
          className={`rounded-lg border px-2 text-sm ${t.input}`}>
          <option value="">City: All</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={since} onChange={(e) => setSince(e.target.value)} aria-label="Last activity"
          className={`rounded-lg border px-2 text-sm ${t.input}`}>
          <option value="">Active: Any time</option>
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
        <button type="submit" className={`rounded-lg border px-3 text-sm font-semibold ${t.btn}`}>Search</button>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh"
          className={`rounded-lg border px-2.5 ${t.btn}`}><RefreshCw className="size-3.5" /></button>
      </form>

      <div className={`max-h-[calc(100dvh-16rem)] overflow-y-auto overflow-x-hidden rounded-xl border ${t.card}`}>
        {loading ? (
          <div className="flex justify-center p-8"><Loader2 className={`size-5 animate-spin ${t.dim}`} /></div>
        ) : failed ? (
          <p className={`p-6 text-sm ${t.muted}`}>Couldn&apos;t load NGO registrations. <button type="button" className="underline" onClick={() => setReloadKey((k) => k + 1)}>Try again</button></p>
        ) : rows.length === 0 ? (
          <p className={`p-6 text-sm ${t.muted}`}>No NGO accounts here.</p>
        ) : (
          <table className="w-full table-fixed text-xs">
            <thead className={t.tableHead}>
              <tr>
                <th className={th}>NGO</th>
                <th className={th}>Contact</th>
                <th className={`${th} w-48`}>Progress</th>
                <th className={th}>Application</th>
                <th className={th}>Signed up</th>
                <th className={th}>Last activity</th>
              </tr>
            </thead>
            <tbody className={t.divide}>
              {rows.map((r) => (
                <tr key={r.userId}
                  className={`${onOpenUser ? `cursor-pointer ${t.rowHover}` : ""}`}
                  onClick={onOpenUser ? () => onOpenUser(r.userId) : undefined}>
                  <td className="truncate px-3 py-2">
                    <div className={`truncate font-semibold ${t.text}`}>{r.organizationName ?? r.fullName ?? "—"}</div>
                    <div className={`text-[11px] ${t.dim}`}>#{r.userId}{r.city ? ` · ${r.city}` : ""}{r.active === false ? " · inactive" : ""}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className={`truncate ${t.text}`} title={r.email ?? undefined}>{r.email ?? "—"}</div>
                    <div className={`text-[11px] ${t.dim}`}>{r.phone ?? ""}</div>
                  </td>
                  <td className="px-3 py-2"><NgoProgressBadge row={r} isDark={isDark} /></td>
                  <td className={`truncate px-3 py-2 ${t.muted}`}>
                    {r.applicationId ?? "—"}
                    {r.submittedAt && <div className={`text-[11px] ${t.dim}`}>sent {when(r.submittedAt)}</div>}
                  </td>
                  <td className={`truncate px-3 py-2 ${t.muted}`}>{when(r.signedUpAt)}</td>
                  <td className={`truncate px-3 py-2 ${t.muted}`}>{when(r.lastActivityAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
