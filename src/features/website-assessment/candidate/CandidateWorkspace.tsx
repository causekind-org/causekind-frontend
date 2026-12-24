"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, ExternalLink, FileText, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { candidateApi, CandidateApiError } from "../api";
import { btnDanger, btnPrimary, btnSecondary, categoryLabel, field, fmtDate, fmtDateTime, labelOf, relative } from "../format";
import type { MyReport, Options, Session } from "../types";
import { ConfirmDialog } from "../admin/controls";
import { CandidateShell, Notice, ParticipationTerms } from "./CandidateShell";
import { ReportForm } from "./ReportForm";

const STORAGE_KEY = "ck_wa_token";

/** Takes the token from the link's #fragment, removes it from the address bar, and keeps it for this tab. */
function readToken(): string | null {
  const fromHash = window.location.hash.replace(/^#/, "");
  if (fromHash) {
    window.history.replaceState(null, "", window.location.pathname);
    try { sessionStorage.setItem(STORAGE_KEY, fromHash); } catch { /* memory only */ }
    return fromHash;
  }
  try { return sessionStorage.getItem(STORAGE_KEY); } catch { return null; }
}

const VERDICT_STYLE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-900 ring-amber-200",
  NEEDS_INFO: "bg-sky-50 text-sky-900 ring-sky-200",
  REVIEWED: "bg-emerald-50 text-emerald-900 ring-emerald-200",
};
const VERDICT_LABEL: Record<string, string> = { PENDING: "Waiting for review", NEEDS_INFO: "More information needed", REVIEWED: "Reviewed" };

/** The candidate's private page: accept the terms, file reports, answer questions, submit. */
export function CandidateWorkspace() {
  const tokenRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [options, setOptions] = useState<Options | null>(null);
  const [dead, setDead] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [deleting, setDeleting] = useState<MyReport | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fail = useCallback((e: unknown) => {
    if (e instanceof CandidateApiError && (e.status === 401 || e.code === "ASSESSMENT_LINK_INVALID")) {
      tokenRef.current = null;
      try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
      setSession(null);
      setDead(e.message);
      return true;
    }
    return false;
  }, []);

  const load = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) { setDead("Open the link from your email or from the person who invited you."); return; }
    setLoadError(null);
    try {
      const s = await candidateApi.session(token);
      setSession(s);
      candidateApi.options(s.mode).then(setOptions).catch(() => setLoadError("We couldn't load the report form. Refresh to try again."));
    } catch (e) {
      if (!fail(e)) setLoadError(e instanceof Error ? e.message : "We couldn't load your assessment.");
    }
  }, [fail]);

  useEffect(() => {
    tokenRef.current = readToken();
    setToken(tokenRef.current ?? "");
    void load();
  }, [load]);

  const act = async (key: string, fn: (token: string) => Promise<void>) => {
    const token = tokenRef.current;
    if (!token) return;
    setBusy(key);
    setActionError(null);
    try { await fn(token); }
    catch (e) { if (!fail(e)) setActionError(e instanceof Error ? e.message : "That didn't work. Please try again."); }
    finally { setBusy(null); }
  };

  if (dead) {
    return (
      <CandidateShell>
        <Notice title="This link isn't working" tone="danger">
          <p>{dead}</p>
          <p>If you joined through a sign-up link, open that link again and sign in with your email to get back to your assessment.</p>
        </Notice>
      </CandidateShell>
    );
  }
  if (loadError && !session) {
    return <CandidateShell><Notice title="Something went wrong" tone="danger"><p>{loadError}</p><button type="button" className={btnSecondary} onClick={() => void load()}>Try again</button></Notice></CandidateShell>;
  }
  if (!session) return <CandidateShell><p className="flex items-center gap-2 text-sm text-stone-600"><Loader2 className="size-4 animate-spin" aria-hidden />Opening your assessment…</p></CandidateShell>;

  const s = session;
  const word = s.mode === "QA" ? "bug" : "issue";

  // A withdrawn link shows only why, never the brief or earlier reports.
  if (s.state === "CANCELLED") {
    return (
      <CandidateShell>
        <Notice title="This assessment was withdrawn">
          <p>The CauseKind team withdrew this link, so it no longer accepts reports. If you think this is a mistake, contact the person who invited you.</p>
        </Notice>
      </CandidateShell>
    );
  }
  // An assessment that ran out of time before it was started.
  if (s.state === "EXPIRED" && !s.termsAccepted) {
    return (
      <CandidateShell>
        <Notice title="This assessment has expired">
          <p>It closed on {fmtDateTime(s.expiresAt)} before it was started, so it no longer accepts reports. If you still want to take part, ask the person who invited you to reopen it.</p>
        </Notice>
      </CandidateShell>
    );
  }

  // Step 1: the brief and the terms. The server's acceptsReports also needs accepted terms, so it can't gate this step.
  const open = s.state === "INVITED" || s.state === "IN_PROGRESS";
  if (!s.termsAccepted) {
    return (
      <CandidateShell>
        <div className="space-y-5">
          <header>
            <p className="text-xs font-bold uppercase tracking-wide text-[#b04a15]">{s.mode === "QA" ? "QA testing" : "UI/UX testing"}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{s.title}</h1>
            <p className="mt-1 text-sm text-stone-600">Hello {s.candidateName}. Read the terms below, then start. You have until {fmtDateTime(s.expiresAt)} ({relative(s.expiresAt)}).</p>
          </header>
          <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-6">
            <h2 className="mb-3 text-base font-bold">Participation terms</h2>
            <div className="max-h-[50dvh] overflow-y-auto pr-1"><ParticipationTerms version={s.termsVersion} /></div>
            <label className="mt-4 flex items-start gap-2 text-sm">
              <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-[#c45520]" />
              I have read and agree to the participation terms.
            </label>
            {actionError && <p role="alert" className="mt-3 text-sm text-red-700">{actionError}</p>}
            <button type="button" className={`${btnPrimary} mt-4`} disabled={!agree || busy !== null || !open}
              onClick={() => act("start", async t => setSession(await candidateApi.start(t, s.termsVersion)))}>
              {busy === "start" && <Loader2 className="size-4 animate-spin" aria-hidden />}Start the assessment
            </button>
            {!open && <p className="mt-2 text-sm text-stone-600">This assessment is no longer accepting reports.</p>}
          </section>
        </div>
      </CandidateShell>
    );
  }

  const submitted = s.state === "SUBMITTED" || s.state === "REVIEWED";
  const left = s.maxReports - s.reportCount;

  return (
    <CandidateShell wide>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <header>
            <p className="text-xs font-bold uppercase tracking-wide text-[#b04a15]">{s.mode === "QA" ? "QA testing" : "UI/UX testing"}</p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{s.title}</h1>
            <a href={s.targetUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 break-all text-sm font-semibold text-[#b04a15] underline">
              Open the site under test<ExternalLink className="size-3.5 shrink-0" aria-hidden />
            </a>
          </header>

          {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {actionError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{actionError}</p>}

          {submitted && (
            <Notice title="Assessment submitted" tone="success">
              <p>Thank you. You submitted {s.reportCount} {s.reportCount === 1 ? "report" : "reports"} on {fmtDateTime(s.submittedAt)}. The team will review them; any question for you will appear below.</p>
            </Notice>
          )}
          {!submitted && !s.acceptsReports && (
            <Notice title={s.state === "EXPIRED" ? "This assessment has expired" : "This assessment has closed"}>
              <p>{s.state === "EXPIRED" ? `It closed on ${fmtDateTime(s.expiresAt)}, so it no longer accepts reports. ` : "It no longer accepts reports. "}Your reports below are still with the team. If you need more time, contact the person who invited you.</p>
            </Notice>
          )}

          {s.acceptsReports && !submitted && !formOpen && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-stone-200 bg-white p-4">
              <button type="button" className={btnPrimary} disabled={left <= 0} onClick={() => { setNotice(null); setFormOpen(true); }}>
                <Plus className="size-4" aria-hidden />Report a {word}
              </button>
              <span className="text-sm text-stone-600">{left > 0 ? `You can file ${left} more ${left === 1 ? "report" : "reports"}.` : "You have reached the report limit."}</span>
            </div>
          )}
          {formOpen && options && (
            <ReportForm token={token} session={s} options={options} onCancel={() => setFormOpen(false)}
              onFiled={() => { setFormOpen(false); setNotice("Report sent. Add another, or submit when you are done."); void load(); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
          )}
          {formOpen && !options && <p className="flex items-center gap-2 text-sm text-stone-600"><Loader2 className="size-4 animate-spin" aria-hidden />Loading the form…</p>}

          <section aria-labelledby="wa-mine" className="space-y-3">
            <h2 id="wa-mine" className="text-base font-bold">Your reports ({s.reportCount})</h2>
            {s.reports.length === 0 && <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600">No reports yet. When you find a {word}, report it here.</p>}
            <ul className="space-y-3">
              {s.reports.map(r => (
                <MyReportItem key={r.id} report={r} options={options} busy={busy}
                  onDelete={() => setDeleting(r)}
                  onReply={text => act(`reply-${r.id}`, async t => { await candidateApi.reply(t, r.id, text); setNotice("Reply sent."); await load(); })} />
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <section className="rounded-xl border border-stone-200 bg-white p-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-stone-500">Reports</dt><dd className="text-xl font-bold tabular-nums">{s.reportCount}<span className="text-sm font-normal text-stone-500"> / {s.maxReports}</span></dd></div>
              <div><dt className="flex items-center gap-1 text-xs text-stone-500"><Clock className="size-3" aria-hidden />Time left</dt><dd className="text-sm font-semibold">{s.acceptsReports ? relative(s.expiresAt).replace(/^in /, "") : "Closed"}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-stone-500">Ends {fmtDateTime(s.expiresAt)}</p>
            {!submitted && (
              <>
                <button type="button" className={`${btnPrimary} mt-3 w-full`} disabled={!s.canSubmit || busy !== null} onClick={() => setConfirmSubmit(true)}>
                  <Send className="size-4" aria-hidden />Submit assessment
                </button>
                <p className="mt-1.5 text-xs text-stone-500">{s.reportCount === 0 ? "File at least one report before you submit." : "Submit when you are done testing."}</p>
              </>
            )}
          </section>
          <details className="rounded-xl border border-stone-200 bg-white p-4 text-sm" open={!submitted && s.reportCount === 0}>
            <summary className="cursor-pointer font-bold"><FileText className="me-1 inline size-4" aria-hidden />Instructions</summary>
            <p className="mt-2 whitespace-pre-wrap text-stone-700">{s.instructions}</p>
            <p className="mt-3 text-xs text-stone-500">Do not put real passwords, one-time codes, card numbers or other people&apos;s personal details in screenshots or reports.</p>
          </details>
        </aside>
      </div>

      <ConfirmDialog open={confirmSubmit} title="Submit your assessment?" confirmLabel="Yes, submit" busy={busy === "submit"}
        body={`You are about to submit ${s.reportCount} ${s.reportCount === 1 ? "report" : "reports"}. After this you can't add or delete reports, but you can still answer questions from the team.`}
        onCancel={() => setConfirmSubmit(false)}
        onConfirm={() => act("submit", async t => { setSession(await candidateApi.submit(t)); setConfirmSubmit(false); setNotice(null); })} />
      <ConfirmDialog open={!!deleting} title="Delete this report?" confirmLabel="Delete report" danger busy={busy === "delete"}
        body={deleting ? `"${deleting.title}" and its screenshot will be deleted.` : ""}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && act("delete", async t => { await candidateApi.remove(t, deleting.id); setDeleting(null); await load(); })} />
    </CandidateShell>
  );

}

function MyReportItem({ report: r, options, busy, onDelete, onReply }: {
  report: MyReport; options: Options | null; busy: string | null; onDelete: () => void; onReply: (text: string) => void;
}) {
  const [reply, setReply] = useState("");
  return (
    <li className="rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words font-semibold">{r.title}</p>
          <p className="text-xs text-stone-500">#{r.id} · {categoryLabel(options, r.category)} · {labelOf(options?.severities, r.severity)} · {fmtDate(r.createdAt)}</p>
          <p className="break-all text-xs text-stone-500">{r.pageUrl}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${VERDICT_STYLE[r.verdict] ?? VERDICT_STYLE.PENDING}`}>{VERDICT_LABEL[r.verdict] ?? r.verdict}</span>
      </div>
      {r.reviewerComment && (
        <div className="mt-3 rounded-lg bg-stone-50 p-3 text-sm">
          <p className="text-xs font-semibold text-stone-600">From the team</p>
          <p className="mt-0.5 whitespace-pre-wrap text-stone-800">{r.reviewerComment}</p>
        </div>
      )}
      {r.candidateReply && (
        <div className="mt-2 rounded-lg bg-[#fbeee6] p-3 text-sm">
          <p className="text-xs font-semibold text-stone-600">Your reply · {fmtDateTime(r.candidateRepliedAt)}</p>
          <p className="mt-0.5 whitespace-pre-wrap text-stone-800">{r.candidateReply}</p>
        </div>
      )}
      {r.canReply && (
        <form className="mt-3 space-y-2" onSubmit={e => { e.preventDefault(); if (reply.trim()) onReply(reply.trim()); }}>
          <label htmlFor={`reply-${r.id}`} className="block text-xs font-semibold text-stone-700">Your answer</label>
          <textarea id={`reply-${r.id}`} rows={3} maxLength={3000} value={reply} onChange={e => setReply(e.target.value)} className={field} />
          <button type="submit" className={btnSecondary} disabled={!reply.trim() || busy === `reply-${r.id}`}>
            {busy === `reply-${r.id}` && <Loader2 className="size-4 animate-spin" aria-hidden />}Send answer
          </button>
        </form>
      )}
      {r.canDelete && (
        <div className="mt-3 flex justify-end">
          <button type="button" className={btnDanger} onClick={onDelete}><Trash2 className="size-4" aria-hidden />Delete</button>
        </div>
      )}
      {r.verdict === "REVIEWED" && !r.reviewerComment && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-800"><CheckCircle2 className="size-3.5" aria-hidden />Reviewed by the team.</p>}
    </li>
  );
}
