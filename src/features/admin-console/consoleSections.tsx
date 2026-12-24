"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { StaffNavGroup, StaffNavItem } from "@/components/staff/StaffShell";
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
import { WebsiteAssessmentPanel } from "@/features/website-assessment/admin/WebsiteAssessmentPanel";
import { InterventionsPanel } from "@/components/super-admin/InterventionsPanel";
import { CommunicationsPanel } from "@/components/super-admin/CommunicationsPanel";
import { GovernancePanel } from "@/components/super-admin/GovernancePanel";
import { SignupBlocksPanel } from "@/components/super-admin/SignupBlocksPanel";
import { OperationsPanel } from "@/components/super-admin/OperationsPanel";
import { FundraisersPanel } from "@/components/super-admin/fundraisers/FundraisersPanel";
import { MoneyPanel } from "@/components/super-admin/MoneyPanel";
import { MonthlyGiftsPanel } from "@/components/super-admin/MonthlyGiftsPanel";
import { MailCenterPanel } from "@/components/super-admin/MailCenterPanel";
import { DonationDetailModal } from "@/components/super-admin/DonationDetailModal";
import { DonationsPanel } from "@/components/super-admin/DonationsPanel";
import { UserJourneyPanel } from "@/components/admin/UserJourneyPanel";
import { goToConsoleUrl } from "@/components/admin/adminUrlState";
import { WhatsAppConsoleSection } from "@/features/whatsapp-admin/WhatsAppConsole";
import { CrmConsoleSection } from "@/features/crm/CrmConsole";
import { LISTING_STATUSES, MATCH_STATUSES, REQUEST_STATUSES } from "./adminStatuses";
import { ListingDetailModal } from "@/components/super-admin/ListingDetailModal";
import { RequestDetailModal } from "@/components/super-admin/RequestDetailModal";
import type { SaInterventionEntity } from "@/lib/api";
import {
  LayoutDashboard, Users, Megaphone, CreditCard, ClipboardList, Package, HandCoins,
  Handshake, Terminal, LogOut, ShieldAlert, Loader2, Database, TrendingUp,
  AlertTriangle, KeyRound, History, Scale, ChevronRight,
  UserSearch, LifeBuoy, Send, SlidersHorizontal, Activity, Lock, Mail,
  ArrowLeft as BackArrow, Building2, Bug,
  MessageCircle, Phone,
} from "lucide-react";
import { NgoDirectoryPanel } from "@/components/ngo/NgoDirectoryPanel";
import { serverDate } from "@/lib/serverTime";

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
  { key: "status", label: "Status", options: REQUEST_STATUSES.map(v => ({ value: v, label: nice(v), match: (r: Record<string, unknown>) => r.status === v })) },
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
const LISTING_FILTERS: TableFilter[] = [statusFilter(LISTING_STATUSES), CREATED_FILTER];
const MATCH_FILTERS: TableFilter[] = [statusFilter(MATCH_STATUSES), CREATED_FILTER];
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
  { key: "status", label: "Status", editable: true, type: "select", options: REQUEST_STATUSES },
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
  { key: "status", label: "Status", editable: true, type: "select", options: LISTING_STATUSES },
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

const MATCH_COLS: Column[] = [
  { key: "matchType", label: "Type", inTable: false },
  { key: "donorName", label: "Donor" },
  { key: "doneeName", label: "Donee" },
  { key: "requestId", label: "Request ID", inTable: false },
  { key: "listingId", label: "Listing ID", inTable: false },
  { key: "status", label: "Status", editable: true, type: "select", options: MATCH_STATUSES },
  { key: "matchScore", label: "AI score", editable: true, type: "number", inTable: false },
  { key: "rejectionReason", label: "Rejection reason", editable: true, type: "text", inTable: false },
];

export const NAV = [
  { key: "overview",      label: "Overview",    icon: LayoutDashboard, group: "Home", hint: "Platform counts at a glance — click a number to open it" },
  { key: "directory",     label: "Users",       icon: UserSearch, group: "Users & support", hint: "Find a user, see everything about them, or edit the user table" },
  // The "Edit table" tab of Users. Kept as its own key so ?section=users links
  // still work, but not shown in the sidebar (sidebarHidden).
  { key: "users",         label: "Users · Edit table", icon: Users, group: "Users & support", hint: "Edit user fields directly or add a user", sidebarHidden: true },
  // The "User journey" tab of Users (?journeyUser=<id> opens one person's). It needs
  // its own permission, so someone without the user directory can still have it.
  { key: "user-journey",  label: "Users · User journey", icon: UserSearch, group: "Users & support", hint: "One user's complete story, from registration to today", sidebarHidden: true },
  // Its sidebar item is "NGOs" under NGO operations, which the dashboard draws.
  { key: "ngos",          label: "NGOs",        icon: Building2, group: "Users & support", hint: "Every NGO with its full page, plus all drives, drive offers, past activity and profile changes", sidebarHidden: true },
  { key: "cases",         label: "Help requests", icon: LifeBuoy, group: "Users & support", hint: "People who asked us for help" },
  { key: "disputes",      label: "Complaints",  icon: Scale, group: "Users & support", hint: "Problems after an item was given" },
  { key: "interventions", label: "Interventions", icon: SlidersHorizontal, group: "Users & support", hint: "Hold, resume or reassess a request, offer or match" },
  { key: "website-assessment", label: "Website Assessment", icon: Bug, group: "Users & support", hint: "QA and UI/UX testing of the website by candidates: assessments, sign-up links and reports" },
  { key: "mail-center",   label: "Mail Center", icon: Mail, group: "Messages", hint: "Write, schedule and send email campaigns" },
  { key: "communications", label: "Communications", icon: Send, group: "Messages", hint: "Messages sent by staff, with delivery log" },
  // The whole WhatsApp admin and CRM, in the right panel (owner, 2026-12-24). /whatsapp-admin and /crm stay for their staff logins.
  { key: "whatsapp",      label: "WhatsApp",    icon: MessageCircle, group: "Messages", hint: "The WhatsApp inbox, registrations, items, matching, templates, campaigns and consent" },
  { key: "crm",           label: "CRM",         icon: Phone, group: "Messages", hint: "The call list: leads, contacts, follow-ups and the calling report" },
  { key: "donations",     label: "Donations",   icon: CreditCard, group: "Money", hint: "Every payment, and where the money went" },
  // Second tab of Donations; own key so ?section=money links still work.
  { key: "money",         label: "Donations · Money split", icon: HandCoins, group: "Money", hint: "Money in, money back, and money sent out", sidebarHidden: true },
  { key: "monthly-gifts", label: "Monthly gifts", icon: HandCoins, group: "Money", hint: "Every monthly autopay gift" },
  { key: "fundraisers",   label: "Fundraisers", icon: HandCoins, group: "Money", hint: "Fundraiser campaigns and payouts" },
  { key: "campaigns",     label: "Campaigns",   icon: Megaphone, group: "Records", hint: "Raw campaign table" },
  { key: "item-requests", label: "Requests",    icon: ClipboardList, group: "Records", hint: "Raw in-kind request table" },
  { key: "item-listings", label: "Listings",    icon: Package, group: "Records", hint: "Raw donor listing table" },
  { key: "matches",       label: "Matches",     icon: Handshake, group: "Records", hint: "Raw match table" },
  { key: "admin-permissions", label: "User Access", icon: KeyRound, group: "Access & platform", hint: "Create staff logins and choose what each person can see" },
  { key: "crm-staff",     label: "CRM staff logins", icon: KeyRound, group: "Access & platform", hint: "Logins for CRM call staff" },
  { key: "whatsapp-staff", label: "WhatsApp admin logins", icon: KeyRound, group: "Access & platform", hint: "Old WhatsApp-only logins, being replaced by personal logins" },
  { key: "signup-blocks",  label: "Blocked emails", icon: ShieldAlert, group: "Access & platform", hint: "Emails and sites that can't sign up" },
  { key: "governance",     label: "Governance",     icon: Lock, group: "Access & platform", hint: "Super-admin guard, permission history, reveal log" },
  { key: "operations",     label: "Website health", icon: Activity, group: "Access & platform", hint: "Check if the website is working fine" },
  { key: "audit-log",     label: "Audit Log",   icon: History, group: "Access & platform", hint: "Every staff action, who and when" },
  { key: "sql",           label: "SQL Console", icon: Terminal, group: "Access & platform", hint: "Raw SQL against the live database — careful" },
] as const;

export type SectionKey = (typeof NAV)[number]["key"];

/** Panels that render no page title themselves (round 2 audit, 2026-11-19). */
export const UNTITLED_SECTIONS = new Set<SectionKey>(["directory", "cases", "mail-center", "admin-permissions", "audit-log", "website-assessment"]);

/** Sidebar headings, in display order. Every NAV entry carries one of these. */
export const NAV_GROUPS = ["Home", "Money", "Users & support", "Messages", "Records", "Access & platform"] as const;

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
function OverviewSection({ th, onOpen, canOpen }: {
  th: Th; onOpen: (key: SectionKey) => void;
  /** Only pages this person may open are links; money shows only with the Money permission. */
  canOpen: (key: SectionKey) => boolean;
}) {
  const link = (key: SectionKey) => (canOpen(key) ? () => onOpen(key) : undefined);
  const showMoney = canOpen("donations");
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

      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        {/* Users opens User 360, not the raw table — that is where user work happens. */}
        <MetricTile label="Users" value={fmtCount(c["users"] ?? 0)} icon={Users} tone="green" hint="All time" compact onOpen={link("directory")} />
        <MetricTile label="Requests" value={fmtCount(c["item-requests"] ?? 0)} icon={ClipboardList} tone="teal" hint="All time" compact onOpen={link("item-requests")} />
        <MetricTile label="Listings" value={fmtCount(c["item-listings"] ?? 0)} icon={Package} tone="teal" hint="All time" compact onOpen={link("item-listings")} />
        <MetricTile label="Matches" value={fmtCount(c["matches"] ?? 0)} icon={Handshake} tone="green" hint="All time" compact onOpen={link("matches")} />
        <MetricTile label="NGOs" value={fmtCount(data.roleBreakdown["NGO_PARTNER"] ?? 0)} icon={Building2} tone="teal" hint="Accounts · see progress" compact onOpen={link("ngos")} />
        <MetricTile label="Campaigns" value={fmtCount(c["campaigns"] ?? 0)} icon={Megaphone} tone="amber" hint="All time" compact onOpen={link("campaigns")} />
        {showMoney && <MetricTile label="Donations" value={fmtCount(c["donations"] ?? 0)} icon={CreditCard} tone="amber" hint="All time" compact onOpen={link("donations")} />}
      </div>

      <OverviewInsights data={data.insights} onOpen={onOpen} canOpen={canOpen} showMoney={showMoney} />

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

          {showMoney && <button type="button" onClick={() => onOpen("money")}
            className="mt-4 flex w-full flex-col items-start gap-2 rounded-xl bg-white/70 px-3 py-3 text-left transition-colors duration-150 hover:bg-white sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <span>
              <span className="flex items-center gap-2 text-[13px] font-semibold"><TrendingUp className="size-4 text-[color:var(--st-primary)]" /> Total raised</span>
              <span className="block text-xs text-[color:var(--st-text-2)]">Completed money donations, all time</span>
            </span>
            <span className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-right">
              ₹{new Intl.NumberFormat("en-IN").format(Number(data.totalRaised ?? 0))}
            </span>
          </button>}
        </GlassCard>
      </div>
    </div>
  );
}

// ── Section capabilities ──────────────────────────────────────────────────────

/**
 * The permission (backend AdminCapability) each section needs. Mirrors
 * SuperAdminAccessRules on the backend, which is what actually enforces it;
 * this map only decides what the sidebar shows. Super admins hold all of them.
 */
export const SECTION_CAPABILITY: Record<SectionKey, string> = {
  overview: "OVERVIEW",
  directory: "USERS_VIEW",
  users: "USERS_VIEW",
  "user-journey": "USER_READ",
  ngos: "NGO_DIRECTORY",
  cases: "HELP_REQUESTS",
  disputes: "COMPLAINTS",
  interventions: "INTERVENTIONS",
  "website-assessment": "WEBSITE_ASSESSMENT",
  "mail-center": "MAIL_CENTER",
  communications: "COMMUNICATIONS",
  whatsapp: "WHATSAPP",
  crm: "CRM_ACCESS",
  donations: "MONEY_VIEW",
  money: "MONEY_VIEW",
  "monthly-gifts": "MONEY_VIEW",
  fundraisers: "FUNDRAISER_ADMIN",
  campaigns: "RECORDS_VIEW",
  "item-requests": "RECORDS_VIEW",
  "item-listings": "RECORDS_VIEW",
  matches: "RECORDS_VIEW",
  "admin-permissions": "ADMIN_MANAGE",
  "crm-staff": "STAFF_LOGINS",
  "whatsapp-staff": "STAFF_LOGINS",
  "signup-blocks": "SIGNUP_BLOCKS",
  governance: "GOVERNANCE",
  operations: "WEBSITE_HEALTH",
  "audit-log": "AUDIT_READ",
  sql: "SQL_CONSOLE",
};

export function isSectionKey(v: string | null | undefined): v is SectionKey {
  return !!v && NAV.some((n) => n.key === v);
}

/**
 * Where an old /super-admin link goes in the one admin console.
 * Website Assessment is the console's own tab; every other section keeps its
 * key as ?section=. Anything else lands on the console's start page.
 */
export function superAdminRedirectTarget(search: string): string {
  const section = new URLSearchParams(search).get("section");
  if (section === "website-assessment") return "/admin/dashboard?tab=website-assessment";
  if (isSectionKey(section)) return `/admin/dashboard?section=${section}`;
  return "/admin/dashboard";
}

/** The section the current address asks for; old ?journeyUser=<id> links mean the User journey tab. */
function sectionFromUrl(): { section: SectionKey | null; journeyUser: number | null } {
  const qs = new URLSearchParams(window.location.search);
  const wanted = qs.get("section");
  const id = Number(qs.get("journeyUser"));
  const journeyUser = Number.isInteger(id) && id > 0 ? id : null;
  if (isSectionKey(wanted)) return { section: wanted, journeyUser };
  return { section: journeyUser || qs.get("tab") === "user-journey" ? "user-journey" : null, journeyUser };
}

/** Tabs at the top of a page. Shows nothing when there is only one to choose. */
export function PageTabs<K extends string>({ label, tabs, active, onSelect, small }: {
  label: string; tabs: readonly (readonly [K, string])[]; active: string | null; onSelect: (key: K) => void; small?: boolean;
}) {
  if (tabs.length < 2) return null;
  return (
    <div role="tablist" aria-label={label} className={`${small ? "mb-4" : "mb-6"} inline-flex gap-1 rounded-xl border border-stone-200 bg-white/80 p-1`}>
      {tabs.map(([key, text]) => (
        <button key={key} type="button" role="tab" aria-selected={active === key}
          onClick={() => onSelect(key)}
          className={`rounded-lg ${small ? "px-3.5 py-1.5 text-xs" : "px-4 py-2 text-sm"} font-medium transition-colors ${active === key ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-white"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

const USER_TABS = [["directory", "Find a user"], ["user-journey", "User journey"], ["users", "Edit table"]] as const;

/**
 * Everything one console needs to show the sections above: which one is open,
 * its content, the headers and tab strips around it, and its modals.
 *
 * <p>`section` is null while the host shows something else (the admin
 * dashboard's own review queues). It is kept in `?section=` so a refresh or a
 * shared link lands on the same panel; it is removed from the URL when null.
 *
 * <p>`canSee` is the sidebar's rule. A section it refuses is never rendered:
 * the panel shows a short "no access" note instead, and the backend refuses
 * the data anyway.
 */
export function useConsoleSections({ initial, canSee, ready = true }: {
  initial: SectionKey | null;
  canSee: (key: SectionKey) => boolean;
  /**
   * False while the person's permissions are still loading. The section then shows a spinner
   * instead of "You don't have access", which would be a false denial on a reload. The access
   * check itself is unchanged: once loaded, `canSee` decides, and the backend enforces it anyway.
   */
  ready?: boolean;
}) {
  const [section, setSection] = useState<SectionKey | null>(initial);
  // Whose story the User journey tab opens on (null = its list of users).
  const [journeyUserId, setJourneyUserId] = useState<number | null>(null);
  // True while the open section was reached from an Overview card or link.
  const [fromOverview, setFromOverview] = useState(false);

  // `urlRead` gates the writer: without it the writer stamps the initial value
  // into the URL before the reader's state lands, and StrictMode's second mount
  // pass then reads that back.
  const [urlRead, setUrlRead] = useState(false);
  useEffect(() => {
    const wanted = sectionFromUrl();
    if (wanted.section) setSection(wanted.section);
    setJourneyUserId(wanted.journeyUser);
    setUrlRead(true);
  }, []);
  useEffect(() => {
    if (!urlRead) return;
    const url = new URL(window.location.href);
    const current = url.searchParams.get("section");
    if (section === null) {
      if (current === null) return;
      url.searchParams.delete("section");
    } else {
      if (current === section) return;
      url.searchParams.set("section", section);
    }
    window.history.replaceState(window.history.state, "", url);
  }, [section, urlRead]);

  // Set when a user is chosen from search, so the directory opens straight into their 360.
  const [focusUserId, setFocusUserId] = useState<number | undefined>(undefined);
  // Same idea for offers and matches: Interventions opens on the record meant.
  const [focusIntervention, setFocusIntervention] =
    useState<{ entity: SaInterventionEntity; id: number } | undefined>(undefined);

  // One theme: the staff console's light look. Panels still take `isDark`.
  const isDark = false;
  const th = LIGHT;

  const [sqlModalOpen, setSqlModalOpen] = useState(false);
  const [sqlAck, setSqlAck] = useState(false);

  const [viewingDonation, setViewingDonation] = useState<SuperAdminRow | null>(null);
  const [viewingListing, setViewingListing] = useState<SuperAdminRow | null>(null);
  const [viewingRequest, setViewingRequest] = useState<SuperAdminRow | null>(null);

  /** Opening a section from the sidebar, search or a tab strip. */
  const open = useCallback((key: SectionKey, opts?: { replace?: boolean }) => {
    if (key === "sql" && !sqlAck) {
      setSqlModalOpen(true);
      return;
    }
    // Arriving by the nav is "I want to look something up", not "reopen the
    // record I looked at earlier".
    if (key !== "directory") setFocusUserId(undefined);
    if (key !== "interventions") setFocusIntervention(undefined);
    setJourneyUserId(null);
    setFromOverview(false);
    // A history step, so browser Back returns to the page before.
    goToConsoleUrl({ section: key }, opts?.replace ? "replace" : "push");
    setSection(key);
  }, [sqlAck]);

  /** One person's full story, in the User journey tab. */
  const openJourney = useCallback((id: number) => {
    setFromOverview(false);
    goToConsoleUrl({ section: "user-journey", journeyUser: String(id) });
    setJourneyUserId(id);
    setSection("user-journey");
  }, []);

  /** Leave the sections (the host shows its own page again). */
  const close = useCallback(() => {
    setFromOverview(false);
    setSection(null);
  }, []);

  /**
   * Opening a panel from an Overview count: a real history step, so Back
   * returns to Overview. Clears the user focus: “5 USERS” means show the five.
   */
  const openFromOverview = useCallback((key: SectionKey) => {
    setFocusUserId(undefined);
    if (key !== "directory") setFocusIntervention(undefined);
    goToConsoleUrl({ section: key }, "push", { ckSaFromOverview: true });
    setFromOverview(true);
    setSection(key);
  }, []);

  /** Show what the address asks for: browser Back/Forward, or a link clicked while this page is open. */
  const follow = useCallback(() => {
    const { section: next, journeyUser } = sectionFromUrl();
    setSection(next);
    setJourneyUserId(journeyUser);
    setFromOverview(next !== null && next !== "overview" && !!window.history.state?.ckSaFromOverview);
  }, []);
  useEffect(() => {
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, [follow]);

  function backToOverview() {
    if (window.history.state?.ckSaFromOverview) { window.history.back(); return; }
    setFromOverview(false);
    setSection("overview");
  }

  /** Search lands on the User 360 workspace. */
  const openUser = useCallback((id: number) => {
    setFocusUserId(id);
    setFromOverview(false);
    goToConsoleUrl({ section: "directory" });
    setSection("directory");
  }, []);

  /** Offers and matches land in Interventions, already looked up. */
  const openIntervention = useCallback((entity: SaInterventionEntity, id: number) => {
    setFocusIntervention({ entity, id });
    setFromOverview(false);
    goToConsoleUrl({ section: "interventions" });
    setSection("interventions");
  }, []);

  const content = useMemo(() => {
    switch (section) {
      case null:            return null;
      case "overview":      return <OverviewSection th={th} onOpen={openFromOverview} canOpen={canSee} />;
      case "crm-staff":     return <CrmStaffPanel />;
      case "whatsapp-staff": return <WhatsAppStaffPanel />;
      case "directory":     return <UserDirectoryPanel initialUserId={focusUserId} isDark={isDark} />;
      case "user-journey":  return <div className="ck-console-main w-full"><UserJourneyPanel key={journeyUserId ?? "all"} initialUserId={journeyUserId} /></div>;
      case "cases":         return <CasesPanel isDark={isDark} />;
      case "website-assessment": return <WebsiteAssessmentPanel />;
      case "interventions": return <InterventionsPanel initialTarget={focusIntervention} isDark={isDark} />;
      case "mail-center":    return <MailCenterPanel isDark={isDark} />;
      case "communications": return <CommunicationsPanel isDark={isDark} />;
      case "whatsapp":      return <WhatsAppConsoleSection />;
      case "crm":           return <CrmConsoleSection />;
      case "governance": return <GovernancePanel isDark={isDark} />;
      case "signup-blocks": return <SignupBlocksPanel isDark={isDark} />;
      case "operations": return <OperationsPanel isDark={isDark} />;
      case "fundraisers": return <FundraisersPanel isDark={isDark} />;
      case "monthly-gifts": return <MonthlyGiftsPanel isDark={isDark} />;
      case "money":       return <MoneyPanel isDark={isDark} onOpenProfile={openUser} />;
      case "users":         return <EntityTable entity="users"         title="Edit table"    columns={USER_COLS}    filters={USER_FILTERS} compact hideTitle canCreate createColumns={USER_CREATE_COLS} isDark={isDark}
                              onView={canSee("user-journey") ? (row) => openJourney(Number(row.id)) : undefined}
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
      case "ngos": return <NgoDirectoryPanel scope="super-admin" isDark={isDark} onOpenUser={openUser} />;
      case "admin-permissions": return <AdminPermissionsPanel />;
      case "disputes":      return <DisputesPanel isDark={isDark} />;
      case "audit-log":     return <AuditLogPanel />;
      case "sql":           return <SqlConsole isDark={isDark} />;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, isDark, focusUserId, focusIntervention, journeyUserId, openFromOverview, openUser, openJourney, canSee]);

  const current = section === null ? undefined : NAV.find((n) => n.key === section);
  const allowed = section !== null && canSee(section);

  /** A tab strip whose tabs are only the ones this person may open. */
  function tabStrip(label: string, tabs: readonly (readonly [SectionKey, string])[], small: boolean) {
    return <PageTabs label={label} tabs={tabs.filter(([key]) => canSee(key))} active={section} onSelect={(key) => open(key)} small={small} />;
  }

  const panel = section === null ? null : (
    <>
      {fromOverview && section !== "overview" && canSee("overview") && (
        <button type="button" onClick={backToOverview}
          className="mb-5 inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white/80 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400">
          <BackArrow className="h-4 w-4" aria-hidden />
          Back to Overview
        </button>
      )}
      {!ready ? (
        <div className="flex justify-center py-16" role="status" aria-label="Loading">
          <Loader2 className="size-7 animate-spin text-stone-400" aria-hidden />
        </div>
      ) : !allowed ? (
        <PageHeader title={current?.label ?? "Not available"}
          description="You don't have access to this page. Ask a super admin to grant it in User Access." />
      ) : (
        <>
          {/* Sections whose panel prints no title of its own get one here. */}
          {current && UNTITLED_SECTIONS.has(current.key) && <PageHeader title={current.label} description={current.hint} />}
          {(section === "users" || section === "user-journey") && <PageHeader title="Users"
            description={canSee("directory") ? "Find a user, see everything about them, or edit the user table" : "One user's complete story, from registration to today"} />}
          {(section === "directory" || section === "users" || section === "user-journey") && tabStrip("Users", USER_TABS, false)}
          {(section === "donations" || section === "money") &&
            tabStrip("Donations", [["donations", "Payments"], ["money", "Money split"]], true)}
          {content}
        </>
      )}
    </>
  );

  const modals = (
    <>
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

      {sqlModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/45 backdrop-blur-sm"
          onClick={() => setSqlModalOpen(false)}
        >
          <div
            className="mx-4 w-full max-w-md space-y-5 rounded-2xl border border-red-300 bg-white p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50">
                <AlertTriangle className="h-5.5 w-5.5 text-red-600" />
              </div>
              <div>
                <h2 className={`text-base font-black leading-tight ${th.textPrimary}`}>SQL Console — Danger Zone</h2>
                <p className={`mt-0.5 text-xs ${th.textDim}`}>Direct production database access</p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5">
              <p className="text-sm leading-relaxed text-stone-700">
                <span className="font-black text-red-700">Warning:</span> Changes made here are{" "}
                <span className="font-bold text-stone-900 underline decoration-red-400">permanent and cannot be undone</span>.
              </p>
              <p className="text-sm leading-relaxed text-stone-600">
                Queries run directly against the live database. Destructive operations such as{" "}
                <code className="rounded border border-red-200 bg-white px-1.5 py-0.5 font-mono text-2xs text-red-700">UPDATE</code>{" "}
                <code className="rounded border border-red-200 bg-white px-1.5 py-0.5 font-mono text-2xs text-red-700">DELETE</code>{" "}
                <code className="rounded border border-red-200 bg-white px-1.5 py-0.5 font-mono text-2xs text-red-700">DROP</code>{" "}
                bypass all application safeguards. Admins who are not super admins can only run SELECT queries.
              </p>
            </div>

            <p className={`text-xs leading-relaxed ${th.textDimmer}`}>
              Only proceed if you fully understand the consequences. This action has been logged.
            </p>

            <div className="flex gap-2.5 pt-1">
              <button
                onClick={() => {
                  setSqlAck(true);
                  setSqlModalOpen(false);
                  setFromOverview(false);
                  setSection("sql");
                }}
                className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-red-700"
              >
                I understand — proceed
              </button>
              <button
                onClick={() => setSqlModalOpen(false)}
                className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900"
              >
                Go back
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return { section, current, open, close, follow, openUser, openIntervention, panel, modals };
}

/** The sidebar groups for the sections this person may open (empty groups are left out). */
export function ConsoleSectionsNav({ section, canSee, onOpen, extra, groups = NAV_GROUPS }: {
  section: SectionKey | null;
  /** Which groups to render, in order (default: all). */
  groups?: readonly (typeof NAV_GROUPS)[number][];
  canSee: (key: SectionKey) => boolean;
  onOpen: (key: SectionKey) => void;
  /** Extra items appended to a group, by group name. */
  extra?: Partial<Record<(typeof NAV_GROUPS)[number], React.ReactNode>>;
}) {
  return (
    <>
      {groups.map((group) => {
        // Someone who may open only the User journey tab still gets a "Users" item, for that tab.
        const journeyOnly = !canSee("directory") && canSee("user-journey");
        const items = NAV.filter((n) => n.group === group && !("sidebarHidden" in n) && (canSee(n.key) || (n.key === "directory" && journeyOnly)));
        if (items.length === 0 && !extra?.[group]) return null;
        return (
          <StaffNavGroup key={group} title={group}>
            {items.map(({ key, label, icon, hint }) => (
              <StaffNavItem key={key} label={label} icon={icon} title={hint}
                active={section === key || (key === "directory" && (section === "users" || section === "user-journey")) || (key === "donations" && section === "money")}
                onClick={() => onOpen(key === "directory" && journeyOnly ? "user-journey" : key)}
                trailing={key === "sql" ? <span className="ml-auto rounded-full bg-red-500/25 px-2 py-0.5 text-[10px] font-bold uppercase text-red-100">Danger</span> : undefined} />
            ))}
            {extra?.[group]}
          </StaffNavGroup>
        );
      })}
    </>
  );
}
