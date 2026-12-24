/** Shapes returned by /api/v1/admin/website-assessment and /api/v1/website-assessment. Instants are ISO strings. */

export type Mode = "QA" | "UIUX";

export type Option = { value: string; label: string; description: string | null };
export type CategoryOption = Option & { mode: Mode; nature: string };
export type ModeOption = { value: Mode; label: string; defaultTitle: string; defaultInstructions: string };
export type StaffOption = { id: number; name: string; email: string };
export type Limits = {
  defaultDays: number; maxDays: number; defaultReports: number; maxReports: number;
  defaultSignupDays: number; maxSignupDays: number; screenshotMaxBytes: number;
  screenshotTypes: string[]; bulkPromptMax: number;
};
export type Options = {
  configured: boolean; emailEnabled: boolean; termsVersion: string;
  modes: ModeOption[]; states: Option[]; categories: CategoryOption[]; natures: Option[]; areas: Option[];
  severities: Option[]; priorities: Option[]; verdicts: Option[]; fixStatuses: Option[]; heuristics: Option[];
  devices: Option[]; staff: StaffOption[]; limits: Limits; permissions: { prompts: boolean };
};

export type Person = { id: number; name: string };

export type CampaignRow = {
  id: number; mode: Mode; code: string; title: string; targetUrl: string; instructions: string;
  daysPerCandidate: number; maxReports: number; maxCandidates: number | null; candidates: number;
  open: boolean; status: string; closesAt: string; closedAt: string | null; createdAt: string;
  reviewer: Person | null; createdBy: Person | null; joinUrl: string;
};

export type AssessmentRow = {
  id: number; mode: Mode; state: string; status: string; source: string; candidateName: string;
  candidateEmail: string | null; candidatePhone: string | null; staff: Person | null; campaignId: number | null;
  campaignTitle: string | null; title: string; createdAt: string; expiresAt: string; startedAt: string | null;
  submittedAt: string | null; reviewedAt: string | null; reportCount: number; maxReports: number;
  validCount: number; pendingCount: number;
};

export type Allowed = { copyLink: boolean; markReviewed: boolean; reopen: boolean; withdraw: boolean; delete: boolean };
export type Activity = { id: number; at: string; actorType: string; actorLabel: string; action: string; detail: string | null; reportId: number | null };

export type ReportRow = {
  id: number; assessmentId: number; candidateName: string; mode: Mode; title: string; pageUrl: string;
  area: string; category: string; nature: string; severity: string; reportedSeverity: string; priority: string;
  verdict: string; fixStatus: string; solver: Person | null; rating: number | null; duplicateOfId: number | null;
  flagged: boolean; hasReply: boolean; scan: string; createdAt: string;
};

export type AssessmentDetail = {
  row: AssessmentRow; targetUrl: string; instructions: string; reviewer: Person | null; reviewedBy: Person | null;
  reviewerNotes: string | null; createdBy: Person | null; reopenedAt: string | null; cancelledAt: string | null;
  termsVersion: string | null; termsAcceptedAt: string | null; allowed: Allowed; reports: ReportRow[];
  activity: Activity[]; version: number;
};

export type Dashboard = {
  mode: Mode; total: number; states: { state: string; count: number }[]; reports: number; pendingReview: number;
  valid: number; invalid: number; duplicate: number; needsInfo: number; openFixes: number; solved: number;
  criticalOpen: number; openCampaigns: number; severities: KeyCount[]; categories: KeyCount[];
  byStaff: { staff: Person; assessments: number; reports: number }[]; flagged: number; notScanned: number;
};
export type KeyCount = { key: string; count: number };

export type Page<T> = { items: T[]; page: number; size: number; totalItems: number; totalPages: number; hasNext: boolean };

export type Ref = { id: number; title: string };
export type ReportDetail = {
  row: ReportRow; description: string; steps: string | null; expectedResult: string; actualResult: string;
  recommendation: string | null; heuristic: string | null; deviceType: string | null; environment: string | null;
  browser: string | null; os: string | null; screen: string | null; viewport: string | null; clientInfo: string | null;
  screenshot: { mime: string; bytes: number; width: number; height: number; scan: string } | null;
  flaggedFields: string[]; reviewerComment: string | null; reviewedBy: Person | null; reviewedAt: string | null;
  resolution: string | null; remarks: string | null; fixedAt: string | null; fixUpdatedBy: Person | null;
  fixUpdatedAt: string | null; candidateReply: string | null; candidateRepliedAt: string | null;
  duplicateOf: Ref | null; duplicates: Ref[]; activity: Activity[]; version: number;
};

export type ReportGroup = { key: string; count: number; open: number };
export type Progress = { total: number; notSolved: number; inProgress: number; solved: number; wontFix: number };
export type SolverCount = { solverId: number | null; name: string; count: number; solved: number };
export type ReportPage = Page<ReportRow> & { groups: ReportGroup[]; progress: Progress; solvers: SolverCount[] };
export type Prompt = { prompt: string; reports: number; flagged: number };

// ── Candidate side ──
export type MyReport = {
  id: number; title: string; pageUrl: string; area: string; category: string; severity: string; priority: string;
  verdict: string; reviewerComment: string | null; candidateReply: string | null; candidateRepliedAt: string | null;
  createdAt: string; canDelete: boolean; canReply: boolean;
};
export type Session = {
  mode: Mode; title: string; targetUrl: string; instructions: string; candidateName: string; state: string;
  expiresAt: string; startedAt: string | null; submittedAt: string | null; maxReports: number; reportCount: number;
  termsAccepted: boolean; termsVersion: string; acceptsReports: boolean; canSubmit: boolean; reports: MyReport[];
};
export type PublicCampaign = {
  code: string; mode: Mode; modeLabel: string; title: string; targetUrl: string; daysPerCandidate: number;
  maxReports: number; open: boolean; full: boolean; closesAt: string; termsVersion: string;
};
export type NewReport = {
  title: string; pageUrl: string; area?: string; category: string; severity: string; priority: string;
  description: string; steps?: string; expectedResult: string; actualResult: string; recommendation?: string;
  heuristic?: string; deviceType?: string; environment?: string; browser?: string; os?: string; screen?: string;
  viewport?: string; clientInfo?: string;
};
