"use client";

import { useEffect, useState } from "react";
import { crmFollowups, crmListLeads, type CrmLeadPage } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatIst, NextAction, OUTCOME_LABELS } from "./CrmContactsPanel";
import { LEAD_SOURCES, SourceBadge, type LeadSource } from "./CrmSourceBadge";

const TYPES = [["all", "Everyone"], ["DONOR", "Donors"], ["DONEE", "Donees"], ["GUEST", "Guests"], ["CHAT", "WhatsApp chat only"]];

/** Must match the stage names CrmLeadService sends. */
const STAGES = ["Said hi", "Choosing a donation", "Filling donor details", "Filling help request", "Signed up",
  "Payment unfinished", "Payment failed", "Offered an item", "Donated", "Request draft", "Under review", "Approved",
  "Matched", "Item received", "Request closed"];

const RANGES = ["All time", "Today", "Yesterday", "Last 7 days", "Last 20 days", "Last 30 days", "This month"];

const DAY = 86_400_000;
const IST = 19_800_000;

/** The chosen range as instants, with days starting at midnight IST. */
function rangeBounds(range: string): { from?: string; to?: string } {
  const now = Date.now();
  const today = Math.floor((now + IST) / DAY) * DAY - IST;
  const iso = (t: number) => new Date(t).toISOString();
  if (range === "Today") return { from: iso(today) };
  if (range === "Yesterday") return { from: iso(today - DAY), to: iso(today) };
  if (range === "This month") {
    const d = new Date(now + IST);
    return { from: iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST) };
  }
  const days = /^Last (\d+) days$/.exec(range);
  return days ? { from: iso(today - (Number(days[1]) - 1) * DAY) } : {};
}

/** One bar per channel, most leads first. */
function SourceChart({ bySource }: { bySource: Record<string, number> }) {
  const rows = LEAD_SOURCES.map(([id, label]) => ({ id, label, count: bySource[id] ?? 0 }))
    .sort((a, b) => b.count - a.count);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 text-sm font-semibold">Leads by source</p>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-2 text-xs">
            <span className="w-24 shrink-0">{r.label}</span>
            <span className="h-4 flex-1 rounded bg-muted">
              <span className="block h-4 rounded bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
            </span>
            <span className="w-24 shrink-0 text-right tabular-nums">
              {r.count} ({total ? Math.round((r.count / total) * 100) : 0}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const HEADINGS = ["Came on", "Contact", "Email", "Source", "Type", "Stage", "Next action", "Last call", "Assigned to"];

/**
 * Read-only view of everyone who reached CauseKind (accounts, guest donors, WhatsApp-only chats), newest
 * first, from every source or from one {@code source}. Only website and WhatsApp reach the backend today;
 * the other channels are not connected yet (owner, 2026-12-10), so their lists are empty.
 */
export function CrmLeadsPanel({ source }: { source?: LeadSource }) {
  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [filter, setFilter] = useState<LeadSource | "all">("all");
  const [type, setType] = useState("all");
  const [stage, setStage] = useState("all");
  const [range, setRange] = useState("All time");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<CrmLeadPage | null>(null);
  const [followups, setFollowups] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => { setName(input); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    if (!source) crmFollowups().then((f) => setFollowups(f.length)).catch(() => {});
  }, [source]);

  useEffect(() => {
    let stale = false;
    setError(null);
    crmListLeads({ type, source: source ?? filter, search: name, stage, page, ...rangeBounds(range) })
      .then((p) => { if (!stale) setData(p); })
      .catch((e) => { if (!stale) setError(e instanceof Error ? e.message : "Could not load the leads."); });
    return () => { stale = true; };
  }, [source, filter, type, name, stage, range, page]);

  const stats: [string, number | null | undefined][] = [
    ["Total leads", data?.counts.total], ["Donors", data?.counts.donors], ["Donees", data?.counts.donees],
    ["Guests", data?.counts.guests], ["WhatsApp chat only", data?.counts.chats],
    ...(source ? [] : [["Open follow-ups", followups] as [string, number | null]]),
  ];
  const selectClass = "h-9 rounded-md border bg-background px-2 text-sm";

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Date range" className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <Button key={r} size="sm" variant={range === r ? "default" : "outline"}
            onClick={() => { setRange(r); setPage(0); }}>
            {r}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map(([label, count]) => (
          <div key={label} className="rounded-lg border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{count ?? "—"}</p>
          </div>
        ))}
      </div>

      {!source && data && <SourceChart bySource={data.bySource} />}

      <div className="flex flex-wrap gap-2">
        <input aria-label="Search leads" placeholder="Search name, email or phone" value={input}
          onChange={(e) => setInput(e.target.value)}
          className="h-9 min-w-[14rem] flex-1 rounded-md border bg-background px-3 text-sm" />
        <select aria-label="Type" value={type} className={selectClass}
          onChange={(e) => { setType(e.target.value); setPage(0); }}>
          {TYPES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Stage" value={stage} className={selectClass}
          onChange={(e) => { setStage(e.target.value); setPage(0); }}>
          <option value="all">All stages</option>
          <option value="NOT_FINISHED">Started, not finished</option>
          {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {!source && (
          <select aria-label="Source" value={filter} className={selectClass}
            onChange={(e) => { setFilter(e.target.value as LeadSource | "all"); setPage(0); }}>
            <option value="all">All sources</option>
            {LEAD_SOURCES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[1080px] text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>{HEADINGS.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {data?.items.map((c) => (
              <tr key={c.key} className="border-t">
                <td className="whitespace-nowrap px-3 py-2 text-xs">{formatIst(c.cameAt)}</td>
                <td className="px-3 py-2">
                  <p className="font-medium">{c.name ?? "Name not given"}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{[c.phone, c.city].filter(Boolean).join(" · ")}</p>
                </td>
                <td className="px-3 py-2">{c.email ?? "—"}</td>
                <td className="px-3 py-2"><SourceBadge source={c.source} /></td>
                <td className="px-3 py-2">{c.role && <Badge variant="secondary">{c.role === "DONOR" ? "Donor" : "Donee"}</Badge>}
                  {c.kind !== "ACCOUNT" && <Badge variant="outline" className="ml-1">{c.kind === "GUEST" ? "Guest" : "Chat only"}</Badge>}</td>
                <td className="whitespace-nowrap px-3 py-2">{c.stage}</td>
                <td className="px-3 py-2"><NextAction contact={c} /></td>
                <td className="px-3 py-2">
                  {c.lastCallAt
                    ? <>{OUTCOME_LABELS[c.lastCallOutcome ?? ""] ?? c.lastCallOutcome}
                        <p className="text-xs text-muted-foreground">{formatIst(c.lastCallAt)}</p></>
                    : <span className="text-xs text-muted-foreground">Not called</span>}
                </td>
                <td className="px-3 py-2">{c.assignedCallerName ?? "Unassigned"}</td>
              </tr>
            ))}
            {data?.items.length === 0 && (
              <tr><td colSpan={HEADINGS.length} className="px-3 py-8 text-center text-muted-foreground">No leads found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {data.page + 1} of {data.totalPages}</span>
          <Button size="sm" variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
