"use client";

import { EmptyState } from "@/components/staff/primitives";
import { PastActivityCard } from "@/features/ngo-profile/PastActivity";
import { serverDate } from "@/lib/serverTime";
import { useCallback, useEffect, useRef, useState } from "react";
import { X, ArrowLeft } from "lucide-react";
import {
  adminGetNgoApplications, adminGetNgoApplication, adminDecideNgoApplication, adminGetNgoEvidenceLink, ApiError,
  type NgoReviewApplication, type NgoReviewDetail, type NgoReviewFile,
} from "@/lib/api";
import { correctionFieldLabel } from "@/features/ngo-registration/ngoRegistrationModel";
import { LEGACY_TEXT_FIELDS as TEXT_FIELDS, V2_TEXT_FIELDS, REPRESENTATIVE_TEXT_FIELDS } from "@/features/ngo-registration/ngoCorrectionFields";
import { formatIST } from "@/lib/formatIST";
import { AdminSearchBox, NoSearchResults } from "@/components/admin/AdminSearchBox";
import { AdminStatusTabs } from "@/components/admin/AdminStatusTabs";
import { AdminReviewTable, TwoLine, labelWithCount, useServerTabCounts } from "@/components/admin/AdminReviewTable";
import { readUrlParam, statusIndexFromUrl, writeUrlParams } from "@/components/admin/adminUrlState";
import { NgoPanCheckBox } from "./NgoPanCheckBox";
import { Dropdown } from "@/components/ui/glide-select";

const field = "w-full rounded-lg border border-stone-300 bg-white p-2 text-xs focus:border-[#c45520] focus:outline-none focus:ring-2 focus:ring-[#c45520]/20 dark:border-zinc-700 dark:bg-zinc-900";
const button = "inline-flex h-8 items-center rounded-lg border border-white/80 bg-white/85 px-3 text-xs font-semibold transition-colors duration-150 hover:bg-white disabled:opacity-50 dark:border-zinc-700";
const label = (value: string) => value.replaceAll("_", " ").toLowerCase();
const message = (error: unknown) => error instanceof Error ? error.message : "Could not load NGO applications. Please retry.";

/** Per-item reasons the server gave (e.g. each missing required document), if any. */
const fieldMessages = (error: unknown): string[] => {
  const body = error instanceof ApiError ? (error.data as { fieldErrors?: { message?: string }[] } | undefined) : undefined;
  return (body?.fieldErrors ?? []).map(f => f?.message ?? "").filter(Boolean);
};

/** The status filter, in the order (and with the labels) of the earlier dropdown. */
export const APPLICATION_STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: "UNDER_REVIEW", label: "Awaiting review" },
  { value: "PENDING_VERIFICATION", label: "Pending verification" },
  { value: "NEEDS_INFORMATION", label: "Corrections requested" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "", label: "All current applications" },
];
/**
 * What an application in "Pending verification" waits for. The backend uses that status for
 * one thing only: the NGO has submitted, but not yet typed the code emailed to its address.
 */
export const pendingStep = (app: { status: string; officialEmail?: string | null }) =>
  app.status !== "PENDING_VERIFICATION" ? null : {
    title: "Email verification pending",
    detail: `The NGO hasn't entered the code sent to ${app.officialEmail || "its official email"} yet. It moves to Awaiting review once they do.`,
  };
const DISCARD_PROMPT = "Discard your unsaved decision?";
/** The NGO's latest application id when this one is an older submission (none when it is the latest). */
export const supersededBy = (d: { current?: boolean; application: { applicationId: string }; submissions?: { applicationId: string }[] } | null) =>
  d && !d.current && d.submissions?.length && d.submissions[0].applicationId !== d.application.applicationId
    ? d.submissions[0].applicationId : null;
const isResubmitted = (app: unknown) => !!(app as { resubmitted?: boolean | null } | null)?.resubmitted;
const STEP1_DOCUMENTS = ["documents.pan", "documents.trust-reg-cert", "documents.society-reg-cert", "documents.coi"];

/** Which section of the review a file belongs to (older applications keep one documents list). */
function fileGroup(file: NgoReviewFile, detail: NgoReviewDetail): string {
  if (file.kind === "photo") return "Photos";
  const f = file.field ?? "";
  if (!detail.wizardV2) return "Documents";
  if (STEP1_DOCUMENTS.includes(f)) return "Organization (step 1)";
  if (f === "authorizationLetter" || f.startsWith("representatives.")) return "Authorized representatives (step 3)";
  if (detail.requiredDocuments?.includes(f) || detail.optionalDocuments?.includes(f)) return "Legal documents (step 2)";
  return "Earlier documents";
}
const GROUP_ORDER = ["Organization (step 1)", "Legal documents (step 2)", "Authorized representatives (step 3)", "Documents", "Earlier documents", "Photos"];

/**
 * Evidence links are presigned for five minutes (private storage). Refresh a little before
 * that so previews and "Open PDF" keep working while the reviewer reads.
 */
const LINK_REFRESH_MS = 4 * 60 * 1000;

const fileKey = (file: NgoReviewFile) => `${file.kind}-${file.id}`;
const isImage = (file: NgoReviewFile) =>
  file.mimeType ? file.mimeType.startsWith("image/") : file.kind === "photo";

/**
 * The NGO application review: list by status, everything the NGO submitted,
 * its evidence previewed through short-lived links, AI notes (advisory), and the decision.
 * Approving creates the NGO profile server-side, which unlocks requests and drives.
 *
 * The admin dashboard's "NGO Applications" tab (/admin/ngos redirects there), so there
 * is one review path to maintain.
 */
export function NgoReviewPanel({
  initialApplicationId = null,
  onDecision,
}: {
  /** Opens this application on mount (deep link `?application=`). */
  initialApplicationId?: string | null;
  /** Called after a decision is saved — lets the dashboard refresh its badge. */
  onDecision?: () => void;
}) {
  const [statusIndex, setStatusIndex] = useState(() => statusIndexFromUrl(APPLICATION_STATUS_OPTIONS, 0));
  const status = APPLICATION_STATUS_OPTIONS[statusIndex].value;
  const [query, setQuery] = useState(() => readUrlParam("q").trim().slice(0, 100));
  /** The open application (null = list only). */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(0);
  const [applications, setApplications] = useState<NgoReviewApplication[]>([]);
  const [detail, setDetail] = useState<NgoReviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorItems, setErrorItems] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [reason, setReason] = useState("");
  // No decision is picked up front: it defaulted to "Request corrections", so a note + Save sent the NGO back.
  const [decision, setDecision] = useState<"" | "APPROVED" | "REJECTED" | "NEEDS_INFORMATION">("");
  /** Items flagged for correction → the reviewer's note for each. */
  const [flagged, setFlagged] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, { url: string; at: number }>>({});
  const [linkErrors, setLinkErrors] = useState<Record<string, boolean>>({});
  const [enlarged, setEnlarged] = useState<{ url: string; name: string } | null>(null);
  const selection = useRef(0);
  const retried = useRef<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(""); setErrorItems([]);
    try {
      const result = await adminGetNgoApplications(status, page, query);
      setApplications(result.content);
      setPages(result.totalPages);
    } catch (e) { setApplications([]); setError(message(e)); }
    finally { setLoading(false); }
  }, [status, page, query]);

  useEffect(() => { void refresh(); }, [refresh]);
  const counts = useServerTabCounts(APPLICATION_STATUS_OPTIONS.map(o => o.value), s => adminGetNgoApplications(s).then(r => r.totalElements), applications);
  useEffect(() => { writeUrlParams({ status: statusIndex === 0 ? null : (status || "ALL"), q: query || null }); }, [statusIndex, status, query]);
  // This panel's URL state goes when the dashboard switches tab.
  useEffect(() => () => writeUrlParams({ status: null, q: null, app: null }), []);

  /** `toLatest`: a link to an older submission (?app=<old id>) opens that NGO's latest one instead. */
  const open = useCallback(async (id: string, toLatest = false) => {
    const request = ++selection.current;
    setOpening(true); setDetail(null); setLinks({}); setLinkErrors({}); setEnlarged(null); retried.current = new Set();
    setReason(""); setFlagged({}); setError(""); setErrorItems([]); setNotice("");
    setDecision("");
    try {
      let result = await adminGetNgoApplication(id);
      const latest = supersededBy(result);
      if (toLatest && latest && request === selection.current) {
        writeUrlParams({ app: latest }, "replace");
        setSelectedId(latest);
        result = await adminGetNgoApplication(latest);
      }
      if (request === selection.current) setDetail(result);
    } catch (e) { if (request === selection.current) setError(message(e)); }
    finally { if (request === selection.current) setOpening(false); }
  }, []);

  /** Unsaved "Request corrections" ticks/notes or a typed message. */
  const dirty = Object.keys(flagged).length > 0 || reason.trim().length > 0;
  const dirtyRef = useRef(dirty);
  const selectedRef = useRef<string | null>(null);
  useEffect(() => { dirtyRef.current = dirty; selectedRef.current = selectedId; }, [dirty, selectedId]);
  const okToLeave = useCallback(() => !dirtyRef.current || window.confirm(DISCARD_PROMPT), []);

  const close = useCallback((fromHistory = false) => {
    if (!okToLeave()) { if (fromHistory && selectedRef.current) writeUrlParams({ app: selectedRef.current }, "push"); return; }
    ++selection.current;
    setSelectedId(null); setDetail(null); setOpening(false); setReason(""); setFlagged({}); setEnlarged(null);
    if (!fromHistory) writeUrlParams({ app: null });
  }, [okToLeave]);

  /** Card click: opens, switches (asking first if a decision is unsaved), or closes the selected one. */
  const select = useCallback((id: string) => {
    if (selectedRef.current === id) { close(); return; }
    if (selectedRef.current && !okToLeave()) return;
    // Opening from the list pushes a history entry, so browser Back returns to the list.
    writeUrlParams({ app: id }, selectedRef.current ? "replace" : "push");
    setSelectedId(id);
    void open(id);
  }, [close, okToLeave, open]);

  useEffect(() => {
    const id = initialApplicationId || readUrlParam("app");
    if (id) { setSelectedId(id); writeUrlParams({ app: id }); void open(id, true); }
  }, [initialApplicationId, open]);

  // Escape closes the open application (the enlarged image first); browser Back closes it too.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (enlarged) { setEnlarged(null); return; }
      close();
    };
    const onPop = () => { if (!readUrlParam("app")) close(true); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onPop); };
  }, [selectedId, enlarged, close]);

  function changeStatus(index: number) {
    if (index === statusIndex) return;
    setStatusIndex(index); setPage(0);
  }
  function changeQuery(q: string) {
    if (q === query) return;
    setQuery(q); setPage(0);
  }

  /** Fetches a fresh signed link for each file through the same access-checked endpoint. */
  const fetchLinks = useCallback(async (applicationId: string, files: NgoReviewFile[]) => {
    const request = selection.current;
    await Promise.all(files.map(async (file) => {
      const key = fileKey(file);
      try {
        const result = await adminGetNgoEvidenceLink(applicationId, file);
        if (request !== selection.current) return;
        setLinks(prev => ({ ...prev, [key]: { url: result.url, at: Date.now() } }));
        setLinkErrors(prev => ({ ...prev, [key]: false }));
      } catch {
        if (request === selection.current) setLinkErrors(prev => ({ ...prev, [key]: true }));
      }
    }));
  }, []);

  // Previews load as soon as an application opens, and links renew before they expire.
  useEffect(() => {
    if (!detail || detail.files.length === 0) return;
    const id = detail.application.applicationId;
    void fetchLinks(id, detail.files);
    const timer = setInterval(() => void fetchLinks(id, detail.files), LINK_REFRESH_MS);
    return () => clearInterval(timer);
  }, [detail, fetchLinks]);

  /** An image that failed to load most likely has an expired link: renew it once. */
  function previewFailed(file: NgoReviewFile) {
    const key = fileKey(file);
    if (!detail || retried.current.has(key)) { setLinkErrors(prev => ({ ...prev, [key]: true })); return; }
    retried.current.add(key);
    void fetchLinks(detail.application.applicationId, [file]);
  }

  /** "Open PDF": renews the link first if it is close to expiring. */
  function openFile(event: React.MouseEvent<HTMLAnchorElement>, file: NgoReviewFile) {
    const link = links[fileKey(file)];
    if (!detail || !link || Date.now() - link.at < LINK_REFRESH_MS) return;
    event.preventDefault();
    // Opened now (inside the click) so it is not blocked; it gets the fresh link below.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    void adminGetNgoEvidenceLink(detail.application.applicationId, file).then(result => {
      setLinks(prev => ({ ...prev, [fileKey(file)]: { url: result.url, at: Date.now() } }));
      if (tab) tab.location.href = result.url; else window.open(result.url, "_blank", "noopener");
    }).catch(e => { tab?.close(); setError(message(e)); });
  }

  const flaggedItems = Object.entries(flagged).map(([fieldKey, note]) => ({ field: fieldKey, note: note.trim() }));
  const correctionsReady = flaggedItems.length > 0 && flaggedItems.every(item => item.note.length > 0);

  function toggleFlag(fieldKey: string, on: boolean) {
    setFlagged(prev => {
      const next = { ...prev };
      if (on) next[fieldKey] = prev[fieldKey] ?? ""; else delete next[fieldKey];
      return next;
    });
  }

  async function saveDecision(event: React.FormEvent) {
    event.preventDefault();
    if (!detail || busy) return;
    if (!decision) { setError("Choose a decision first."); return; }
    if (decision === "NEEDS_INFORMATION" && !correctionsReady) {
      setError(flaggedItems.length === 0
        ? "Pick at least one item that needs changes."
        : "Write what is wrong for each item you picked.");
      return;
    }
    setBusy(true); setError(""); setErrorItems([]); setNotice("");
    const id = detail.application.applicationId;
    try {
      await adminDecideNgoApplication(id, decision, reason, decision === "NEEDS_INFORMATION" ? flaggedItems : undefined);
      setDetail(await adminGetNgoApplication(id));
      setFlagged({}); setReason("");
      await refresh();
      onDecision?.();
      setNotice(decision === "APPROVED"
        ? "Approved. The NGO can now post requests and start drives, and has been notified."
        : decision === "NEEDS_INFORMATION"
          ? "Corrections requested. The NGO will see everything else filled in and only these items to fix."
          : "Decision saved. The applicant can see the updated status and your explanation.");
    } catch (e) {
      const items = fieldMessages(e);
      setErrorItems(items);
      setError(items.length ? "This application can't be approved yet:" : message(e));
    }
    finally { setBusy(false); }
  }

  const checklist = detail ? [
    ...(detail.wizardV2 ? V2_TEXT_FIELDS : TEXT_FIELDS).map(key => ({
      key, name: correctionFieldLabel(key), value: String((detail.application as Record<string, unknown>)[key] ?? ""),
    })),
    ...(detail.representatives ?? []).flatMap(r => REPRESENTATIVE_TEXT_FIELDS.map(part => ({
      key: `representatives.${r.position}.${part}`,
      name: correctionFieldLabel(`representatives.${r.position}.${part}`),
      value: String(r[part] ?? ""),
    }))),
    ...detail.files.filter(f => f.field).map(f => ({ key: f.field!, name: correctionFieldLabel(f.field!), value: f.name || label(f.type) })),
  ] : [];

  return (
    <div className="space-y-6 text-stone-900 dark:text-stone-100">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <AdminStatusTabs label="Application status" options={APPLICATION_STATUS_OPTIONS.map((o, i) => ({ label: labelWithCount(o.label, counts[i]) }))} selected={statusIndex}
            onSelect={changeStatus} disabled={busy || loading} />
        </div>
        <button className={button} disabled={loading || busy} onClick={() => void refresh()}>Refresh</button>
      </div>
      <AdminSearchBox value={query} onChange={changeQuery} label="Search applications"
        placeholder="Search organization, reference ID, email, phone, PAN, registration no. or representative" />
      {error && (
        <div role="alert" className="rounded-2xl border border-red-300 bg-red-50/95 p-4 text-xs text-red-800">
          <p>{error}</p>
          {errorItems.length > 0 && (
            <ul className="mt-2 list-disc pl-5 space-y-0.5">
              {errorItems.map(item => <li key={item}>{item}</li>)}
            </ul>
          )}
        </div>
      )}
      {notice && <p role="status" className="rounded-2xl border border-emerald-300 bg-emerald-50/95 p-4 text-xs text-emerald-900">{notice}</p>}
      <div>
        {!selectedId && <section aria-label="Current applications" className="space-y-3">
          {loading ? <p role="status">Loading applications…</p> : !error && applications.length === 0
            ? (query ? <NoSearchResults query={query} onClear={() => changeQuery("")} /> : <EmptyState title="No applications in this status" description="Pick another status above, or check back later." />) : null}
          {applications.length > 0 && <div data-testid="application-cards">
            <AdminReviewTable label="Applications" rows={applications} name={app => app.organizationName} rowKey={app => app.applicationId} disabled={busy}
              highlight={app => app.status === "UNDER_REVIEW"} onReview={app => select(app.applicationId)}
              columns={[
                { header: "Organization", cell: app => <TwoLine main={app.organizationName} sub={<span className="break-all font-mono text-[11px]">{app.applicationId}</span>} /> },
                { header: "State", cell: app => <span className="capitalize">{label(app.status)}
                  {app.status === "UNDER_REVIEW" && isResubmitted(app) && <span data-testid="resubmitted-badge" className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold normal-case text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">Resubmitted</span>}
                  {pendingStep(app) && <span data-testid="pending-step" className="mt-1 block normal-case">
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{pendingStep(app)!.title}</span>
                    <span className="mt-1 block text-xs text-stone-500">{pendingStep(app)!.detail}</span>
                  </span>}
                </span> },
              ]} />
          </div>}
          <div className="flex items-center gap-3">
            <button className={button} disabled={page === 0 || loading || busy} onClick={() => setPage(p => p - 1)}>Previous</button>
            <span className="text-xs">{pages ? `${page + 1} / ${pages}` : "0 pages"}</span>
            <button className={button} disabled={page + 1 >= pages || loading || busy} onClick={() => setPage(p => p + 1)}>Next</button>
          </div>
        </section>}
        {selectedId && <section aria-label="Application details" role="region"
          className="fixed inset-0 z-40 overflow-y-auto bg-white dark:bg-zinc-900 lg:static lg:z-auto lg:max-h-[calc(100vh-2rem)] lg:rounded-xl lg:border lg:border-white/80 lg:shadow-[0_16px_34px_-28px_rgba(16,30,24,0.45)]">
          <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-stone-200 bg-white px-4 py-1.5 dark:border-zinc-700 dark:bg-zinc-900 sm:px-5">
            <button type="button" className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold" onClick={() => close()}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to list
            </button>
            <div className="hidden min-w-0 flex-1 lg:block">
              {detail && <><p className="truncate text-sm font-bold">{detail.application.organizationName}</p>
                <p className="text-xs capitalize text-stone-500">{label(detail.application.status)}</p></>}
            </div>
            <button type="button" aria-label="Close application" className="ml-auto rounded-md p-2 hover:bg-stone-100 dark:hover:bg-zinc-800" onClick={() => close()}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="p-4 sm:p-5">
          {opening ? <p role="status">Loading application…</p> : !detail ? <p className="text-xs text-stone-500">Select an application to review its details.</p> : <>
            <h2 className="text-lg font-bold ck-user-text">{detail.application.organizationName}</h2>
            <p className="mt-1 text-xs capitalize">{label(detail.application.status)}{!detail.current && (supersededBy(detail)
                ? <span data-testid="superseded-by"> · Superseded by <span className="break-all font-mono normal-case">{supersededBy(detail)}</span></span>
                : " · Historical submission")}
              {detail.application.status === "UNDER_REVIEW" && (isResubmitted(detail.application) || !!detail.resubmitted) && <span className="ml-2 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold normal-case text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">Resubmitted</span>}
            </p>
            {pendingStep(detail.application) && <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <strong>{pendingStep(detail.application)!.title}.</strong> {pendingStep(detail.application)!.detail}
            </p>}
            <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries({
                "Legal structure": detail.application.legalStructure,
                ...(detail.application.panNumber ? { "PAN": detail.application.panNumber } : {}),
                "Registration number": detail.application.registrationNumber,
                "Registered address": detail.application.registeredOfficeAddress, "Established": detail.application.yearOfEstablishment,
                "Representative": detail.application.representativeName, "Designation": detail.application.designation,
                "Organization phone": detail.application.organizationPhone || detail.application.mobileNumber,
                "Phone": detail.application.mobileNumber, "Official email (account)": detail.application.officialEmail,
                "Account email verified": detail.application.verifiedAt ? serverDate(detail.application.verifiedAt).toLocaleString("en-GB") : "Pending",
              }).map(([name, value]) => <div key={name}><dt className="text-stone-500 ck-user-text">{name}</dt><dd className="mt-0.5 break-words">{value || "Not provided"}</dd></div>)}
            </dl>
            <section aria-label="About us" className="mt-3 text-xs">
              <h3 className="text-stone-500">About us</h3>
              <p data-testid="admin-about-us" className="ck-user-text mt-1 whitespace-pre-line break-words [overflow-wrap:anywhere]">
                {(detail.application as { aboutUs?: string | null }).aboutUs || "Not provided"}
              </p>
            </section>
            {!detail.wizardV2 && (
              <p className="mt-3 text-xs text-stone-500">Submitted with the earlier application form (one representative, no PAN number).</p>
            )}
            <NgoPanCheckBox panCheck={detail.panCheck} showSources={false} />
            <section aria-label="Past activity" data-testid="admin-review-past-activity" className="mt-4">
              <h3 className="font-bold">Past activity</h3>
              {(detail.pastActivities ?? []).length === 0 ? (
                <p className="mt-1 text-xs text-stone-500">No past activity added.</p>
              ) : (
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  {detail.pastActivities!.map((a) => <PastActivityCard key={a.id} activity={a} />)}
                </div>
              )}
            </section>
            {detail.wizardV2 && (detail.representatives?.length ?? 0) > 0 && (
              <section aria-label="Authorized representatives" className="mt-4">
                <h3 className="font-bold">Authorized representatives</h3>
                <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                  {detail.representatives!.map(r => {
                    const idProof = detail.files.find(f => f.field === r.idProofField);
                    return <li key={r.position} data-testid="representative" className="rounded-lg border border-stone-200 p-3 text-xs dark:border-zinc-700">
                      <p className="ck-user-text font-semibold">{r.position + 1}. {r.fullName}</p>
                      <p className="text-stone-600 dark:text-stone-300 ck-user-text">{r.designation}</p>
                      <p className="mt-1 font-mono text-xs">{r.mobileNumber}</p>
                      <p className="mt-1 break-all text-xs">{r.email}{" "}
                        {r.emailVerified
                          ? <span className="font-semibold text-emerald-700 dark:text-emerald-300">verified</span>
                          : <span className="font-semibold text-red-700">not verified</span>}
                      </p>
                      <p className="mt-1 text-xs">PAN: <span className="font-mono">{r.panNumber || "Not given"}</span>
                        {r.panNumber && r.panValidFormat === false && <span className="ml-1 font-semibold text-red-700">· not a valid PAN</span>}
                        {r.panPersonal === true && <span className="ml-1 text-emerald-700 dark:text-emerald-300">· personal PAN</span>}
                        {r.panPersonal === false && <span className="ml-1 font-semibold text-red-700">· not a personal PAN (4th letter is not P)</span>}
                      </p>
                      <p className="mt-1 text-xs">ID proof: {idProof ? (idProof.name || "uploaded") : <span className="text-red-700">missing</span>}</p>
                    </li>;
                  })}
                </ul>
              </section>
            )}
            {detail.corrections && detail.corrections.items.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-100">
                <h3 className="font-bold">Corrections requested</h3>
                {detail.corrections.summary && <p className="mt-1 whitespace-pre-wrap ck-user-text">{detail.corrections.summary}</p>}
                <ul className="mt-2 list-disc space-y-0.5 pl-5">
                  {detail.corrections.items.map(item => <li key={item.field}><span className="font-semibold">{correctionFieldLabel(item.field)}</span>: {item.note}</li>)}
                </ul>
              </div>
            )}
            <ResubmissionSection detail={detail} />
            <h3 className="mt-7 font-bold">Evidence</h3>
            <p className="mt-1 text-xs text-stone-500">Files are private. Previews use secure links that expire after five minutes and renew automatically.</p>
            {detail.files.length === 0 && <p className="mt-3 text-xs">No uploaded evidence found.</p>}
            {GROUP_ORDER.filter(group => detail.files.some(f => fileGroup(f, detail) === group)).map(group => <div key={group}>
            <h4 className="mt-4 text-xs font-bold uppercase tracking-wide text-stone-500">{group}</h4>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">{detail.files.filter(f => fileGroup(f, detail) === group).map(file => {
              const key = fileKey(file);
              const requirement = file.field && detail.wizardV2
                ? detail.requiredDocuments?.includes(file.field) ? "Required"
                  : detail.optionalDocuments?.includes(file.field) ? "Optional · a plus" : null
                : null;
              const link = links[key];
              const name = file.name || label(file.type);
              return <li key={key} data-testid="evidence-item" className="rounded-lg border border-stone-200 p-3 text-xs dark:border-zinc-700">
                {isImage(file) ? (
                  link && !linkErrors[key] ? (
                    <button type="button" className="block w-full overflow-hidden rounded-md bg-stone-100 dark:bg-zinc-800"
                      onClick={() => setEnlarged({ url: link.url, name })} aria-label={`Enlarge ${name}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL, not optimisable */}
                      <img src={link.url} alt={name} className="h-40 w-full object-contain" onError={() => previewFailed(file)} />
                    </button>
                  ) : (
                    <div className="flex h-40 items-center justify-center rounded-md bg-stone-100 text-xs text-stone-500 dark:bg-zinc-800">
                      {linkErrors[key] ? "Preview unavailable" : "Loading preview…"}
                    </div>
                  )
                ) : null}
                <p className={`${isImage(file) ? "mt-2 " : ""}break-words font-semibold`}>{file.field ? correctionFieldLabel(file.field) : label(file.type)}</p>
                <p className="break-words text-xs ck-user-text">{name}{file.moderationVerdict ? ` · ${file.moderationVerdict}` : ""}</p>
                {requirement && <p className={`mt-1 text-xs font-semibold ${requirement === "Required" ? "text-stone-600" : "text-emerald-700 dark:text-emerald-300"}`}>{requirement}</p>}
                {!file.ownershipRecorded && <p className="mt-1 text-amber-700">Historical ownership is unverified. Request a fresh upload before approval.</p>}
                <div className="mt-2 flex flex-wrap gap-4">
                  {link ? (
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className="font-semibold underline" onClick={e => openFile(e, file)}>
                      {isImage(file) ? "Open full size" : "Open PDF"}
                    </a>
                  ) : linkErrors[key] ? (
                    <button type="button" className="underline" onClick={() => void fetchLinks(detail.application.applicationId, [file])}>Retry loading file</button>
                  ) : (
                    <span className="text-xs text-stone-500">Preparing secure link…</span>
                  )}
                </div>
              </li>;
            })}</ul></div>)}
            <div className="mt-4 rounded-xl border border-[#b9d9e0] bg-[#eef6f8] p-4 text-xs">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#1f5f6d]">AI screening · advisory, not a staff decision</h3>
              <p>{detail.application.aiScreeningVerdict || "No screening result yet"}</p>
              <p className="mt-2 whitespace-pre-wrap">{detail.application.aiScreeningNotes || "Review the submitted evidence directly."}</p>
            </div>
            {detail.current && detail.application.status === "UNDER_REVIEW" && <form onSubmit={saveDecision} className="mt-4 space-y-3 rounded-xl border border-white/80 bg-[#f5f0ea] p-4 sm:p-5">
              <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#57534e]">Your decision</h3>
              <label className="block text-xs">Decision<Dropdown className={field} value={decision} disabled={busy} onChange={e => setDecision(e.target.value as typeof decision)}>
                <option value="" disabled>Choose a decision…</option><option value="NEEDS_INFORMATION">Request corrections</option><option value="APPROVED">Approve organization</option><option value="REJECTED">Reject application</option>
              </Dropdown></label>
              {decision === "NEEDS_INFORMATION" && (
                <fieldset className="space-y-2" aria-label="Items that need changes">
                  <legend className="text-xs font-semibold">What needs changes? <span className="font-normal text-stone-500">Pick each item and say what is wrong.</span></legend>
                  <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 dark:divide-zinc-700 dark:border-zinc-700">
                    {checklist.map(item => {
                      const on = item.key in flagged;
                      return <li key={item.key} className="p-3">
                        <label className="flex items-start gap-3 text-xs">
                          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={on} disabled={busy}
                            onChange={e => toggleFlag(item.key, e.target.checked)} />
                          <span className="min-w-0">
                            <span className="block font-semibold ck-user-text">{item.name}</span>
                            <span className="block break-words text-xs text-stone-500">{item.value || "Not provided"}</span>
                          </span>
                        </label>
                        {on && (
                          <textarea className={`${field} mt-2`} rows={2} maxLength={500} disabled={busy} required
                            aria-label={`What is wrong with ${item.name}`} value={flagged[item.key]}
                            onChange={e => setFlagged(prev => ({ ...prev, [item.key]: e.target.value }))} />
                        )}
                      </li>;
                    })}
                  </ul>
                </fieldset>
              )}
              <label className="block text-xs">{decision === "NEEDS_INFORMATION" ? "Message to the applicant (optional)" : "Explanation for the applicant"}{decision === "REJECTED" && " (required)"}
                <textarea className={field} rows={decision === "NEEDS_INFORMATION" ? 2 : 4} maxLength={2000} required={decision === "REJECTED"} disabled={busy} value={reason} onChange={e => setReason(e.target.value)} />
              </label>
              <p className="text-xs text-stone-500">Approving lets this NGO post requests and start drives. Every decision updates the applicant’s status.</p>
              <button className={`${button} !border-[#1c1917] !bg-[#1c1917] text-white hover:!bg-[#b04a15]`}
                disabled={busy || !decision || (decision === "NEEDS_INFORMATION" && !correctionsReady)}>{busy ? "Saving decision…" : "Save decision"}</button>
            </form>}
            {detail.decisions.length > 0 && <div className="mt-4"><h3 className="font-bold">Decision history</h3><ul className="mt-2 space-y-3 text-xs">
              {detail.decisions.map(entry => <li key={entry.id}><p>{label(entry.fromStatus)} → {label(entry.toStatus)} · {entry.changedByEmail}</p><p className="whitespace-pre-wrap ck-user-text">{entry.note}</p><p className="text-xs text-stone-500">{serverDate(entry.changedAt).toLocaleString("en-GB")}</p></li>)}
            </ul></div>}
            {detail.submissions.length > 1 && <div className="mt-4"><h3 className="font-bold">Submission history</h3><ul className="mt-2 space-y-2 text-xs">
              {detail.submissions.map(app => <li key={app.applicationId}><button className="break-all text-left underline" disabled={busy} onClick={() => void open(app.applicationId)}>{app.applicationId} · {label(app.status)}</button></li>)}
            </ul></div>}
          </>}
          </div>
        </section>}
      </div>
      {enlarged && (
        <div role="dialog" aria-modal="true" aria-label={enlarged.name}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setEnlarged(null)}>
          <div className="relative max-h-full max-w-5xl" onClick={e => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
            <img src={enlarged.url} alt={enlarged.name} className="max-h-[85vh] max-w-full rounded-lg object-contain" />
            <button type="button" className="absolute right-2 top-2 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-stone-900"
              onClick={() => setEnlarged(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * One extra section for a resubmitted application: what was flagged last round, the old
 * notes beside the new values, and every correction round (IST timestamps).
 */
function ResubmissionSection({ detail }: { detail: NgoReviewDetail }) {
  const rounds = detail.correctionHistory ?? [];
  const fromHistory = [...rounds].reverse().find(r => r.resubmittedAt || r.status === "RESUBMITTED");
  // Older/other servers: the previous round's items come on the detail itself.
  const last = fromHistory ?? ((detail.previouslyFlaggedItems?.length ?? 0) > 0
    ? { roundNumber: detail.correctionRound ?? 0, flaggedItems: detail.previouslyFlaggedItems, overallNote: detail.previousOverallNote,
        previousValues: null, newValues: null } : undefined);
  if (rounds.length === 0 && !last) return null;
  return (
    <section aria-label="Resubmitted changes" data-testid="resubmission-section" className="mt-4 rounded-lg border border-sky-200 bg-sky-50/60 p-4 text-xs dark:border-sky-900/50 dark:bg-sky-950/20">
      {last && (last.flaggedItems?.length ?? 0) > 0 && <>
        <h3 className="font-bold">Previously flagged items</h3>
        <ul className="mt-2 space-y-2">
          {last.flaggedItems!.map(item => (
            <li key={item.field} className="grid gap-1 sm:grid-cols-3">
              <span className="font-semibold">{correctionFieldLabel(item.field)}</span>
              <span className="text-stone-600 dark:text-stone-300">Note: {item.note}</span>
              <span className="break-words">
                {last.previousValues?.[item.field] != null && <span className="text-stone-500 line-through">{last.previousValues[item.field] || "(empty)"}</span>}
                {" "}{last.newValues?.[item.field] != null ? <span>→ {last.newValues[item.field] || "(empty)"}</span> : <span className="text-stone-500">New value shown above</span>}
              </span>
            </li>
          ))}
        </ul>
      </>}
      {last?.overallNote && !fromHistory && <p className="ck-user-text mt-2 whitespace-pre-wrap">Earlier note: {last.overallNote}</p>}
      {rounds.length > 0 && <h3 className={`${last ? "mt-4 " : ""}font-bold`}>Correction rounds</h3>}
      <ol className="mt-2 space-y-2">
        {rounds.map(r => (
          <li key={r.roundNumber} data-testid="correction-round">
            <p className="font-semibold">Round {r.roundNumber}{r.status ? ` · ${label(r.status)}` : ""}</p>
            {r.createdAt && <p className="text-xs text-stone-500">Requested {formatIST(r.createdAt)}{r.resubmittedAt ? ` · Resubmitted ${formatIST(r.resubmittedAt)}` : ""}</p>}
            {r.overallNote && <p className="whitespace-pre-wrap ck-user-text">{r.overallNote}</p>}
            {(r.flaggedItems?.length ?? 0) > 0 && <ul className="mt-1 list-disc pl-5">{r.flaggedItems!.map(i => <li key={i.field}><span className="font-semibold">{correctionFieldLabel(i.field)}</span>: {i.note}</li>)}</ul>}
          </li>
        ))}
      </ol>
    </section>
  );
}
