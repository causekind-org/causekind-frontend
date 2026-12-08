"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Phone } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  crmWhatsAppClose, crmWhatsAppRequests, crmWhatsAppRevealPhone,
  type WhatsAppCrmPage, type WhatsAppCrmRequest,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const FILTERS: { label: string; value: "OPEN" | "CLOSED" | "ALL" }[] = [
  { label: "To call", value: "OPEN" },
  { label: "Done", value: "CLOSED" },
  { label: "All", value: "ALL" },
];

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}

/** CRM → WhatsApp: people who tapped "Talk to a human" on WhatsApp, for a telecaller to call back. */
export function CrmWhatsAppPanel() {
  const [status, setStatus] = useState<"OPEN" | "CLOSED" | "ALL">("OPEN");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WhatsAppCrmPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phones, setPhones] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    crmWhatsAppRequests(status, page)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the WhatsApp requests."))
      .finally(() => setLoading(false));
  }, [status, page]);

  useEffect(load, [load]);

  async function reveal(r: WhatsAppCrmRequest) {
    setBusy(r.id);
    try {
      const { phone } = await crmWhatsAppRevealPhone(r.id);
      setPhones((p) => ({ ...p, [r.id]: phone }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not show the number.");
    } finally {
      setBusy(null);
    }
  }

  async function close(r: WhatsAppCrmRequest) {
    setBusy(r.id);
    try {
      await crmWhatsAppClose(r.id);
      toast.success("Marked as done.");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not mark it as done.");
    } finally {
      setBusy(null);
    }
  }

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
      {!loading && !error && data && data.content.length === 0 && (
        <p className="text-sm text-muted-foreground">No WhatsApp requests here.</p>
      )}

      {!loading && !error && data && data.content.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Person</th>
                <th className="px-3 py-2">What they wrote last</th>
                <th className="px-3 py-2">Asked at</th>
                <th className="px-3 py-2">Phone</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.content.map((r) => (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.name ?? "Unknown"}</div>
                    <div className="text-xs text-muted-foreground">{[r.email, r.city].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="max-w-xs px-3 py-2 text-xs">{r.lastMessage ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">{formatIst(r.createdAt)} IST</td>
                  <td className="px-3 py-2">
                    {phones[r.id] ? (
                      <a href={`tel:${phones[r.id]}`} className="inline-flex items-center gap-1 font-medium text-primary">
                        <Phone className="size-3.5" /> {phones[r.id]}
                      </a>
                    ) : (
                      <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => reveal(r)}>
                        {r.maskedPhone} · Show
                      </Button>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {r.status === "OPEN" ? (
                      <Button size="sm" disabled={busy === r.id} onClick={() => close(r)}>Mark done</Button>
                    ) : (
                      <Badge variant="secondary">Done{r.closedBy ? ` by ${r.closedBy}` : ""}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
