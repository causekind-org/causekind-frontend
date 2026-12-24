"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import Link from "@/components/AppLink";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2, Phone } from "lucide-react";
import { waFundraisers, type WhatsAppFundraiserRow } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { waPhone } from "./WhatsAppAdminBits";

const CATEGORY: Record<string, string> = {
  MEDICAL: "Medical", EDUCATION: "Education", EMERGENCY_HOUSEHOLD: "Emergency at home", OTHER: "Other",
};
const URGENCY: Record<string, string> = {
  IMMEDIATE: "Immediately", WITHIN_3_DAYS: "Within 3 days", WITHIN_WEEK: "Within a week",
  WITHIN_2_WEEKS: "Within 2 weeks", WITHIN_MONTH: "Within a month", NOT_URGENT: "Not urgent",
};
const HOT = new Set(["IMMEDIATE", "WITHIN_3_DAYS"]);
const nice = (s: string | null) => (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") : "—");

function when(v: string | null) {
  if (!v) return "—";
  return new Date(v).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function rupees(n: number | null) {
  return n == null ? "—" : `₹${Number(n).toLocaleString("en-IN")}`;
}

/** WhatsApp admin → Fundraisers: requests started on WhatsApp, waiting for the team's call. */
/** `onOpen`: in the admin console, open an application in place instead of going to /whatsapp-admin. */
export function WhatsAppFundraisersPanel({ onOpen }: { onOpen?: (id: number) => void } = {}) {
  const [rows, setRows] = useState<WhatsAppFundraiserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "DRAFT" | "OTHER">("ALL");

  const load = () => {
    waFundraisers().then(setRows).catch((e) => setError(e instanceof Error ? e.message : "Could not load fundraisers."));
  };
  useEffect(load, []);
  useWhatsAppAutoRefresh(load);

  const shown = useMemo(() => (rows ?? []).filter((r) =>
    filter === "ALL" || (filter === "DRAFT") === (r.status === "DRAFT")), [rows, filter]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!rows) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex gap-1">
        {([["ALL", "All"], ["DRAFT", "Being filled"], ["OTHER", "Submitted / reviewed"]] as const).map(([v, l]) => (
          <Button key={v} size="sm" variant={filter === v ? "default" : "outline"} onClick={() => setFilter(v)}>
            {l} ({(rows ?? []).filter((r) => v === "ALL" || (v === "DRAFT") === (r.status === "DRAFT")).length})
          </Button>
        ))}
      </div>

      {shown.length === 0 && <p className="text-sm text-muted-foreground">No fundraiser requests here yet.</p>}

      <div className="grid gap-3">
        {shown.map((r) => (
          <article key={r.id} className="rounded-xl border bg-white p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-base font-semibold">{r.reference} · {CATEGORY[r.category ?? ""] ?? nice(r.category)}</p>
                <p className="text-muted-foreground">Asked {when(r.createdAt)}</p>
                {r.progress && <p className="mt-1 text-xs font-medium text-amber-700">Now: {r.progress}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {r.urgency && <Badge variant={HOT.has(r.urgency) ? "destructive" : "secondary"}>{URGENCY[r.urgency] ?? nice(r.urgency)}</Badge>}
                <Badge variant={r.status === "DRAFT" ? "outline" : "default"}>{r.status === "DRAFT" ? "Being filled on WhatsApp" : nice(r.status)}</Badge>
              </div>
            </div>

            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-xs text-muted-foreground">Asked by</dt><dd className="font-medium">{r.applicantName ?? "—"}</dd></div>
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd className="font-medium">
                  {r.phone && r.phone !== "—" ? <a className="inline-flex items-center gap-1 text-primary" href={`tel:${r.phone}`}><Phone className="size-3.5" />{waPhone(r.phone)}</a> : "—"}
                </dd>
              </div>
              <div><dt className="text-xs text-muted-foreground">For</dt>
                <dd className="font-medium">{r.forSelf ? "Themselves" : `${r.beneficiaryName ?? "—"}${r.relationship ? ` (${r.relationship})` : ""}`}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Amount needed</dt><dd className="font-medium">{rupees(r.amount)}</dd></div>
            </dl>

            {r.whatHappened && (
              <div className="mt-3 rounded-lg bg-muted/40 p-3">
                <p className="text-xs font-semibold text-muted-foreground">What happened</p>
                <p className="whitespace-pre-wrap">{r.whatHappened}</p>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {r.email && <span>{r.email}</span>}
              {onOpen ? (
                <button type="button" onClick={() => onOpen(r.id)} className="inline-flex items-center gap-1 font-medium text-primary">
                  Open full application <ExternalLink className="size-3.5" />
                </button>
              ) : (
                <Link href={`/whatsapp-admin/fundraisers/${r.id}`}
                  className="inline-flex items-center gap-1 font-medium text-primary">
                  Open full application <ExternalLink className="size-3.5" />
                </Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
