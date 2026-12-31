"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { waSupportReport, type WhatsAppCrmPage } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WhatsAppCallHistory, formatIst } from "@/features/crm/CrmWhatsAppPanel";

const FILTERS: { label: string; value: "OPEN" | "CLOSED" | "ALL" }[] = [
  { label: "All", value: "ALL" },
  { label: "Open", value: "OPEN" },
  { label: "Done", value: "CLOSED" },
];

/** WhatsApp admin: read-only report of "Talk to a human" requests, their query and what the team did. */
export function WhatsAppSupportReportPanel() {
  const [status, setStatus] = useState<"OPEN" | "CLOSED" | "ALL">("ALL");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WhatsAppCrmPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((quiet?: boolean) => {
    if (!quiet) setLoading(true);
    setError(null);
    waSupportReport(status, page)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the report."))
      .finally(() => setLoading(false));
  }, [status, page]);

  useEffect(() => load(), [load]);
  useWhatsAppAutoRefresh(() => load(true));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.value} size="sm" variant={status === f.value ? "default" : "outline"}
            onClick={() => { setStatus(f.value); setPage(0); }}>
            {f.label}
          </Button>
        ))}
      </div>
      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && data && data.content.length === 0 && <p className="text-sm text-muted-foreground">No requests here.</p>}
      {!loading && !error && data && data.content.map((r) => (
        <div key={r.id} className="rounded-lg border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-medium">{r.name ?? "Unknown"}</span>
              <span className="ml-2 text-xs text-muted-foreground">{r.phone}{r.city ? ` · ${r.city}` : ""}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              Asked {formatIst(r.createdAt)} IST
              {r.askedAgainAt && <Badge variant="destructive">Asked again {formatIst(r.askedAgainAt)}</Badge>}
              {r.status === "OPEN" ? <Badge variant="destructive">Open</Badge>
                : <Badge variant="secondary">Done{r.closedBy ? ` by ${r.closedBy}` : ""}</Badge>}
            </div>
          </div>
          <p className="mt-2 text-xs"><strong>Wrote on WhatsApp:</strong> {r.lastMessage ?? "—"}</p>
          <div className="mt-2"><WhatsAppCallHistory request={r} /></div>
        </div>
      ))}
      {data && data.totalPages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page + 1} of {data.totalPages}</span>
          <Button size="sm" variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
