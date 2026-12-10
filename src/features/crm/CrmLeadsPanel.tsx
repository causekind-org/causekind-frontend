"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";

export const LEAD_SOURCES = [
  ["instagram", "Instagram", "bg-pink-100 text-pink-800"],
  ["facebook", "Facebook", "bg-blue-100 text-blue-800"],
  ["meta", "Meta", "bg-indigo-100 text-indigo-800"],
  ["youtube", "YouTube", "bg-red-100 text-red-800"],
  ["twitter", "X (Twitter)", "bg-slate-200 text-slate-900"],
  ["website", "Website", "bg-amber-100 text-amber-900"],
  ["chatgpt", "ChatGPT", "bg-emerald-100 text-emerald-800"],
  ["whatsapp", "WhatsApp", "bg-green-100 text-green-800"],
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number][0];

export type Lead = {
  id: number; source: LeadSource; name: string; email: string | null; phone: string | null;
  type: "Donor" | "Donee" | null; nextAction: string | null;
};

const STATS: [string, (l: Lead[]) => number][] = [
  ["Total leads", (l) => l.length],
  ["Donors", (l) => l.filter((x) => x.type === "Donor").length],
  ["Donees", (l) => l.filter((x) => x.type === "Donee").length],
  ["Needs action", (l) => l.filter((x) => x.nextAction).length],
];

/**
 * Leads from every channel, or from one {@code source}. The lead sources are not connected to the backend
 * yet (owner, 2026-12-10: connection comes later), so the list is empty until they are.
 */
export function CrmLeadsPanel({ source, leads = [] }: { source?: LeadSource; leads?: Lead[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<LeadSource | "all">("all");
  const only = source ?? (filter === "all" ? null : filter);
  const mine = leads.filter((l) => !source || l.source === source);
  const needle = q.trim().toLowerCase();
  const shown = mine.filter((l) => (!only || l.source === only)
    && (!needle || [l.name, l.email, l.phone].some((v) => v?.toLowerCase().includes(needle))));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {STATS.map(([label, count]) => (
          <div key={label} className="rounded-lg border p-3">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{count(mine)}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <input aria-label="Search leads" placeholder="Search name, email or phone" value={q} onChange={(e) => setQ(e.target.value)}
          className="h-9 min-w-[14rem] flex-1 rounded-md border bg-background px-3 text-sm" />
        {!source && (
          <select aria-label="Source" value={filter} onChange={(e) => setFilter(e.target.value as LeadSource | "all")}
            className="h-9 rounded-md border bg-background px-2 text-sm">
            <option value="all">All sources</option>
            {LEAD_SOURCES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              {["Name", "Email", "Phone number", "Source", "Type", "Next action"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => {
              const [, label, colour] = LEAD_SOURCES.find((s) => s[0] === l.source)!;
              return (
                <tr key={l.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{l.name}</td>
                  <td className="px-3 py-2">{l.email ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2">{l.phone ?? "—"}</td>
                  <td className="px-3 py-2"><Badge className={colour}>{label}</Badge></td>
                  <td className="px-3 py-2">{l.type ?? "—"}</td>
                  <td className="px-3 py-2">{l.nextAction ?? "None"}</td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                No leads yet. This will fill once the source is connected.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
