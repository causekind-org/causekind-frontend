"use client";

import type { ReactNode } from "react";
import type { WhatsAppMatchSource } from "@/lib/api";
import { Button } from "@/components/ui/button";
import type { StatusTone } from "@/components/staff/primitives";

/** Shared bits for the WhatsApp admin panels. */
export function waWhen(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function waTone(status: string | null | undefined): StatusTone {
  switch ((status ?? "").toUpperCase()) {
    case "SENT": case "DELIVERED": case "READ": case "RECEIVED": case "ACCEPTED": case "OPTED_IN": case "CLOSED": return "success";
    case "FAILED": case "REJECTED": case "OPTED_OUT": return "danger";
    case "PENDING": case "RETRY": case "SENDING": case "NEW": case "OPEN": return "waiting";
    case "CONTACTED": return "info";
    default: return "neutral";
  }
}

export function WhatsAppPager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm">
      <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-[color:var(--st-text-2)]">Page {page + 1} of {pages}</span>
      <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  );
}

export function WhatsAppSelect({ value, onChange, options, label }: {
  value: string; onChange: (v: string) => void; options: [string, string][]; label: string;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className="h-10 rounded-xl border border-[color:var(--wa-line,#e5e7eb)] bg-white px-3 text-sm">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

export function WhatsAppTable({ head, children, empty, narrow }: {
  head: string[]; children: ReactNode; empty?: boolean;
  /** Wrap the text instead of scrolling sideways, for two tables next to each other. */
  narrow?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[color:var(--wa-line,#e5e7eb)] bg-white">
      <table className={`w-full text-sm ${narrow ? "min-w-[420px]" : "min-w-[680px]"}`}>
        <thead className="border-b text-left">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">{h}</th>)}</tr>
        </thead>
        <tbody>
          {empty && <tr><td colSpan={head.length} className="px-3 py-6 text-center text-muted-foreground">Nothing here yet.</td></tr>}
          {children}
        </tbody>
      </table>
    </div>
  );
}

/** A WhatsApp number for the screen: 10 digits, no +91. The server keeps 91 and 10 digits behind the scenes. */
export function waPhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const s = raw.trim().replace(/^\+/, "");
  return /^91.{10}$/.test(s) ? s.slice(2) : s;
}

/** Where the item was given or the request was made: it decides how that person is told. */
export function SourceLabel({ source }: { source?: WhatsAppMatchSource }) {
  const site = source === "WEBSITE";
  return (
    <span className={`ml-1.5 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
      site ? "bg-blue-100 text-blue-900" : "bg-emerald-100 text-emerald-900"}`}>{site ? "From website" : "From WhatsApp"}</span>
  );
}
