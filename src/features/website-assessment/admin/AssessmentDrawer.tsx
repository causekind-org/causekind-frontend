"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Ban, CheckCircle2, ExternalLink, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/staff/primitives";
import { toast } from "@/lib/toast";
import { adminApi } from "../api";
import {
  STATE_TONE, btnDanger, btnPrimary, btnSecondary, errorMessage, field, fmtDateTime, labelOf, relative, unit,
} from "../format";
import type { AssessmentDetail, Options } from "../types";
import { ConfirmDialog, CopyButton, Field, StaffSelect } from "./controls";
import { ReportCard } from "./ReportCard";

type Pending = null | "withdraw" | "delete" | "reopen";

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-2xs font-bold uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-stone-900">{children}</dd>
    </div>
  );
}

/** Everything about one candidate's assessment: facts, actions, internal review and every report. */
export function AssessmentDrawer({ id, options, onClose, onChanged }: {
  id: number | null; options: Options; onClose: () => void; onChanged: () => void;
}) {
  const [d, setD] = useState<AssessmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reviewer, setReviewer] = useState<number | null>(null);
  const [staff, setStaff] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [reopenDays, setReopenDays] = useState(3);
  const [reopenNotify, setReopenNotify] = useState(true);
  const [openReport, setOpenReport] = useState<number | null>(null);

  const apply = useCallback((next: AssessmentDetail) => {
    setD(next);
    setReviewer(next.reviewer?.id ?? null);
    setStaff(next.row.staff?.id ?? null);
    setNotes(next.reviewerNotes ?? "");
  }, []);

  const load = useCallback(() => {
    if (id === null) return;
    setError(null);
    adminApi.detail(id).then(apply).catch(e => setError(errorMessage(e, "We couldn't load this assessment.")));
  }, [id, apply]);

  useEffect(() => { setD(null); setOpenReport(null); load(); }, [load]);

  const run = async (key: string, action: () => Promise<AssessmentDetail | void>, done: string) => {
    setBusy(key);
    try {
      const next = await action();
      if (next) apply(next);
      toast.success(done);
      onChanged();
      return true;
    } catch (e) {
      toast.error(errorMessage(e, "That didn't work. Please try again."));
      return false;
    } finally { setBusy(null); }
  };

  const fetchLink = async () => {
    if (!d) throw new Error("not loaded");
    const res = await adminApi.link(d.row.id);
    return res.link;
  };

  const r = d?.row;
  const word = r ? unit(r.mode, true) : "reports";
  const critical = d?.reports.filter(x => x.severity === "CRITICAL").length ?? 0;

  return (
    <Dialog open={id !== null} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent
        className="left-auto right-0 top-0 h-dvh max-h-dvh w-full max-w-[880px] translate-x-0 translate-y-0 rounded-none border-y-0 border-r-0 bg-[#faf7f2] data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=open]:slide-in-from-right-8"
        aria-describedby={undefined}>
        <div className="shrink-0 border-b border-stone-200 bg-white px-5 py-4 pr-14">
          <DialogTitle className="text-lg font-bold text-stone-900">{r ? r.candidateName : "Assessment"}</DialogTitle>
          {r && <DialogDescription className="mt-0.5 text-sm text-stone-600">{r.title} · #{r.id}</DialogDescription>}
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="ms-1 font-semibold underline" onClick={load}>Try again</button></div>}
          {!d && !error && <div className="flex items-center gap-2 text-sm text-stone-500"><Loader2 className="size-4 animate-spin" aria-hidden />Loading…</div>}
          {d && r && (
            <>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-4">
                <Fact label="Status"><StatusBadge label={labelOf(options.states, r.state)} tone={STATE_TONE[r.state]} /></Fact>
                <Fact label="Taken by">{r.staff?.name ?? "External candidate"}</Fact>
                <Fact label="Reviewer">{d.reviewer?.name ?? "—"}</Fact>
                <Fact label="Email / phone">{r.candidateEmail ?? "—"}{r.candidatePhone ? <><br />{r.candidatePhone}</> : null}</Fact>
                <Fact label="Started">{fmtDateTime(r.startedAt)}</Fact>
                <Fact label="Submitted">{fmtDateTime(r.submittedAt)}</Fact>
                <Fact label="Expires">{fmtDateTime(r.expiresAt)}<span className="block text-xs text-stone-500">{relative(r.expiresAt)}</span></Fact>
                <Fact label="Created by">{r.source === "SIGNUP" ? `Self sign-up${r.campaignTitle ? ` · ${r.campaignTitle}` : ""}` : d.createdBy?.name ?? "—"}<span className="block text-xs text-stone-500">{fmtDateTime(r.createdAt)}</span></Fact>
              </dl>

              <div className="flex flex-wrap gap-2">
                {d.allowed.copyLink && <CopyButton text={fetchLink} label="Copy candidate link" />}
                {d.allowed.copyLink && (
                  <button type="button" className={btnSecondary} onClick={async () => {
                    try { window.open(await fetchLink(), "_blank", "noopener,noreferrer"); } catch (e) { toast.error(errorMessage(e, "We couldn't get the link.")); }
                  }}><ExternalLink className="size-4" aria-hidden />Open link</button>
                )}
                {d.allowed.reopen && <button type="button" className={btnSecondary} onClick={() => setPending("reopen")}><RotateCcw className="size-4" aria-hidden />Reopen</button>}
                {d.allowed.withdraw && <button type="button" className={btnSecondary} onClick={() => setPending("withdraw")}><Ban className="size-4" aria-hidden />Withdraw link</button>}
                {d.allowed.delete && <button type="button" className={btnDanger} onClick={() => setPending("delete")}><Trash2 className="size-4" aria-hidden />Delete</button>}
              </div>
              <p className="text-xs text-stone-500">Each time the link is copied or opened it is recorded in the history below.</p>

              <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4" aria-labelledby="wa-internal">
                <div>
                  <h3 id="wa-internal" className="text-sm font-bold text-stone-900">Internal review</h3>
                  <p className="text-xs text-stone-500">Admin only. Never shown or sent to the candidate.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Reviewer">{p => <StaffSelect {...p} staff={options.staff} value={reviewer} onChange={setReviewer} empty="No reviewer" />}</Field>
                  <Field label="Taken by (staff)">{p => <StaffSelect {...p} staff={options.staff} value={staff} onChange={setStaff} empty="External candidate" />}</Field>
                </div>
                <Field label="Internal notes">{p => <textarea {...p} rows={3} maxLength={5000} value={notes} onChange={e => setNotes(e.target.value)} className={field} />}</Field>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={btnSecondary} disabled={busy !== null} onClick={() => run("assign", () => adminApi.assign(r.id, {
                    reviewerUserId: reviewer, clearReviewer: reviewer === null, staffUserId: staff, clearStaff: staff === null, reviewerNotes: notes,
                  }), "Saved.")}>
                    {busy === "assign" && <Loader2 className="size-4 animate-spin" aria-hidden />}Save
                  </button>
                  {d.allowed.markReviewed && (
                    <button type="button" className={btnPrimary} disabled={busy !== null} onClick={() => run("reviewed", () => adminApi.markReviewed(r.id, notes), "Marked as reviewed.")}>
                      {busy === "reviewed" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <CheckCircle2 className="size-4" aria-hidden />}Mark reviewed
                    </button>
                  )}
                  {d.reviewedBy && <span className="text-xs text-stone-500">Reviewed by {d.reviewedBy.name}, {fmtDateTime(r.reviewedAt)}</span>}
                </div>
              </section>

              <section className="grid gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2" aria-label="Assessment brief">
                <Fact label="Site under test"><a href={d.targetUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-[#b04a15] underline">{d.targetUrl}</a></Fact>
                <Fact label="Terms">{d.termsAcceptedAt ? `Accepted ${fmtDateTime(d.termsAcceptedAt)} · version ${d.termsVersion}` : "Not accepted yet"}</Fact>
                <div className="sm:col-span-2"><Fact label="Instructions"><span className="whitespace-pre-wrap">{d.instructions}</span></Fact></div>
              </section>

              <section className="space-y-3" aria-labelledby="wa-reports">
                <h3 id="wa-reports" className="text-sm font-bold text-stone-900">
                  {unit(r.mode, true, true)} ({d.reports.length}) · {r.validCount} valid · {critical} critical · {r.pendingCount} pending
                </h3>
                {d.reports.length === 0 && <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">No {word} filed yet.</p>}
                <ul className="space-y-2">
                  {d.reports.map(rep => (
                    <li key={rep.id}>
                      {openReport === rep.id
                        ? <div className="space-y-1"><button type="button" className="text-xs font-semibold text-[#b04a15] underline" onClick={() => setOpenReport(null)}>Collapse #{rep.id}</button><ReportCard reportId={rep.id} options={options} onChanged={() => { load(); onChanged(); }} /></div>
                        : (
                          <button type="button" onClick={() => setOpenReport(rep.id)} className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-left hover:border-[#c45520]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/30">
                            <span className="font-mono text-xs text-stone-500">#{rep.id}</span>
                            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-stone-900">{rep.title}</span>
                            <StatusBadge label={labelOf(options.severities, rep.severity)} tone={rep.severity === "CRITICAL" || rep.severity === "HIGH" ? "danger" : "neutral"} />
                            <StatusBadge label={labelOf(options.verdicts, rep.verdict)} tone={rep.verdict === "VALID" ? "success" : rep.verdict === "PENDING" ? "waiting" : "neutral"} />
                          </button>
                        )}
                    </li>
                  ))}
                </ul>
              </section>

              {d.activity.length > 0 && (
                <details className="rounded-xl border border-stone-200 bg-white p-4 text-xs text-stone-600">
                  <summary className="cursor-pointer text-sm font-bold text-stone-900">History ({d.activity.length})</summary>
                  <ol className="mt-3 space-y-1.5 border-l border-stone-200 pl-3">
                    {d.activity.map(a => (
                      <li key={a.id}><span className="text-stone-500">{fmtDateTime(a.at)}</span> · {a.actorLabel}: {a.action.replace(/_/g, " ").toLowerCase()}{a.reportId ? ` #${a.reportId}` : ""}{a.detail ? ` (${a.detail})` : ""}</li>
                    ))}
                  </ol>
                </details>
              )}
            </>
          )}
        </div>
      </DialogContent>

      {d && r && (
        <>
          <ConfirmDialog open={pending === "reopen"} title="Reopen this assessment?" confirmLabel={`Reopen for ${reopenDays} ${reopenDays === 1 ? "day" : "days"}`}
            busy={busy === "reopen"} onCancel={() => setPending(null)}
            body={`The candidate's link works again and they can file and submit ${word} until the new expiry.`}
            onConfirm={async () => { if (await run("reopen", () => adminApi.reopen(r.id, reopenDays, reopenNotify), "Reopened.")) setPending(null); }}>
            <div className="space-y-3">
              <Field label="Days">{p => <input {...p} type="number" min={1} max={30} value={reopenDays} onChange={e => setReopenDays(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} className={field} />}</Field>
              {r.candidateEmail && (
                <label className="flex items-center gap-2 text-sm text-stone-700">
                  <input type="checkbox" checked={reopenNotify} onChange={e => setReopenNotify(e.target.checked)} className="size-4 accent-[#c45520]" />
                  Email the candidate their link again
                </label>
              )}
            </div>
          </ConfirmDialog>
          <ConfirmDialog open={pending === "withdraw"} title="Withdraw the link?" confirmLabel="Withdraw link" danger busy={busy === "withdraw"}
            body={`${r.candidateName}'s link stops working at once. Reports already filed are kept, and you can reopen it later.`}
            onCancel={() => setPending(null)}
            onConfirm={async () => { if (await run("withdraw", () => adminApi.withdraw(r.id), "Link withdrawn.")) setPending(null); }} />
          <ConfirmDialog open={pending === "delete"} title="Delete this assessment?" confirmLabel="Delete for good" danger busy={busy === "delete"}
            body={`This deletes the assessment, its ${d.reports.length} ${d.reports.length === 1 ? "report" : "reports"} and every screenshot. It cannot be undone.`}
            onCancel={() => setPending(null)}
            onConfirm={async () => {
              if (await run("delete", () => adminApi.remove(r.id), "Assessment deleted.")) { setPending(null); onClose(); }
            }} />
        </>
      )}
    </Dialog>
  );
}
