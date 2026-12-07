"use client";

import { SaLoadError } from "./SaLoadError";
import { serverDate } from "@/lib/serverTime";
import { Fragment, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { superAdminAuditLog, type AuditLogEntry } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

/** Read-only trail of every recorded admin/super-admin action — the direct fix
 * for the SQL console and generic entity CRUD previously leaving zero record
 * of who ran what. */
export function AuditLogPanel() {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [actorFilter, setActorFilter] = useState("");
  // Entries whose details are open in a panel right under the row ("View").
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const toggle = (id: number) =>
    setExpanded(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  function load() {
    setLoading(true);
    setFailed(false);
    superAdminAuditLog(page, 25, actorFilter ? { actorEmail: actorFilter } : undefined)
      .then(res => { setEntries(res.content); setTotalPages(res.totalPages); })
      .catch(() => { setFailed(true); toast.error("Failed to load audit log."); })
      .finally(() => setLoading(false));
  }

  useEffect(load, [page]);

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex gap-2 items-center">
        <Input
          placeholder="Filter by actor email…"
          value={actorFilter}
          onChange={(e) => setActorFilter(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { setPage(0); load(); } }}
          className="h-9 max-w-xs text-xs"
        />
        <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => { setPage(0); load(); }}>Filter</Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="size-8 animate-spin text-muted-foreground" /></div>
      ) : failed ? (
        <SaLoadError what="the audit log" onRetry={load} />
      ) : entries.length === 0 ? (
        <p className="text-sm text-muted-foreground py-10 text-center">No audit entries found.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-xs">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="px-3 py-1.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">When</th>
                <th className="px-3 py-1.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Actor</th>
                <th className="px-3 py-1.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground">Action</th>
                <th className="px-3 py-1.5 text-left text-2xs font-semibold uppercase tracking-wider text-muted-foreground"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.map(e => (
                <Fragment key={e.id}>
                <tr>
                  <td className="px-3 py-1.5 whitespace-nowrap text-xs text-muted-foreground">
                    {serverDate(e.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </td>
                  <td className="px-3 py-1.5">
                    <span className="whitespace-nowrap">{e.actorEmail}</span>
                  </td>
                  <td className="px-3 py-1.5 font-medium">{e.action}</td>
                  <td className="px-3 py-1.5 text-right">
                    <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs" aria-expanded={expanded.has(e.id)} onClick={() => toggle(e.id)}>
                      {expanded.has(e.id) ? "Hide" : "View"}
                    </Button>
                  </td>
                </tr>
                {expanded.has(e.id) && (
                  // No divider above: the panel belongs to the row it opened from.
                  <tr className="!border-t-0">
                    <td colSpan={4} className="px-3 pb-3 pt-0">
                      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 rounded-lg bg-muted/40 px-4 py-2.5 sm:grid-cols-[auto_auto_1fr]">
                        {([
                          ["Role", e.actorRole],
                          ["Entity", e.entityType ? `${e.entityType}${e.entityId ? ` #${e.entityId}` : ""}` : "—"],
                          ["Detail", e.detail ?? "—"],
                        ] as const).map(([k, v]) => (
                          <div key={k} className="min-w-0">
                            <dt className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">{k}</dt>
                            <dd className="mt-0.5 whitespace-pre-wrap break-words">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Prev</Button>
        <span className="text-sm text-muted-foreground">Page {page + 1} of {Math.max(totalPages, 1)}</span>
        <Button variant="outline" size="sm" disabled={page + 1 >= totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
      </div>
    </div>
  );
}
