"use client";


import { FlowProgress } from "@/components/admin/FlowProgress";
import { AdminCourierAnswer } from "@/features/donee-request-wizard/AdminCourierAnswer";
import { AdminRequestMedia } from "@/features/donee-request-wizard/AdminRequestMedia";
import { serverDate } from "@/lib/serverTime";
import { useEffect, useState } from "react";
import { useEntityUpdates } from "@/hooks/useEntityUpdates";
import {
  adminGetItemRequests, adminApproveItemRequest, adminRejectItemRequest, reassessItemRequest,
  adminGetItemRequestVerification, adminUpdateChecklistItem, adminOverrideTier,
  adminHoldItemRequest, adminResumeItemRequestReview,
  type ItemRequest, type AdminRequestVerificationDetail,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import { AiReviewPanel } from "@/components/admin/AiReviewPanel";
import { PhotoStrip } from "@/components/admin/PhotoStrip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { SaLoadError } from "@/components/super-admin/SaLoadError";
import { EmptyState, StatusBadge, type StatusTone } from "@/components/staff/primitives";
import {
  Check, X, ChevronDown, ChevronUp, FileText, Gauge,
  AlertTriangle, Loader2, ShieldCheck, Pause, Play, ListChecks, ExternalLink, Sparkles, RefreshCw,
  MapPin, Package,
} from "lucide-react";
import { CategoryName } from "@/components/CategoryName";
import { Dropdown } from "@/components/ui/glide-select";
import { inView, REQUEST_VIEWS, statusName } from "@/features/admin-console/adminStatuses";
import { displayReason } from "@/lib/rejectionReason";

function formatLocalDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const TIERS = [
  { key: "ALL", label: "All Tiers" },
  { key: "TIER_4_EMERGENCY", label: "Tier 4 — Emergency" },
  { key: "TIER_3_HIGH_VALUE", label: "Tier 3 — High Value" },
  { key: "TIER_2_MODERATE", label: "Tier 2 — Moderate" },
  { key: "TIER_1_BASIC", label: "Tier 1 — Basic" },
];

const TIER_LABELS: Record<string, string> = {
  TIER_1_BASIC: "Tier 1 — Basic",
  TIER_2_MODERATE: "Tier 2 — Moderate",
  TIER_3_HIGH_VALUE: "Tier 3 — High Value",
  TIER_4_EMERGENCY: "Tier 4 — Emergency",
};

/**
 * Plain-English names for the auto-approval gate that stopped a request. Keys
 * mirror NeedAssessmentService.firstAutoApproveBlocker(); anything unmapped falls
 * back to the raw code so a new blocker still shows something readable.
 */
const BLOCKER_LABEL: Record<string, string> = {
  TIER_NOT_ELIGIBLE: "tier requires human review (Tier 3+)",
  MANDATORY_DOC_NOT_AI_VERIFIED: "a required document hasn't passed its AI check",
  APPROVAL_RISK_HIGH: "the AI flagged a high risk in approving this",
  APPROVAL_RISK_UNKNOWN: "the AI didn't report an approval-risk level",
  AI_UNAVAILABLE: "the AI check couldn't run",
  AUTO_APPROVE_FAILED: "auto-approval was attempted but errored",
  HARD_ESCALATION_DUPLICATE_ADDRESS: "another account has used this address",
  HARD_ESCALATION_AI_FLAGGED_MANDATORY_DOCUMENT: "the AI flagged a required document as invalid",
};

/** Badge colour by the view a status belongs to. */
const VIEW_TONE: Record<string, StatusTone> = {
  NEEDS_REVIEW: "waiting", ON_HOLD: "waiting", OPEN: "success", MATCHED: "info", COMPLETED: "success", REJECTED: "danger",
};
const statusTone = (s: string): StatusTone => VIEW_TONE[REQUEST_VIEWS.find((v) => v.statuses.includes(s))?.key ?? ""] ?? "neutral";

/** Shared pill-control look for the toolbar (40px tall, frosted). */
const CONTROL = "h-10 rounded-full border border-white/80 bg-white/85 px-4 text-[13px] font-medium text-[#1c1917] shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] transition-colors duration-150 hover:bg-white";

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <p className="text-2xs font-bold uppercase tracking-wide text-stone-400">{label}</p>
      <div className="font-semibold text-stone-700 dark:text-stone-200">{children}</div>
    </div>
  );
}

function formatDue(dueAt: string | null): { label: string; color: string } {
  if (!dueAt) return { label: "—", color: "text-stone-400" };
  const diffMs = serverDate(dueAt).getTime() - Date.now();
  const hours = diffMs / 3_600_000;
  if (hours < 0) return { label: `${Math.abs(hours).toFixed(0)}h overdue`, color: "text-red-600 font-bold" };
  if (hours < 4) return { label: `${hours.toFixed(1)}h left`, color: "text-red-500 font-bold" };
  if (hours < 24) return { label: `${hours.toFixed(0)}h left`, color: "text-amber-600 font-semibold" };
  return { label: `${(hours / 24).toFixed(1)}d left`, color: "text-stone-500" };
}

type ExpandedState = { detail: AdminRequestVerificationDetail; loading: boolean };

// Drafts a professional, donee-facing rejection reason from the verification
// evidence on file: failed checklist steps (with the admin's notes), fraud
// flags, and any missing-info signals from the need assessment. Returns "" when
// there is nothing concrete to cite — the admin then writes the reason manually.
function draftRejectReason(detail: AdminRequestVerificationDetail | undefined): string {
  if (!detail) return "";
  const failed = detail.checklist.filter((i) => i.status === "FAIL");
  const flags = detail.fraudFlags;
  const missing = detail.needAssessment?.missingInfoFlags;
  if (failed.length === 0 && flags.length === 0 && !missing) return "";

  const lines: string[] = [
    "After a careful review of your request and the documents you provided, we are unable to approve it at this time.",
  ];
  if (failed.length > 0) {
    lines.push("", "The following verification checks were not successful:");
    failed.forEach((f) => lines.push(`• ${f.action}${f.note ? ` — ${f.note}` : ""}`));
  }
  if (flags.length > 0) {
    lines.push("", "Additional concerns noted during review:");
    flags.forEach((f) => lines.push(`• ${f.description}`));
  }
  if (missing) {
    lines.push("", `Information that was missing or incomplete: ${missing}.`);
  }
  lines.push(
    "",
    "You are welcome to submit a new request once the points above have been addressed. If you believe this decision was made in error, please contact CauseKind support and we will take another look."
  );
  return lines.join("\n");
}

export function VerificationQueuePanel() {
  const [requests, setRequests] = useState<ItemRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [statusFilter, setStatusFilter] = useState("NEEDS_REVIEW");
  const [tierFilter, setTierFilter] = useState("ALL");
  const [listedSince, setListedSince] = useState("");
  const [listedOrder, setListedOrder] = useState<"newest" | "oldest">("newest");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [expandedData, setExpandedData] = useState<Record<number, ExpandedState>>({});
  const [acting, setActing] = useState<number | null>(null);
  const [rejectId, setRejectId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [holdId, setHoldId] = useState<number | null>(null);
  const [holdReason, setHoldReason] = useState("");
  // Republishes something that was rejected, so it is confirmed first.
  const [reinstate, setReinstate] = useState<{ id: number; title: string } | null>(null);

  useEntityUpdates(["REQUEST"], () => load());

  async function load() {
    setLoading(true);
    setLoadError(false);
    try {
      const view = REQUEST_VIEWS.find((v) => v.key === statusFilter) ?? REQUEST_VIEWS[0];
      // One status is asked for by name; a view of several is picked out of the full list.
      const data = (await adminGetItemRequests(view.statuses.length === 1 ? view.statuses[0] : undefined, { excludeNgo: true }))
        .filter((r) => inView(view, r.status));
      setRequests(data.sort((a, b) => serverDate(a.verificationDueAt ?? a.createdAt).getTime() - serverDate(b.verificationDueAt ?? b.createdAt).getTime()));
    } catch {
      toast.error("Failed to load requests");
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [statusFilter]);

  // Parsed as LOCAL midnight, not UTC — new Date("2026-09-17") parses date-only
  // strings as UTC per spec, which in IST (+5:30) pushed the window 5.5 hours
  // into the 17th and silently misplaced items from the first hours of the day.
  const dayStartMs = listedSince ? new Date(`${listedSince}T00:00:00`).getTime() : null;
  const dayEndMs = dayStartMs != null ? dayStartMs + 86_400_000 : null;

  const filtered = requests
    .filter((r) => {
      if (tierFilter !== "ALL" && r.verificationTier !== tierFilter) return false;
      if (dayStartMs != null && dayEndMs != null) {
        const createdMs = serverDate(r.createdAt).getTime();
        if (createdMs < dayStartMs || createdMs >= dayEndMs) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const diff = serverDate(b.createdAt).getTime() - serverDate(a.createdAt).getTime();
      return listedOrder === "newest" ? diff : -diff;
    });

  async function toggleExpand(id: number) {
    if (expanded === id) { setExpanded(null); return; }
    setExpanded(id);
    if (!expandedData[id]) {
      setExpandedData((prev) => ({ ...prev, [id]: { detail: prev[id]?.detail as AdminRequestVerificationDetail, loading: true } }));
      try {
        const detail = await adminGetItemRequestVerification(id);
        setExpandedData((prev) => ({ ...prev, [id]: { detail, loading: false } }));
      } catch {
        toast.error("Failed to load verification detail");
        setExpanded(null);
      }
    }
  }

  async function refreshExpanded(id: number) {
    try {
      const detail = await adminGetItemRequestVerification(id);
      setExpandedData((prev) => ({ ...prev, [id]: { detail, loading: false } }));
    } catch { /* keep stale data on transient failure */ }
  }

  function handleChecklistUpdate(requestId: number, itemId: number, status: "PASS" | "FAIL") {
    // Optimistic: flip the button instantly, sync with the server in the background.
    // Previously this awaited the update AND a full detail refetch before any visual
    // change — two round trips of dead air per click.
    setExpandedData((prev) => {
      const cur = prev[requestId];
      if (!cur?.detail) return prev;
      return {
        ...prev,
        [requestId]: {
          ...cur,
          detail: {
            ...cur.detail,
            checklist: cur.detail.checklist.map((i) => (i.id === itemId ? { ...i, status } : i)),
          },
        },
      };
    });
    adminUpdateChecklistItem(requestId, itemId, status).catch(() => {
      toast.error("Failed to update checklist item");
      refreshExpanded(requestId); // roll back to server truth
    });
  }

  async function handleApprove(id: number) {
    setActing(id);
    try {
      await adminApproveItemRequest(id);
      toast.success("Request approved — searching private inventory for a match");
      setExpanded(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Approval failed");
    } finally {
      setActing(null);
    }
  }

  /** Puts a rejected request back: the same approve call, so its document checks still apply. */
  async function handleReinstate() {
    if (!reinstate) return;
    setActing(reinstate.id);
    try {
      await adminApproveItemRequest(reinstate.id);
      toast.success("Back live — the owner has been notified.");
      setReinstate(null); setExpanded(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not put this request back live");
    } finally {
      setActing(null);
    }
  }

  /** Re-runs the AI gates. Deliberately not an approve — it may leave the request queued. */
  async function handleReassess(id: number) {
    if (acting === id) return;   // guard the handler too: the button's disabled
    setActing(id);               // state lags a fast second click by one render
    try {
      const res = await reassessItemRequest(id);
      // The run is async, so the outcome isn't known yet — report what was
      // started, never what it decided. useEntityUpdates already refreshes this
      // panel over SSE when the request changes, so an auto-approved request
      // leaves the queue on its own without the admin refreshing.
      toast.success(res.status === "ALREADY_RUNNING"
        ? "An AI reassessment is already running for this request"
        : "AI reassessment started — this card updates itself when it finishes");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not re-run the AI checks");
    } finally {
      setActing(null);
    }
  }

  async function handleReject() {
    if (!rejectId || rejectReason.trim().length < 5) { toast.error("Enter a reason (min 5 characters)"); return; }
    setActing(rejectId);
    try {
      await adminRejectItemRequest(rejectId, rejectReason.trim());
      toast.success("Request rejected");
      setRejectId(null); setRejectReason(""); setExpanded(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Rejection failed");
    } finally {
      setActing(null);
    }
  }

  async function handleHold() {
    if (!holdId || holdReason.trim().length < 5) { toast.error("Enter a reason (min 5 characters)"); return; }
    setActing(holdId);
    try {
      await adminHoldItemRequest(holdId, holdReason.trim());
      toast.success("Request placed on hold");
      setHoldId(null); setHoldReason("");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not place on hold");
    } finally {
      setActing(null);
    }
  }

  async function handleResume(id: number) {
    setActing(id);
    try {
      await adminResumeItemRequestReview(id);
      toast.success("Review resumed");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not resume review");
    } finally {
      setActing(null);
    }
  }

  async function handleOverrideTier(requestId: number, tier: string) {
    const reason = window.prompt(`Override tier to ${TIER_LABELS[tier] ?? tier} — why?`);
    if (!reason || reason.trim().length < 3) return;
    setActing(requestId);
    try {
      await adminOverrideTier(requestId, tier, reason.trim());
      toast.success("Tier overridden — checklist regenerated");
      await refreshExpanded(requestId);
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Tier override failed");
    } finally {
      setActing(null);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div role="group" aria-label="Request status" className="flex max-w-full flex-wrap gap-1 rounded-3xl border border-white/80 bg-white/55 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]">
          {REQUEST_VIEWS.map((f) => (
            <button key={f.key} aria-pressed={statusFilter === f.key} onClick={() => setStatusFilter(f.key)}
              className={`h-9 shrink-0 rounded-full px-4 text-[13px] font-medium transition-colors duration-150 ${statusFilter === f.key ? "bg-[#1c1917] text-white" : "text-[#44403c] hover:bg-white/70"}`}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#57534e]">
            Listed on
            <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={CONTROL}
                >
                  {listedSince
                    ? new Date(`${listedSince}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
                    : "Any date"}
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="w-auto p-0 border-none bg-transparent shadow-none">
                <Calendar
                  mode="single"
                  selected={listedSince ? new Date(`${listedSince}T00:00:00`) : undefined}
                  onSelect={(d) => {
                    // Local date, not UTC — toISOString() would roll a late-evening
                    // pick in IST back to the previous day.
                    setListedSince(d ? formatLocalDate(d) : "");
                    setDatePickerOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
          </label>
          {listedSince && (
            <button onClick={() => setListedSince("")}
              className="text-xs font-semibold text-[#57534e] underline underline-offset-2 hover:text-[#1c1917]">
              Clear
            </button>
          )}
          <Dropdown aria-label="Sort by listed date" value={listedOrder} onChange={(e) => setListedOrder(e.target.value as "newest" | "oldest")}
            className={CONTROL}>
            <option value="newest">Latest → Earliest</option>
            <option value="oldest">Earliest → Latest</option>
          </Dropdown>
          <Dropdown aria-label="Verification tier" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}
            className={CONTROL}>
            {TIERS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </Dropdown>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20" role="status" aria-label="Loading requests"><Loader2 className="w-8 h-8 animate-spin text-[#c45520]" /></div>
      ) : loadError ? (
        <SaLoadError what="requests" onRetry={load} />
      ) : filtered.length === 0 ? (
        <EmptyState title="No requests in this view" description="Try another status, tier or date, or check back when new requests arrive." />
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const due = formatDue(r.verificationDueAt);
            const isExpanded = expanded === r.id;
            const state = expandedData[r.id];
            return (
              <div key={r.id} className={`ck-glass-solid overflow-hidden transition-shadow duration-200 ${r.isEmergency ? "!border-red-300" : ""} ${isExpanded ? "ring-2 ring-[#c45520]/35" : ""}`}>
                <div className="p-4 sm:p-4 space-y-3.5">
                  {/* Identity row — who's asking, where, and their current status at a glance */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="shrink-0 w-10 h-9 rounded-full bg-[#fbeee6] text-[#b04a15] flex items-center justify-center font-bold text-sm" aria-hidden>
                        {r.doneeName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-[15px] text-[#1c1917] truncate">{r.doneeName}</p>
                          {r.isEmergency && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white flex items-center gap-1 shrink-0">
                              <AlertTriangle className="w-3 h-3" aria-hidden /> Emergency
                            </span>
                          )}
                        </div>
                        <span className="flex items-center gap-1 text-xs text-[#57534e]">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {r.city}{r.pincode ? `, ${r.pincode}` : ""}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="font-mono text-[11px] text-[#57534e]">#{r.id}</span>
                        {r.verificationTier && (
                          <span className="ck-status" data-tone="info">
                            {TIER_LABELS[r.verificationTier] ?? r.verificationTier}
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="sr-only">Status: </span>
                        <StatusBadge label={statusName(r.status)} tone={statusTone(r.status)} />
                        <div className="mt-1.5"><FlowProgress kind="request" status={r.status} /></div>
                      </div>
                    </div>
                  </div>


                  {/* Stat grid — mirrors the reference layout, with "Requesting" standing in for "Sales Representee" */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-3 gap-x-2 pt-3 border-t border-[#faf7f2] text-[13px]">
                    <Stat label="Requesting">
                      <span className="flex items-center gap-1.5">
                        <Package className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span className="truncate">{r.title}</span>
                      </span>
                    </Stat>
                    <Stat label="Category"><CategoryName id={r.category} /> · Qty {r.quantity}</Stat>
                    <Stat label="Listed">
                      <span title={serverDate(r.createdAt).toLocaleString("en-GB")}>
                        {serverDate(r.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </Stat>
                    <Stat label="Approval Expires">
                      {r.verificationDueAt ? (
                        <span className={`inline-block px-2 py-0.5 rounded-full text-2xs font-bold ${
                          due.color.includes("red") ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                          : due.color.includes("amber") ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                          : "bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-stone-300"
                        }`}>
                          {due.label}
                        </span>
                      ) : <span className="text-stone-400">{due.label}</span>}
                    </Stat>
                  </div>

                  {r.status === "REJECTED" && r.rejectionReason && (
                    <p className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-700">
                      <span className="font-bold">Why it was rejected:</span> {displayReason(r.rejectionReason)}
                    </p>
                  )}

                  {/* Expand toggle — a dedicated bar rather than the whole card, so the
                      identity/stat rows above stay readable without inviting an accidental
                      click while scanning them. */}
                  <button
                    onClick={() => toggleExpand(r.id)}
                    aria-expanded={isExpanded}
                    className={`w-full flex h-9 items-center justify-center gap-1 rounded-full text-[13px] font-semibold transition-colors duration-150 ${
                      isExpanded ? "bg-[#fbeee6] text-[#b04a15]" : "text-[#57534e] hover:bg-[#f5f0ea] hover:text-[#1c1917]"
                    }`}
                  >
                    {isExpanded ? "Hide review" : "Open review"} {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#faf7f2] p-4 sm:p-4 space-y-3 bg-[#f5f0ea]">
                    {!state || state.loading ? (
                      <div className="flex justify-center py-5 sm:py-8" role="status" aria-label="Loading review"><Loader2 className="w-5 h-5 animate-spin text-[#c45520]" /></div>
                    ) : (
                      <VerificationDetail
                        request={r}
                        detail={state.detail}
                        aiPanel={<AiReviewPanel entity="request" id={r.id} onUseReason={(reason) => { setRejectId(r.id); setRejectReason(reason); }} />}
                        onChecklistUpdate={(itemId, status) => handleChecklistUpdate(r.id, itemId, status)}
                        onOverrideTier={(tier) => handleOverrideTier(r.id, tier)}
                      />
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/80 bg-white/95 p-3">
                      <span className="mr-auto text-[12px] font-semibold uppercase tracking-wide text-[#57534e]">Your decision</span>
                      {r.status === "ON_HOLD" ? (
                        <button onClick={() => handleResume(r.id)} disabled={acting === r.id}
                          className="flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#1e3a60] text-white text-[13px] font-semibold disabled:opacity-50">
                          <Play className="w-3.5 h-3.5" /> Resume Review
                        </button>
                      ) : r.status === "PENDING_VERIFICATION" ? (
                        <>
                          <button onClick={() => handleApprove(r.id)} disabled={acting === r.id}
                            className="flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#c45520] hover:bg-[#b04a15] text-white text-[13px] font-semibold disabled:opacity-50">
                            {acting === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve
                          </button>
                          <button onClick={() => setRejectId(r.id)} disabled={acting === r.id}
                            className="flex items-center gap-1.5 h-9 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold disabled:opacity-50">
                            <X className="w-3.5 h-3.5" /> Reject
                          </button>
                          <button onClick={() => setHoldId(r.id)} disabled={acting === r.id}
                            className="flex items-center gap-1.5 h-9 px-4 rounded-full border border-amber-300 bg-amber-50 text-amber-800 text-[13px] font-semibold disabled:opacity-50">
                            <Pause className="w-3.5 h-3.5" /> Hold
                          </button>
                          {/* Re-runs every gate rather than approving — for requests
                              parked by a policy that has since been corrected. */}
                          <button onClick={() => handleReassess(r.id)} disabled={acting === r.id}
                            title="Re-run the AI checks. Approves only if it now passes every gate."
                            className="flex items-center gap-1.5 h-9 px-4 rounded-full border border-[#b9d9e0] bg-[#eef6f8] text-[#1f5f6d] text-[13px] font-semibold disabled:opacity-50">
                            {acting === r.id
                              ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Re-running AI</>
                              : <><RefreshCw className="w-3.5 h-3.5" /> Re-run AI</>}
                          </button>
                        </>
                      ) : r.status === "REJECTED" ? (
                        <button onClick={() => setReinstate({ id: r.id, title: r.title })} disabled={acting === r.id}
                          className="flex items-center gap-1.5 h-9 px-4 rounded-full bg-green-600 hover:bg-green-700 text-white text-[13px] font-semibold disabled:opacity-50">
                          <RefreshCw className="w-3.5 h-3.5" /> Make live again
                        </button>
                      ) : r.status === "DRAFT" ? (
                        <p className="text-[13px] text-[#57534e]">Draft: the donee hasn&apos;t submitted it yet.</p>
                      ) : (
                        // The other views show decided requests too; the backend refuses
                        // Approve/Reject/Hold for anything past verification.
                        <p className="text-[13px] text-[#57534e]">
                          Already decided ({statusName(r.status)}) — no review action needed.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject modal */}
      {rejectId && (
        <Modal title="Reject Request" onClose={() => setRejectId(null)}>
          <textarea aria-label="Reason for rejection" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} rows={6} maxLength={2000}
            placeholder="Reason for rejection…" className="w-full rounded-xl border border-[#e5e2d5] bg-white p-3 text-xs focus:border-[#c45520] focus:outline-none focus:ring-2 focus:ring-[#c45520]/25" />
          <p className={`text-xs mt-1 ${rejectReason.length > 2000 ? "text-red-600 font-semibold" : "text-stone-400"}`}>
            {rejectReason.length}/2000
          </p>
          <div className="flex items-center justify-between gap-2 mt-3">
            <button
              onClick={() => {
                const draft = draftRejectReason(expandedData[rejectId]?.detail);
                if (!draft) {
                  toast.error("No failed checks or flags on file — please write the reason manually.");
                  return;
                }
                setRejectReason(draft);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-200 dark:border-violet-900 bg-violet-50 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 text-xs font-bold hover:bg-violet-100 dark:hover:bg-violet-950/50 transition-colors"
              title="Draft a reason from the failed checklist steps, fraud flags and missing information"
            >
              <Sparkles className="w-3.5 h-3.5" /> AI Draft
            </button>
            <div className="flex gap-2">
              <button onClick={() => setRejectId(null)} className="h-10 px-4 rounded-full text-xs font-semibold text-[#57534e] hover:bg-[#f5f0ea]">Cancel</button>
              <button onClick={handleReject} disabled={acting === rejectId} className="h-10 px-4 rounded-full bg-red-600 text-white text-xs font-semibold disabled:opacity-50">Confirm reject</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Reinstate modal */}
      {reinstate && (
        <Modal title="Put this back live?" onClose={() => setReinstate(null)}>
          <p className="text-xs leading-relaxed text-[#57534e]">
            &ldquo;{reinstate.title}&rdquo; will become visible to the matching engine again, its rejection will be cleared,
            and the owner will be notified. Required documents must still have passed.
          </p>
          <div className="flex justify-end gap-2 mt-4">
            <button onClick={() => setReinstate(null)} className="h-10 px-4 rounded-full text-xs font-semibold text-[#57534e] hover:bg-[#f5f0ea]">Cancel</button>
            <button onClick={handleReinstate} disabled={acting === reinstate.id} className="h-10 px-4 rounded-full bg-green-600 text-white text-xs font-semibold disabled:opacity-50">Make live again</button>
          </div>
        </Modal>
      )}

      {/* Hold modal */}
      {holdId && (
        <Modal title="Place Request On Hold" onClose={() => setHoldId(null)}>
          <textarea aria-label="What is pending" value={holdReason} onChange={(e) => setHoldReason(e.target.value)} rows={3}
            placeholder="What's pending — a call, more documents, etc.?" className="w-full rounded-xl border border-[#e5e2d5] bg-white p-3 text-xs focus:border-[#c45520] focus:outline-none focus:ring-2 focus:ring-[#c45520]/25" />
          <div className="flex justify-end gap-2 mt-3">
            <button onClick={() => setHoldId(null)} className="h-10 px-4 rounded-full text-xs font-semibold text-[#57534e] hover:bg-[#f5f0ea]">Cancel</button>
            <button onClick={handleHold} disabled={acting === holdId} className="h-10 px-4 rounded-full bg-amber-600 text-white text-xs font-semibold disabled:opacity-50">Confirm hold</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#12101a]/55 p-3 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-4 text-[#1c1917] shadow-2xl sm:p-6" onClick={(e) => e.stopPropagation()}>
        <p className="mb-3 text-[17px] font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

function VerificationDetail({
  request, detail, onChecklistUpdate, onOverrideTier, aiPanel,
}: {
  request: ItemRequest;
  detail: AdminRequestVerificationDetail;
  onChecklistUpdate: (itemId: number, status: "PASS" | "FAIL") => void;
  onOverrideTier: (tier: string) => void;
  /** AI review panel, rendered inside the clearly labelled AI section. */
  aiPanel?: React.ReactNode;
}) {
  const checklistDone = detail.checklist.length > 0 && detail.checklist.every((i) => i.status === "PASS");
  const checklistFailed = detail.checklist.some((i) => i.status === "FAIL");

  return (
    <>
      {/* Submitted by */}
      <div className="rounded-2xl border border-white/80 bg-white/95 p-4">
        <p className="text-3xs font-semibold uppercase tracking-wide text-stone-400 mb-1.5">Submitted by</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fbeee6] text-xs font-bold text-[#b04a15]">
              {request.doneeName?.charAt(0)?.toUpperCase() ?? "?"}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-semibold text-stone-700 dark:text-stone-200">{request.doneeName ?? "Unknown donee"}</span>
              <span className="block truncate text-2xs text-stone-500 dark:text-stone-400">{detail.doneeEmail ?? "—"}</span>
            </span>
          </div>
          <div className="text-right text-2xs text-stone-500 dark:text-stone-400">
            <span className="block">{request.city || "Location not given"}</span>
            {request.pincode && <span className="block">PIN {request.pincode}</span>}
          </div>
        </div>
        {detail.doneeId && (
          <a
            href={`/admin/dashboard?journeyUser=${detail.doneeId}`}
            className="mt-2 inline-block text-xs font-semibold text-[#b04a15] hover:underline"
          >
            View donee&apos;s full journey →
          </a>
        )}
      </div>

      {/* What the donee submitted */}
      <div className="bg-white/95 rounded-xl p-4 text-[13px] border border-white/80">
        <p className="font-semibold mb-2">What the donee submitted</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <div><span className="text-stone-400">Category: </span><strong className="text-stone-700 dark:text-stone-200"><CategoryName id={request.category} /></strong></div>
          <div><span className="text-stone-400">Quantity: </span><strong className="text-stone-700 dark:text-stone-200">{request.quantity}</strong></div>
          <div><span className="text-stone-400">Urgency: </span><strong className="text-stone-700 dark:text-stone-200">{request.urgency}</strong></div>
          {request.isEmergency && (
            <div><span className="text-stone-400">Emergency: </span><strong className="text-red-600">{request.emergencyNature ?? "Yes"}</strong></div>
          )}
          <div><span className="text-stone-400">City: </span><strong className="text-stone-700 dark:text-stone-200">{request.city}</strong></div>
          {request.pincode && <div><span className="text-stone-400">PIN: </span><strong className="text-stone-700 dark:text-stone-200">{request.pincode}</strong></div>}
          <AdminCourierAnswer requestId={request.id} />
        </div>
        {request.description && (
          <p className="mt-2 text-stone-600 dark:text-stone-400"><span className="text-stone-400">Description: </span>{request.description}</p>
        )}
      </div>

      {/* The donee's optional request photos and video (2026-12-02, team only). */}
      <AdminRequestMedia requestId={request.id} />

      {/* Supporting documents — images go in the shared lightbox strip, non-image docs (PDFs etc.) as labeled links */}
      {detail.documents.length > 0 && (() => {
        const imageDocs = detail.documents.filter((d) => !isPdfUrl(d.url));
        const otherDocs = detail.documents.filter((d) => isPdfUrl(d.url));
        return (
          <div className="bg-white/95 rounded-xl p-4 text-[13px] border border-white/80 space-y-2">
            <p className="font-bold flex items-center gap-1"><FileText className="w-3 h-3" /> Documents ({detail.documents.length})</p>
            {imageDocs.length > 0 && (
              <PhotoStrip images={imageDocs.map((d) => d.url)} />
            )}
            {otherDocs.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {otherDocs.map((d) => (
                  <a key={d.id} href={d.url} target="_blank" rel="noopener noreferrer"
                    className="flex items-center gap-1 text-3xs font-bold px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-zinc-700 text-stone-600 dark:text-stone-300 hover:bg-[#fbeee6] hover:text-[#b04a15] transition-colors">
                    <ExternalLink className="w-3 h-3" /> {d.docType.replace(/_/g, " ")}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Verification form */}
      {detail.verification && <VerificationFormGrid v={detail.verification} isEmergency={request.isEmergency} />}

      {/* AI assessment: advisory output, kept visually apart from human decisions. */}
      <div className="space-y-3 rounded-xl border border-[#b9d9e0] bg-[#eef6f8]/80 p-3">
        <p className="flex items-center gap-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-[#1f5f6d]"><Sparkles className="w-3.5 h-3.5" aria-hidden /> AI assessment, not a staff decision</p>
        {aiPanel}
      {/* Need assessment */}
      {detail.needAssessment && (
        <div className="bg-white/95 rounded-xl p-4 text-[13px] border border-white/80 space-y-2">
          <p className="font-bold flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Need Assessment ({detail.needAssessment.modelVersion})
            <span className="ml-1 rounded-full bg-stone-100 dark:bg-zinc-700 px-1.5 py-0.5 text-4xs font-bold uppercase tracking-wide text-stone-500">
              decision of record
            </span>
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Metric label="Need" value={detail.needAssessment.needScore} />
            <Metric label="Fraud risk" value={detail.needAssessment.fraudScore} invert />
            <Metric label="Duplicate" value={detail.needAssessment.duplicateScore} invert />
            <Metric label="Docs complete" value={detail.needAssessment.documentConfidence} />
          </div>
          <p className="text-stone-500">Recommendation: <strong>{detail.needAssessment.recommendation.replace(/_/g, " ")}</strong></p>
          {/* Never show a recommendation without saying what produced it. A request
              whose AI verdict was APPROVE but which is still queued must name the
              gate that stopped it, or the two panels just look contradictory. */}
          {detail.needAssessment.autoApproveBlockedBy && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
              Auto-approval blocked by: <strong>{BLOCKER_LABEL[detail.needAssessment.autoApproveBlockedBy] ?? detail.needAssessment.autoApproveBlockedBy.replace(/_/g, " ").toLowerCase()}</strong>
            </p>
          )}
          {detail.needAssessment.evidenceNotes && <p className="text-stone-500">{detail.needAssessment.evidenceNotes}</p>}
          {detail.needAssessment.missingInfoFlags && <p className="text-amber-600">Missing: {detail.needAssessment.missingInfoFlags}</p>}
        </div>
      )}

      {/* Fraud flags */}
      {detail.fraudFlags.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/20 rounded-xl p-3 text-xs border border-red-200 dark:border-red-900 space-y-1.5">
          <p className="font-bold text-red-700 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Fraud Flags</p>
          {detail.fraudFlags.map((f) => (
            <p key={f.id} className="text-red-700">• <strong>{f.flagType.replace(/_/g, " ")}</strong> — {f.description}</p>
          ))}
        </div>
      )}

      </div>

      {/* Tier & Timing summary — full-width now that the Aadhaar reveal card is gone.
          The uploaded residence-proof document itself is still visible below via the
          generic "Supporting documents" PhotoStrip section. */}
      <div className="bg-white dark:bg-zinc-800 rounded-xl p-3 text-xs space-y-1.5 border border-stone-100 dark:border-zinc-700">
        <p className="font-bold text-stone-700 dark:text-stone-200 flex items-center gap-1"><Gauge className="w-3 h-3" /> Tier & Timing</p>
        <p>{TIER_LABELS[detail.tier ?? ""] ?? detail.tier ?? "—"}</p>
        {detail.tierOverriddenBy && <p className="text-stone-400">Overridden by {detail.tierOverriddenBy}: {detail.tierOverrideReason}</p>}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {TIERS.filter((t) => t.key !== "ALL" && t.key !== detail.tier).map((t) => (
            <button key={t.key} onClick={() => onOverrideTier(t.key)}
              className="text-3xs font-semibold px-2 py-1 rounded-lg border border-stone-200 dark:border-zinc-600 text-stone-500 hover:border-[#c45520] hover:text-[#b04a15]">
              → {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Checklist */}
      {detail.checklist.length > 0 && (
        <div className={`rounded-xl p-3 text-xs border space-y-2 ${checklistFailed ? "bg-red-50 dark:bg-red-950/10 border-red-200" : checklistDone ? "bg-green-50 dark:bg-green-950/10 border-green-200" : "bg-white dark:bg-zinc-800 border-stone-100 dark:border-zinc-700"}`}>
          {/* Count only the checks that actually gate approval. Counting every row
              is what produced "6 of 6 remaining" on a request whose three
              compulsory documents had all already passed screening. */}
          <p className="font-bold flex items-center gap-1"><ListChecks className="w-3 h-3" /> Verification Checklist
            <span className={`ml-1 font-semibold ${detail.requiredChecksBlocker ? "text-amber-600" : "text-green-600"}`}>
              — {detail.requiredChecksPassed} of {detail.requiredChecksTotal} required checks passed
            </span>
          </p>
          {detail.requiredChecksBlocker && (
            <p className="text-amber-700 dark:text-amber-400">{detail.requiredChecksBlocker}</p>
          )}
          {detail.checklist.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-2 py-1.5 border-t border-stone-100 dark:border-zinc-700 first:border-t-0">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-stone-700 dark:text-stone-200">{item.stepNumber}. {item.action}</p>
                <p className="text-stone-400">{item.howToVerify}</p>
                {item.note && <p className="text-stone-500 italic">Note: {item.note}</p>}
              </div>
              {/* An automated row is a record of what the platform checked, not a
                  task. Showing an empty PASS/FAIL control invites an admin to
                  "confirm" something they never looked at — so these render as a
                  read-only outcome, and the backend rejects edits to them too. */}
              {/* NOT_APPLICABLE renders as an inactive note, never a failure — an
                  optional document nobody had to provide, or a conditional step
                  with no trigger, is not outstanding work. */}
              {item.automated || item.status === "NOT_APPLICABLE" ? (
                <div className="flex flex-col items-end gap-0.5 shrink-0">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-3xs font-bold ${
                    item.status === "PASS" ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400"
                    : item.status === "FAIL" ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
                    : item.status === "ESCALATED" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                    : "bg-stone-100 text-stone-500 dark:bg-zinc-700 dark:text-stone-400"}`}>
                    <Sparkles className="w-2.5 h-2.5" />
                    {item.status === "PASS" ? "Automatically passed"
                      : item.status === "FAIL" ? "Failed"
                      : item.status === "NOT_APPLICABLE" ? "Not applicable"
                      : item.status === "UNAVAILABLE" ? "Check unavailable"
                      : item.status === "ESCALATED" ? "Needs human review"
                      : "Checking"}
                  </span>
                  {item.checkedAt && (
                    <span className="text-4xs text-stone-400">
                      {serverDate(item.checkedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex gap-1 shrink-0">
                  <button onClick={() => onChecklistUpdate(item.id, "PASS")}
                    className={`px-2 py-1 rounded-lg text-3xs font-bold cursor-pointer transition-all duration-150 active:scale-90 ${item.status === "PASS" ? "bg-green-600 text-white scale-105 shadow-sm" : "border border-stone-200 dark:border-zinc-600 text-stone-500 hover:border-green-500 hover:text-green-600"}`}>
                    PASS
                  </button>
                  <button onClick={() => onChecklistUpdate(item.id, "FAIL")}
                    className={`px-2 py-1 rounded-lg text-3xs font-bold cursor-pointer transition-all duration-150 active:scale-90 ${item.status === "FAIL" ? "bg-red-600 text-white scale-105 shadow-sm" : "border border-stone-200 dark:border-zinc-600 text-stone-500 hover:border-red-500 hover:text-red-600"}`}>
                    FAIL
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Metric({ label, value, invert }: { label: string; value: number; invert?: boolean }) {
  const good = invert ? value < 30 : value >= 70;
  const bad = invert ? value >= 60 : value < 40;
  const color = bad ? "text-red-600" : good ? "text-green-600" : "text-amber-600";
  return (
    <div className="text-center">
      <p className={`text-base sm:text-lg font-black ${color}`}>{value.toFixed(0)}</p>
      <p className="text-3xs text-stone-400 uppercase tracking-wide">{label}</p>
    </div>
  );
}

function VerificationFormGrid({ v, isEmergency }: { v: NonNullable<AdminRequestVerificationDetail["verification"]>; isEmergency: boolean }) {
  const rows: [string, string | number | null | undefined][] = isEmergency ? [
    ["People affected", v.peopleAffected],
    ["What was lost/damaged", v.lostDamagedDescription],
    ["Priority items", v.priorityItems],
  ] : [
    ["Requesting for", v.requestingForSomeoneElse === true ? "Someone else (household details belong to the requester)" : v.requestingForSomeoneElse === false ? "Self" : "Not specified"],
    ["Household size", v.householdSize],
    ["Dependents", v.dependents],
    ["Age", v.age],
    ["Gender", v.gender],
    ["Housing type", v.housingType],
    ["Address landmark", v.addressLandmark],
    ["Beneficiary", v.beneficiaryDetails],
    ["Reason cannot buy", v.reasonCannotBuy],
    ["Supporting institution", v.supportingInstitution],
    ["Monthly income", v.monthlyIncome],
    ["Landlord contact", v.landlordNameContact],
    // "Family size" dropped from display (2026-07-20) — same question as "Household
    // size" above, kept in sync automatically now instead of asked twice.
    // "Number of earners" is now derived (household size − dependents) rather than
    // asked separately, but still shown here since it's still meaningful to admins.
    ["Number of earners", v.numberOfEarners],
    ["Income source", v.incomeSource],
    // Form no longer collects this separately (2026-07-20, folded into "Beneficiary"
    // above) — kept here since the grid below hides empty rows automatically, so this
    // still surfaces the value on older submissions without adding an empty row on new ones.
    ["Medical condition", v.medicalCondition],
    // Education requests (2026-11-27): what the items are for decides the evidence; NO_DOCUMENTS is human-only.
    ["Education purpose", v.educationPurpose ? ({ STUDENT: "Student", COMMUNITY_LIBRARY: "Community library / study centre", SELF_STUDY: "Self-study / competitive exam", NO_DOCUMENTS: "No documents — manual review, call the reference" } as Record<string, string>)[v.educationPurpose] ?? v.educationPurpose : null],
    ["Referrer", v.referrerName ? `${v.referrerName} (${v.referrerContact ?? "no phone"})` : null],
    ["May contact reference", v.referrerContactConsent == null ? null : v.referrerContactConsent ? "Yes, donee agreed" : "No"],
    ["Alt. contact", v.altContactName ? `${v.altContactName} (${v.altContactPhone ?? "no phone"})` : null],
    ["Detailed story", v.detailedStory],
    ["Maps pin", v.mapsPin],
  ];
  // The donee profile's optional questions read "Not provided" when left blank
  // (owner, 2026-10-06), so a skipped answer is visibly skipped rather than a
  // missing row. Blanks are stored as blanks; this is display only. Every other
  // empty row is still hidden (retired fields such as "Medical condition").
  const SHOW_WHEN_BLANK = new Set([
    "Gender", "Address landmark", "Beneficiary", "Supporting institution", "Landlord contact",
    "Referrer", "Alt. contact", "Detailed story", "Maps pin",
  ]);
  const isBlank = (val: unknown) => val === null || val === undefined || String(val).trim() === "";
  if (rows.every(([, val]) => isBlank(val))) return null;
  const populated = rows
    .filter(([label, val]) => !isBlank(val) || SHOW_WHEN_BLANK.has(label as string))
    .map(([label, val]) => [label, isBlank(val) ? "Not provided" : val] as const);

  return (
    <div className="bg-white/95 rounded-xl p-4 text-[13px] border border-white/80">
      <p className="font-bold mb-2">Household & Situation</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
        {populated.map(([label, val]) => (
          <div key={label}><span className="text-stone-400">{label}: </span><strong className="text-stone-700 dark:text-stone-200">{String(val)}</strong></div>
        ))}
      </div>
    </div>
  );
}


function isPdfUrl(url: string) {
  return /\.pdf(\?|$)/i.test(url);
}
