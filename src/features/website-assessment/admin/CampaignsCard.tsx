"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, Link2, Lock, Plus, Unlock, Users } from "lucide-react";
import { CardTitle, GlassCard, StatusBadge } from "@/components/staff/primitives";
import { toast } from "@/lib/toast";
import { adminApi } from "../api";
import { btnGhost, btnPrimary, errorMessage, field, fmtDate } from "../format";
import type { CampaignRow, Options } from "../types";
import { ConfirmDialog, CopyButton, Field } from "./controls";

/** How many sign-up links show before "Show more", so the figures below stay in view. */
const VISIBLE = 3;

/** The public sign-up links of one mode, with copy, open, filter, close and reopen. Open links come first. */
export function CampaignsCard({ campaigns, options, loading, error, onRetry, onNew, onFilter, onChanged }: {
  campaigns: CampaignRow[]; options: Options; loading: boolean; error: string | null; onRetry: () => void;
  onNew: () => void; onFilter: (c: CampaignRow) => void; onChanged: () => void;
}) {
  const [closing, setClosing] = useState<CampaignRow | null>(null);
  const [reopening, setReopening] = useState<CampaignRow | null>(null);
  const [days, setDays] = useState(String(options.limits.defaultSignupDays));
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // Open links first, newest first within each group (the server sends newest first).
  const ordered = [...campaigns].sort((a, b) => Number(b.open) - Number(a.open));
  const shown = showAll ? ordered : ordered.slice(0, VISIBLE);
  const hidden = ordered.length - shown.length;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); onChanged(); return true; }
    catch (e) { toast.error(errorMessage(e, "That didn't work. Please try again.")); return false; }
    finally { setBusy(false); }
  };

  return (
    <GlassCard solid compact>
      <CardTitle compact icon={Link2} title="Public sign-up links"
        description="Share one link; candidates sign in with their email and file their reports themselves."
        action={<button type="button" className={btnPrimary} onClick={onNew}><Plus className="size-4" aria-hidden />New sign-up link</button>} />
      {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" className="font-semibold underline" onClick={onRetry}>Try again</button></p>}
      {!error && loading && campaigns.length === 0 && <p className="text-sm text-stone-500">Loading…</p>}
      {!error && !loading && campaigns.length === 0 && <p className="text-sm text-stone-500">No sign-up links yet.</p>}
      <ul className="divide-y divide-stone-200">
        {shown.map(c => (
          <li key={c.id} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-stone-900">{c.title}</span>
                <StatusBadge label={c.open ? "Open" : "Closed"} tone={c.open ? "success" : "neutral"} />
              </div>
              <p className="mt-0.5 break-all font-mono text-xs text-stone-600">{c.joinUrl}</p>
              <p className="mt-0.5 text-xs text-stone-500">
                {c.maxCandidates ? `${c.candidates} of ${c.maxCandidates} places taken` : `${c.candidates} ${c.candidates === 1 ? "candidate" : "candidates"}`}
                {" · "}{c.open ? "closes" : "closed"} {fmtDate(c.closedAt ?? c.closesAt)}
                {c.reviewer ? ` · reviewer ${c.reviewer.name}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <CopyButton text={c.joinUrl} label="Copy link" className={btnGhost} />
              <a href={c.joinUrl} target="_blank" rel="noopener noreferrer" className={btnGhost}><ExternalLink className="size-3.5" aria-hidden />Open</a>
              <button type="button" className={btnGhost} onClick={() => onFilter(c)}><Users className="size-3.5" aria-hidden />Candidates</button>
              {c.open
                ? <button type="button" className={btnGhost} onClick={() => setClosing(c)}><Lock className="size-3.5" aria-hidden />Close sign-ups</button>
                : <button type="button" className={btnGhost} onClick={() => { setDays(String(options.limits.defaultSignupDays)); setReopening(c); }}><Unlock className="size-3.5" aria-hidden />Reopen sign-ups</button>}
            </div>
          </li>
        ))}
      </ul>
      {ordered.length > VISIBLE && (
        <button type="button" className={btnGhost} aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>
          <ChevronDown className={`size-3.5 transition-transform ${showAll ? "rotate-180" : ""}`} aria-hidden />
          {showAll ? "Show fewer sign-up links" : `Show ${hidden} more sign-up ${hidden === 1 ? "link" : "links"}`}
        </button>
      )}
      <ConfirmDialog open={!!closing} title="Close sign-ups?" confirmLabel="Close sign-ups" busy={busy}
        body="No one new can join through this link. Candidates who already joined can still sign in and finish."
        onCancel={() => setClosing(null)}
        onConfirm={async () => { if (closing && await act(() => adminApi.closeCampaign(closing.id), "Sign-ups closed.")) setClosing(null); }} />
      <ConfirmDialog open={!!reopening} title="Reopen sign-ups?" confirmLabel="Reopen" busy={busy}
        body="New candidates can join through this link again until the new closing date."
        onCancel={() => setReopening(null)}
        onConfirm={async () => {
          if (!reopening) return;
          const n = Math.min(options.limits.maxSignupDays, Math.max(1, Math.round(Number(days) || 1)));
          if (await act(() => adminApi.reopenCampaign(reopening.id, n), "Sign-ups reopened.")) setReopening(null);
        }}>
        <Field label="Close again in (days)">{p => <input {...p} type="number" min={1} max={options.limits.maxSignupDays} value={days} onChange={e => setDays(e.target.value)} className={field} />}</Field>
      </ConfirmDialog>
    </GlassCard>
  );
}
