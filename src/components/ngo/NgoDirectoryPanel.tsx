"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { getNgoDirectory, type NgoDirectoryRow, type NgoDriveDraftProgress, type NgoRegistrationStage } from "@/lib/api";
import { saTheme } from "@/components/super-admin/saTheme";
import { serverDate } from "@/lib/serverTime";
import { NgoProgressBadge } from "@/components/ngo/NgoRegistrationsPanel";
import { NgoDetailPage } from "@/components/ngo/NgoDetailPage";

/**
 * All NGOs — one row per NGO account (progress, documents, drives); a row opens the
 * NGO page. Shared by the super-admin console and the admin dashboard; `scope`
 * picks the API and whether the NGO page offers edit / deactivate / delete.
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

const nice = (v: string) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ");

/** Date only, for list columns. */
export function day(v: unknown) {
  if (!v) return "—";
  return serverDate(String(v)).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" });
}

export function when(v: unknown) {
  if (!v) return "—";
  return serverDate(String(v)).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Drive being created: "Drive step 3/4 – …" with a 4-segment bar. */
export function DriveDraftBadge({ draft, isDark = true }: { draft: NgoDriveDraftProgress; isDark?: boolean }) {
  const filled = draft.step ?? 0;
  return (
    <div className="flex flex-col gap-1" title={draft.title ? `Drive: ${draft.title}` : undefined}>
      <span className={`inline-flex w-fit rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${isDark ? "border-violet-500/30 bg-violet-500/15 text-violet-300" : "border-violet-200 bg-violet-50 text-violet-700"}`}>
        {draft.step ? `Draft ${draft.step}/${draft.steps}` : "Draft started"}
      </span>
      <div className="flex gap-0.5" aria-label={`${filled} of ${draft.steps} drive steps`}>
        {Array.from({ length: draft.steps }, (_, i) => (
          <span key={i} className={`h-1 w-3 rounded-full ${i < filled ? "bg-violet-400" : (isDark ? "bg-white/10" : "bg-stone-200")}`} />
        ))}
      </div>
    </div>
  );
}

export function NgoDirectoryPanel({
  scope, isDark = true, onOpenUser, initialUserId,
}: {
  scope: "admin" | "super-admin";
  isDark?: boolean;
  /** Super admin: open the login account in Users. */
  onOpenUser?: (userId: number) => void;
  initialUserId?: number;
}) {
  const t = saTheme(isDark);
  const [rows, setRows] = useState<NgoDirectoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [open, setOpen] = useState<number | null>(initialUserId ?? null);

  const [stage, setStage] = useState<NgoRegistrationStage | "">("");
  const [q, setQ] = useState("");
  const [city, setCity] = useState("");
  const [legal, setLegal] = useState("");
  const [docs, setDocs] = useState("");
  const [account, setAccount] = useState("");
  const [since, setSince] = useState("");
  const [pending, setPending] = useState("");

  useEffect(() => {
    let live = true;
    setFailed(false);
    getNgoDirectory(scope)
      .then((r) => { if (live) setRows(r); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [scope, reloadKey]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (rows ?? []).forEach((r) => { c[r.stage] = (c[r.stage] ?? 0) + 1; });
    return c;
  }, [rows]);
  const cities = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.city).filter((v): v is string => !!v))).sort(), [rows]);
  const legals = useMemo(() => Array.from(new Set((rows ?? []).map((r) => r.legalStructure).filter((v): v is string => !!v))).sort(), [rows]);

  const shown = (rows ?? []).filter((r) => {
    if (stage && r.stage !== stage) return false;
    if (city && r.city !== city) return false;
    if (legal && r.legalStructure !== legal) return false;
    if (docs === "complete" && !(r.documentsRequired != null && r.documentsUploaded === r.documentsRequired)) return false;
    if (docs === "missing" && !(r.documentsRequired != null && (r.documentsUploaded ?? 0) < r.documentsRequired)) return false;
    if (docs === "none" && r.documentsRequired != null) return false;
    if (pending === "yes" && !(r.pendingTotal > 0)) return false;
    if (pending === "no" && r.pendingTotal > 0) return false;
    if (pending === "draft" && !r.driveDraft) return false;
    if (account === "active" && r.active === false) return false;
    if (account === "inactive" && r.active !== false) return false;
    if (since) {
      const ts = r.lastActivityAt ? serverDate(r.lastActivityAt).getTime() : NaN;
      if (Number.isNaN(ts) || Date.now() - ts > Number(since) * 86_400_000) return false;
    }
    const needle = q.trim().toLowerCase();
    if (needle && ![r.organizationName, r.fullName, r.email, r.phone, r.city, r.applicationId, ...(r.driveTitles ?? []), r.driveDraft?.title]
      .some((v) => v && String(v).toLowerCase().includes(needle))) return false;
    return true;
  });

  if (open != null) {
    return (
      <NgoDetailPage scope={scope} userId={open} isDark={isDark} onOpenUser={onOpenUser}
        onBack={() => { setOpen(null); setReloadKey((k) => k + 1); }} />
    );
  }

  const th = `px-3 py-2 text-left text-[10px] font-bold uppercase tracking-wider ${t.dim}`;
  const sel = `h-8 rounded-lg border px-2 text-xs ${t.input}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className={`text-lg font-bold ${t.heading}`}>All NGOs</h2>
          <p className={`text-xs ${t.muted}`}>
            {rows ? `${shown.length}${shown.length !== rows.length ? ` of ${rows.length}` : ""} NGOs` : "Loading…"} · click a row to open the NGO
          </p>
        </div>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} aria-label="Refresh"
          className={`h-8 rounded-lg border px-2.5 ${t.btn}`}><RefreshCw className="size-3.5" /></button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => setStage("")}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stage === "" ? t.chipActive : t.chipInactive}`}>
          All {rows ? `(${rows.length})` : ""}
        </button>
        {STAGES.map((s) => (
          <button key={s.key} type="button" onClick={() => setStage(s.key)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${stage === s.key ? t.chipActive : t.chipInactive}`}>
            {s.label} ({counts[s.key] ?? 0})
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className={`absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 ${t.dim}`} aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search NGO, email, phone, application, drive…"
            aria-label="Search NGOs" className={`h-8 w-full rounded-lg border pl-8 pr-3 text-xs ${t.input}`} />
        </div>
        <select aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} className={sel}>
          <option value="">City: All</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Legal type" value={legal} onChange={(e) => setLegal(e.target.value)} className={sel}>
          <option value="">Type: All</option>
          {legals.map((c) => <option key={c} value={c}>{nice(c)}</option>)}
        </select>
        <select aria-label="Documents" value={docs} onChange={(e) => setDocs(e.target.value)} className={sel}>
          <option value="">Documents: All</option>
          <option value="complete">All required uploaded</option>
          <option value="missing">Some missing</option>
          <option value="none">Not submitted yet</option>
        </select>
        <select aria-label="Pending items" value={pending} onChange={(e) => setPending(e.target.value)} className={sel}>
          <option value="">Pending: All</option>
          <option value="yes">Has pending items</option>
          <option value="no">Nothing pending</option>
          <option value="draft">Creating a drive</option>
        </select>
        <select aria-label="Account" value={account} onChange={(e) => setAccount(e.target.value)} className={sel}>
          <option value="">Account: All</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
        <select aria-label="Last activity" value={since} onChange={(e) => setSince(e.target.value)} className={sel}>
          <option value="">Active: Any time</option>
          <option value="1">Last 24 hours</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
      </div>

      <div className={`max-h-[calc(100dvh-17rem)] min-h-[14rem] overflow-y-auto overflow-x-hidden rounded-xl border ${t.card}`}>
        {failed ? (
          <p className={`p-6 text-sm ${t.muted}`}>Couldn&apos;t load NGOs. <button type="button" className="underline" onClick={() => setReloadKey((k) => k + 1)}>Try again</button></p>
        ) : !rows ? (
          <div className="flex justify-center p-8"><Loader2 className={`size-5 animate-spin ${t.dim}`} /></div>
        ) : shown.length === 0 ? (
          <p className={`p-6 text-sm ${t.muted}`}>No NGOs match these filters.</p>
        ) : (
          <table className="w-full table-fixed text-xs">
            <thead className={`sticky top-0 z-10 ${t.tableHead}`}>
              <tr>
                <th className={th}>NGO</th>
                <th className={th}>Contact</th>
                <th className={`${th} w-24`}>City</th>
                <th className={`${th} w-48`}>Progress</th>
                <th className={`${th} w-24`}>Documents</th>
                <th className={`${th} w-24`}>Drives</th>
                <th className={`${th} w-16`}>Pending</th>
                <th className={`${th} w-24`}>Signed up</th>
                <th className={`${th} w-24`}>Last activity</th>
              </tr>
            </thead>
            <tbody className={t.divide}>
              {shown.map((r) => {
                const missing = r.documentsRequired != null && (r.documentsUploaded ?? 0) < r.documentsRequired;
                return (
                  <tr key={r.userId} className={`cursor-pointer ${t.rowHover}`} onClick={() => setOpen(r.userId)}>
                    <td className="px-3 py-2">
                      <div className={`break-words font-semibold ${t.text}`}>{r.organizationName ?? r.fullName ?? "—"}</div>
                      <div className={`truncate text-[11px] ${t.dim}`}>{r.legalStructure ? nice(r.legalStructure) : "Type not given"}{r.active === false ? " · inactive" : ""}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className={`break-all ${t.text}`}>{r.email ?? "—"}</div>
                      <div className={`truncate text-[11px] ${t.dim}`}>{r.phone ?? ""}</div>
                    </td>
                    <td className={`truncate px-3 py-2 ${t.muted}`}>{r.city ?? "—"}</td>
                    <td className="px-3 py-2"><NgoProgressBadge row={r} isDark={isDark} /></td>
                    <td className="px-3 py-2">
                      {r.documentsRequired == null
                        ? <span className={t.dim}>Not submitted</span>
                        : <span className={`font-semibold ${missing ? "text-red-500" : "text-emerald-500"}`}
                            title={missing ? `Missing: ${r.documentsMissing.join(", ")}` : "All required documents uploaded"}>
                            {r.documentsUploaded}/{r.documentsRequired}
                          </span>}
                    </td>
                    <td className={`px-3 py-2 ${t.muted}`}>
                      <div>{r.drivesTotal ? `${r.drivesLive} live / ${r.drivesTotal}` : "—"}</div>
                      {r.driveDraft && <div className="mt-1"><DriveDraftBadge draft={r.driveDraft} isDark={isDark} /></div>}
                    </td>
                    <td className="px-3 py-2">
                      {r.pendingTotal > 0
                        ? <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white"
                            title={`${r.pendingDrives} drive(s) to review · ${r.pendingActivities} activity · ${r.pendingProfileChanges} profile change(s)`}>{r.pendingTotal}</span>
                        : <span className={t.dim}>—</span>}
                    </td>
                    <td className={`px-3 py-2 ${t.muted}`} title={when(r.signedUpAt)}>{day(r.signedUpAt)}</td>
                    <td className={`px-3 py-2 ${t.muted}`} title={when(r.lastActivityAt)}>{day(r.lastActivityAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
