import { API_BASE_URL, ApiError, apiRequest } from "@/lib/api";
import type {
  AssessmentDetail, AssessmentRow, CampaignRow, Dashboard, Mode, MyReport, NewReport, Options, Page, Prompt,
  PublicCampaign, ReportDetail, ReportPage, Session,
} from "./types";

const ADMIN = "/api/v1/admin/website-assessment";
const PUBLIC = "/api/v1/website-assessment";

/** Builds a query string from the set values only. */
export function query(params: Record<string, string | number | boolean | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    qs.set(k, String(v));
  }
  const s = qs.toString();
  return s ? `?${s}` : "";
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export type AssessmentFilter = { state?: string; staff?: string; campaign?: number | null; q?: string; sort?: string; page?: number; size?: number };
export type ReportFilter = {
  groupBy?: "area" | "nature" | "none"; area?: string; nature?: string; category?: string; severity?: string;
  verdict?: string; fix?: string; solver?: string; assessment?: number | null; flagged?: boolean; q?: string;
  sort?: string; page?: number; size?: number;
};

export type InviteInput = {
  mode: Mode; candidateName: string; candidateEmail?: string; candidatePhone?: string; staffUserId?: number | null;
  reviewerUserId?: number | null; title?: string; targetUrl: string; instructions?: string; days: number;
  maxReports: number; sendEmail: boolean;
};
export type CampaignInput = {
  mode: Mode; title?: string; targetUrl: string; instructions?: string; daysPerCandidate: number; maxReports: number;
  maxCandidates?: number | null; closesInDays: number; reviewerUserId?: number | null;
};
export type AssignInput = { staffUserId?: number | null; clearStaff?: boolean; reviewerUserId?: number | null; clearReviewer?: boolean; reviewerNotes?: string };
export type ReviewInput = { verdict: string; severity?: string | null; rating?: number | null; comment?: string; duplicateOfId?: number | null; notifyCandidate?: boolean; version: number };
export type FixInput = { fixStatus: string; solverUserId?: number | null; resolution?: string; remarks?: string; version: number };
export type BulkInput = { reportIds: number[]; verdict?: string; severity?: string; fixStatus?: string; solverUserId?: number | null; clearSolver?: boolean };

/** Staff console calls: the staff session cookie authorises them. */
export const adminApi = {
  options: () => apiRequest<Options>(`${ADMIN}/options`),
  dashboard: (mode: Mode) => apiRequest<Dashboard>(`${ADMIN}/dashboard${query({ mode })}`),
  assessments: (mode: Mode, f: AssessmentFilter) => apiRequest<Page<AssessmentRow>>(`${ADMIN}/assessments${query({ mode, ...f })}`),
  invite: (input: InviteInput) =>
    apiRequest<{ detail: AssessmentDetail; link: { link: string; emailed: boolean } }>(`${ADMIN}/assessments`, { method: "POST", ...json(input) }),
  detail: (id: number) => apiRequest<AssessmentDetail>(`${ADMIN}/assessments/${id}`),
  assign: (id: number, input: AssignInput) => apiRequest<AssessmentDetail>(`${ADMIN}/assessments/${id}`, { method: "PATCH", ...json(input) }),
  link: (id: number) => apiRequest<{ link: string; emailed: boolean }>(`${ADMIN}/assessments/${id}/link`, { method: "POST" }),
  markReviewed: (id: number, reviewerNotes?: string) =>
    apiRequest<AssessmentDetail>(`${ADMIN}/assessments/${id}/review`, { method: "POST", ...json({ reviewerNotes }) }),
  reopen: (id: number, days: number, notifyCandidate: boolean) =>
    apiRequest<AssessmentDetail>(`${ADMIN}/assessments/${id}/reopen`, { method: "POST", ...json({ days, notifyCandidate }) }),
  withdraw: (id: number) => apiRequest<AssessmentDetail>(`${ADMIN}/assessments/${id}/withdraw`, { method: "POST" }),
  remove: (id: number) => apiRequest<void>(`${ADMIN}/assessments/${id}`, { method: "DELETE" }),
  campaigns: (mode: Mode) => apiRequest<CampaignRow[]>(`${ADMIN}/campaigns${query({ mode })}`),
  createCampaign: (input: CampaignInput) => apiRequest<CampaignRow>(`${ADMIN}/campaigns`, { method: "POST", ...json(input) }),
  closeCampaign: (id: number) => apiRequest<CampaignRow>(`${ADMIN}/campaigns/${id}/close`, { method: "POST" }),
  reopenCampaign: (id: number, closesInDays: number) =>
    apiRequest<CampaignRow>(`${ADMIN}/campaigns/${id}/reopen`, { method: "POST", ...json({ closesInDays }) }),
  reports: (mode: Mode, f: ReportFilter) => apiRequest<ReportPage>(`${ADMIN}/reports${query({ mode, ...f })}`),
  report: (id: number) => apiRequest<ReportDetail>(`${ADMIN}/reports/${id}`),
  review: (id: number, input: ReviewInput) => apiRequest<ReportDetail>(`${ADMIN}/reports/${id}/review`, { method: "PATCH", ...json(input) }),
  fix: (id: number, input: FixInput) => apiRequest<ReportDetail>(`${ADMIN}/reports/${id}/fix`, { method: "PATCH", ...json(input) }),
  bulk: (input: BulkInput) => apiRequest<{ updated: number; skipped: number }>(`${ADMIN}/reports/bulk`, { method: "POST", ...json(input) }),
  prompt: (id: number) => apiRequest<Prompt>(`${ADMIN}/reports/${id}/fix-prompt`, { method: "POST" }),
  bulkPrompt: (reportIds: number[]) => apiRequest<Prompt>(`${ADMIN}/reports/fix-prompt`, { method: "POST", ...json({ reportIds }) }),
  /** The screenshot is private: fetched with the staff cookie and shown from a blob URL. */
  screenshot: async (id: number): Promise<Blob> => {
    const res = await fetch(`${API_BASE_URL}${ADMIN}/reports/${id}/screenshot`, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new ApiError(res.status, "We couldn't load the screenshot.");
    return res.blob();
  },
};

// ── Candidate calls ──
// Their own fetch, not apiRequest: the candidate has no staff session, a 401 must never send
// them to /login, and the link token travels in a header, never in a URL or a cookie.

type ProblemBody = { message?: string; detail?: string; code?: string; retryAfterSeconds?: number; fieldErrors?: { field?: string; message?: string }[] };

/** A candidate-side failure, with the API's code and per-field messages kept for the form. */
export class CandidateApiError extends ApiError {
  code: string | null;
  fields: Record<string, string>;
  retryAfter: number | null;
  constructor(status: number, message: string, body: ProblemBody) {
    super(status, message, body);
    this.name = "CandidateApiError";
    this.code = body.code ?? null;
    this.fields = Object.fromEntries((body.fieldErrors ?? []).filter(f => f.field && f.message).map(f => [f.field as string, f.message as string]));
    this.retryAfter = typeof body.retryAfterSeconds === "number" ? body.retryAfterSeconds : null;
    Object.setPrototypeOf(this, CandidateApiError.prototype);
  }
}

async function candidateFetch<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const { token, headers, ...rest } = init;
  const h: Record<string, string> = { ...(headers as Record<string, string> | undefined) };
  if (token) h["X-Assessment-Token"] = token;
  if (rest.body && typeof rest.body === "string") h["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${PUBLIC}${path}`, { ...rest, headers: h, credentials: "omit", cache: "no-store", signal: rest.signal ?? AbortSignal.timeout(30_000) });
  } catch {
    throw new CandidateApiError(0, "We couldn't reach CauseKind. Check your connection and try again.", {});
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let body: ProblemBody = {};
    try { body = raw ? JSON.parse(raw) as ProblemBody : {}; } catch { /* not JSON */ }
    const fieldText = (body.fieldErrors ?? []).map(f => f.message).filter(Boolean).join(" ");
    const retry = Number(res.headers.get("Retry-After"));
    if (!body.retryAfterSeconds && Number.isFinite(retry) && retry > 0) body.retryAfterSeconds = retry;
    throw new CandidateApiError(res.status, fieldText || body.message || body.detail || "Something went wrong. Please try again.", body);
  }
  if (res.status === 204 || res.status === 202) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const candidateApi = {
  session: (token: string) => candidateFetch<Session>("/session", { token }),
  options: (mode: Mode) => candidateFetch<Options>(`/options${query({ mode })}`),
  start: (token: string, termsVersion: string) =>
    candidateFetch<Session>("/start", { token, method: "POST", body: JSON.stringify({ acceptTerms: true, termsVersion }) }),
  file: (token: string, report: NewReport, screenshot: File) => {
    const fd = new FormData();
    fd.append("report", new Blob([JSON.stringify(report)], { type: "application/json" }));
    fd.append("screenshot", screenshot);
    return candidateFetch<MyReport>("/reports", { token, method: "POST", body: fd, signal: AbortSignal.timeout(90_000) });
  },
  remove: (token: string, id: number) => candidateFetch<void>(`/reports/${id}`, { token, method: "DELETE" }),
  reply: (token: string, id: number, reply: string) =>
    candidateFetch<MyReport>(`/reports/${id}/reply`, { token, method: "POST", body: JSON.stringify({ reply }) }),
  screenshot: async (token: string, id: number): Promise<Blob> => {
    const res = await fetch(`${API_BASE_URL}${PUBLIC}/reports/${id}/screenshot`, { headers: { "X-Assessment-Token": token }, credentials: "omit", cache: "no-store" });
    if (!res.ok) throw new CandidateApiError(res.status, "We couldn't load the screenshot.", {});
    return res.blob();
  },
  submit: (token: string) => candidateFetch<Session>("/submit", { token, method: "POST" }),
  join: (code: string) => candidateFetch<PublicCampaign>(`/join/${encodeURIComponent(code)}`),
  sendCode: (code: string, email: string) =>
    candidateFetch<void>(`/join/${encodeURIComponent(code)}/send-code`, { method: "POST", body: JSON.stringify({ email }) }),
  verify: (code: string, email: string, otp: string) =>
    candidateFetch<{ token: string | null; ticket: string | null }>(`/join/${encodeURIComponent(code)}/verify`, { method: "POST", body: JSON.stringify({ email, code: otp }) }),
  register: (code: string, input: { email: string; ticket: string; name: string; phone?: string; termsVersion: string }) =>
    candidateFetch<{ token: string }>(`/join/${encodeURIComponent(code)}/register`, { method: "POST", body: JSON.stringify({ ...input, acceptTerms: true }) }),
};
