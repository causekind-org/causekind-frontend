"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Phone } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  WA_CALL_OUTCOMES, crmWhatsAppClose, crmWhatsAppLogCall, crmWhatsAppRequests,
  type WhatsAppCrmPage, type WhatsAppCrmRequest,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const FILTERS: { label: string; value: "OPEN" | "CLOSED" | "ALL" }[] = [
  { label: "To call", value: "OPEN" },
  { label: "Done", value: "CLOSED" },
  { label: "All", value: "ALL" },
];

export function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}

export function outcomeLabel(value: string) {
  return WA_CALL_OUTCOMES.find((o) => o.value === value)?.label ?? value;
}

const field = "w-full rounded-md border bg-background px-2 py-1.5 text-sm";

/** Every call logged for one request: result, query, what was done, who, when. */
export function WhatsAppCallHistory({ request }: { request: WhatsAppCrmRequest }) {
  if (request.calls.length === 0) return <p className="text-xs text-muted-foreground">No calls logged yet.</p>;
  return (
    <ul className="space-y-2">
      {request.calls.map((c) => (
        <li key={c.id} className="rounded-md border bg-muted/30 p-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={c.outcome === "CONNECTED" ? "default" : "secondary"}>{outcomeLabel(c.outcome)}</Badge>
            <span className="text-muted-foreground">{formatIst(c.at)} IST · {c.actorEmail}</span>
          </div>
          {c.query && <p className="mt-1"><strong>Query:</strong> {c.query}</p>}
          {c.resolution && <p className="mt-0.5"><strong>What we did:</strong> {c.resolution}</p>}
        </li>
      ))}
    </ul>
  );
}

function LogCallForm({ request, onSaved }: { request: WhatsAppCrmRequest; onSaved: () => void }) {
  const [outcome, setOutcome] = useState("CONNECTED");
  const [query, setQuery] = useState("");
  const [resolution, setResolution] = useState("");
  const [markDone, setMarkDone] = useState(false);
  const [saving, setSaving] = useState(false);
  const connected = outcome === "CONNECTED";

  async function save() {
    setSaving(true);
    try {
      await crmWhatsAppLogCall(request.id, { outcome, query, resolution, markDone: connected && markDone });
      toast.success(connected && markDone ? "Call saved and marked done." : "Call saved.");
      setQuery(""); setResolution(""); setMarkDone(false);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the call.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-2 rounded-md border p-3">
      <p className="text-xs font-semibold">Log a call</p>
      <select aria-label="Call result" className={field} value={outcome} onChange={(e) => setOutcome(e.target.value)}>
        {WA_CALL_OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {connected && (
        <>
          <textarea aria-label="What was the query" className={field} rows={2} maxLength={2000} value={query}
            placeholder="What did they want? (their query or problem)" onChange={(e) => setQuery(e.target.value)} />
          <textarea aria-label="What CauseKind did" className={field} rows={2} maxLength={2000} value={resolution}
            placeholder="What did we do or tell them? (the result)" onChange={(e) => setResolution(e.target.value)} />
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} />
            Solved: mark this request done
          </label>
        </>
      )}
      <Button size="sm" disabled={saving || (connected && !query.trim())} onClick={save}>
        {saving ? <Loader2 className="size-3.5 animate-spin" /> : null} Save call
      </Button>
    </div>
  );
}

/** CRM → WhatsApp: people who tapped "Talk to a human" on WhatsApp, to call back and log the result. */
export function CrmWhatsAppPanel({ latestAt = 0 }: { latestAt?: number }) {
  const [status, setStatus] = useState<"OPEN" | "CLOSED" | "ALL">("OPEN");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WhatsAppCrmPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback((quiet?: boolean) => {
    if (!quiet) setLoading(true);
    setError(null);
    crmWhatsAppRequests(status, page)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the WhatsApp requests."))
      .finally(() => setLoading(false));
  }, [status, page]);

  useEffect(() => load(), [load]);

  // Someone asked just now: show them without closing a call that is being written down.
  const shownAt = useRef(latestAt);
  useEffect(() => {
    if (latestAt > shownAt.current) load(true);
    shownAt.current = latestAt;
  }, [latestAt, load]);

  // A click anywhere outside the open card hides its call history (owner, 2026-12-10).
  useEffect(() => {
    if (openId === null) return;
    const hide = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(`[data-wa-card="${openId}"]`)) setOpenId(null);
    };
    document.addEventListener("mousedown", hide);
    return () => document.removeEventListener("mousedown", hide);
  }, [openId]);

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

      {!loading && !error && data && data.content.map((r) => {
        const last = r.calls[0];
        const open = openId === r.id;
        return (
          <div key={r.id} data-wa-card={r.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">{r.name ?? "Unknown"}</div>
                <div className="text-xs text-muted-foreground">{[r.email, r.city].filter(Boolean).join(" · ")}</div>
                <a href={`tel:${r.phone}`} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary">
                  <Phone className="size-3.5" /> {r.phone}
                </a>
              </div>
              <div className="text-xs text-muted-foreground">
                Asked {formatIst(r.createdAt)} IST
                {r.askedAgainAt && <Badge variant="destructive" className="ml-2">Asked again {formatIst(r.askedAgainAt)}</Badge>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {last && <Badge variant="outline">Last call: {outcomeLabel(last.outcome)}</Badge>}
                {r.status === "OPEN" ? (
                  <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => close(r)}>Mark done</Button>
                ) : (
                  <Badge variant="secondary">Done{r.closedBy ? ` by ${r.closedBy}` : ""}</Badge>
                )}
                <Button size="sm" onClick={() => setOpenId(open ? null : r.id)}>{open ? "Hide" : "Log call / history"}</Button>
              </div>
            </div>
            <p className="mt-2 text-xs"><strong>Wrote on WhatsApp:</strong> {r.lastMessage ?? "—"}</p>
            {open && (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <LogCallForm request={r} onSaved={() => load()} />
                <WhatsAppCallHistory request={r} />
              </div>
            )}
          </div>
        );
      })}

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
