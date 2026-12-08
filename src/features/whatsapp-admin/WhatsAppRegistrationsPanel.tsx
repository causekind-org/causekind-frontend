"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { waRegistrations, type WhatsAppRegistrationPage } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatIst } from "@/features/crm/CrmWhatsAppPanel";

type Who = "ALL" | "DONOR" | "DONEE";

const TYPES: { label: string; value: Who }[] = [
  { label: "All", value: "ALL" },
  { label: "Donors", value: "DONOR" },
  { label: "Donees", value: "DONEE" },
];

/** Status filters, in journey order. Must match WhatsAppRegistrationService on the backend. */
const STATUSES: { value: string; label: string; type: "DONOR" | "DONEE" }[] = [
  { value: "DETAILS_GIVEN", label: "Details given, no account", type: "DONOR" },
  { value: "ACCOUNT_CREATED", label: "Account created", type: "DONOR" },
  { value: "STARTED", label: "Started, form not filled", type: "DONEE" },
  { value: "NEEDS_VIDEO", label: "Video pending", type: "DONEE" },
  { value: "NEEDS_ID", label: "ID photo pending", type: "DONEE" },
  { value: "NEEDS_ADDRESS", label: "Address proof pending", type: "DONEE" },
  { value: "NEEDS_SELFIE", label: "Selfie pending", type: "DONEE" },
  { value: "PROFILE_COMPLETE", label: "Profile complete", type: "DONEE" },
];

const DONE = new Set(["ACCOUNT_CREATED", "PROFILE_COMPLETE"]);

/** WhatsApp admin → Registrations: donors and donees who signed up on WhatsApp, filtered by type and step. */
export function WhatsAppRegistrationsPanel() {
  const [type, setType] = useState<Who>("ALL");
  const [status, setStatus] = useState("ALL");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WhatsAppRegistrationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    waRegistrations(type, status, query, page)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load registrations."))
      .finally(() => setLoading(false));
  }, [type, status, query, page]);

  useEffect(load, [load]);

  const statuses = STATUSES.filter((s) => type === "ALL" || s.type === type);
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {TYPES.map((t) => (
          <Button key={t.value} size="sm" variant={type === t.value ? "default" : "outline"}
            onClick={() => { setType(t.value); setStatus("ALL"); setPage(0); }}>
            {t.label}
          </Button>
        ))}
        <form className="ml-auto flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQuery(q); setPage(0); }}>
          <input aria-label="Search registrations" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Name, phone, email or city" className="w-56 rounded-md border bg-background px-2 py-1.5 text-sm" />
          <Button size="sm" variant="outline" type="submit"><Search className="size-3.5" /></Button>
        </form>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" variant={status === "ALL" ? "secondary" : "ghost"} onClick={() => { setStatus("ALL"); setPage(0); }}>
          Any step
        </Button>
        {statuses.map((s) => (
          <Button key={s.value} size="sm" variant={status === s.value ? "secondary" : "ghost"}
            onClick={() => { setStatus(s.value); setPage(0); }}>
            {s.label}{counts[s.value] ? ` (${counts[s.value]})` : ""}
          </Button>
        ))}
      </div>

      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && data && data.content.length === 0 && <p className="text-sm text-muted-foreground">No registrations here.</p>}

      {!loading && !error && data && data.content.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">Person</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">In the chat now</th>
                <th className="px-3 py-2">Registered</th>
                <th className="px-3 py-2">Last active</th>
              </tr>
            </thead>
            <tbody>
              {data.content.map((r, i) => (
                <tr key={`${r.type}-${r.userId ?? r.phone}-${i}`} className="border-t align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.name ?? "Not given yet"}</div>
                    <div className="text-xs text-muted-foreground">
                      {[r.phone ? `+${r.phone}` : null, r.email, r.city].filter(Boolean).join(" · ")}
                    </div>
                    {r.userId && <div className="text-xs text-muted-foreground">Account #{r.userId}</div>}
                  </td>
                  <td className="px-3 py-2"><Badge variant="outline">{r.type === "DONOR" ? "Donor" : "Donee"}</Badge></td>
                  <td className="px-3 py-2">
                    <Badge variant={DONE.has(r.status) ? "default" : "secondary"}>{r.statusLabel}</Badge>
                  </td>
                  <td className="px-3 py-2 text-xs">{r.currentStep ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">{r.registeredAt ? `${formatIst(r.registeredAt)} IST` : "—"}</td>
                  <td className="px-3 py-2 text-xs">{r.lastActiveAt ? `${formatIst(r.lastActiveAt)} IST` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page + 1} of {data.totalPages} · {data.totalElements} people</span>
          <Button size="sm" variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}
