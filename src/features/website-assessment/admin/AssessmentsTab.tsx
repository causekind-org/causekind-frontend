"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ClipboardList, Clock, Hourglass, Search, ShieldAlert, Users, X } from "lucide-react";
import { CardTitle, EmptyState, GlassCard, MetricTile, StatusBadge } from "@/components/staff/primitives";
import { adminApi, type AssessmentFilter } from "../api";
import { STATE_TONE, btnGhost, btnSecondary, categoryLabel, errorMessage, field, fmtDate, labelOf, relative, unit } from "../format";
import type { AssessmentRow, CampaignRow, Dashboard, Mode, Options, Page } from "../types";
import { CopyButton } from "./controls";
import { CampaignsCard } from "./CampaignsCard";

const PAGE_SIZE = 25;
const SEVERITY_BAR: Record<string, string> = { CRITICAL: "bg-red-600", HIGH: "bg-orange-500", MEDIUM: "bg-amber-400", LOW: "bg-sky-500", TRIVIAL: "bg-stone-400" };

function Bars({ rows, colour }: { rows: { label: string; count: number; key: string }[]; colour: (key: string) => string }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <ul className="space-y-2">
      {rows.map(r => (
        <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-2 text-xs">
          <span className="truncate text-stone-700">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-stone-200" aria-hidden><span className={`block h-full rounded-full ${colour(r.key)}`} style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <span className="text-right font-semibold tabular-nums text-stone-900">{r.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** Statistic cards, distributions, the sign-up links and the paged list of one mode. */
export function AssessmentsTab({ mode, options, dashboard, campaigns, campaignsLoading, campaignsError, reloadCampaigns, reloadDashboard,
  onOpen, onNewCampaign, refreshKey, filter, setFilter }: {
  mode: Mode; options: Options; dashboard: Dashboard | null; campaigns: CampaignRow[]; campaignsLoading: boolean;
  campaignsError: string | null; reloadCampaigns: () => void; reloadDashboard: () => void; onOpen: (id: number) => void;
  onNewCampaign: () => void; refreshKey: number; filter: AssessmentFilter; setFilter: (f: AssessmentFilter) => void;
}) {
  const [data, setData] = useState<Page<AssessmentRow> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(filter.q ?? "");
  const seq = useRef(0);

  const load = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    adminApi.assessments(mode, { ...filter, size: PAGE_SIZE })
      .then(res => { if (id === seq.current) setData(res); })
      .catch(e => { if (id === seq.current) setError(errorMessage(e, "We couldn't load the assessments.")); })
      .finally(() => { if (id === seq.current) setLoading(false); });
  }, [mode, filter]);
  useEffect(load, [load, refreshKey]);

  // One request per pause in typing.
  useEffect(() => {
    if ((filter.q ?? "") === q) return;
    const t = setTimeout(() => setFilter({ ...filter, q: q || undefined, page: 0 }), 350);
    return () => clearTimeout(t);
  }, [q, filter, setFilter]);
  useEffect(() => { setQ(filter.q ?? ""); }, [filter.q]);

  const words = unit(mode, true);
  const W = unit(mode, false, true);
  const stateCount = (s: string) => dashboard?.states.find(x => x.state === s)?.count ?? 0;
  const campaign = filter.campaign ? campaigns.find(c => c.id === filter.campaign) : null;
  const severityRows = useMemo(() => options.severities.map(s => ({ key: s.value, label: s.label, count: dashboard?.severities.find(x => x.key === s.value)?.count ?? 0 })), [options, dashboard]);
  const categoryRows = useMemo(() => (dashboard?.categories ?? []).slice(0, 6).map(c => ({ key: c.key, label: categoryLabel(options, c.key), count: c.count })), [options, dashboard]);

  const setState = (state?: string) => setFilter({ ...filter, state: filter.state === state ? undefined : state, page: 0 });

  return (
    <div className="space-y-5">
      <CampaignsCard campaigns={campaigns} options={options} loading={campaignsLoading} error={campaignsError} onRetry={reloadCampaigns}
        onNew={onNewCampaign} onChanged={() => { reloadCampaigns(); reloadDashboard(); }}
        onFilter={c => setFilter({ ...filter, campaign: c.id, page: 0 })} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <MetricTile compact label="Assessments" value={dashboard?.total ?? "—"} icon={ClipboardList} tone="neutral" onOpen={() => setFilter({ ...filter, state: undefined, page: 0 })} />
        <MetricTile compact label="In progress" value={dashboard ? stateCount("IN_PROGRESS") : "—"} icon={Clock} tone="teal" onOpen={() => setState("IN_PROGRESS")} />
        <MetricTile compact label="Awaiting review" value={dashboard ? stateCount("SUBMITTED") : "—"} icon={Hourglass} tone="amber" onOpen={() => setState("SUBMITTED")} />
        <MetricTile compact label={`${W} reports`} value={dashboard?.reports ?? "—"} icon={ClipboardList} tone="green" />
        <MetricTile compact label={`Critical ${words}, open`} value={dashboard?.criticalOpen ?? "—"} icon={ShieldAlert} tone="red" />
        <MetricTile compact label="Reports pending review" value={dashboard?.pendingReview ?? "—"} icon={AlertTriangle} tone="amber" />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <GlassCard solid compact>
          <CardTitle compact title="Reports by critical level" />
          <Bars rows={severityRows} colour={k => SEVERITY_BAR[k] ?? "bg-stone-400"} />
          {dashboard && (dashboard.flagged > 0 || dashboard.notScanned > 0) && (
            <p className="mt-3 text-xs text-stone-500">
              {dashboard.flagged} with flagged (injection-like) input · {dashboard.notScanned} screenshots not virus scanned
            </p>
          )}
        </GlassCard>
        <GlassCard solid compact>
          <CardTitle compact title={mode === "QA" ? "Top bug types" : "Top issue categories"} />
          {categoryRows.length ? <Bars rows={categoryRows} colour={() => "bg-[#c45520]"} /> : <p className="text-xs text-stone-500">No reports yet.</p>}
        </GlassCard>
        <GlassCard solid compact>
          <CardTitle compact icon={Users} title="By staff member" />
          {dashboard?.byStaff.length ? (
            <ul className="space-y-1.5 text-xs">
              {dashboard.byStaff.map(s => (
                <li key={s.staff.id}>
                  <button type="button" className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-stone-100"
                    onClick={() => setFilter({ ...filter, staff: String(s.staff.id), page: 0 })}>
                    <span className="truncate text-stone-800">{s.staff.name}</span>
                    <span className="shrink-0 tabular-nums text-stone-600">{s.assessments} · {s.reports} reports</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="text-xs text-stone-500">No assessments linked to staff yet.</p>}
        </GlassCard>
      </div>

      <GlassCard solid compact className="space-y-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <label className="relative block flex-1">
            <span className="sr-only">Search assessments</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search candidate, email, title or staff" className={`${field} pl-9`} />
          </label>
          <select aria-label="Status" value={filter.state ?? ""} onChange={e => setFilter({ ...filter, state: e.target.value || undefined, page: 0 })} className={`${field} lg:w-44`}>
            <option value="">All statuses</option>
            {options.states.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <select aria-label="Staff" value={filter.staff ?? ""} onChange={e => setFilter({ ...filter, staff: e.target.value || undefined, page: 0 })} className={`${field} lg:w-48`}>
            <option value="">All candidates</option>
            <option value="staff">Any staff member</option>
            <option value="external">External candidates</option>
            {options.staff.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
          </select>
          <select aria-label="Sort" value={filter.sort ?? "newest"} onChange={e => setFilter({ ...filter, sort: e.target.value, page: 0 })} className={`${field} lg:w-44`}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="expires">Expiring soonest</option>
            <option value="name">Candidate name</option>
            <option value="reports">Most reports</option>
          </select>
        </div>
        {campaign && (
          <p className="flex items-center gap-2 text-xs text-stone-600">
            Candidates from <strong className="text-stone-900">{campaign.title}</strong>
            <button type="button" className={btnGhost} onClick={() => setFilter({ ...filter, campaign: null, page: 0 })}><X className="size-3.5" aria-hidden />Show all</button>
          </p>
        )}

        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="ms-1 font-semibold underline" onClick={load}>Try again</button></div>}
        {!error && data && data.items.length === 0 && !loading && <EmptyState title="No assessments match these filters" description="Clear a filter, or create an assessment or a sign-up link." />}
        {!error && data && data.items.length > 0 && (
          <div className={`relative overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-stone-200 text-2xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-bold">Candidate</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Taken by</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Assessment</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Status</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Reports</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Expires</th>
                  <th scope="col" className="py-2 font-bold"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {data.items.map(a => (
                  <tr key={a.id} className="cursor-pointer align-top hover:bg-white" onClick={() => onOpen(a.id)}>
                    <td className="py-2.5 pr-3">
                      <button type="button" className="text-left font-semibold text-stone-900 underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none" onClick={e => { e.stopPropagation(); onOpen(a.id); }}>{a.candidateName}</button>
                      <span className="block text-xs text-stone-500">{a.candidateEmail ?? "No email"}</span>
                      {a.source === "SIGNUP" && <span className="block text-xs text-stone-500">Self sign-up{a.campaignTitle ? ` · ${a.campaignTitle}` : ""}</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-stone-700">{a.staff?.name ?? "External"}</td>
                    <td className="py-2.5 pr-3"><span className="text-stone-900">{a.title}</span></td>
                    <td className="py-2.5 pr-3"><StatusBadge label={labelOf(options.states, a.state)} tone={STATE_TONE[a.state]} /></td>
                    <td className="py-2.5 pr-3">
                      <span className="font-semibold tabular-nums text-stone-900">{a.reportCount}</span><span className="text-stone-500"> / {a.maxReports}</span>
                      <span className="block text-xs text-stone-500">{a.validCount} valid · {a.pendingCount} pending</span>
                    </td>
                    <td className="py-2.5 pr-3 text-stone-700">{fmtDate(a.expiresAt)}<span className="block text-xs text-stone-500">{relative(a.expiresAt)}</span></td>
                    <td className="py-2.5" onClick={e => e.stopPropagation()}>
                      {a.state !== "CANCELLED" && <CopyButton text={async () => (await adminApi.link(a.id)).link} label="Copy link" className={btnGhost} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!error && !data && loading && <p className="py-8 text-center text-sm text-stone-500">Loading assessments…</p>}
        {data && data.totalPages > 1 && (
          <nav className="flex items-center justify-between text-xs text-stone-600" aria-label="Pages">
            <button type="button" className={btnSecondary} disabled={data.page === 0 || loading} onClick={() => setFilter({ ...filter, page: data.page - 1 })}>Previous</button>
            <span>Page {data.page + 1} of {data.totalPages} · {data.totalItems} assessments</span>
            <button type="button" className={btnSecondary} disabled={!data.hasNext || loading} onClick={() => setFilter({ ...filter, page: data.page + 1 })}>Next</button>
          </nav>
        )}
      </GlassCard>
    </div>
  );
}
