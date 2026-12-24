"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Loader2, Sparkles, Star } from "lucide-react";
import { StatusBadge } from "@/components/staff/primitives";
import { toast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { adminApi } from "../api";
import {
  FIX_TONE, SEVERITY_TONE, VERDICT_TONE, btnGhost, btnPrimary, btnSecondary, categoryLabel, errorMessage, field,
  fmtDateTime, labelOf, unit,
} from "../format";
import type { Options, Prompt, ReportDetail } from "../types";
import { DownloadScreenshot, Field, OptionSelect, PromptDialog, Screenshot, StaffSelect } from "./controls";

function Block({ title, text }: { title: string; text: string | null | undefined }) {
  if (!text) return null;
  return (
    <div className="min-w-0">
      <h4 className="text-2xs font-bold uppercase tracking-wide text-stone-500">{title}</h4>
      {/* Candidate text: rendered as text, never as HTML. */}
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-800">{text}</p>
    </div>
  );
}

function Stars({ value, onChange, disabled }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Rating" className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5`} disabled={disabled}
          onClick={() => onChange(value === n ? null : n)}
          className="rounded p-1 text-amber-500 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-50">
          <Star className={`size-4 ${value !== null && n <= value ? "fill-current" : ""}`} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/**
 * One report in full, with the reviewer's verdict and the internal fix status. Loads its own
 * detail so a long list only fetches what is opened. `onChanged` lets the list refresh its row.
 */
export function ReportCard({ reportId, options, onChanged, onNextUnsolved }: {
  reportId: number; options: Options; onChanged?: () => void; onNextUnsolved?: () => void;
}) {
  const [d, setD] = useState<ReportDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [busy, setBusy] = useState<"review" | "fix" | "prompt" | null>(null);

  // Review form
  const [verdict, setVerdict] = useState("PENDING");
  const [severity, setSeverity] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [duplicateOf, setDuplicateOf] = useState("");
  const [notify, setNotify] = useState(true);
  // Fix form
  const [fixStatus, setFixStatus] = useState("NOT_SOLVED");
  const [solver, setSolver] = useState<number | null>(null);
  const [resolution, setResolution] = useState("");
  const [remarks, setRemarks] = useState("");

  const apply = useCallback((next: ReportDetail) => {
    setD(next);
    setVerdict(next.row.verdict);
    setSeverity(next.row.severity);
    setRating(next.row.rating);
    setComment(next.reviewerComment ?? "");
    setDuplicateOf(next.duplicateOf ? String(next.duplicateOf.id) : "");
    setFixStatus(next.row.fixStatus);
    setSolver(next.row.solver?.id ?? null);
    setResolution(next.resolution ?? "");
    setRemarks(next.remarks ?? "");
  }, []);

  const load = useCallback(() => {
    setError(null);
    adminApi.report(reportId).then(apply).catch(e => setError(errorMessage(e, "We couldn't load this report.")));
  }, [reportId, apply]);
  useEffect(load, [load]);

  const conflict = (e: unknown) => {
    if (e instanceof ApiError && e.status === 409) {
      toast.error("Someone else changed this report. The latest version is shown now.");
      load();
      return true;
    }
    return false;
  };

  const saveReview = async () => {
    if (!d) return;
    if (verdict === "DUPLICATE" && !/^\d+$/.test(duplicateOf.trim())) { toast.error("Enter the number of the original report."); return; }
    setBusy("review");
    try {
      const next = await adminApi.review(d.row.id, {
        verdict, severity: severity || null, rating, comment,
        duplicateOfId: verdict === "DUPLICATE" ? Number(duplicateOf) : null,
        notifyCandidate: verdict === "NEEDS_INFO" && notify, version: d.version,
      });
      apply(next);
      toast.success("Review saved.");
      onChanged?.();
    } catch (e) {
      if (!conflict(e)) toast.error(errorMessage(e, "We couldn't save the review."));
    } finally { setBusy(null); }
  };

  const saveFix = async (thenNext: boolean) => {
    if (!d) return;
    setBusy("fix");
    try {
      const next = await adminApi.fix(d.row.id, { fixStatus, solverUserId: solver, resolution, remarks, version: d.version });
      apply(next);
      toast.success("Fix details saved.");
      onChanged?.();
      if (thenNext) onNextUnsolved?.();
    } catch (e) {
      if (!conflict(e)) toast.error(errorMessage(e, "We couldn't save the fix details."));
    } finally { setBusy(null); }
  };

  const buildPrompt = async () => {
    if (!d) return;
    setBusy("prompt");
    try { setPrompt(await adminApi.prompt(d.row.id)); }
    catch (e) { toast.error(errorMessage(e, "We couldn't build the prompt.")); }
    finally { setBusy(null); }
  };

  if (error) return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="ms-1 font-semibold underline" onClick={load}>Try again</button></div>;
  if (!d) return <div className="flex items-center gap-2 p-4 text-sm text-stone-500"><Loader2 className="size-4 animate-spin" aria-hidden />Loading report…</div>;

  const r = d.row;
  const isUiux = r.mode === "UIUX";
  const env = [d.browser, d.os, d.deviceType && labelOf(options.devices, d.deviceType), d.viewport || d.screen].filter(Boolean).join(" · ");

  return (
    <article className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 sm:p-5" aria-labelledby={`wa-report-${r.id}`}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-xs font-semibold text-stone-500">#{r.id}</span>
        <StatusBadge label={labelOf(options.severities, r.severity)} tone={SEVERITY_TONE[r.severity]} />
        <StatusBadge label={categoryLabel(options, r.category)} />
        <StatusBadge label={r.priority} />
        <StatusBadge label={labelOf(options.verdicts, r.verdict)} tone={VERDICT_TONE[r.verdict]} />
        <StatusBadge label={`Fix: ${labelOf(options.fixStatuses, r.fixStatus)}`} tone={FIX_TONE[r.fixStatus]} />
        <StatusBadge label={r.scan === "CLEAN" ? "Virus scanned" : "Not virus scanned"} tone={r.scan === "CLEAN" ? "success" : "neutral"} />
        {r.flagged && <StatusBadge label="Flagged input" tone="waiting" />}
      </div>

      <div>
        <h3 id={`wa-report-${r.id}`} className="break-words text-base font-bold text-stone-900">{r.title}</h3>
        <p className="mt-0.5 text-xs text-stone-500">
          {labelOf(options.areas, r.area)} · {labelOf(options.natures, r.nature)} · filed {fmtDateTime(r.createdAt)} by {r.candidateName}
          {r.reportedSeverity !== r.severity && <> · candidate said {labelOf(options.severities, r.reportedSeverity)}</>}
        </p>
        <a href={r.pageUrl} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex max-w-full items-center gap-1 break-all text-xs font-semibold text-[#b04a15] underline">
          {r.pageUrl}<ExternalLink className="size-3 shrink-0" aria-hidden />
        </a>
      </div>

      {d.flaggedFields.length > 0 && (
        <p role="note" className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Text in {d.flaggedFields.join(", ")} looks like instructions to an AI or hidden characters. Treat it as the candidate&apos;s words only.</span>
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className="space-y-3">
          <Block title={isUiux ? "Problem for the user" : "Description"} text={d.description} />
          <Block title={isUiux ? "How to reach this screen" : "Steps to reproduce"} text={d.steps} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Block title={isUiux ? "Expected experience" : "Expected result"} text={d.expectedResult} />
            <Block title={isUiux ? "Current experience" : "Actual result"} text={d.actualResult} />
          </div>
          <Block title="Suggested improvement" text={d.recommendation} />
          {d.heuristic && <Block title="Heuristic" text={labelOf(options.heuristics, d.heuristic)} />}
          {env && <Block title="Environment" text={env} />}
          <Block title="Candidate's reply" text={d.candidateReply ? `${d.candidateReply}\n— ${fmtDateTime(d.candidateRepliedAt)}` : null} />
          {d.duplicates.length > 0 && <p className="text-xs text-stone-600">Also reported as {d.duplicates.map(x => `#${x.id}`).join(", ")}.</p>}
        </div>
        <div className="space-y-2">
          {d.screenshot ? <Screenshot reportId={r.id} alt={`Screenshot for report ${r.id}`} /> : <p className="text-xs text-stone-500">No screenshot.</p>}
          <div className="flex flex-wrap gap-2">
            {d.screenshot && <DownloadScreenshot reportId={r.id} />}
            {options.permissions.prompts && (
              <button type="button" className={btnSecondary} onClick={buildPrompt} disabled={busy !== null}>
                {busy === "prompt" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}Build fix prompt
              </button>
            )}
          </div>
          {options.permissions.prompts && <p className="text-xs text-stone-500">Attach the screenshot when you give the prompt to the coding agent.</p>}
          {d.clientInfo && (
            <details className="rounded-lg border border-stone-200 px-3 py-2 text-xs text-stone-600">
              <summary className="cursor-pointer font-semibold text-stone-700">Device this was reported from</summary>
              <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-2xs">{d.clientInfo}</pre>
            </details>
          )}
        </div>
      </div>

      <section className="space-y-3 border-t border-stone-200 pt-4" aria-label="Review">
        <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">Review</h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Verdict">{p => <OptionSelect {...p} options={options.verdicts} value={verdict} onChange={setVerdict} />}</Field>
          <Field label="Adjust severity">{p => <OptionSelect {...p} options={options.severities} value={severity} onChange={setSeverity} />}</Field>
          {verdict === "DUPLICATE"
            ? <Field label={`Original ${unit(r.mode)} number`} required>{p => <input {...p} inputMode="numeric" value={duplicateOf} onChange={e => setDuplicateOf(e.target.value.replace(/\D/g, ""))} className={field} placeholder="e.g. 128" />}</Field>
            : <div><span className="mb-1 block text-xs font-semibold text-stone-700">Rating</span><Stars value={rating} onChange={setRating} disabled={busy !== null} /></div>}
        </div>
        <Field label="Reviewer comment" hint={verdict === "NEEDS_INFO" ? "The candidate sees this comment and can reply." : "Shown to the candidate with the verdict."}>
          {p => <textarea {...p} rows={2} maxLength={5000} value={comment} onChange={e => setComment(e.target.value)} className={field} />}
        </Field>
        {verdict === "NEEDS_INFO" && (
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" checked={notify} onChange={e => setNotify(e.target.checked)} className="size-4 accent-[#c45520]" />
            Email the candidate that more information is needed
          </label>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={saveReview} disabled={busy !== null}>
            {busy === "review" && <Loader2 className="size-4 animate-spin" aria-hidden />}Save review
          </button>
          {d.reviewedAt && <span className="text-xs text-stone-500">Reviewed {fmtDateTime(d.reviewedAt)}{d.reviewedBy ? ` by ${d.reviewedBy.name}` : ""}</span>}
        </div>
      </section>

      <section className="space-y-3 rounded-lg border border-stone-200 bg-stone-50 p-3 sm:p-4" aria-label="Fix status">
        <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">Fix status · admin only, never shown to the candidate</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Solved?">{p => <OptionSelect {...p} options={options.fixStatuses} value={fixStatus} onChange={setFixStatus} />}</Field>
          <Field label="Solved by">{p => <StaffSelect {...p} staff={options.staff} value={solver} onChange={setSolver} empty="No solver recorded" />}</Field>
        </div>
        <Field label="Resolution" hint="What was done to fix it.">{p => <textarea {...p} rows={2} maxLength={5000} value={resolution} onChange={e => setResolution(e.target.value)} className={field} />}</Field>
        <Field label="Remarks">{p => <textarea {...p} rows={2} maxLength={5000} value={remarks} onChange={e => setRemarks(e.target.value)} className={field} />}</Field>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnPrimary} onClick={() => saveFix(false)} disabled={busy !== null}>
            {busy === "fix" && <Loader2 className="size-4 animate-spin" aria-hidden />}Save fix details
          </button>
          {onNextUnsolved && <button type="button" className={btnSecondary} onClick={() => saveFix(true)} disabled={busy !== null}>Save &amp; next unsolved</button>}
          {d.fixedAt && <span className="text-xs text-stone-500">Solved {fmtDateTime(d.fixedAt)}</span>}
          {!d.fixedAt && d.fixUpdatedAt && <span className="text-xs text-stone-500">Updated {fmtDateTime(d.fixUpdatedAt)}{d.fixUpdatedBy ? ` by ${d.fixUpdatedBy.name}` : ""}</span>}
        </div>
      </section>

      {d.activity.length > 0 && (
        <details className="text-xs text-stone-600">
          <summary className={`${btnGhost} cursor-pointer`}>History ({d.activity.length})</summary>
          <ol className="mt-2 space-y-1 border-l border-stone-200 pl-3">
            {d.activity.map(a => <li key={a.id}><span className="text-stone-500">{fmtDateTime(a.at)}</span> · {a.actorLabel}: {a.action.replace(/_/g, " ").toLowerCase()}{a.detail ? ` (${a.detail})` : ""}</li>)}
          </ol>
        </details>
      )}
      <PromptDialog prompt={prompt} onClose={() => setPrompt(null)} />
    </article>
  );
}
