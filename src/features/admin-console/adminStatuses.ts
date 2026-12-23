/**
 * The status filters of the admin queues, in one place.
 *
 * Every status the backend can store must sit in exactly one view besides "All"
 * (DRAFT, which nobody has submitted yet, shows only under "All"): a status missing
 * here is an item no admin can find. adminStatuses.test.ts checks
 * this, and compares the lists with the backend enums when that project is next to
 * this one. Order inside *_STATUSES follows the enum.
 */

/** Mirrors backend RequestStatus. */
export const REQUEST_STATUSES = [
  "DRAFT", "PENDING_VERIFICATION", "VERIFIED_PRIVATE_MATCHING", "POTENTIAL_MATCH_FOUND", "AWAITING_MATCH_APPROVAL",
  "PUBLICATION_CONSENT_REQUIRED", "PUBLIC_REQUEST", "RESERVED", "MATCH_IN_PROGRESS", "FULFILMENT_IN_PROGRESS",
  "PARTIALLY_MATCHED", "PARTIALLY_FULFILLED", "FULLY_FULFILLED", "FULFILLED", "EXPIRED", "REJECTED", "ON_HOLD", "CANCELLED",
];

/** Mirrors backend InKindStatus. */
export const LISTING_STATUSES = [
  "DRAFT", "SUBMITTED", "AI_SCREENING", "NEEDS_INFORMATION", "MANUAL_REVIEW", "ELIGIBLE_FOR_MATCHING", "SOFT_RESERVED",
  "MATCHED", "PAUSED", "PARTIALLY_DONATED", "DONATED", "PENDING_REVIEW", "AVAILABLE", "POTENTIAL_MATCH",
  "AWAITING_DONOR_CONFIRMATION", "RESERVED", "HANDOVER_SCHEDULED", "IN_TRANSIT", "FULFILLED", "EXPIRED", "WITHDRAWN", "REJECTED",
];

/** Mirrors backend FulfilmentStatus. */
export const MATCH_STATUSES = [
  "DONOR_REVIEW", "DONOR_REJECTED", "PENDING_APPROVAL", "AWAITING_DONEE_CONFIRMATION", "DONEE_ACCEPTED",
  "BOTH_PARTIES_ACCEPTED", "LOGISTICS_CONFIRMED", "TRANSPORT_DISCUSSION", "ARRANGEMENT_AGREED", "PICKUP_SCHEDULED",
  "PICKED_UP", "IN_TRANSIT", "DELIVERY_ATTEMPTED", "DELIVERED_PENDING_CONFIRMATION", "COMPLETED", "FULFILLED",
  "RESCHEDULED", "FAILED", "CANCELLED", "REJECTED", "OFFER_SUBMITTED", "HANDOVER_SCHEDULED", "HANDOVER_AT_RISK",
  "ISSUE_WINDOW_OPEN", "CERTIFICATE_ISSUED",
];

/** Mirrors backend OfferStatus. */
export const OFFER_STATUSES = [
  "DRAFT", "SUBMITTED", "AI_ELIGIBILITY_SCREENING", "AI_COMPATIBILITY_SCREENING", "COMPATIBILITY_CHECKED",
  "SOFT_RESERVED_PRIMARY", "SOFT_RESERVED_BACKUP", "PENDING_DONEE_REVIEW", "DONEE_ACCEPTED", "DONEE_DECLINED",
  "DONOR_RECONFIRMATION_REQUIRED", "DONOR_RECONFIRMED", "CONDITION_CHANGED_RESCREENING", "NEEDS_INFORMATION",
  "PENDING_ADMIN_APPROVAL", "ADMIN_APPROVED", "ADMIN_REJECTED", "HANDOVER_IN_PROGRESS", "HANDOVER_AT_RISK",
  "ISSUE_WINDOW_OPEN", "ISSUE_RAISED", "COMPLETED", "CANCELLED", "WITHDRAWN",
];

/** One filter button. `statuses` is empty for "All". */
export type StatusView = { key: string; label: string; statuses: string[]; empty?: string };

export const REQUEST_VIEWS: StatusView[] = [
  { key: "NEEDS_REVIEW", label: "Needs Review", statuses: ["PENDING_VERIFICATION"] },
  { key: "ON_HOLD", label: "On Hold", statuses: ["ON_HOLD"] },
  { key: "OPEN", label: "Approved / open", statuses: ["VERIFIED_PRIVATE_MATCHING", "PUBLICATION_CONSENT_REQUIRED", "PUBLIC_REQUEST"] },
  { key: "MATCHED", label: "Matched / in progress", statuses: ["POTENTIAL_MATCH_FOUND", "AWAITING_MATCH_APPROVAL", "RESERVED", "MATCH_IN_PROGRESS", "FULFILMENT_IN_PROGRESS", "PARTIALLY_MATCHED", "PARTIALLY_FULFILLED"] },
  { key: "COMPLETED", label: "Completed", statuses: ["FULFILLED", "FULLY_FULFILLED"] },
  { key: "REJECTED", label: "Rejected", statuses: ["REJECTED"] },
  { key: "CLOSED", label: "Closed", statuses: ["EXPIRED", "CANCELLED"] },
  { key: "ALL", label: "All", statuses: [] },
];

export const LISTING_VIEWS: StatusView[] = [
  { key: "NEEDS_REVIEW", label: "Needs review", statuses: ["SUBMITTED", "MANUAL_REVIEW", "PENDING_REVIEW"] },
  { key: "AI_CHECKING", label: "AI checking", statuses: ["AI_SCREENING"], empty: "No listings are being checked by AI right now." },
  { key: "WAITING", label: "Waiting on donor", statuses: ["NEEDS_INFORMATION", "AWAITING_DONOR_CONFIRMATION"], empty: "No listings are waiting on the donor." },
  { key: "APPROVED", label: "Approved", statuses: ["ELIGIBLE_FOR_MATCHING", "AVAILABLE"], empty: "No approved listings are waiting for a match." },
  { key: "MATCHED", label: "Matched / in progress", statuses: ["POTENTIAL_MATCH", "SOFT_RESERVED", "MATCHED", "RESERVED", "HANDOVER_SCHEDULED", "IN_TRANSIT", "PARTIALLY_DONATED"], empty: "No listings are matched or on their way." },
  { key: "PAUSED", label: "Paused", statuses: ["PAUSED"], empty: "No paused listings." },
  { key: "DONATED", label: "Donated", statuses: ["DONATED", "FULFILLED"], empty: "No donated listings yet." },
  { key: "REJECTED", label: "Rejected", statuses: ["REJECTED"], empty: "No rejected listings." },
  { key: "CLOSED", label: "Closed", statuses: ["EXPIRED", "WITHDRAWN"], empty: "No expired or withdrawn listings." },
  { key: "ALL", label: "All", statuses: [], empty: "No listings yet." },
];

export const MATCH_VIEWS: StatusView[] = [
  { key: "NEEDS_APPROVAL", label: "Needs approval", statuses: ["PENDING_APPROVAL"] },
  { key: "WAITING_DONOR", label: "Waiting for donor", statuses: ["DONOR_REVIEW"], empty: "No matches are waiting for the donor's answer." },
  { key: "ACTIVE", label: "In progress", statuses: ["OFFER_SUBMITTED", "AWAITING_DONEE_CONFIRMATION", "DONEE_ACCEPTED", "BOTH_PARTIES_ACCEPTED", "LOGISTICS_CONFIRMED", "TRANSPORT_DISCUSSION", "ARRANGEMENT_AGREED", "PICKUP_SCHEDULED", "PICKED_UP", "IN_TRANSIT", "DELIVERY_ATTEMPTED", "DELIVERED_PENDING_CONFIRMATION", "RESCHEDULED", "HANDOVER_SCHEDULED", "HANDOVER_AT_RISK", "ISSUE_WINDOW_OPEN"], empty: "No matches are in progress." },
  { key: "DONE", label: "Completed", statuses: ["COMPLETED", "FULFILLED", "CERTIFICATE_ISSUED"], empty: "No completed matches yet." },
  { key: "STOPPED", label: "Rejected / cancelled", statuses: ["REJECTED", "DONOR_REJECTED", "CANCELLED", "FAILED"], empty: "No rejected, cancelled or failed matches." },
];

export const OFFER_VIEWS: StatusView[] = [
  // Approvals, plus handovers that went wrong: both wait for an admin.
  { key: "PENDING", label: "Needs Action", statuses: ["DONOR_RECONFIRMED", "PENDING_ADMIN_APPROVAL", "HANDOVER_AT_RISK", "ISSUE_RAISED"] },
  { key: "SCREENING", label: "AI Screening", statuses: ["SUBMITTED", "AI_ELIGIBILITY_SCREENING", "AI_COMPATIBILITY_SCREENING", "COMPATIBILITY_CHECKED", "CONDITION_CHANGED_RESCREENING"] },
  { key: "PARTIES", label: "With Parties", statuses: ["PENDING_DONEE_REVIEW", "SOFT_RESERVED_PRIMARY", "SOFT_RESERVED_BACKUP", "DONEE_ACCEPTED", "DONOR_RECONFIRMATION_REQUIRED", "NEEDS_INFORMATION"] },
  { key: "APPROVED", label: "Approved", statuses: ["ADMIN_APPROVED"] },
  { key: "IN_FLIGHT", label: "In Progress", statuses: ["HANDOVER_IN_PROGRESS", "ISSUE_WINDOW_OPEN"] },
  { key: "CLOSED", label: "Closed", statuses: ["COMPLETED", "ADMIN_REJECTED", "WITHDRAWN", "DONEE_DECLINED", "CANCELLED"] },
  // Last, and not called "All offers": that name belongs to the item-offers/purchases toggle.
  { key: "ALL", label: "Everything", statuses: [] },
];

/** Offers that wait for an admin: the "Needs Action" view and the Offers badge. */
export const OFFER_NEEDS_ACTION = OFFER_VIEWS[0].statuses;

export const inView = (view: StatusView, status: string) => view.statuses.length === 0 || view.statuses.includes(status);

/** "MATCH_IN_PROGRESS" → "Match in progress"; names admins already know come first. */
const STATUS_NAMES: Record<string, string> = {
  PENDING_VERIFICATION: "Needs review", PUBLIC_REQUEST: "Open to donors", VERIFIED_PRIVATE_MATCHING: "Approved · matching",
  ELIGIBLE_FOR_MATCHING: "Approved", AI_SCREENING: "AI checking", NEEDS_INFORMATION: "Waiting on donor",
  DONOR_REVIEW: "Waiting for donor",
};
export const statusName = (s: string) => STATUS_NAMES[s] ?? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");
