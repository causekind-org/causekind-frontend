"use client";

import { useCallback, useEffect, useState } from "react";
import {
  superAdminSignupBlocks,
  superAdminAddSignupBlock,
  superAdminRemoveSignupBlock,
  type SaSignupBlock,
} from "@/lib/api";
import { saTheme } from "@/components/super-admin/saTheme";
import { SaLoadError } from "./SaLoadError";
import { Loader2, Trash2 } from "lucide-react";

/**
 * Blocked emails and email sites. Anything on this list cannot make a new account or
 * join the mailing list. To stop an existing account, suspend it in User 360.
 */
export function SignupBlocksPanel({ isDark }: { isDark: boolean }) {
  const t = saTheme(isDark);
  const [rows, setRows] = useState<SaSignupBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pattern, setPattern] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      setRows(await superAdminSignupBlocks());
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function onAdd() {
    if (!pattern.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await superAdminAddSignupBlock({ pattern: pattern.trim(), reason: reason.trim() || undefined });
      setPattern("");
      setReason("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not block this.");
    } finally {
      setSaving(false);
    }
  }

  async function onRemove(row: SaSignupBlock) {
    if (!window.confirm(`Unblock ${row.pattern}?`)) return;
    try {
      await superAdminRemoveSignupBlock(row.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not unblock this.");
    }
  }

  const shown = rows.filter((r) => r.pattern.includes(filter.trim().toLowerCase()));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className={`ck-page-title ${t.heading}`}>Blocked emails</h2>
        <p className={`text-sm ${t.muted}`}>
          Emails and email sites on this list can&apos;t make a new account or join the mailing list.
          To stop someone who already has an account, suspend them in User 360.
        </p>
      </div>

      <div className={`space-y-4 rounded-xl border p-5 ${t.card}`}>
        <div className="flex flex-wrap gap-3">
          <input
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void onAdd(); }}
            aria-label="Email or site to block"
            placeholder="name@site.com or site.com"
            className={`min-w-[240px] flex-1 rounded-lg border px-3 py-2 text-sm ${t.input}`}
          />
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason"
            placeholder="Reason (optional)"
            className={`min-w-[200px] flex-1 rounded-lg border px-3 py-2 text-sm ${t.input}`}
          />
          <button
            type="button"
            onClick={() => void onAdd()}
            disabled={saving || !pattern.trim()}
            className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${t.btnAccent}`}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Block
          </button>
        </div>
        <p className={`text-xs ${t.dim}`}>
          A full email blocks one person. A site (like tempmail.com) blocks every email from that site.
        </p>
        {error && <p className="text-sm text-red-500">{error}</p>}
      </div>

      <div className={`space-y-4 rounded-xl border p-5 ${t.card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`text-sm font-medium ${t.text}`}>{rows.length} blocked</p>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Search the list"
            placeholder="Search"
            className={`w-56 rounded-lg border px-3 py-2 text-sm ${t.input}`}
          />
        </div>

        {loading ? (
          <div className={`flex items-center gap-2 py-6 text-sm ${t.muted}`}>
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : loadFailed ? (
          <SaLoadError what="the blocked list" onRetry={() => void load()} />
        ) : shown.length === 0 ? (
          <p className={`py-6 text-sm ${t.muted}`}>Nothing here.</p>
        ) : (
          <ul className={`divide-y ${t.divide}`}>
            {shown.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-4 py-3">
                <span className={`rounded-md border px-2 py-0.5 text-xs ${r.kind === "EMAIL" ? t.badgeDanger : t.badge}`}>
                  {r.kind === "EMAIL" ? "Email" : "Site"}
                </span>
                <span className={`min-w-[180px] flex-1 font-mono text-sm ${t.text}`}>{r.pattern}</span>
                <span className={`min-w-[160px] flex-1 text-sm ${t.muted}`}>{r.reason ?? "—"}</span>
                <span className={`text-xs ${t.dim}`}>
                  {r.createdBy ?? ""}{r.createdAt ? ` · ${r.createdAt.slice(0, 10)}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => void onRemove(r)}
                  aria-label={`Unblock ${r.pattern}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${t.btn}`}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Unblock
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
