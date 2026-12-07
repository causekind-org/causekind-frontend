"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { StaffShell, StaffNavGroup, StaffNavItem, StaffTopbarTitle } from "@/components/staff/StaffShell";
import { PageHeader, GlassCard, CardTitle, MetricTile } from "@/components/staff/primitives";
import {
  superAdminOverview, type SuperAdminOverview,
  adminGetAllDonations, type SuperAdminRow,
} from "@/lib/api";
import { EntityTable, type Column, type TableFilter } from "@/components/super-admin/EntityTable";
import { SqlConsole } from "@/components/super-admin/SqlConsole";
import { AdminPermissionsPanel } from "@/components/super-admin/AdminPermissionsPanel";
import { DisputesPanel } from "@/components/super-admin/DisputesPanel";
import { AuditLogPanel } from "@/components/super-admin/AuditLogPanel";
import { UserDirectoryPanel } from "@/components/super-admin/UserDirectoryPanel";
import { TopbarSearch } from "@/components/super-admin/TopbarSearch";
import { CrmStaffPanel } from "@/features/crm/CrmStaffPanel";
import { WhatsAppStaffPanel } from "@/features/whatsapp-admin/WhatsAppStaffPanel";
import { SaLoadError } from "@/components/super-admin/SaLoadError";
import { OverviewInsights } from "@/components/super-admin/OverviewInsights";
import { CasesPanel } from "@/components/super-admin/CasesPanel";
import { InterventionsPanel } from "@/components/super-admin/InterventionsPanel";
import { CommunicationsPanel } from "@/components/super-admin/CommunicationsPanel";
import { GovernancePanel } from "@/components/super-admin/GovernancePanel";
import { SignupBlocksPanel } from "@/components/super-admin/SignupBlocksPanel";
import { OperationsPanel } from "@/components/super-admin/OperationsPanel";
import { FundraisersPanel } from "@/components/super-admin/fundraisers/FundraisersPanel";
import { MoneyPanel } from "@/components/super-admin/MoneyPanel";
import { MailCenterPanel } from "@/components/super-admin/MailCenterPanel";
import { DonationDetailModal } from "@/components/super-admin/DonationDetailModal";
import { DonationsPanel } from "@/components/super-admin/DonationsPanel";
import { ListingDetailModal } from "@/components/super-admin/ListingDetailModal";
import { RequestDetailModal } from "@/components/super-admin/RequestDetailModal";
import type { SaInterventionEntity } from "@/lib/api";
import {
  LayoutDashboard, Users, Megaphone, CreditCard, ClipboardList, Package, HandCoins,
  Handshake, Terminal, LogOut, ShieldAlert, Loader2, Database, TrendingUp,
  AlertTriangle, KeyRound, History, Scale, ChevronRight,
  UserSearch, LifeBuoy, Send, SlidersHorizontal, Activity, Lock, Mail,
  ArrowLeft as BackArrow, Building2, Route, Truck, Camera, FileEdit, FileCheck2,
} from "lucide-react";
import { NgoRegistrationsPanel } from "@/components/ngo/NgoRegistrationsPanel";

// ── Theme tokens ──────────────────────────────────────────────────────────────
type Th = {
  root: string; sidebar: string; topbar: string; divider: string; card: string;
  textPrimary: string; textMuted: string; textDim: string; textDimmer: string;
  navActive: string; navInactive: string; signout: string;
  accent: string; roleBar: string; toggleBtn: string; sqlLabel: string;
  roleText: string; barGradient: string;
  /** Positive/money figures. Neon greens read fine on #05070d and wash out on #faf7f2. */
  positive: string;
  /**
   * Per-tile accents for the overview stats. These were a single hardcoded set
   * of dark-mode neons (#4ade80, #60a5fa, #a78bfa, #f472b6) used in both
   * themes — on the light ground they sat around 2:1 against white and read as
   * pastel smudges. Light mode gets the 700-weight equivalents instead.
   */
  tone: Record<StatTone, string>;
};

type StatTone = "users" | "campaigns" | "donations" | "requests" | "listings" | "matches";

/** Console-local, deliberately not the app's `ck_theme` — this panel manages
 *  its own palette and should not be dragged around by the public site. */

const LIGHT: Th = {
  root:        "text-[#1c1917]",
  sidebar:     "",
  topbar:      "",
  divider:     "border-[#faf7f2]",
  card:        "ck-glass-solid border-white/80",
  textPrimary: "text-[#1c1917]",
  textMuted:   "text-[#57534e]",
  textDim:     "text-[#57534e]",
  textDimmer:  "text-[#78716c]",
  navActive:   "",
  navInactive: "",
  signout:     "",
  accent:      "#c45520",
  roleBar:     "bg-[#e5e2d5]",
  toggleBtn:   "",
  sqlLabel:    "text-red-600/70",
  roleText:    "text-[#57534e]",
  barGradient: "from-[#b04a15] to-[#c45520]",
  positive:    "text-[#b04a15]",
  tone: {
    users: "#b04a15", campaigns: "#8a5a10", donations: "#b04a15",
    requests: "#1f5f6d", listings: "#1f5f6d", matches: "#b04a15",
  },
};

// ── Enum option sets (mirror backend enums) ──────────────────────────────────
const ROLES = ["DONOR", "DONEE", "ADMIN", "SUPER_ADMIN"];
// Mirrors backend CampaignStatus (all 12 values).
const CAMPAIGN_STATUS = [
  "PENDING_APPROVAL", "APPROVED", "REJECTED", "DRAFT", "PUBLICATION_REVIEW",
  "CHANGES_REQUESTED", "PUBLICATION_DECLINED", "APPROVED_SETUP_INCOMPLETE",
  "CANCELLED", "COLLECTIONS_CLOSED", "PAUSED", "OUTCOME_REPORTING",
];

type Pill = { label: string; cls: string };
const PILL_BASE = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold border";
const GREEN = "bg-emerald-500/15 text-emerald-600 border-emerald-500/30";
const AMBER = "bg-amber-500/15 text-amber-600 border-amber-500/30";
const RED = "bg-rose-500/15 text-rose-600 border-rose-500/30";
const GREY = "bg-slate-500/15 text-slate-500 border-slate-500/30";
const BLUE = "bg-sky-500/15 text-sky-600 border-sky-500/30";

/** Review result of the campaign (the stored status, in plain words). */
const APPROVAL_PILL: Record<string, Pill> = {
  PENDING_APPROVAL: { label: "Pending", cls: AMBER },
  PUBLICATION_REVIEW: { label: "In review", cls: AMBER },
  CHANGES_REQUESTED: { label: "Changes requested", cls: AMBER },
  DRAFT: { label: "Draft", cls: GREY },
  APPROVED_SETUP_INCOMPLETE: { label: "Setup incomplete", cls: BLUE },
  REJECTED: { label: "Rejected", cls: RED },
  PUBLICATION_DECLINED: { label: "Declined", cls: RED },
};

/** Today as YYYY-MM-DD in local time (endDate is a plain LocalDate). */
function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fmtEndDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Whether the campaign is live — derived from status + end date, not stored. */
function liveState(status: string, endDate?: string): Pill {
  switch (status) {
    case "APPROVED":
      // End date is the last day donations are taken.
      return endDate && endDate < todayIso() ? { label: "Ended", cls: GREY } : { label: "Live", cls: GREEN };
    case "PAUSED": return { label: "Paused", cls: AMBER };
    case "COLLECTIONS_CLOSED":
    case "OUTCOME_REPORTING": return { label: "Closed", cls: GREY };
    case "CANCELLED": return { label: "Cancelled", cls: RED };
    default: return { label: "Not live", cls: GREY };
  }
}

function approvalPill(status: string): Pill {
  // Statuses past approval (live/paused/closed/cancelled) were all approved first,
  // except CANCELLED, which can happen before approval.
  if (APPROVAL_PILL[status]) return APPROVAL_PILL[status];
  if (status === "CANCELLED") return { label: "Cancelled", cls: RED };
  return { label: "Approved", cls: GREEN };
}

const renderPill = (p: Pill) => <span className={`${PILL_BASE} ${p.cls}`}>{p.label}</span>;
const DONATION_STATUS = ["INITIATED", "COMPLETED", "FAILED"];
const REQUEST_STATUS = ["DRAFT", "PENDING_VERIFICATION", "VERIFIED_PRIVATE_MATCHING", "POTENTIAL_MATCH_FOUND", "AWAITING_MATCH_APPROVAL", "PUBLICATION_CONSENT_REQUIRED", "PUBLIC_REQUEST", "RESERVED", "FULFILMENT_IN_PROGRESS", "FULFILLED", "EXPIRED", "REJECTED"];
const LISTING_STATUS = ["DRAFT", "PENDING_REVIEW", "AVAILABLE", "POTENTIAL_MATCH", "AWAITING_DONOR_CONFIRMATION", "RESERVED", "HANDOVER_SCHEDULED", "IN_TRANSIT", "FULFILLED", "EXPIRED", "WITHDRAWN", "REJECTED"];
const FULFILMENT_STATUS = ["PENDING_APPROVAL", "TRANSPORT_DISCUSSION", "ARRANGEMENT_AGREED", "PICKUP_SCHEDULED", "PICKED_UP", "IN_TRANSIT", "DELIVERY_ATTEMPTED", "DELIVERED_PENDING_CONFIRMATION", "FULFILLED", "RESCHEDULED", "FAILED", "CANCELLED", "REJECTED"];
const URGENCY = ["NORMAL", "HIGH", "CRITICAL"];

// ── Column configs per entity ─────────────────────────────────────────────────
const USER_COLS: Column[] = [
  { key: "fullName", label: "Name", editable: true },
  { key: "email", label: "Email", editable: true, inTable: false },
  { key: "phone", label: "Phone", editable: true },
  { key: "city", label: "City", editable: true, inTable: false },
  { key: "role", label: "Role" },
  { key: "active", label: "Active", editable: true, type: "boolean" },
  { key: "createdAt", label: "Joined", inTable: false },
  { key: "password", label: "Reset password", editable: true, type: "text", inTable: false },
];
const DAY = 86_400_000;
const joinedWithin = (days: number) => (r: Record<string, unknown>) => {
  const t = r.createdAt ? new Date(String(r.createdAt)).getTime() : NaN;
  return !Number.isNaN(t) && Date.now() - t <= days * DAY;
};
const USER_FILTERS: TableFilter[] = [
  { key: "role", label: "Role", options: [
    { value: "DONOR", label: "Donor" }, { value: "DONEE", label: "Donee" },
    { value: "NGO_PARTNER", label: "NGO" }, { value: "REPRESENTATIVE", label: "Representative" },
    { value: "ADMIN", label: "Admin" }, { value: "SUPER_ADMIN", label: "Super admin" },
  ].map(o => ({ ...o, match: (r: Record<string, unknown>) => r.role === o.value })) },
  { key: "active", label: "Status", options: [
    { value: "active", label: "Active", match: (r) => r.active === true },
    { value: "inactive", label: "Inactive", match: (r) => r.active !== true },
  ] },
  { key: "pan", label: "PAN", options: [
    { value: "given", label: "PAN given", match: (r) => r.hasPan === true },
    { value: "missing", label: "PAN not given", match: (r) => r.hasPan !== true },
  ] },
  { key: "joined", label: "Joined", options: [
    { value: "1", label: "Today", match: joinedWithin(1) },
    { value: "7", label: "Last 7 days", match: joinedWithin(7) },
    { value: "30", label: "Last 30 days", match: joinedWithin(30) },
  ] },
];
const DONATION_FILTERS: TableFilter[] = [
  { key: "pan", label: "PAN", options: [
    { value: "given", label: "PAN given", match: (r) => r.hasPan === true },
    { value: "missing", label: "PAN not given", match: (r) => r.hasPan !== true },
  ] },
  { key: "status", label: "Status", options: ["INITIATED", "COMPLETED", "FAILED"].map(v => ({
    value: v, label: v.charAt(0) + v.slice(1).toLowerCase(), match: (r: Record<string, unknown>) => r.status === v })) },
];
const nice =(v: string) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " ");
const REQUEST_FILTERS: TableFilter[] = [
  { key: "status", label: "Status", options: REQUEST_STATUS.map(v => ({ value: v, label: nice(v), match: (r: Record<string, unknown>) => r.status === v })) },
  { key: "urgency", label: "Urgency", options: URGENCY.map(v => ({ value: v, label: nice(v), match: (r: Record<string, unknown>) => r.urgency === v })) },
  { key: "created", label: "Created", options: [
    { value: "1", label: "Today", match: joinedWithin(1) },
    { value: "7", label: "Last 7 days", match: joinedWithin(7) },
    { value: "30", label: "Last 30 days", match: joinedWithin(30) },
  ] },
];
const CREATED_FILTER: TableFilter = { key: "created", label: "Created", options: [
  { value: "1", label: "Today", match: joinedWithin(1) },
  { value: "7", label: "Last 7 days", match: joinedWithin(7) },
  { value: "30", label: "Last 30 days", match: joinedWithin(30) },
] };
const statusFilter = (values: string[], label = "Status"): TableFilter => ({
  key: "status", label, options: values.map(v => ({ value: v, label: nice(v), match: (r: Record<string, unknown>) => r.status === v })),
});
const CAMPAIGN_FILTERS: TableFilter[] = [
  statusFilter(CAMPAIGN_STATUS, "Approval"),
  { key: "ended", label: "End date", options: [
    { value: "running", label: "Still running", match: (r) => !r.endDate || String(r.endDate).slice(0, 10) >= todayIso() },
    { value: "ended", label: "Ended", match: (r) => !!r.endDate && String(r.endDate).slice(0, 10) < todayIso() },
  ] },
  CREATED_FILTER,
];
const LISTING_FILTERS: TableFilter[] = [statusFilter(LISTING_STATUS), CREATED_FILTER];
const MATCH_FILTERS: TableFilter[] = [statusFilter(FULFILMENT_STATUS), CREATED_FILTER];
const USER_CREATE_COLS: Column[] = [
  { key: "fullName", label: "Name", editable: true },
  { key: "email", label: "Email", editable: true },
  { key: "phone", label: "Phone", editable: true },
  { key: "password", label: "Password", editable: true },
  { key: "city", label: "City", editable: true },
  { key: "role", label: "Role", editable: true, type: "select", options: ROLES },
];
const CAMPAIGN_COLS: Column[] = [
  { key: "title", label: "Title", editable: true },
  { key: "doneeName", label: "Donee", inTable: false },
  { key: "category", label: "Category", editable: true, inTable: false },
  { key: "city", label: "City", editable: true, inTable: false },
  { key: "state", label: "State", editable: true, inTable: false },
  { key: "targetAmount", label: "Target", editable: true, type: "number" },
  { key: "amountRaised", label: "Raised", editable: true, type: "number" },
  { key: "status", label: "Approval", editable: true, type: "select", options: CAMPAIGN_STATUS,
    render: row => renderPill(approvalPill(String(row.status ?? ""))) },
  { key: "liveState", label: "Live state",
    render: row => {
      const status = String(row.status ?? "");
      const end = typeof row.endDate === "string" && row.endDate ? row.endDate.slice(0, 10) : undefined;
      return (
        <div className="flex flex-col items-start gap-0.5">
          {renderPill(liveState(status, end))}
          {end && (
            <span className="text-[11px] opacity-60">
              {end < todayIso() ? "ended" : "ends"} {fmtEndDate(end)}
            </span>
          )}
        </div>
      );
    } },
  { key: "description", label: "Description", editable: true, type: "textarea", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "text", inTable: false },
];
const DONATION_COLS: Column[] = [
  { key: "donorName", label: "Donor" },
  { key: "campaignTitle", label: "Campaign" },
  { key: "source", label: "Source" },
  { key: "donorMode", label: "Donor type" },
  { key: "guestName", label: "Guest name", inTable: false },
  { key: "guestEmail", label: "Guest email", inTable: false },
  { key: "amount", label: "Amount", editable: true, type: "number" },
  { key: "currency", label: "Cur", editable: true },
  { key: "status", label: "Status", editable: true, type: "select", options: DONATION_STATUS },
  { key: "razorpayOrderId", label: "Order ID" },
  { key: "razorpayPaymentId", label: "Payment ID", editable: true, type: "text", inTable: false },
];
const REQUEST_COLS: Column[] = [
  { key: "title", label: "Title", editable: true },
  { key: "doneeName", label: "Donee" },
  { key: "category", label: "Category", editable: true, inTable: false },
  { key: "quantity", label: "Qty", editable: true, type: "number", inTable: false },
  { key: "urgency", label: "Urgency", editable: true, type: "select", options: URGENCY },
  { key: "city", label: "City", editable: true, inTable: false },
  { key: "pincode", label: "Pincode", editable: true, inTable: false },
  { key: "status", label: "Status", editable: true, type: "select", options: REQUEST_STATUS },
  { key: "description", label: "Description", editable: true, type: "textarea", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "text", inTable: false },
];
const LISTING_COLS: Column[] = [
  { key: "title", label: "Title", editable: true },
  { key: "donorName", label: "Donor" },
  { key: "category", label: "Category", editable: true, inTable: false },
  { key: "quantity", label: "Qty", editable: true, type: "number", inTable: false },
  { key: "condition", label: "Condition", editable: true, inTable: false },
  { key: "city", label: "City", editable: true, inTable: false },
  { key: "pincode", label: "Pincode", editable: true, inTable: false },
  { key: "status", label: "Status", editable: true, type: "select", options: LISTING_STATUS },
  { key: "description", label: "Description", editable: true, type: "textarea", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "text", inTable: false },
];
/**
 * The raw `/super-admin/donations` rows carry `donorId`/`campaignId`, not
 * names — `donorName`/`campaignTitle` come from the purpose-built
 * `/admin/donations` endpoint instead. Module-level (not a component
 * function) so its identity is stable across renders; EntityTable's fetch
 * effect depends on this reference and would refetch every render otherwise.
 */
async function enrichDonations(rows: SuperAdminRow[]): Promise<SuperAdminRow[]> {
  const joined = await adminGetAllDonations();
  const byId = new Map(joined.map(d => [d.id, d]));
  return rows.map(row => {
    const match = byId.get(Number(row.id));
    if (!match) return row;
    return {
      ...row,
      // A guest trust donation has no donor/campaign row to join against —
      // fall back to the name captured at donation time so the row isn't
      // just blank.
      donorName: match.donorName ?? match.guestName,
      donorEmail: match.donorEmail ?? match.guestEmail,
      campaignTitle: match.campaignTitle,
      source: match.source,
      donorMode: match.donorMode,
      guestName: match.guestName,
      guestEmail: match.guestEmail,
    };
  });
}

// ── NGO records (added 2026-12-07) ──────────────────────────────────────────
// Status options mirror the backend enums; the backend rejects anything else.
const NGO_APPLICATION_STATUS = ["PENDING_VERIFICATION", "UNDER_REVIEW", "NEEDS_INFORMATION", "APPROVED", "REJECTED"];
const NGO_DRIVE_STATUS = ["PENDING_REVIEW", "CHANGES_REQUESTED", "REJECTED", "LIVE", "FULLY_PLEDGED", "COLLECTION_COMPLETE", "PROOF_SUBMITTED", "FULFILLED", "CLOSED", "CANCELLED"];
const NGO_DRIVE_OFFER_STATUS = ["DRAFT", "SUBMITTED", "AI_ELIGIBILITY_SCREENING", "AI_COMPATIBILITY_SCREENING", "NEEDS_INFORMATION", "PENDING_NGO_REVIEW", "NGO_ACCEPTED", "NGO_DECLINED", "PENDING_ADMIN_APPROVAL", "ADMIN_APPROVED", "ADMIN_REJECTED", "HANDOVER_IN_PROGRESS", "HANDOVER_AT_RISK", "ISSUE_WINDOW_OPEN", "ISSUE_RAISED", "COMPLETED", "WITHDRAWN", "CANCELLED", "ENDED"];
const NGO_REVIEW_STATUS = ["PENDING", "APPROVED", "REJECTED"];
const ngoStatus = (r: Record<string, unknown>) => (r.status ? nice(String(r.status)) : "—");
/** Filter whose options are every distinct value of one field in the loaded rows. */
const valueFilter = (key: string, label: string, field = key): TableFilter =>
  ({ key, label, options: [], fromRows: (r) => (r[field] == null ? null : String(r[field])) });
/** "Last 7 / 30 days" on a date field. */
const withinFilter = (key: string, label: string, field: string): TableFilter => ({ key, label, options: [7, 30, 90].map((d) => ({
  value: String(d), label: `Last ${d} days`,
  match: (r: Record<string, unknown>) => { const t = r[field] ? new Date(String(r[field])).getTime() : NaN; return !Number.isNaN(t) && Date.now() - t <= d * DAY; },
})) });

// NGO tables fit the page (no sideways scroll): a few columns in the table, the rest under "View".
const NGO_APPLICATION_COLS: Column[] = [
  { key: "organizationName", label: "NGO", editable: true },
  { key: "representativeName", label: "Representative" },
  { key: "legalStructure", label: "Type" },
  { key: "status", label: "Status", editable: true, type: "select", options: NGO_APPLICATION_STATUS, render: ngoStatus },
  { key: "submittedAt", label: "Submitted" },
  { key: "applicationId", label: "Application", inTable: false },
  { key: "registrationNumber", label: "Reg. no.", inTable: false },
  { key: "panNumber", label: "PAN", inTable: false },
  { key: "officialEmail", label: "Email", editable: true, inTable: false },
  { key: "mobileNumber", label: "Mobile", editable: true, inTable: false },
  { key: "registeredOfficeAddress", label: "Office address", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "textarea", inTable: false },
  { key: "needsInformationDetails", label: "Information asked for", editable: true, type: "textarea", inTable: false },
];
const NGO_APPLICATION_FILTERS: TableFilter[] = [
  statusFilter(NGO_APPLICATION_STATUS), valueFilter("legalStructure", "Type"), withinFilter("submitted", "Submitted", "submittedAt"),
];
const NGO_PROFILE_COLS: Column[] = [
  { key: "organizationName", label: "NGO", editable: true },
  { key: "email", label: "Email" },
  { key: "city", label: "City", editable: true },
  { key: "createdAt", label: "Created" },
  { key: "phone", label: "Phone", inTable: false },
  { key: "state", label: "State", editable: true, inTable: false },
  { key: "website", label: "Website", editable: true, inTable: false },
  { key: "publicSlug", label: "Public page", inTable: false },
  { key: "panNumber", label: "PAN", inTable: false },
];
const NGO_PROFILE_FILTERS: TableFilter[] = [
  valueFilter("city", "City"), valueFilter("state", "State"), withinFilter("created", "Created", "createdAt"),
];
const NGO_DRIVE_COLS: Column[] = [
  { key: "title", label: "Drive", editable: true },
  { key: "ngoName", label: "NGO" },
  { key: "quantityNeeded", label: "Needed", editable: true, type: "number" },
  { key: "quantityPledged", label: "Pledged" },
  { key: "status", label: "Status", editable: true, type: "select", options: NGO_DRIVE_STATUS, render: ngoStatus },
  { key: "itemName", label: "Item", inTable: false },
  { key: "quantityReceived", label: "Received", inTable: false },
  { key: "city", label: "City", editable: true, inTable: false },
  { key: "urgency", label: "Urgency", inTable: false },
  { key: "createdAt", label: "Created", inTable: false },
  { key: "description", label: "Description", editable: true, type: "textarea", inTable: false },
];
const NGO_DRIVE_FILTERS: TableFilter[] = [
  statusFilter(NGO_DRIVE_STATUS), valueFilter("ngo", "NGO", "ngoName"), valueFilter("city", "City"), valueFilter("category", "Category"),
];
const NGO_DRIVE_OFFER_COLS: Column[] = [
  { key: "driveTitle", label: "Drive" },
  { key: "ngoName", label: "NGO" },
  { key: "donorName", label: "Donor" },
  { key: "status", label: "Status", editable: true, type: "select", options: NGO_DRIVE_OFFER_STATUS, render: ngoStatus },
  { key: "submittedAt", label: "Submitted" },
  { key: "donorEmail", label: "Donor email", inTable: false },
  { key: "donorCity", label: "Donor city", inTable: false },
  { key: "distanceKm", label: "Distance (km)", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", inTable: false },
  { key: "ngoDeclineReason", label: "NGO decline reason", inTable: false },
];
const NGO_DRIVE_OFFER_FILTERS: TableFilter[] = [
  statusFilter(NGO_DRIVE_OFFER_STATUS), valueFilter("ngo", "NGO", "ngoName"), valueFilter("drive", "Drive", "driveTitle"), valueFilter("donorCity", "Donor city"),
];
const NGO_ACTIVITY_COLS: Column[] = [
  { key: "title", label: "Activity", editable: true },
  { key: "ngoName", label: "NGO" },
  { key: "activityDate", label: "Date" },
  { key: "status", label: "Status", editable: true, type: "select", options: NGO_REVIEW_STATUS, render: ngoStatus },
  { key: "summary", label: "Summary", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "textarea", inTable: false },
];
const NGO_ACTIVITY_FILTERS: TableFilter[] = [
  statusFilter(NGO_REVIEW_STATUS), valueFilter("ngo", "NGO", "ngoName"), withinFilter("created", "Posted", "createdAt"),
];
const NGO_PROFILE_CHANGE_COLS: Column[] = [
  { key: "ngoName", label: "NGO" },
  { key: "field", label: "Field" },
  { key: "newValue", label: "New value" },
  { key: "status", label: "Status", editable: true, type: "select", options: NGO_REVIEW_STATUS, render: ngoStatus },
  { key: "createdAt", label: "Asked" },
  { key: "oldValue", label: "Old value", inTable: false },
  { key: "reason", label: "Reason", inTable: false },
  { key: "adminReason", label: "Admin note", editable: true, type: "textarea", inTable: false },
  { key: "decidedBy", label: "Decided by", inTable: false },
];
const NGO_PROFILE_CHANGE_FILTERS: TableFilter[] = [
  statusFilter(NGO_REVIEW_STATUS), valueFilter("ngo", "NGO", "ngoName"), valueFilter("field", "Field"),
];

const MATCH_COLS: Column[] = [
  { key: "matchType", label: "Type", inTable: false },
  { key: "donorName", label: "Donor" },
  { key: "doneeName", label: "Donee" },
  { key: "requestId", label: "Request ID", inTable: false },
  { key: "listingId", label: "Listing ID", inTable: false },
  { key: "status", label: "Status", editable: true, type: "select", options: FULFILMENT_STATUS },
  { key: "matchScore", label: "AI score", editable: true, type: "number", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "text", inTable: false },
];

const NAV = [
  { key: "crm-staff",     label: "CRM staff logins", icon: KeyRound, group: "Work", hint: "Logins for CRM call staff" },
  { key: "whatsapp-staff", label: "WhatsApp admin logins", icon: KeyRound, group: "Work", hint: "Logins for the WhatsApp admin at /whatsapp-admin" },
  { key: "overview",      label: "Overview",    icon: LayoutDashboard, group: "Work", hint: "Platform counts at a glance — click a number to open it" },
  { key: "directory",     label: "Users",       icon: UserSearch, group: "Work", hint: "Find a user, see everything about them, or edit the user table" },
  { key: "cases",         label: "Help requests", icon: LifeBuoy, group: "Work", hint: "People who asked us for help" },
  { key: "interventions", label: "Interventions", icon: SlidersHorizontal, group: "Work", hint: "Hold, resume or reassess a request, offer or match" },
  { key: "mail-center",   label: "Mail Center", icon: Mail, group: "People & access", hint: "Write, schedule and send email campaigns" },
  { key: "communications", label: "Communications", icon: Send, group: "People & access", hint: "Messages sent by staff, with delivery log" },
  { key: "signup-blocks",  label: "Blocked emails", icon: ShieldAlert, group: "People & access", hint: "Emails and sites that can't sign up" },
  { key: "governance",     label: "Governance",     icon: Lock, group: "Platform", hint: "Super-admin guard, permission history, reveal log" },
  { key: "operations",     label: "Website health", icon: Activity, group: "Platform", hint: "Check if the website is working fine" },
  { key: "fundraisers",   label: "Fundraisers", icon: HandCoins, group: "Money", hint: "Fundraiser campaigns and payouts" },
  // The "Edit table" tab of Users. Kept as its own key so ?section=users links
  // still work, but not shown in the sidebar (sidebarHidden).
  { key: "users",         label: "Users · Edit table", icon: Users, group: "Records", hint: "Edit user fields directly or add a user", sidebarHidden: true },
  { key: "campaigns",     label: "Campaigns",   icon: Megaphone, group: "Records", hint: "Raw campaign table" },
  { key: "donations",     label: "Donations",   icon: CreditCard, group: "Money", hint: "Every payment, and where the money went" },
  // Second tab of Donations; own key so ?section=money links still work.
  { key: "money",         label: "Donations · Money split", icon: HandCoins, group: "Money", hint: "Money in, money back, and money sent out", sidebarHidden: true },
  { key: "item-requests", label: "Requests",    icon: ClipboardList, group: "Records", hint: "Raw in-kind request table" },
  { key: "item-listings", label: "Listings",    icon: Package, group: "Records", hint: "Raw donor listing table" },
  { key: "matches",       label: "Matches",     icon: Handshake, group: "Records", hint: "Raw match table" },
  { key: "disputes",      label: "Complaints",  icon: Scale, group: "Records", hint: "Problems after an item was given" },
  { key: "ngo-registrations", label: "NGO registrations", icon: Route, group: "NGOs", hint: "Every NGO and its sign-up progress (registered, wizard step 1–6, review)" },
  { key: "ngo-applications", label: "Applications", icon: FileCheck2, group: "NGOs", hint: "Raw NGO application table" },
  { key: "ngo-profiles",     label: "NGO profiles", icon: Building2, group: "NGOs", hint: "Raw NGO profile table" },
  { key: "ngo-drives",       label: "Drives",       icon: Truck, group: "NGOs", hint: "Raw NGO drive table" },
  { key: "ngo-drive-offers", label: "Drive offers", icon: Handshake, group: "NGOs", hint: "Donor offers to NGO drives" },
  { key: "ngo-activities",   label: "Past activity", icon: Camera, group: "NGOs", hint: "NGO past-activity posts" },
  { key: "ngo-profile-changes", label: "Profile changes", icon: FileEdit, group: "NGOs", hint: "Verified-field changes NGOs asked for" },
  { key: "admin-permissions", label: "Admin Access", icon: KeyRound, group: "People & access", hint: "What each admin is allowed to do" },
  { key: "audit-log",     label: "Audit Log",   icon: History, group: "Platform", hint: "Every staff action, who and when" },
  { key: "sql",           label: "SQL Console", icon: Terminal, group: "Platform", hint: "Raw SQL against the live database — careful" },
] as const;

type SectionKey = (typeof NAV)[number]["key"];

/** Panels that render no page title themselves (round 2 audit, 2026-11-19). */
const UNTITLED_SECTIONS = new Set<SectionKey>(["directory", "cases", "mail-center", "admin-permissions", "audit-log"]);

/** Sidebar headings, in display order. Every NAV entry carries one of these. */
const NAV_GROUPS = ["Work", "People & access", "Money", "Records", "NGOs", "Platform"] as const;

// ── Count-up tile ─────────────────────────────────────────────────────────────
function useCountUp(target: number, ms = 900) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setVal(Math.round((1 - Math.pow(1 - p, 3)) * target));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return val;
}

/**
 * A count from the overview, optionally a way into the panel behind it.
 *
 * <p>Given `onOpen` the root renders as a real `<button>` rather than a div
 * carrying `role="button"` and a hand-written key handler. The sidebar nav below
 * is already built from real buttons and is keyboard-operable for free; the one
 * click-handler-on-a-`<li>` elsewhere in this console (`GlobalSearchPanel`) is
 * not reachable by keyboard at all, and is not a pattern to copy.
 *
 * <p>Without `onOpen` this is exactly the static tile it has always been, so it
 * stays usable for any count that has nothing to open.
 */
function StatTile({
  label, value, icon: Icon, delay, tone, th, onOpen,
}: {
  label: string; value: number; icon: React.ElementType; delay: number; tone: StatTone; th: Th;
  onOpen?: () => void;
}) {
  const v = useCountUp(value);
  const accent = th.tone[tone];

  const shell = `sa-count-glow relative rounded-xl sm:rounded-2xl border p-3.5 sm:p-5 overflow-hidden ${th.card}`;
  // `text-left` and `w-full` only matter on the button: a <button> centres its
  // content and shrink-wraps by default, which would silently re-layout the
  // whole grid.
  const interactive =
    " w-full text-left cursor-pointer transition-transform transition-shadow duration-200" +
    " hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none" +
    " focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent";

  const body = (
    <>
      <div
        className="absolute -bottom-8 -right-8 w-28 h-28 rounded-full blur-2xl pointer-events-none"
        style={{ background: `${accent}22` }}
      />
      <div className="flex items-center justify-between mb-2 sm:mb-3 relative z-10">
        <span
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center"
          style={{ background: `${accent}1a`, color: accent }}
        >
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </span>
      </div>
      <p className={`text-xl sm:text-3xl font-black tabular-nums leading-none relative z-10 ${th.textPrimary}`}>
        {v.toLocaleString("en-IN")}
      </p>
      <p className={`text-3xs sm:text-2xs font-bold uppercase tracking-wider mt-1 sm:mt-1.5 relative z-10 ${th.textDim}`}>
        {label}
      </p>
    </>
  );

  if (!onOpen) {
    return (
      <div className={shell} style={{ animationDelay: `${delay}ms` }}>
        {body}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      // The visible text is a bare number and a noun; on its own that reads as
      // "5 Users", which says nothing about what pressing it does.
      aria-label={`Open ${label}`}
      className={shell + interactive}
      // The ring colour is per-tile rather than a utility class so it tracks the
      // tone accent and stays visible against both themes' card backgrounds.
      style={{ animationDelay: `${delay}ms`, ["--tw-ring-color" as string]: accent }}
    >
      {body}
    </button>
  );
}

const ROLE_LABELS: Record<string, string> = {
  DONOR: "Donors", DONEE: "Donees", NGO_PARTNER: "NGO partners", ADMIN: "Admins", SUPER_ADMIN: "Super admins",
};
const roleLabel = (r: string) => ROLE_LABELS[r] ?? r.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const fmtCount = (n: number) => new Intl.NumberFormat("en-IN").format(n);

/**
 * Overview in the staff-console style. Shows only what
 * GET /super-admin/overview actually returns — all-time table counts, users by
 * role, total raised. No trends, percentages or "pending" figures: the endpoint
 * has none, and inventing them is out of scope until a new endpoint is approved.
 */
function OverviewSection({ th, onOpen }: { th: Th; onOpen: (key: SectionKey) => void }) {
  const [data, setData] = useState<SuperAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    superAdminOverview().then(setData).catch(() => setData(null)).finally(() => setLoading(false));
  }, [reloadKey]);

  const header = (
    <PageHeader
      title="Overview"
      description="All-time totals across the platform. Open a number to work with the records behind it."
    />
  );

  if (loading) return (
    <>{header}
      <div className="flex justify-center py-20" role="status" aria-label="Loading overview">
        <Loader2 className="size-7 animate-spin" style={{ color: th.accent }} />
      </div>
    </>
  );
  if (!data) return <>{header}<SaLoadError what="the overview" onRetry={() => setReloadKey((k) => k + 1)} /></>;

  const c = data.counts;
  const roles = Object.entries(data.roleBreakdown).sort((x, y) => y[1] - x[1]);
  const roleTotal = roles.reduce((sum, [, n]) => sum + n, 0) || 1;

  return (
    <div>
      {header}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {/* Users opens User 360, not the raw table — that is where user work happens. */}
        <MetricTile label="Users" value={fmtCount(c["users"] ?? 0)} icon={Users} tone="green" hint="All time" compact onOpen={() => onOpen("directory")} />
        <MetricTile label="Requests" value={fmtCount(c["item-requests"] ?? 0)} icon={ClipboardList} tone="teal" hint="All time" compact onOpen={() => onOpen("item-requests")} />
        <MetricTile label="Listings" value={fmtCount(c["item-listings"] ?? 0)} icon={Package} tone="teal" hint="All time" compact onOpen={() => onOpen("item-listings")} />
        <MetricTile label="Matches" value={fmtCount(c["matches"] ?? 0)} icon={Handshake} tone="green" hint="All time" compact onOpen={() => onOpen("matches")} />
        <MetricTile label="NGOs" value={fmtCount(data.roleBreakdown["NGO_PARTNER"] ?? 0)} icon={Building2} tone="teal" hint="Accounts · see progress" compact onOpen={() => onOpen("ngo-registrations")} />
        <MetricTile label="Campaigns" value={fmtCount(c["campaigns"] ?? 0)} icon={Megaphone} tone="amber" hint="All time" compact onOpen={() => onOpen("campaigns")} />
        <MetricTile label="Donations" value={fmtCount(c["donations"] ?? 0)} icon={CreditCard} tone="amber" hint="All time" compact onOpen={() => onOpen("donations")} />
      </div>

      <OverviewInsights data={data.insights} onOpen={onOpen} />

      <div className="mt-4 grid grid-cols-1 gap-4">
        <GlassCard compact>
          <CardTitle compact title="Users by role" description={`${fmtCount(roleTotal)} accounts in total`} icon={Database} />
          <ul className="space-y-2">
            {roles.map(([role, count]) => {
              const pct = Math.round((count / roleTotal) * 100);
              return (
                <li key={role}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="font-medium">{roleLabel(role)}</span>
                    <span className="font-semibold tabular-nums">{fmtCount(count)} <span className="font-normal text-[color:var(--st-text-2)]">· {pct}%</span></span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#e5e2d5]" aria-hidden>
                    <div className="h-full rounded-full bg-[color:var(--st-primary)]" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>

          <button type="button" onClick={() => onOpen("money")}
            className="mt-4 flex w-full flex-col items-start gap-2 rounded-xl bg-white/70 px-3 py-3 text-left transition-colors duration-150 hover:bg-white sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span>
              <span className="flex items-center gap-2 text-[13px] font-semibold"><TrendingUp className="size-4 text-[color:var(--st-primary)]" /> Total raised</span>
              <span className="block text-xs text-[color:var(--st-text-2)]">Completed money donations, all time</span>
            </span>
            <span className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-right">
              ₹{new Intl.NumberFormat("en-IN").format(Number(data.totalRaised ?? 0))}
            </span>
          </button>
        </GlassCard>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SuperAdminPage() {
  const { user, isLoading, logout } = useAuth();
  const router = useRouter();
  const [section, setSection] = useState<SectionKey>("overview");
  // True while the open section was reached from an Overview card or link.
  const [fromOverview, setFromOverview] = useState(false);

  // Keep the open panel in ?section= so refresh and shared links land on it.
  // window.location instead of useSearchParams: avoids a Suspense boundary
  // for a page that is client-only anyway.
  // `urlRead` gates the writer: without it the writer stamps "overview" into
  // the URL before the reader's state lands, and StrictMode's second mount
  // pass then reads that back — every refresh returned to Overview.
  const [urlRead, setUrlRead] = useState(false);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("section");
    if (wanted && NAV.some((n) => n.key === wanted)) setSection(wanted as SectionKey);
    setUrlRead(true);
  }, []);
  useEffect(() => {
    if (!urlRead) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("section") === section) return;
    url.searchParams.set("section", section);
    window.history.replaceState(window.history.state, "", url);
  }, [section, urlRead]);
  // Set when a user is chosen from search or Ctrl + K, so the directory opens straight
  // into their 360 instead of making the agent find them a second time.
  const [focusUserId, setFocusUserId] = useState<number | undefined>(undefined);

  // Same idea for offers and matches: search knows which record the agent meant,
  // so Interventions should open on it rather than asking for the id again.
  const [focusIntervention, setFocusIntervention] =
    useState<{ entity: SaInterventionEntity; id: number } | undefined>(undefined);

  // Theme. Light is the default; the console used to open dark regardless of
  // preference. Read from storage in an effect rather than in the useState
  // initialiser — localStorage does not exist on the server, and seeding state
  // from it during render makes the first client paint disagree with the
  // server HTML.
  // One theme: the staff console's light-on-forest look (2026-11-19). The old
  // dark/light toggle (ck_sa_theme) is retired; panels still take `isDark`,
  // which is now always false.
  const isDark = false;
  const th = LIGHT;

  // SQL warning modal
  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [sqlAck, setSqlAck] = useState(false);

  // Donation details modal — opened by clicking a row in the Donations table.
  const [viewingDonation, setViewingDonation] = useState<SuperAdminRow | null>(null);
  // Listing details modal — opened by clicking a row in the Listings table.
  const [viewingListing, setViewingListing] = useState<SuperAdminRow | null>(null);
  const [viewingRequest, setViewingRequest] = useState<SuperAdminRow | null>(null);

  function handleNavClick(key: SectionKey) {
    if (key === "sql" && !sqlAck) {
      setSqlModalOpen(true);
      return;
    }
    // Leaving the directory by the nav should not silently reopen the last user
    // the next time it's entered.
    if (key !== "directory") setFocusUserId(undefined);
    // Same for Interventions: arriving via the nav is "I want to look something
    // up", not "reopen the record I acted on earlier".
    if (key !== "interventions") setFocusIntervention(undefined);
    setFromOverview(false);
    setSection(key);
  }

  /**
   * Opening a panel from a Database Overview count.
   *
   * <p>Must be a useCallback: the `content` memo below has a hand-pinned dep
   * array with an eslint-disable over it, so a fresh identity each render would
   * be stale-captured there and the cards would silently stop working.
   *
   * <p>The Users card cannot go through handleNavClick, which deliberately
   * *preserves* focusUserId for the directory (see there). A card reading
   * “5 USERS” means “show me the five”, not “reopen whoever I last inspected”,
   * so this clears the focus first.
   */
  const openFromOverview = useCallback((key: SectionKey) => {
    setFocusUserId(undefined);
    if (key !== "directory") setFocusIntervention(undefined);
    // A real history step (the ?section= writer only replaces), so the browser's
    // Back returns to Overview instead of leaving the console.
    const url = new URL(window.location.href);
    url.searchParams.set("section", key);
    window.history.pushState({ ...window.history.state, ckSaFromOverview: true }, "", url);
    setFromOverview(true);
    setSection(key);
  }, []);

  // Browser Back/Forward: follow ?section= in the URL.
  useEffect(() => {
    function onPop() {
      const wanted = new URLSearchParams(window.location.search).get("section");
      const next = wanted && NAV.some((n) => n.key === wanted) ? (wanted as SectionKey) : "overview";
      setSection(next);
      setFromOverview(next !== "overview" && !!window.history.state?.ckSaFromOverview);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /** "← Back to Overview": undo the pushed step when there is one. */
  function backToOverview() {
    if (window.history.state?.ckSaFromOverview) { window.history.back(); return; }
    setFromOverview(false);
    setSection("overview");
  }

  /** Search and Ctrl + K both land on the same User 360 workspace. */
  function openUser(id: number) {
    setFocusUserId(id);
    setSection("directory");
  }

  /** Offers and matches land in Interventions, already looked up. */
  function openIntervention(entity: SaInterventionEntity, id: number) {
    setFocusIntervention({ entity, id });
    setSection("interventions");
  }

  useEffect(() => {
    if (isLoading) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== "SUPER_ADMIN") { router.replace("/"); }
  }, [user, isLoading, router]);

  const content = useMemo(() => {
    switch (section) {
      case "overview":      return <OverviewSection th={th} onOpen={openFromOverview} />;
      case "crm-staff":     return <CrmStaffPanel />;
      case "whatsapp-staff": return <WhatsAppStaffPanel />;
      case "directory":     return <UserDirectoryPanel initialUserId={focusUserId} isDark={isDark} />;
      case "cases":         return <CasesPanel isDark={isDark} />;
      case "interventions": return <InterventionsPanel initialTarget={focusIntervention} isDark={isDark} />;
      case "mail-center":    return <MailCenterPanel isDark={isDark} />;
      case "communications": return <CommunicationsPanel isDark={isDark} />;
      case "governance": return <GovernancePanel isDark={isDark} />;
      case "signup-blocks": return <SignupBlocksPanel isDark={isDark} />;
      case "operations": return <OperationsPanel isDark={isDark} />;
      case "fundraisers": return <FundraisersPanel isDark={isDark} />;
      case "money":       return <MoneyPanel isDark={isDark} onOpenProfile={openUser} />;
      case "users":         return <EntityTable entity="users"         title="Edit table"    columns={USER_COLS}    filters={USER_FILTERS} compact hideTitle canCreate createColumns={USER_CREATE_COLS} isDark={isDark}
                              onView={(row) => router.push(`/admin/dashboard?journeyUser=${row.id}`)}
                              onRowClick={(row) => openUser(Number(row.id))} />;
      case "campaigns":     return <EntityTable entity="campaigns"     title="Campaigns"     columns={CAMPAIGN_COLS} filters={CAMPAIGN_FILTERS} compact isDark={isDark} />;
      case "donations":     return <DonationsPanel isDark={isDark} onOpenProfile={openUser}
                              records={<EntityTable entity="donations" title="Donation records" columns={DONATION_COLS} filters={DONATION_FILTERS} compact isDark={isDark} enrich={enrichDonations}
                                onRowClick={(row) => setViewingDonation(row)} />} />;
      case "item-requests": return <EntityTable entity="item-requests" title="Item Requests" columns={REQUEST_COLS} filters={REQUEST_FILTERS} compact isDark={isDark}
                              onRowClick={(row) => setViewingRequest(row)} />;
      case "item-listings": return <EntityTable entity="item-listings" title="Item Listings" columns={LISTING_COLS} filters={LISTING_FILTERS} compact isDark={isDark}
                              onRowClick={(row) => setViewingListing(row)} />;
      case "matches":       return <EntityTable entity="matches"       title="Matches"       columns={MATCH_COLS} filters={MATCH_FILTERS} compact isDark={isDark} />;
      case "ngo-registrations": return <NgoRegistrationsPanel scope="super-admin" isDark={isDark} onOpenUser={openUser} />;
      case "ngo-applications":  return <EntityTable entity="ngo-applications" title="NGO applications" columns={NGO_APPLICATION_COLS} filters={NGO_APPLICATION_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.userId))} />;
      case "ngo-profiles":      return <EntityTable entity="ngo-profiles" title="NGO profiles" columns={NGO_PROFILE_COLS} filters={NGO_PROFILE_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.userId))} />;
      case "ngo-drives":        return <EntityTable entity="ngo-drives" title="NGO drives" columns={NGO_DRIVE_COLS} filters={NGO_DRIVE_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.ngoUserId))} />;
      case "ngo-drive-offers":  return <EntityTable entity="ngo-drive-offers" title="Drive offers" columns={NGO_DRIVE_OFFER_COLS} filters={NGO_DRIVE_OFFER_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.donorId))} />;
      case "ngo-activities":    return <EntityTable entity="ngo-activities" title="Past activity" columns={NGO_ACTIVITY_COLS} filters={NGO_ACTIVITY_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.ngoUserId))} />;
      case "ngo-profile-changes": return <EntityTable entity="ngo-profile-changes" title="Profile changes" columns={NGO_PROFILE_CHANGE_COLS} filters={NGO_PROFILE_CHANGE_FILTERS} compact fit isDark={isDark}
                                  onView={(row) => openUser(Number(row.ngoUserId))} />;
      case "admin-permissions": return <AdminPermissionsPanel />;
      case "disputes":      return <DisputesPanel isDark={isDark} />;
      case "audit-log":     return <AuditLogPanel />;
      case "sql":           return <SqlConsole isDark={isDark} />;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, isDark, focusUserId, focusIntervention, openFromOverview]);

  if (isLoading || !user || user.role !== "SUPER_ADMIN") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#12101a]">
        <Loader2 className="w-7 h-7 animate-spin text-[#f0b97a]" />
      </div>
    );
  }

  const current = NAV.find((n) => n.key === section);
  const saNav = (
    <div className="space-y-1">
      {NAV_GROUPS.map((group) => (
        <StaffNavGroup key={group} title={group}>
          {NAV.filter((n) => n.group === group && !("sidebarHidden" in n)).map(({ key, label, icon, hint }) => (
            <StaffNavItem key={key} label={label} icon={icon} title={hint}
              active={section === key || (key === "directory" && section === "users") || (key === "donations" && section === "money")} onClick={() => handleNavClick(key)}
              trailing={key === "sql" ? <span className="ml-auto rounded-full bg-red-500/25 px-2 py-0.5 text-[10px] font-bold uppercase text-red-100">Danger</span> : undefined} />
          ))}
        </StaffNavGroup>
      ))}
    </div>
  );


  return (
    <>
      <StaffShell compact
        consoleLabel="Super Admin"
        email={user.email ?? ""}
        onSignOut={() => { logout(); router.push("/login"); }}
        nav={saNav}
        topbarStart={
          <div className="flex min-w-0 items-center gap-4">
            <span className="hidden shrink-0 text-sm font-semibold sm:inline">{current?.label ?? "Super Admin"}</span>
            {/* Inline search with a suggestion dropdown (Ctrl K focuses it). */}
            <TopbarSearch onOpenUser={openUser} onOpenIntervention={openIntervention}
              sections={NAV.map(({ key, label, hint }) => ({ key, label, hint }))}
              onOpenSection={(k) => handleNavClick(k as SectionKey)} />
          </div>
        }
        topbarEnd={
          <span className="hidden items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs sm:inline-flex">
            <ShieldAlert className="size-3.5" aria-hidden /> Super Admin
          </span>
        }
      >
        <div className="w-full max-w-6xl">
          {/* Sections whose panel prints no title of its own get one here, from
              NAV; the rest carry `ck-page-title` inside the panel. */}
          {fromOverview && section !== "overview" && (
            <button type="button" onClick={backToOverview}
              className="mb-5 inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white/80 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400">
              <BackArrow className="h-4 w-4" aria-hidden />
              Back to Overview
            </button>
          )}
          {current && UNTITLED_SECTIONS.has(current.key) && <PageHeader title={current.label} description={current.hint} />}
          {/* Both Users tabs share one title; the table's own heading is the tab name. */}
          {section === "users" && <PageHeader title="Users" description="Find a user, see everything about them, or edit the user table" />}
          {(section === "directory" || section === "users") && (
            <div role="tablist" aria-label="Users" className="mb-6 inline-flex gap-1 rounded-xl border border-stone-200 bg-white/80 p-1">
              {([["directory", "Find a user"], ["users", "Edit table"]] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={section === key}
                  onClick={() => handleNavClick(key)}
                  className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${section === key ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-white"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {(section === "donations" || section === "money") && (
            <div role="tablist" aria-label="Donations" className="mb-4 inline-flex gap-1 rounded-xl border border-stone-200 bg-white/80 p-1">
              {([["donations", "Payments"], ["money", "Money split"]] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={section === key}
                  onClick={() => handleNavClick(key)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${section === key ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-white"}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {content}
        </div>
      </StaffShell>

      {viewingDonation && (
        <DonationDetailModal
          row={viewingDonation}
          isDark={isDark}
          onClose={() => setViewingDonation(null)}
          onOpenProfile={(donorId) => { setViewingDonation(null); openUser(donorId); }}
        />
      )}

      {viewingRequest && (
        <RequestDetailModal
          requestId={Number(viewingRequest.id)}
          status={typeof viewingRequest.status === "string" ? viewingRequest.status : null}
          title={typeof viewingRequest.title === "string" ? viewingRequest.title : null}
          isDark={isDark}
          onClose={() => setViewingRequest(null)}
        />
      )}

      {viewingListing && (
        <ListingDetailModal
          row={viewingListing}
          isDark={isDark}
          onClose={() => setViewingListing(null)}
          onOpenProfile={(donorId) => { setViewingListing(null); openUser(donorId); }}
        />
      )}

      {/* ── SQL Warning Modal ─────────────────────────────────────────────── */}
      {sqlModalOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm bg-stone-900/45`}
          onClick={() => setSqlModalOpen(false)}
        >
          {/* This modal was written dark-only. In light mode it rendered as a
              near-black card on a cream page — legible, but plainly a different
              product. It keeps its red danger identity in both themes; only the
              ground and the text weights change. */}
          <div
            className={`w-full max-w-md mx-4 rounded-2xl border shadow-2xl p-6 space-y-5 border-red-300 bg-white`}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start gap-3.5">
              <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 bg-red-50 border-red-200`}>
                <AlertTriangle className={`w-5.5 h-5.5 text-red-600`} />
              </div>
              <div>
                <h2 className={`text-base font-black leading-tight ${th.textPrimary}`}>SQL Console — Danger Zone</h2>
                <p className={`text-xs mt-0.5 ${th.textDim}`}>Direct production database access</p>
              </div>
            </div>

            {/* Warning body */}
            <div className={`rounded-xl border px-4 py-3.5 space-y-2 border-red-200 bg-red-50`}>
              <p className={`text-sm leading-relaxed text-stone-700`}>
                <span className={`font-black text-red-700`}>Warning:</span> Changes made here are{" "}
                <span className={`font-bold underline text-stone-900 decoration-red-400`}>permanent and cannot be undone</span>.
              </p>
              <p className={`text-sm leading-relaxed text-stone-600`}>
                Queries run directly against the live database. Destructive operations such as{" "}
                <code className={`text-2xs font-mono px-1.5 py-0.5 rounded bg-white text-red-700 border border-red-200`}>
                  UPDATE
                </code>{" "}
                <code className={`text-2xs font-mono px-1.5 py-0.5 rounded bg-white text-red-700 border border-red-200`}>
                  DELETE
                </code>{" "}
                <code className={`text-2xs font-mono px-1.5 py-0.5 rounded bg-white text-red-700 border border-red-200`}>
                  DROP
                </code>{" "}
                bypass all application safeguards.
              </p>
            </div>

            <p className={`text-xs leading-relaxed ${th.textDimmer}`}>
              Only proceed if you fully understand the consequences. This action has been logged.
            </p>

            {/* Actions */}
            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => {
                  setSqlAck(true);
                  setSqlModalOpen(false);
                  setSection("sql");
                }}
                className={`flex-1 text-white font-bold py-2.5 px-4 rounded-xl text-sm transition-colors bg-red-600 hover:bg-red-700`}
              >
                I understand — proceed
              </button>
              <button
                onClick={() => setSqlModalOpen(false)}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors text-stone-600 hover:text-stone-900 border-stone-300 hover:bg-stone-100`}
              >
                Go back
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
