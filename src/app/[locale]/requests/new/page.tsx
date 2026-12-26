"use client";

import { serverDate } from "@/lib/serverTime";
import { useEffect, useRef, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/AppLink";
import { documentScreeningCopy } from "@/features/wizard-kit/documentScreeningCopy";
import { RequestGuidance } from "@/components/requests/RequestGuidance";
import { toast } from "@/lib/toast";
import { trackRequestItem } from "@/lib/metaEvents";
import {
  getProfile, getDoneeNeedProfile, ApiError, type DoneeNeedProfile,
  getMyItemRequests,
  getMyVerificationDocuments,
  getMyRequestVerificationDetails,
  getMyCourierAnswer,
  saveMyCourierAnswer,
  createItemRequestDraft,
  updateItemRequestDraft,
  submitItemRequestDraft,
  setDoneePhotoConsent,
  saveRequestVerificationDetails,
  uploadVerificationDocument,
  type DocUploadError,
  deleteVerificationDocument,
  analyzeResidenceProof,
  analyzeIdProof,
  type UpdateRequestPayload,
  type RequestVerification,
  type EducationPurpose,
  type VerificationDocumentType,
  type VerificationDocument,
} from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Loader2, ChevronLeft, CheckCircle2, Circle, MapPin,
  Shield, Award, Lock, UploadCloud, X, FileCheck2, AlertTriangle, Trash2,
  Camera, Upload, Info, House, Wallet, UsersRound, FileText, ArrowLeft, ArrowRight, Download,
} from "lucide-react";
import { CourierQuestion } from "@/features/donee-request-wizard/CourierQuestion";
import { CameraCaptureDialog } from "@/components/CameraCaptureDialog";
import { useLocations } from "@/hooks/useLocations";
import { LocationPinPicker } from "@/components/LocationPinPicker";
import { usePinAddress } from "@/hooks/usePinAddress";
import { SearchableSelect } from "@/components/profile/SearchableSelect";
import { PHONE_LENGTHS, getDialCode } from "@/lib/phone";
import { compressImageIfNeeded } from "@/lib/imageCompression";
import { ALL_REQUEST_CATEGORIES as CATEGORIES } from "@/lib/categoryVisuals";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  DONEE_REQUEST_STEPS, LAST_DONEE_STEP, STEP_INTROS, STEP_LABELS,
  doneeStepIndex, stepFromNumber, stepNumber,
  type DoneeRequestStep,
} from "@/features/donee-request-wizard/doneeRequestModel";
import { WizardProgressBar, WizardProgressRail, type StepAvailability } from "@/features/wizard-kit/WizardProgress";
import { WizardNavigation } from "@/features/wizard-kit/WizardNavigation";
import { DraftSaveStatus } from "@/features/wizard-kit/DraftSaveStatus";
import { StepErrorSummary } from "@/features/wizard-kit/StepErrorSummary";
import { StepCardStack } from "@/features/wizard-kit/StepCardStack";
import { WizardBorderGlow } from "@/features/wizard-kit/WizardBorderGlow";
import { WizardField } from "@/features/wizard-kit/WizardField";
import { cardVariants } from "@/features/wizard-kit/wizardMotion";
import type { SaveStatus } from "@/features/wizard-kit/types";
import { DoneeReviewStep } from "@/features/donee-request-wizard/steps/DoneeReviewStep";
import { RequestMediaSection, photoPassed } from "@/features/donee-request-wizard/RequestMediaSection";
import type { RequestMedia } from "@/lib/api";
import { useOfferVideo, REQUEST_VIDEO_ENDPOINTS } from "@/features/donation-offer-wizard/useOfferVideo";

import { UiText, useUiText } from "@/components/UiText";
import { useTranslations , useLocale } from "next-intl";
import { useDocumentScreeningCopy } from "@/features/wizard-kit/documentScreeningCopy";
import { useDoneeStepCopy } from "@/features/donee-request-wizard/doneeStepCopy";
import { CategoryName } from "@/components/CategoryName";
// ── Constants ────────────────────────────────────────────────────────────────
/** Display copy for URGENCIES, translated (was a module constant). */
function useUrgenciesCopy() {
  const ui = useUiText();
  return [
  { value: "NORMAL", label: ui("In the next few weeks"), hint: ui("It would help a lot, but we can manage for now.") },
  { value: "HIGH", label: ui("This week"), hint: ui("Life is hard without it right now.") },
  { value: "CRITICAL", label: ui("As soon as possible"), hint: ui("Someone's health or safety depends on it.") },
];
}
const EMERGENCY_NATURES = ["FLOOD", "FIRE", "EARTHQUAKE", "ACCIDENT", "EVICTION", "OTHER"];
const HOUSING_TYPES = ["OWNED", "RENTED", "SHELTER", "TEMPORARY"];

type Tier = "TIER_1_BASIC" | "TIER_2_MODERATE" | "TIER_3_HIGH_VALUE" | "TIER_4_EMERGENCY";

/**
 * Tiers that can complete without an admin ever seeing the request.
 *
 * <p>Mirrors AUTO_APPROVE_ELIGIBLE_TIERS in NeedAssessmentService by hand, like
 * mapCategoryToTier above it — the same hand-mirrored pair this file already
 * carries, and the same warning applies: change both together or the donee is
 * told the wrong thing about their own request.
 *
 * <p>Only used to choose which sentence the guidance shows, so drift is
 * misleading rather than dangerous.
 */
const AUTO_APPROVAL_TIERS: Tier[] = ["TIER_1_BASIC", "TIER_2_MODERATE"];

// Mirrors backend TierService.mapCategoryToTier() — client-side preview only;
// the backend re-derives (and can be overridden by admin) at submit time.
function mapCategoryToTier(category: string, isEmergency: boolean): Tier {
  if (isEmergency) return "TIER_4_EMERGENCY";
  const map: Record<string, Tier> = {
    "clothing": "TIER_1_BASIC",
    "household": "TIER_1_BASIC",
    "sports": "TIER_1_BASIC",
    "electronics": "TIER_2_MODERATE",
    "furniture": "TIER_2_MODERATE",
    "education": "TIER_2_MODERATE",
    "medical aid": "TIER_3_HIGH_VALUE",
    "livelihood": "TIER_3_HIGH_VALUE",
    "relief": "TIER_3_HIGH_VALUE",
  };
  return map[category.toLowerCase()] ?? "TIER_2_MODERATE";
}

/** Display copy for TIER_LABELS, translated (was a module constant). */
function useTierLabelsCopy(): Record<Tier, string> {
  const ui = useUiText();
  return {
  TIER_1_BASIC: ui("Tier 1 — Basic Need"),
  TIER_2_MODERATE: ui("Tier 2 — Moderate Need"),
  TIER_3_HIGH_VALUE: ui("Tier 3 — High-Value Need"),
  TIER_4_EMERGENCY: ui("Tier 4 — Emergency"),
};
}

/** Display copy for TIER_TAT, translated (was a module constant). */
function useTierTatCopy(): Record<Tier, string> {
  const ui = useUiText();
  return {
  TIER_1_BASIC: ui("Reviewed within 24 hours"),
  TIER_2_MODERATE: ui("Reviewed within 48 hours"),
  TIER_3_HIGH_VALUE: ui("Reviewed within 72 hours"),
  TIER_4_EMERGENCY: ui("Fast-tracked — reviewed within 4 hours"),
};
}

// Mirrors backend TierService.requiredDocuments() — flat list, no "one-of" alternatives.
/** Display copy for REQUIRED_DOCS, translated (was a module constant). */
function useRequiredDocsCopy(): Record<Tier, { type: VerificationDocumentType; label: string }[]> {
  const ui = useUiText();
  return {
  TIER_1_BASIC: [
    { type: "RESIDENCE_PROOF", label: ui("Residence proof (any document showing your address)") },
    { type: "GOVT_ID_ANY", label: ui("Government ID proof (Aadhaar, PAN, Voter ID, or similar)") },
    { type: "SELFIE_WITH_ID", label: ui("A clear photo of yourself") },
  ],
  TIER_2_MODERATE: [
    { type: "RESIDENCE_PROOF", label: ui("Residence proof (any document showing your address)") },
    { type: "GOVT_ID_ANY", label: ui("Government ID proof (Aadhaar, PAN, Voter ID, or similar)") },
    { type: "SELFIE_WITH_ID", label: ui("A clear photo of yourself") },
    { type: "PROOF_OF_NEED", label: ui("Proof of need (school/hospital/doctor letter)") },
    { type: "BPL_CARD", label: ui("BPL card") },
  ],
  TIER_3_HIGH_VALUE: [
    { type: "RESIDENCE_PROOF", label: ui("Residence proof (any document showing your address)") },
    { type: "GOVT_ID_ANY", label: ui("Government ID proof (Aadhaar, PAN, Voter ID, or similar)") },
    { type: "SELFIE_WITH_ID", label: ui("A clear photo of yourself") },
    { type: "PROOF_OF_NEED", label: ui("Primary proof of need (hospital discharge / prescription)") },
    { type: "BPL_CARD", label: ui("BPL card") },
    { type: "REFERENCE_LETTER", label: ui("Third-party reference letter (NGO/Sarpanch/social worker)") },
    { type: "SITUATION_PHOTO", label: ui("Situation photo (home/patient/damage)") },
  ],
  TIER_4_EMERGENCY: [
    { type: "GOVT_ID_ANY", label: ui("Any government photo ID") },
    { type: "EMERGENCY_PROOF", label: ui("Emergency proof (FIR / news article / relief letter)") },
    { type: "SCENE_SELFIE", label: ui("Selfie at the affected location") },
  ],
};
}

/** Mirrors backend TierService.isMedical(): medical requests must carry medical proof (2026-11-27). */
const isMedicalCategory = (category: string | null | undefined) => (category ?? "").trim().toLowerCase() === "medical aid";

/**
 * Tier 3 spans Medical aid, Livelihood and Relief, so its slots name what that category should upload
 * (2026-11-27 — every Tier 3 donee used to be asked for a hospital discharge). Medical proof is labelled
 * the same on every tier, because the medical rule follows the category, not the tier.
 */
function useCategoryDocLabel() {
  const ui = useUiText();
  return (category: string | null | undefined, type: VerificationDocumentType, fallback: string): string => {
    const c = (category ?? "").trim().toLowerCase();
    if (type === "PROOF_OF_NEED") {
      if (c === "medical aid") return ui("Medical proof: doctor's prescription, medical report or discharge summary (any one; an older document is fine for a long-term illness or disability)");
      if (c === "livelihood") return ui("Proof of work or livelihood (job letter, trade or shop licence, or photos of past work)");
      if (c === "relief") return ui("Proof of what happened (FIR, panchnama, relief letter or news report)");
    }
    if (type === "SITUATION_PHOTO") {
      if (c === "medical aid") return ui("Photo of the patient or situation");
      if (c === "livelihood") return ui("Photo of your work setting or tools");
      if (c === "relief") return ui("Photo of the damage");
    }
    return fallback;
  };
}

// Only these actually block submission — everything else in REQUIRED_DOCS above
// is shown as a helpful (optional) upload but isn't mandatory. Tier 4 Emergency
// keeps all three of its docs mandatory (unchanged, separate concern).
const MANDATORY_DOC_TYPES: Record<Tier, VerificationDocumentType[]> = {
  TIER_1_BASIC: ["RESIDENCE_PROOF", "GOVT_ID_ANY", "SELFIE_WITH_ID"],
  TIER_2_MODERATE: ["RESIDENCE_PROOF", "GOVT_ID_ANY", "SELFIE_WITH_ID"],
  TIER_3_HIGH_VALUE: ["RESIDENCE_PROOF", "GOVT_ID_ANY", "SELFIE_WITH_ID"],
  TIER_4_EMERGENCY: ["GOVT_ID_ANY", "EMERGENCY_PROOF", "SCENE_SELFIE"],
};

// Doc types that get an immediate AI screening pass right after upload —
// residence proof and government ID are the two documents with a dedicated
// Claude-vision check (ResidenceProofVisionService / IdProofVisionService on
// the backend). Everything else is admin-reviewed only, same as before.
const AI_SCREENED_DOC_TYPES: VerificationDocumentType[] = ["RESIDENCE_PROOF", "GOVT_ID_ANY"];

// The donee photo is screened differently from the two above: the backend runs
// Rekognition DURING the upload request and refuses to store a photo that fails,
// so there is no separate analyze call and a stored photo is by definition an
// accepted one. That also means its verdict arrives as an upload ERROR (422 /
// 503) rather than as a follow-up response — see handleDocUpload.
const UPLOAD_SCREENED_DOC_TYPES: VerificationDocumentType[] = ["SELFIE_WITH_ID"];

// Doc types that offer an in-app camera action alongside the file picker. Kept
// separate from UPLOAD_SCREENED_DOC_TYPES on purpose: "screened during upload"
// and "worth photographing right now" are different properties that happen to
// coincide today. The camera is always an ADDITIONAL option, never a mode the
// donee is forced into — anyone without a camera, or who declines permission,
// must still be able to submit this mandatory document via Choose photo.
const CAMERA_CAPTURE_DOC_TYPES: VerificationDocumentType[] = ["SELFIE_WITH_ID"];

// Rekognition accepts JPEG and PNG only, so the picker must not offer PDFs (or
// HEIC) for the photo — rejecting them after a slow upload would be worse.
const PHOTO_ACCEPT = "image/jpeg,image/png";
const DEFAULT_ACCEPT = "image/*,.pdf";

type DocScreening = {
  status: "checking" | "valid" | "invalid" | "unavailable";
  /**
   * The model's own sentence. Diagnostics only — never rendered. See
   * documentScreeningCopy for why the provider's prose does not reach a donee.
   */
  reason: string | null;
  /** Stable server code, and the only thing the messages below are built from. */
  code: string | null;
  documentTypeGuess: string | null;
};

/** Display copy for DECLARATIONS, translated (was a module constant). */
function useDeclarationsCopy() {
  const ui = useUiText();
  return [
  ui("The information I have provided in this request is true and accurate to the best of my knowledge."),
  ui("I understand my residence proof and government ID are used only for admin verification and are never shown to donors or other users."),
  ui("I have not already received this same item from CauseKind within the last 60 days, and I have not submitted this same request elsewhere."),
  ui("I understand that providing false information may result in my request being rejected and my account being restricted."),
  ui("I consent to CauseKind contacting any reference or alternate contact I provide, to verify this request."),
  ui("I understand CauseKind may place this request on hold or ask for more information before approving it."),
];
}

// Step labels, intros and order now live in
// features/donee-request-wizard/doneeRequestModel.ts, keyed by semantic id, so
// the wizard-kit progress rail and this page read from one list.

// Fix & Resubmit: guess which wizard step the rejection reason points at, so the
// donee lands directly on what needs fixing instead of walking through prefilled
// steps. Keyword heuristic over the admin's free-text reason (incl. AI drafts,
// which quote the failed checklist items). Order matters: document terms first
// ("situation photos", "reference letter" are documents), then people/story
// terms (step 2), else the need details themselves (step 1).
function stepForRejection(reason: string): DoneeRequestStep {
  const r = reason.toLowerCase();
  // Evidence and request context share one step.
  if (/residence|selfie|photo|document|upload|bpl|proof|letter|blurry|unclear|unreadable|id card/.test(r)) return "household-situation";
  if (/contact|referr|doctor|hospital|story|income|household|family|dependent|alternate|situation|age|housing/.test(r)) return "household-situation";
  if (/location|address|pin ?code|pincode|city|map/.test(r)) return "location";
  return "need-details";
}

// ── Field wrapper ─────────────────────────────────────────────────────────────
// The local `Field` lived here. It rendered a <Label> with no `htmlFor`, gave
// the control no `id`, and set neither `aria-describedby` nor `aria-invalid` —
// so none of this form's labels were associated with their controls and no
// error was announced. Replaced throughout by
// features/wizard-kit/WizardField.tsx, which is the same component the listing
// and offer wizards use.

// ── Document upload slot ─────────────────────────────────────────────────────
function DocSlot({
  label, required, doc, uploading, screening, uploadScreened = false, complete,
  allowCamera = false, accept = "image/*,.pdf", onUpload, onRemove,
}: {
  label: string; required: boolean; doc: VerificationDocument | undefined;
  uploading: boolean; screening?: DocScreening; uploadScreened?: boolean;
  complete: boolean; allowCamera?: boolean; accept?: string;
  onUpload: (file: File) => void; onRemove: () => void;
}) {
  const wt = useTranslations("wizardFlow");
  const docCopy = useDocumentScreeningCopy();
  const locale = useLocale();
  const ui = useUiText();
  const ref = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const invalid = screening?.status === "invalid";
  const unavailable = screening?.status === "unavailable";
  const checking = screening?.status === "checking";
  // `complete` is the single source of truth for the green state — it comes from
  // the same isDocComplete() the required-counter uses, so the slot can never
  // look finished while the counter disagrees.
  const uploaded = complete && !checking;
  // A photo that exists but hasn't passed screening: only reachable on a draft
  // saved before the photo check existed, where aiVerified is null. Silently
  // showing it as done would strand the donee at a submit-time server rejection.
  const needsRescreen = uploadScreened && !!doc && !complete && !invalid && !unavailable && !checking;

  // `unavailable` is deliberately NOT amber. It means "we could not run the
  // check", not "this document is wrong" — the file still counts toward
  // submission and an admin reviews it either way. Sharing amber and a warning
  // triangle with `needsRescreen` made a working upload read as rejected, which
  // is exactly how it was reported. `needsRescreen` keeps amber because that one
  // genuinely does require the donee to act.
  const borderClass = invalid
    ? "border-red-400 bg-red-50 dark:bg-red-950/20 dark:border-red-700"
    : needsRescreen
      ? "border-amber-400 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-700"
      : unavailable
        ? "border-slate-300 bg-slate-50 dark:bg-slate-950/30 dark:border-slate-700"
      : uploaded
        ? "border-green-400 bg-green-50 dark:bg-green-950/20 dark:border-green-700"
        : required
          ? "border-[var(--ck-role-accent)]/30 bg-[var(--ck-role-accent)]/[0.03] dark:border-[var(--ck-role-accent)]/40"
          : "border-stone-200 dark:border-zinc-700";

  // Shared by both action buttons so the pair always reads as one state.
  const actionBorderClass = invalid
    ? "border-red-400 text-red-600 hover:bg-red-100 dark:hover:bg-red-950/30"
    : needsRescreen
      ? "border-amber-400 text-amber-700 hover:bg-amber-100 dark:hover:bg-amber-950/30"
      : unavailable
        ? "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900/40"
        : "border-[var(--ck-role-accent)]/40 text-[var(--ck-role-accent)] hover:bg-[var(--ck-role-accent)]/5";

  // "Take photo" only on a genuinely empty slot; anything the donee needs to
  // redo — a rejection, an unscreened legacy photo, or an accepted one they want
  // to change — reads as "Retake photo".
  const cameraActionLabel = doc || invalid || needsRescreen ? ui("Retake photo") : ui("Take photo");
  // The picker is the escape hatch when the camera path is what's failing, so it
  // keeps a plain, always-available label and is never gated by screening state.
  const pickerActionLabel = allowCamera
    ? ui("Choose photo")
    : invalid || needsRescreen ? ui("Re-upload")
      : unavailable ? ui("Try again")
        : uploaded ? ui("Replace") : ui("Upload");

  return (
    <div className={`flex items-center gap-3 rounded-xl sm:rounded-2xl border-2 p-3.5 transition-all ${borderClass}`}>
      <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center
        ${invalid ? "bg-red-100 dark:bg-red-900/40" : needsRescreen ? "bg-amber-100 dark:bg-amber-900/40" : unavailable ? "bg-slate-100 dark:bg-slate-900/50" : uploaded ? "bg-green-100 dark:bg-green-900/40" : required ? "bg-[var(--ck-role-accent)]/10" : "bg-stone-100 dark:bg-zinc-800"}`}>
        {checking
          ? <Loader2 className="w-4 h-4 text-stone-400 animate-spin" />
          : invalid
            ? <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            : needsRescreen
              ? <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              // Info, not a warning triangle: nothing is wrong with the file.
              : unavailable
                ? <Info className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                : uploaded
                  ? <FileCheck2 className="w-4 h-4 text-green-600 dark:text-green-400" />
                  : <UploadCloud className={`w-4 h-4 ${required ? "text-[var(--ck-role-accent)]" : "text-stone-400"}`} />}
      </div>

      <div className="min-w-0 flex-1">
        <span className="text-sm font-semibold text-stone-700 dark:text-stone-200">
          {label}
          {required
            ? <span className="text-[var(--ck-role-accent)] ml-0.5">*</span>
            : <span className="ml-1.5 text-3xs font-bold uppercase tracking-wide text-stone-400"><UiText>(optional)</UiText></span>}
        </span>
        {checking ? (
          <p className="text-xs text-stone-400 mt-0.5">
            {uploadScreened ? ui("Checking face visibility and photo safety…") : ui("Checking with AI…")}
          </p>
        ) : invalid ? (
          <p className="text-xs text-red-600 dark:text-red-400 font-semibold mt-0.5">
            {screening?.code ? docCopy(screening.code) : (screening?.reason ?? ui("This doesn't look valid — please re-upload."))}
          </p>
        ) : unavailable ? (
          // Previously gated on `uploadScreened`, which is only true for the
          // selfie — so residence and ID proofs matched no branch at all and
          // fell through to the plain "Uploaded <date>" line below, leaving a
          // flagged-looking slot with no explanation. This now covers every
          // document type and shows what the server actually said.
          <>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-semibold mt-0.5">
              <UiText>Couldn&apos;t check this automatically — an admin will review it.</UiText>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {screening?.code
                ? docCopy(screening.code)
                : ui("You can try again, or leave it — it won't block your request.")}
            </p>
          </>
        ) : needsRescreen ? (
          <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold mt-0.5">
            <UiText>This photo was uploaded before we started checking photos. Please re-upload it so we can check it.</UiText>
          </p>
        ) : uploaded && doc ? (
          <p className="text-xs text-green-700 dark:text-green-400 mt-0.5">
            {wt("uploadedAt", { date: serverDate(doc.uploadedAt).toLocaleDateString(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) })}
            {screening?.status === "valid" && (
              uploadScreened
                ? wt("photoAccepted")
                : screening.documentTypeGuess ? wt("aiVerifiedAs", { type: screening.documentTypeGuess }) : wt("aiVerified")
            )}
          </p>
        ) : null}
      </div>

      <input ref={ref} type="file" accept={accept} className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
      {allowCamera && (
        <CameraCaptureDialog
          open={cameraOpen}
          onOpenChange={setCameraOpen}
          onCapture={onUpload}
          onChoosePhoto={() => ref.current?.click()}
        />
      )}
      <div className={`shrink-0 flex gap-1.5 ${allowCamera ? "flex-col sm:flex-row sm:items-center" : "items-center"}`}>
        {uploaded && doc && (
          <button type="button" onClick={onRemove} aria-label={`Remove ${label}`}
            className={`p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors
              ${allowCamera ? "self-end sm:self-auto" : ""}`}>
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
        {allowCamera && (
          <button type="button" onClick={() => setCameraOpen(true)} disabled={uploading}
            aria-label={wt("actionFor", { action: cameraActionLabel, label })}
            className={`text-xs font-bold px-3 py-1.5 rounded-lg border disabled:opacity-50 transition-colors
              whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${actionBorderClass}`}>
            <Camera className="w-3.5 h-3.5" />
            {cameraActionLabel}
          </button>
        )}
        <button type="button" onClick={() => ref.current?.click()} disabled={uploading}
          aria-label={wt("actionFor", { action: pickerActionLabel, label })}
          className={`text-xs font-bold px-3 py-1.5 rounded-lg border disabled:opacity-50 transition-colors
            whitespace-nowrap ${allowCamera ? "inline-flex items-center justify-center gap-1.5" : ""} ${actionBorderClass}`}>
          {/* With two buttons there's no way to tell which one started the
              upload, so a spinner on either would be a guess. Both go disabled
              and the row's "Checking face visibility and photo safety…" line
              carries the progress instead. */}
          {uploading && !allowCamera
            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
            : <>{allowCamera && <Upload className="w-3.5 h-3.5" />}{pickerActionLabel}</>}
        </button>
      </div>
    </div>
  );
}

/** Where a server submit refusal belongs: the step to open and the field to mark red. */
const SUBMIT_FIELD_STEP: Record<string, { step: DoneeRequestStep; key: string }> = {
  title: { step: "need-details", key: "title" },
  documents: { step: "household-situation", key: "documents" },
  requestContext: { step: "household-situation", key: "educationPurpose" },
  status: { step: "review", key: "declarations" },
};

export default function NewRequestPage() {
  // useSearchParams (for ?draftId= resume) requires a Suspense boundary in App Router
  return (
    <Suspense fallback={null}>
      <NewRequestForm />
    </Suspense>
  );
}

const REUSABLE_PROFILE_DOCS: VerificationDocumentType[] = ["GOVT_ID_ANY","RESIDENCE_PROOF","SELFIE_WITH_ID","RATION_CARD","VOTER_ID","BPL_CARD","INCOME_CERT","BANK_PASSBOOK"];

function NewRequestForm() {
  const wt = useTranslations("wizardFlow");
  const docCopy = useDocumentScreeningCopy();
  const stepCopy = useDoneeStepCopy();
  const DECLARATIONS = useDeclarationsCopy();
  const REQUIRED_DOCS = useRequiredDocsCopy();
  const TIER_TAT = useTierTatCopy();
  const TIER_LABELS = useTierLabelsCopy();
  const URGENCIES = useUrgenciesCopy();
  const ui = useUiText();
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const resumeDraftId = searchParams.get("draftId");
  const [needProfile,setNeedProfile] = useState<DoneeNeedProfile | null>(null);
  const [profileError,setProfileError] = useState("");
  const profileLink = "/profile/need-details?next=" + encodeURIComponent("/requests/new" + (resumeDraftId && /^\d+$/.test(resumeDraftId) ? "?draftId=" + resumeDraftId : searchParams.size ? "?" + searchParams.toString() : ""));
  /*
    A 404 means this server has no need-profile endpoint at all, and that must
    open the wizard rather than bar it.

    The frontend shipped ahead of the backend carrying the endpoint, so every
    donee landed on "Could not check your profile" with a Retry that reloads
    into the same 404 — locked out of posting a need by the very feature meant
    to make posting one easier.

    Passing them through is safe: submitRequestDraft() calls
    enforceMandatoryDocuments() and snapshots the profile server-side, so an
    incomplete donee is still stopped at submit. Only the early warning is lost.

    Any other error keeps the blocking screen — a 500 or a dead network leaves
    the profile unknown, and walking someone through the whole wizard to fail at
    the end is worse than telling them now.
  */
  const [profileGateUnsupported, setProfileGateUnsupported] = useState(false);
  useEffect(() => { if (!user || ["NGO", "NGO_PARTNER"].includes(user.role?.toUpperCase() || "")) return; let active = true; getDoneeNeedProfile().then(p => {if(active)setNeedProfile(p);}).catch(e => {if(!active)return; if(e instanceof ApiError && e.status === 404){setProfileGateUnsupported(true);return;} setProfileError(e instanceof Error && e.message && e.message !== "Failed to fetch" ? e.message : "We could not reach CauseKind to check your profile. Please check your connection and try again.");}); return () => {active=false;}; }, [user]);

  const [step, setStep] = useState<DoneeRequestStep>("need-details");
  // +1 forward, -1 back. Drives the card's travel direction so going Back reads
  // as reversing rather than as another forward push.
  const [direction, setDirection] = useState(1);
  const [draftId, setDraftId] = useState<number | null>(null);
  // Optional request video (2026-12-02, team-only). Picking one creates the
  // draft through ensureDraft, like the form's other uploads.
  const [requestPhotos, setRequestPhotos] = useState<RequestMedia[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const videoApi = useOfferVideo(() => ensureDraft(), REQUEST_VIDEO_ENDPOINTS);
  const videoHydratedRef = useRef<number | null>(null);
  useEffect(() => {
    if (draftId == null || videoHydratedRef.current === draftId) return;
    videoHydratedRef.current = draftId;
    void videoApi.hydrate(draftId);
    // videoApi is stable enough for this one-shot per draft id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);
  const [saving, setSaving] = useState(false);
  // Distinct from `saving`: that is "a request is in flight", this is what the
  // donee is told. It has to survive past the request so "Saved" can linger.
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [savingExit, setSavingExit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const reduced = !!useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);

  /** Move to a step and remember which way we travelled, for the transition. */
  const goToStep = useCallback((next: DoneeRequestStep, dir: number) => {
    setDirection(dir);
    setStep(next);
    setFieldErrors({});
  }, []);

  // Step 1 — need details
  const [title, setTitle] = useState("");
  // The home page's "Get help" form links here with ?category=&urgency=.
  const [category, setCategory] = useState<string>(() => CATEGORIES.find((c) => c === searchParams.get("category")) ?? "");
  // "" while the field is being cleared, so backspace can empty it.
  const [quantity, setQuantity] = useState<number | "">(1);
  const [urgency, setUrgency] = useState(() => ["HIGH", "CRITICAL"].find((u) => u === searchParams.get("urgency")) ?? "NORMAL");
  const [description, setDescription] = useState("");
  const [isEmergency, setIsEmergency] = useState(false);
  const [emergencyNature, setEmergencyNature] = useState("");
  const [incidentDate, setIncidentDate] = useState("");

  // Location: a map pin is mandatory (the request's own pin is what matching uses).
  const [countryIso, setCountryIso] = useState("");
  const [stateIso, setStateIso] = useState("");
  const [cityValue, setCityValue] = useState("");
  const [cityFreeText, setCityFreeText] = useState("");
  const [forceFreeTextCity, setForceFreeTextCity] = useState(false);
  const [pincode, setPincode] = useState("");
  /** Optional; saved at the front of the request's city text ("Locality, City, ST, CC"). */
  const [locality, setLocality] = useState("");
  const [addressLine, setAddressLine] = useState("");
  /** "Will you pay the courier charges?" — null until answered. */
  const [paysCourier, setPaysCourier] = useState<boolean | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  /** The latest typed address could not be placed: the pin no longer matches the fields. */
  const [typedFailed, setTypedFailed] = useState(false);
  /** Continue / Save & exit on the location step is waiting for a lookup. */
  const [checkingLocation, setCheckingLocation] = useState(false);
  /** The map is finding the device location or fetching a chosen search result. */
  const [pickerBusy, setPickerBusy] = useState(false);
  /** A typed address is waiting for its debounce or its lookup. */
  const [typedBusy, setTypedBusy] = useState(false);
  /** The donee's profile location: where the map starts when the request has no pin. */
  const [profileCenter, setProfileCenter] = useState<{ lat: number; lng: number } | null>(null);
  const [mapDown, setMapDown] = useState(false);
  /** False while a ?draftId= draft is still loading, so the profile pin can't land first. */
  const [resumeSettled, setResumeSettled] = useState(() => !searchParams.get("draftId"));
  const pinAddress = usePinAddress();
  const { countries: countryOptions, states: stateOptions, cities: cityOptions, dialCodes: dialCodeOptions } = useLocations(countryIso, stateIso);
  const noStateOptions = countryIso !== "" && stateOptions.length === 0;
  const noCityOptions = stateIso !== "" && cityOptions.length === 0;
  const showCityFreeText = noStateOptions || noCityOptions || forceFreeTextCity;

  const tier = mapCategoryToTier(category, isEmergency);
  // Tier lists plus the medical rule (backend TierService.mandatoryDocuments(request)). Emergency medical
  // requests (Tier 4) get the medical slot too, so the emergency flag can't skip it.
  const categoryDocLabel = useCategoryDocLabel();
  const medical = isMedicalCategory(category);
  const mandatoryDocs: VerificationDocumentType[] = medical && !MANDATORY_DOC_TYPES[tier].includes("PROOF_OF_NEED")
    ? [...MANDATORY_DOC_TYPES[tier], "PROOF_OF_NEED"] : MANDATORY_DOC_TYPES[tier];
  const docSlots = [
    ...REQUIRED_DOCS[tier],
    ...(medical && !REQUIRED_DOCS[tier].some((d) => d.type === "PROOF_OF_NEED") ? [{ type: "PROOF_OF_NEED" as VerificationDocumentType, label: "" }] : []),
  ].map((d) => ({ ...d, label: categoryDocLabel(category, d.type, d.label) }));


  // Step 2 — household & situation (RequestVerification form)
  const [verification, setVerification] = useState<Partial<RequestVerification>>({});
  function setV<K extends keyof RequestVerification>(key: K, value: RequestVerification[K]) {
    setVerification((v) => ({ ...v, [key]: value }));
  }

  // Reference contact — dial-code select + per-country digit limit, plus a
  // self-reference guard against the donee's own saved phone (the backend
  // flags SELF_REFERENCE on exact match with donee.phone, so we store the
  // same `+<dialcode><digits>` format registration uses).
  const [userPhone, setUserPhone] = useState("");
  const [refDialCountry, setRefDialCountry] = useState("IN");
  const [refPhone, setRefPhone] = useState("");
  const refMaxLength = PHONE_LENGTHS[refDialCountry] ?? 15;
  const refDialCode = getDialCode(refDialCountry, dialCodeOptions);

  const digitsOnly = (s: string) => s.replace(/\D/g, "");
  const isSelfReference =
    refPhone.length >= 7 && userPhone !== "" &&
    (digitsOnly(userPhone) === digitsOnly(refDialCode + refPhone) ||
      digitsOnly(userPhone).endsWith(refPhone));
  const refComplete = refPhone.length === (PHONE_LENGTHS[refDialCountry] ?? -1);
  const refLiveError = isSelfReference
    ? ui("Reference number cannot be your own phone number — give an independent reference")
    : "";

  // Keep verification.referrerContact in sync in full international format
  useEffect(() => {
    setVerification((v) => ({ ...v, referrerContact: refPhone ? `${refDialCode}${refPhone}` : "" }));
  }, [refPhone, refDialCode]);

  // Education: the evidence follows what the items are for (2026-11-27). Mirrors backend
  // TierService.educationEvidenceGap — keep the two in step.
  const education = (category ?? "").trim().toLowerCase() === "education";
  const educationPurpose: EducationPurpose | null = verification.educationPurpose ?? null;
  const educationSlots: { type: VerificationDocumentType; label: string }[] =
    educationPurpose === "STUDENT" ? [{ type: "PROOF_OF_NEED", label: ui("Student proof: school or college ID, fee receipt, admission letter or this year's marksheet (any one)") }]
    : educationPurpose === "SELF_STUDY" ? [{ type: "PROOF_OF_NEED", label: ui("Exam form or admit card, or a coaching fee receipt (any one)") }]
    : educationPurpose === "COMMUNITY_LIBRARY" ? [
        { type: "OFFICIAL_LETTER", label: ui("Library registration certificate") },
        { type: "SITUATION_PHOTO", label: ui("Photo of the library") },
        { type: "REFERENCE_LETTER", label: ui("Letter from a local authority (sarpanch, ward member, panchayat or school principal)") },
      ]
    : [];
  const slots = education ? [...docSlots.filter((d) => REUSABLE_PROFILE_DOCS.includes(d.type)), ...educationSlots] : docSlots;
  const slotRequired = (t: VerificationDocumentType) =>
    education ? (educationPurpose === "STUDENT" || educationPurpose === "SELF_STUDY") && t === "PROOF_OF_NEED" : mandatoryDocs.includes(t);
  function educationGap(): string | null {
    if (!education) return null;
    if (!educationPurpose) return ui("Tell us what the educational items are for.");
    if (educationPurpose === "STUDENT") return isDocComplete("PROOF_OF_NEED") ? null : ui("Please upload one student proof: school or college ID, fee receipt, admission letter or this year's marksheet.");
    if (educationPurpose === "SELF_STUDY") return isDocComplete("PROOF_OF_NEED") ? null : ui("Please upload your exam form or admit card, or a coaching fee receipt.");
    if (educationPurpose === "COMMUNITY_LIBRARY") {
      return isDocComplete("OFFICIAL_LETTER") || (isDocComplete("SITUATION_PHOTO") && isDocComplete("REFERENCE_LETTER")) ? null
        : ui("Please upload the library's registration certificate, or both a photo of the library and a letter from a local authority.");
    }
    if (!verification.detailedStory?.trim()) return ui("Please explain why the items are needed.");
    if (!verification.referrerName?.trim() || !refComplete) return ui("Please give a reference's name and phone number.");
    if (isSelfReference) return refLiveError;
    if (!verification.referrerContactConsent) return ui("Please confirm we may contact your reference.");
    return null;
  }

  // Default the reference dial country to the GPS-detected country (until the user types)
  useEffect(() => {
    if (countryIso && refPhone === "") setRefDialCountry(countryIso);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryIso]);

  // Step 3 — verification documents
  const [uploadedDocs, setUploadedDocs] = useState<Map<VerificationDocumentType, VerificationDocument>>(new Map());
  const [uploadingDoc, setUploadingDoc] = useState<VerificationDocumentType | null>(null);
  const [docScreening, setDocScreening] = useState<Map<VerificationDocumentType, DocScreening>>(new Map());
  /** A document is uploading or its AI check is running: the evidence step holds Continue until it finishes. */
  const docsBusy = uploadingDoc !== null || [...docScreening.values()].some((d) => d.status === "checking");

  // Step 4
  const [declarations, setDeclarations] = useState<boolean[]>(new Array(DECLARATIONS.length).fill(false));
  // Opt-in, defaults off — see the consent control on step 4.
  const [photoConsent, setPhotoConsent] = useState(false);

  // Fix & Resubmit: the old rejection reason, shown as guidance while editing
  const [rejectionNote, setRejectionNote] = useState<string | null>(null);

  // Resume an existing draft (?draftId=N) — used by "Fix & Resubmit" on rejected
  // requests, which reopens them as drafts. Prefills need details and marks the
  // still-attached documents as uploaded so the donee only redoes what's needed.
  useEffect(() => {
    if (!resumeDraftId || !user || ["NGO", "NGO_PARTNER"].includes(user.role?.toUpperCase() || "")) return;
    const idNum = Number(resumeDraftId);
    if (!Number.isFinite(idNum)) { setResumeSettled(true); return; }
    // The URL gains ?draftId= once this form creates its draft (see ensureDraft);
    // that draft is already on screen, so it must not be reloaded over the edits.
    if (draftId === idNum) return;
    getMyItemRequests()
      .then((list) => {
        const r = list.find((x) => x.id === idNum);
        setResumeSettled(true);
        if (!r || r.status !== "DRAFT") return;
        setDraftId(idNum);
        if (r.title && r.title !== "Draft") setTitle(r.title);
        if (r.category) setCategory(r.category);
        if (r.quantity) setQuantity(r.quantity);
        if (r.urgency) setUrgency(r.urgency);
        if (r.description) setDescription(r.description);
        if (r.pincode) setPincode(r.pincode);
        if (r.latitude != null && r.longitude != null) {
          setGpsCoords({ lat: r.latitude, lng: r.longitude });
        }
        if (r.city) {
          // Saved as "[Locality, ]City, ST, CC". Older requests may hold just a
          // city, which then stays whole in the free-text box.
          const parts = r.city.split(",").map((p) => p.trim()).filter(Boolean);
          const n = parts.length;
          if (n >= 3 && /^[A-Z]{2}$/.test(parts[n - 1])) {
            setCountryIso(parts[n - 1]);
            setStateIso(parts[n - 2]);
            setCityFreeText(parts[n - 3]);
            if (n > 3) setLocality(parts.slice(0, n - 3).join(", "));
          } else {
            setCityFreeText(r.city);
          }
          setForceFreeTextCity(true);
        }
        setIsEmergency(r.isEmergency);
        if (r.emergencyNature) setEmergencyNature(r.emergencyNature);
        if (r.rejectionReason) {
          setRejectionNote(r.rejectionReason);
          // Jump straight to the step the rejection points at — everything else
          // is prefilled and already saved server-side; Back still works.
          setStep(stepForRejection(r.rejectionReason));
        }
        getMyVerificationDocuments(idNum)
          .then((docs) => {
            setUploadedDocs(new Map(docs.map((d) => [d.docType, d])));
            // Restore any persisted AI screening verdict (e.g. Fix & Resubmit reopening
            // a previously-uploaded, already-screened document) without re-calling the AI.
            setDocScreening((prev) => {
              const next = new Map(prev);
              docs.forEach((d) => {
                if (d.aiVerified === null) return;
                next.set(d.docType, {
                  status: d.aiVerified ? "valid" : "invalid",
                  reason: d.aiReason,
                  // Derived, because rows stored before codes existed have none.
                  // Mirrors DocumentScreeningCodes.forOutcome on the server.
                  code: d.aiVerified
                    ? "DOC_LOOKS_VALID"
                    : (d.aiDocumentTypeGuess ? "DOC_WRONG_TYPE" : "DOC_NOT_RECOGNISED"),
                  documentTypeGuess: d.aiDocumentTypeGuess,
                });
              });
              return next;
            });
          })
          .catch(() => {});
        // Never over an answer the donee has just given.
        getMyCourierAnswer(idNum)
          .then((a) => setPaysCourier((prev) => prev ?? a.pays ?? null))
          .catch(() => {});
        // Prefill step 2 (household & situation) with the previously saved answers
        getMyRequestVerificationDetails(idNum)
          .then((v) => {
            if (!v) return;
            if (v.addressLandmark) setAddressLine(v.addressLandmark);
            // Show a saved reference number again (stored as "+<dial><digits>"; India is the default dial code).
            if (v.referrerContact) setRefPhone(v.referrerContact.replace(/^\+91/, "").replace(/\D/g, ""));
            const filled = Object.fromEntries(
              Object.entries(v).filter(([, value]) => value !== null && value !== undefined)
            ) as Partial<RequestVerification>;
            setVerification((prev) => ({ ...prev, ...filled }));
          })
          .catch(() => {});
      })
      .catch(() => setResumeSettled(true));
  }, [resumeDraftId, user]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/login"); return; }
    if (["NGO", "NGO_PARTNER"].includes(user.role?.toUpperCase() || "")) {
      // NGOs post drives: straight to the drive form (old NGO request drafts are read-only).
      router.replace("/ngo/drives/new");
      return;
    }
    getProfile()
      .then((p) => {
        if (p.role !== "DONEE" && p.role !== "ADMIN") {
          toast.error(ui("Access denied. Only Beneficiaries (Donees) can post needs."));
          router.push("/dashboard");
        }
        setUserPhone(p.phone ?? "");
        if (p.addressLandmark) setAddressLine((prev) => prev || p.addressLandmark || "");
        if (p.latitude != null && p.longitude != null) setProfileCenter({ lat: p.latitude, lng: p.longitude });
      })
      .catch(() => {});
  }, [user, authLoading, router, resumeDraftId]);

  /**
   * The donee placed or moved the pin. The address fields follow it (shared
   * lookup); a field the lookup has nothing for keeps what was typed.
   * `onlyEmpty` is for the pin we place from the profile, which must never
   * overwrite anything.
   */
  const handlePin = useCallback((lat: number, lng: number, opts?: { onlyEmpty?: boolean }) => {
    // A pin wins over a typed address: cancel one still waiting, and ignore
    // one in flight.
    typedPending.current = false;
    typedInFlight.current = null;
    setTypedBusy(false);
    setGpsCoords({ lat, lng });
    setTypedFailed(false);
    setFieldErrors((prev) => (prev.gps ? { ...prev, gps: "" } : prev));
    const clearCity = () => { setCityValue(""); setCityFreeText(""); setForceFreeTextCity(false); };
    pinAddress.lookup(lat, lng, (found) => {
      if (opts?.onlyEmpty) {
        // Filling the blanks of a resumed draft: never touch what is there.
        if (found.countryIso && !countryIsoRef.current.trim()) setCountryIso(found.countryIso);
        if (found.stateIso && !stateIsoRef.current.trim()) setStateIso(found.stateIso);
        if (found.city && !cityRef.current.trim()) {
          if (found.cityListed) { setCityValue(found.city); setCityFreeText(""); setForceFreeTextCity(false); }
          else { setCityValue(""); setCityFreeText(found.city); setForceFreeTextCity(true); }
        }
        if (found.pincode && !pincodeRef.current.trim()) setPincode(found.pincode);
        if (found.locality && !localityRef.current.trim()) setLocality(found.locality);
        return;
      }
      // A new spot: a field the lookup could not find is cleared, never left
      // describing the previous spot.
      setCountryIso(found.countryIso ?? "");
      setStateIso(found.stateIso ?? "");
      if (!found.city) clearCity();
      else if (found.cityListed) { setCityValue(found.city); setCityFreeText(""); setForceFreeTextCity(false); }
      else { setCityValue(""); setCityFreeText(found.city); setForceFreeTextCity(true); }
      setPincode(found.pincode ?? "");
      setLocality(found.locality ?? "");
    }, () => {
      // Nothing found at the new spot: the old address no longer applies.
      if (opts?.onlyEmpty) return;
      setCountryIso(""); setStateIso(""); clearCity(); setPincode(""); setLocality("");
    });
  }, [pinAddress.lookup]); // eslint-disable-line react-hooks/exhaustive-deps

  const countryIsoRef = useRef(countryIso); countryIsoRef.current = countryIso;
  const stateIsoRef = useRef(stateIso); stateIsoRef.current = stateIso;
  const cityRef = useRef(""); cityRef.current = showCityFreeText ? cityFreeText : cityValue;
  const pincodeRef = useRef(pincode); pincodeRef.current = pincode;
  const localityRef = useRef(locality); localityRef.current = locality;

  // A resumed draft's saved pin (drafts keep no country/state) fills the blanks
  // once the draft has loaded. With no pin, nothing is dropped: the map opens on
  // the profile location and the donee places the pin. The profile location is
  // no longer shown or edited anywhere, so a silent pin there could be stale.
  const pinSeeded = useRef(false);
  useEffect(() => {
    if (pinSeeded.current || mapDown || !resumeSettled || !gpsCoords) return;
    pinSeeded.current = true;
    if (!countryIso) handlePin(gpsCoords.lat, gpsCoords.lng, { onlyEmpty: true });
  }, [gpsCoords, mapDown, resumeSettled, countryIso, handlePin]);

  // Typed address → pin. `addressTyped` counts only the donee's own edits to
  // the address fields; what a pin lookup fills in never touches it, so a pin
  // can't re-trigger itself. With no map, an address that can't be placed
  // falls back to the profile location; with a map the pin stays put.
  const stateName = stateOptions.find((o) => o.value === stateIso)?.label ?? "";
  const typedCity = showCityFreeText ? cityFreeText : cityValue;
  const [addressTyped, setAddressTyped] = useState(0);
  const typedAddress = () => { setAddressTyped((n) => n + 1); setTypedBusy(true); };
  const typedPending = useRef(false);
  const typedInFlight = useRef<Promise<boolean> | null>(null);
  // Re-assigned every render, so a run always reads what was typed last.
  const runTypedRef = useRef<() => Promise<boolean>>(async () => true);
  runTypedRef.current = () => {
    typedPending.current = false;
    // Nothing to place yet (e.g. the state changed and cleared the city): not a failure.
    if (!typedCity.trim() && !pincode.trim()) { setTypedFailed(false); setTypedBusy(false); return Promise.resolve(true); }
    const run = (async () => {
      const coords = await pinAddress.geocodeTyped(
        { postalcode: pincode.trim(), city: typedCity.trim(), state: stateName, countryCode: countryIso },
        mapDown ? profileCenter : null,
      );
      if (!coords) return false;
      setGpsCoords(coords);
      setFieldErrors((prev) => (prev.gps ? { ...prev, gps: "" } : prev));
      return true;
    })();
    typedInFlight.current = run;
    void run.then((ok) => {
      if (typedInFlight.current !== run) return;
      typedInFlight.current = null;
      setTypedFailed(!ok && !mapDown);
      setTypedBusy(false);
    });
    return run;
  };
  useEffect(() => {
    if (addressTyped === 0) return;
    typedPending.current = true;
    const t = setTimeout(() => { if (typedPending.current) void runTypedRef.current(); }, 1200);
    return () => clearTimeout(t);
  }, [addressTyped]);

  /**
   * Before leaving the location step: run a typed address still waiting for
   * its debounce, then wait for any lookup in flight. False = the latest typed
   * address could not be placed, so the donee stays on the step.
   */
  async function flushLocation(): Promise<boolean> {
    let ok = true;
    if (typedPending.current) ok = await runTypedRef.current();
    else if (typedInFlight.current) ok = await typedInFlight.current;
    await pinAddress.whenIdle();
    return ok || mapDown;
  }

  function buildCityString(): string {
    const c = showCityFreeText ? cityFreeText : cityValue;
    // Commas inside the locality would shift the parts when the draft is read back.
    return [locality.replace(/,/g, " ").trim(), c, stateIso, countryIso].filter(Boolean).join(", ");
  }

  const buildPayload = useCallback((): Partial<UpdateRequestPayload> => ({
    title: title || undefined,
    category: category || undefined,
    quantity: quantity || undefined,
    urgency,
    city: buildCityString() || undefined,
    pincode: pincode || undefined,
    description: description || undefined,
    latitude: gpsCoords?.lat,
    longitude: gpsCoords?.lng,
    isEmergency,
    emergencyNature: isEmergency ? emergencyNature || undefined : undefined,
    incidentDate: isEmergency ? incidentDate || undefined : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [title, category, quantity, urgency, pincode, description, gpsCoords, isEmergency, emergencyNature, incidentDate, cityValue, cityFreeText, stateIso, countryIso, showCityFreeText, locality]);

  async function ensureDraft(): Promise<number> {
    if (!profileGateUnsupported && !needProfile?.complete) throw new Error(ui("Complete your Donee profile before starting a request"));
    if (draftId) return draftId;
    const d = await createItemRequestDraft();
    setDraftId(d.id);
    // A reload now resumes this draft (pin included) instead of starting over.
    router.replace(`/requests/new?draftId=${d.id}`, { scroll: false });
    return d.id;
  }

  /** What is still missing or incomplete on a step. Pure: shows nothing by itself. */
  function stepErrors(s: DoneeRequestStep): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === "need-details") {
      if (!title.trim()) e.title = ui("Title is required");
      if (!category) e.category = ui("Category is required");
      if (!quantity || quantity < 1) e.quantity = ui("Quantity must be at least 1");
      if (!description || description.length < 30) e.description = wt("describeMin", { count: description.length });
      // At least one photo OR video (owner, 2026-12-22), and the donee goes on
      // only once AI screening has passed. The server applies the rule on submit.
      {
        const v = videoApi.video;
        const okPhotos = requestPhotos.filter(photoPassed).length;
        const videoOk = v?.status === "APPROVED" || v?.status === "REVIEW_REQUIRED";
        const videoChecking = videoApi.busy || (!!v && !videoOk && v.status !== "REJECTED" && v.status !== "FAILED");
        if (photoBusy || videoChecking) e.media = ui("Please wait, we are still checking your photo or video");
        else if (!okPhotos && !videoOk) {
          e.media = (v?.status === "REJECTED" || v?.status === "FAILED" || requestPhotos.some(m => m.status === "REJECTED"))
            ? ui("Your photo or video can't be used. Please add another one.")
            : ui("Please add at least one photo or a short video");
        }
      }
      if (isEmergency && !emergencyNature) e.emergencyNature = ui("Select the nature of the emergency");
    }
    if (s === "location") {
      // The whole location is required, not only the pin: a spot the lookup
      // could not describe leaves blanks that the donee fills in.
      const city = showCityFreeText ? cityFreeText : cityValue;
      if (!countryIso) e.countryIso = ui("Choose a country");
      if (!stateIso && !noStateOptions) e.stateIso = ui("Choose a state");
      if (!city.trim()) e.city = ui("City is required");
      const pin = pincode.trim();
      if (!pin) e.pincode = countryIso === "IN" ? ui("Enter the PIN code") : ui("Enter the postal code");
      else if (countryIso === "IN" ? !/^\d{6}$/.test(pin) : !/^[A-Za-z0-9 -]{3,10}$/.test(pin)) {
        e.pincode = countryIso === "IN" ? ui("PIN code must be 6 digits") : ui("Enter a valid postal code");
      }
      if (!gpsCoords) e.gps = mapDown
        ? ui("We couldn't place this address — check the city and PIN code.")
        : ui("Place the pin — search, use your current location, or tap the map");
      if (paysCourier === null) e.courier = ui("Tell us if you will pay the courier charges");
    }
    if (s === "household-situation" && verification.requestingForSomeoneElse && !verification.beneficiaryDetails?.trim()) e.beneficiaryDetails = ui("Describe the person you are requesting for");
    if (s === "household-situation") {
      const eduGap = educationGap();
      if (eduGap) e.educationPurpose = eduGap;
      const missing = (education ? mandatoryDocs.filter((t) => t !== "PROOF_OF_NEED") : mandatoryDocs).filter((t) => !REUSABLE_PROFILE_DOCS.includes(t) && !isDocComplete(t));
      if (missing.length > 0) {
        // Call out an unscreened photo specifically — "1 document still missing"
        // is baffling when the donee can plainly see a photo sitting there.
        const photoPending = missing.includes("SELFIE_WITH_ID") && uploadedDocs.has("SELFIE_WITH_ID");
        e.documents = photoPending && missing.length === 1
          ? ui("Your photo hasn't passed our photo check yet — please re-upload a clear photo of yourself")
          : wt("docsMissing", { count: missing.length });
      }
    }
    if (s === "review") {
      if (!declarations.every(Boolean)) e.declarations = ui("All declarations must be accepted");
    }
    return e;
  }

  /** Shows the step's errors in red and moves to the first one. True when nothing is missing. */
  function validateStep(s: DoneeRequestStep): boolean {
    const e = stepErrors(s);
    setFieldErrors(e);
    const first = Object.keys(e)[0];
    if (first) requestAnimationFrame(() => focusField(first));
    return !first;
  }

  /** Steps whose fields live on the request itself (saved by the draft PATCH). */
  const savesRequestDraft = step === "need-details" || step === "location";

  // Leaving the location step waits for the lookups first, then proceeds on the
  // next render, so the save reads the pin and fields the lookups just set.
  const [proceedAfterFlush, setProceedAfterFlush] = useState<null | "next" | "exit">(null);
  async function settleLocationThen(then: "next" | "exit") {
    setCheckingLocation(true);
    try {
      if (!(await flushLocation())) { toast.error(ui("Please fix the highlighted fields")); return; }
      setProceedAfterFlush(then);
    } finally {
      setCheckingLocation(false);
    }
  }
  useEffect(() => {
    if (!proceedAfterFlush) return;
    const then = proceedAfterFlush;
    setProceedAfterFlush(null);
    void (then === "next" ? proceedNext() : proceedSaveExit());
  }, [proceedAfterFlush]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The location step is working out a new location: Continue is held until its fields are filled. */
  const locationBusy = step === "location" && (pickerBusy || pinAddress.running || typedBusy);

  async function handleNext() {
    if (locationBusy) return;
    if (step === "location") return settleLocationThen("next");
    return proceedNext();
  }

  /** Saves what the location step owns besides the draft fields. Nothing to save until answered. */
  async function saveCourierAnswer(id: number) {
    if (step === "location" && paysCourier !== null) await saveMyCourierAnswer(id, paysCourier);
  }

  async function proceedNext() {
    if (step === "household-situation" && docsBusy) return;
    if (!validateStep(step)) { toast.error(ui("Please fix the highlighted fields")); return; }
    setSaving(true);
    setSaveStatus("saving");
    try {
      const id = await ensureDraft();
      if (savesRequestDraft) {
        await updateItemRequestDraft(id, buildPayload());
      }
      await saveCourierAnswer(id);
      if (step === "location" && addressLine.trim()) {
        await saveRequestVerificationDetails(id, { ...verification, addressLandmark: addressLine.trim() });
      }
      if (step === "household-situation") {
        await saveRequestVerificationDetails(id, verification);
      }
      setSaveStatus("saved");
      const i = doneeStepIndex(step);
      goToStep(DONEE_REQUEST_STEPS[Math.min(i + 1, DONEE_REQUEST_STEPS.length - 1)], 1);
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    } catch (e) {
      setSaveStatus("error");
      toast.error(e instanceof Error ? e.message : ui("Could not save — please try again"));
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    const i = doneeStepIndex(step);
    goToStep(DONEE_REQUEST_STEPS[Math.max(i - 1, 0)], -1);
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }

  /**
   * Save & exit. Persists whatever the current step owns before leaving, so
   * "continue later from Dashboard" is a promise the flow actually keeps —
   * previously this was a bare Link and anything typed on the open step was
   * silently lost.
   *
   * <p>Deliberately does not validate: exiting is not submitting, and refusing
   * to save a half-filled step is exactly the wrong response to "I'll finish
   * this later".
   */
  async function handleSaveExit() {
    if (step === "location") return settleLocationThen("exit");
    return proceedSaveExit();
  }

  async function proceedSaveExit() {
    setSavingExit(true);
    setSaveStatus("saving");
    try {
      const id = await ensureDraft();
      if (savesRequestDraft) await updateItemRequestDraft(id, buildPayload());
      await saveCourierAnswer(id);
      if (step === "household-situation") await saveRequestVerificationDetails(id, verification);
      setSaveStatus("saved");
      router.push("/dashboard");
    } catch (e) {
      setSaveStatus("error");
      toast.error(e instanceof Error ? e.message : ui("Could not save your draft — please try again"));
    } finally {
      setSavingExit(false);
    }
  }

  /** Retry for the save chip — re-runs the current step's save, nothing else. */
  async function retrySave() {
    setSaveStatus("saving");
    try {
      const id = await ensureDraft();
      if (savesRequestDraft) await updateItemRequestDraft(id, buildPayload());
      await saveCourierAnswer(id);
      if (step === "household-situation") await saveRequestVerificationDetails(id, verification);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  }

  /**
   * Whether a document counts toward the "required to submit" tally.
   *
   * For most types, uploaded == done. The donee photo additionally has to have
   * PASSED screening: a rejected or not-yet-checked photo must never advance the
   * counter, or the donee would be told they're finished and then be blocked at
   * submit by the server-side gate in ItemRequestService.enforceMandatoryDocuments.
   */
  function isDocComplete(docType: VerificationDocumentType): boolean {
    const doc = uploadedDocs.get(docType);
    if (!doc) return false;
    if (!UPLOAD_SCREENED_DOC_TYPES.includes(docType)) return true;
    // On a resumed draft there is no in-memory screening state, so fall back to
    // the persisted verdict — only a genuinely accepted photo restores as done.
    const screening = docScreening.get(docType);
    if (screening) return screening.status === "valid";
    return doc.aiVerified === true;
  }

  async function handleDocUpload(docType: VerificationDocumentType, file: File) {
    if (!draftId) return;
    const uploadScreened = UPLOAD_SCREENED_DOC_TYPES.includes(docType);
    setUploadingDoc(docType);
    // For the donee photo the screening happens inside this same request, so show
    // the screening state up front rather than a generic "uploading".
    if (uploadScreened) {
      setDocScreening((prev) => new Map(prev).set(docType, { status: "checking", reason: null, code: null, documentTypeGuess: null }));
    }
    try {
      // Gallery photos off a phone routinely exceed the server's 10MB per-file
      // limit. Shrink first so screening sees the same bytes that get stored.
      const toUpload = await compressImageIfNeeded(file);
      const doc = await uploadVerificationDocument(draftId, docType, toUpload);
      setUploadedDocs((prev) => new Map(prev).set(docType, doc));
      if (uploadScreened) {
        // A stored photo has already passed screening server-side — the backend
        // refuses to persist a failing one, so there is nothing left to check.
        setDocScreening((prev) => new Map(prev).set(docType, { status: "valid", reason: null, code: "DOC_LOOKS_VALID", documentTypeGuess: null }));
        toast.success(ui("Photo accepted"));
      } else {
        toast.success(ui("Document uploaded"));
        if (AI_SCREENED_DOC_TYPES.includes(docType)) screenDocument(docType, doc.url, doc.id);
      }
    } catch (e) {
      const err = e as DocUploadError;
      if (err.code === "FILE_TOO_LARGE") {
        // Too big is not a screening verdict, so drop the "checking" state
        // instead of leaving a spinner up or implying the photo was rejected.
        if (uploadScreened) {
          setDocScreening((prev) => { const next = new Map(prev); next.delete(docType); return next; });
        }
        toast.error(err.message);
      } else if (uploadScreened) {
        // An outage must never read as "your photo is bad". Note the existing
        // uploadedDocs entry is deliberately left alone: a failed replacement
        // keeps whatever previously accepted photo the donee already had.
        setDocScreening((prev) => new Map(prev).set(docType, {
          status: err.retryable ? "unavailable" : "invalid",
          reason: err.retryable ? null : (err.message || null),
          // No code on the non-retryable branch on purpose: this is our own
          // upload error ("file too large" and friends), which is specific and
          // worth showing. Only model-authored prose needs replacing.
          code: err.retryable ? "DOC_SCREENING_UNAVAILABLE" : null,
          documentTypeGuess: null,
        }));
        toast.error(err.retryable
          ? ui("We couldn't check your photo just now — please try again in a moment")
          : ui("Photo not accepted — see the note below"));
      } else {
        toast.error(ui("Upload failed — please try again"));
      }
    } finally {
      setUploadingDoc(null);
    }
  }

  async function handleDocRemove(docType: VerificationDocumentType) {
    const doc = uploadedDocs.get(docType);
    if (!draftId || !doc) return;
    try {
      await deleteVerificationDocument(draftId, doc.id);
      setUploadedDocs((prev) => { const next = new Map(prev); next.delete(docType); return next; });
      setDocScreening((prev) => { const next = new Map(prev); next.delete(docType); return next; });
      toast.success(ui("Document removed"));
    } catch {
      toast.error(ui("Couldn't remove document — please try again"));
    }
  }

  // Fires the moment upload finishes, so the donee finds out right away if a
  // document doesn't look right instead of waiting for admin review days later.
  // Non-blocking by design (see IdProofVisionService/ResidenceProofVisionService
  // doc comments) — an "invalid" verdict is a strong, immediate warning to
  // re-upload, but a human admin always makes the final call.
  async function screenDocument(docType: VerificationDocumentType, documentUrl: string, documentId: number) {
    setDocScreening((prev) => new Map(prev).set(docType, { status: "checking", reason: null, code: null, documentTypeGuess: null }));
    try {
      if (docType === "RESIDENCE_PROOF") {
        const r = await analyzeResidenceProof(documentUrl, documentId);
        applyScreeningResult(docType, r.aiAvailable, r.looksLikeResidenceProof, r.documentTypeGuess, r.code);
      } else if (docType === "GOVT_ID_ANY") {
        const r = await analyzeIdProof(documentUrl, documentId);
        applyScreeningResult(docType, r.aiAvailable, r.looksLikeValidIdProof, r.documentTypeGuess, r.code);
      }
    } catch (e) {
      // Keep the message. Writing `null` here meant a transport failure, a 500
      // and an unreachable backend were all indistinguishable to the donee —
      // and with the reason line now rendered, this is the text they read.
      setDocScreening((prev) => new Map(prev).set(docType, {
        status: "unavailable",
        // Kept for diagnostics; no longer what the donee reads.
        reason: e instanceof Error && e.message ? e.message : null,
        code: "DOC_SCREENING_UNAVAILABLE",
        documentTypeGuess: null,
      }));
    }
  }

  /**
   * Record a screening verdict.
   *
   * <p>No `reason` parameter: the server no longer sends the model's sentence,
   * and `DocScreening.reason` is now reserved for OUR own upload errors, which
   * are specific and worth showing. Mixing the two is what let provider prose
   * reach a donee in the first place.
   */
  function applyScreeningResult(
    docType: VerificationDocumentType, aiAvailable: boolean, looksValid: boolean | null,
    documentTypeGuess: string | null, code: string | null
  ) {
    const status: DocScreening["status"] =
      !aiAvailable || looksValid === null ? "unavailable" : looksValid ? "valid" : "invalid";
    setDocScreening((prev) => new Map(prev).set(docType, { status, reason: null, code, documentTypeGuess }));
    if (status === "invalid") {
      // The toast said the same thing as the inline line and then appended the
      // model's sentence, so a donee could be shown two different descriptions
      // of one document. Both now come from the same code.
      toast.error(docCopy(code));
    }
  }

  /** Opens a step with its missing fields marked in red, scrolled to the first one. */
  function showStepErrors(s: DoneeRequestStep, e: Record<string, string>) {
    if (s !== step) goToStep(s, -1);
    // goToStep clears errors; set them after it so they survive the step change.
    setTimeout(() => {
      setFieldErrors(e);
      const first = Object.keys(e)[0];
      if (first) requestAnimationFrame(() => focusField(first));
    }, 0);
  }

  async function handleSubmit() {
    for (const s of DONEE_REQUEST_STEPS) {
      const e = stepErrors(s);
      if (Object.keys(e).length > 0) {
        showStepErrors(s, e);
        toast.error(ui("Something is missing or incomplete. Please fill the part marked in red."));
        return;
      }
    }
    if (!draftId) return;
    // Fix & Resubmit can open past the location step, so an older draft may never have been asked.
    if (paysCourier === null) {
      goToStep("location", -1);
      setFieldErrors({ courier: ui("Tell us if you will pay the courier charges") });
      toast.error(ui("Please fix the highlighted fields"));
      return;
    }
    setSubmitting(true);
    try {
      // Record consent before submitting. A failure here must not block the
      // request — the safe default is "not consented", which is also what the
      // backend already holds, so the request simply goes through without the
      // photo being shared rather than failing outright.
      try {
        await setDoneePhotoConsent(draftId, photoConsent);
      } catch {
        if (photoConsent) toast.error(ui("Couldn't save your photo-sharing choice — your photo stays private for now"));
      }
      await submitItemRequestDraft(draftId);
      // Latches the nav button into its confirmed state for the moment before
      // the route changes, so the last thing seen is success rather than a
      // spinner blinking out.
      setSubmitted(true);
      trackRequestItem();
      toast.success(ui("Your request has been submitted for verification!"));
      router.push("/dashboard");
    } catch (e) {
      const fe = (e as { data?: { fieldErrors?: { field?: string; message?: string }[] } })?.data?.fieldErrors;
      const hit = Array.isArray(fe) ? fe.find((x) => x?.field && x?.message) : undefined;
      const target = hit?.field ? SUBMIT_FIELD_STEP[hit.field] : undefined;
      if (hit?.message && target) {
        // The server sends a fixed plain sentence per field, never user data.
        showStepErrors(target.step, { [target.key]: hit.message });
        toast.error(hit.message);
      } else {
        toast.error(ui("Submission failed. Please check your details and try again."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading || !user) return null;
  if (["NGO", "NGO_PARTNER"].includes(user.role?.toUpperCase() || "")) return <p role="status" className="p-8"><UiText>Opening your organization’s request form…</UiText></p>;

  if (!profileGateUnsupported && !needProfile?.complete) return <div className="mx-auto max-w-xl px-5 py-16"><h1 className="text-2xl font-bold text-[#1e3a60] dark:text-blue-200">{profileError ? ui("Could not check your profile") : !needProfile ? ui("Checking your profile…") : ui("Complete your profile first")}</h1><p className="mt-3 text-sm text-slate-500">{profileError || ui("Save your household details and identity documents once in your profile. You can then request items without entering them again.")}</p>{needProfile && <Link href={profileLink} className="mt-6 inline-flex rounded-lg bg-[#1e3a60] px-5 py-3 text-sm font-bold text-white"><UiText>Complete profile →</UiText></Link>}{profileError && <button onClick={() => window.location.reload()} className="mt-5 underline"><UiText>Retry</UiText></button>}</div>;

  // ── Step 1: Need Details ─────────────────────────────────────────────────
  const step1 = (
    <div className="space-y-6">
      <div className="rounded-xl border border-blue-100 bg-[#eef4fc] p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-800/60">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#1e3a60] dark:text-blue-200">
          <span className="size-2.5 rounded-full bg-[#1e3a60] dark:bg-blue-200" aria-hidden /> <UiText>Before you start</UiText>
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-stone-600 dark:text-stone-300">
          <UiText>We already have your family details and ID from your profile, so you don't need to add them again.</UiText>{" "}
          <UiText>Only our team can see your documents.</UiText>
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
          <UiText>You can save and come back later. Nothing is sent until you finish.</UiText>
        </p>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="request-parameters-heading">
            <h3 id="request-parameters-heading" className="mb-4 text-[11px] font-bold uppercase tracking-wide text-[#1e3a60] dark:text-blue-200"><UiText>1. What you need</UiText></h3>
            <WizardField label={ui("What do you need?")} required error={fieldErrors.title}>
        {({ id, describedBy, invalid }) => (
          <Input id={id} name="title" aria-describedby={describedBy} aria-invalid={invalid}
            placeholder={ui("e.g. Wheelchair for elderly family member")} value={title} onChange={(e) => setTitle(e.target.value)}
            className={invalid ? "border-[var(--ck-role-accent)]" : ""} />
        )}
      </WizardField>

      <div className="grid grid-cols-2 gap-4 sm:gap-5">
        <WizardField label={ui("Type of item")} required error={fieldErrors.category}>
          {({ id, describedBy, invalid }) => (
            <Select value={category} onValueChange={setCategory}>
              {/* data-field on the trigger, not the Root: the trigger is the
                  focusable node, and Radix's Root renders nothing focusable. */}
              <SelectTrigger id={id} data-field="category" aria-describedby={describedBy} aria-invalid={invalid}
                className={`h-11 ${invalid ? "border-[var(--ck-role-accent)]" : ""}`}>
                <SelectValue placeholder={ui("Pick one")} />
              </SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}><CategoryName id={c} /></SelectItem>)}</SelectContent>
            </Select>
          )}
        </WizardField>
        <WizardField label={ui("How many?")} required error={fieldErrors.quantity}>
          {({ id, describedBy, invalid }) => (
            <Input id={id} name="quantity" type="number" min={1} aria-describedby={describedBy} aria-invalid={invalid}
              value={quantity} onChange={(e) => setQuantity(e.target.value === "" ? "" : Number(e.target.value))} className="h-11" />
          )}
        </WizardField>
      </div>
          </section>
          <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900" aria-labelledby="impact-story-heading">
            <h3 id="impact-story-heading" className="mb-4 text-[11px] font-bold uppercase tracking-wide text-[#1e3a60] dark:text-blue-200"><UiText>2. Why you need it</UiText></h3>
            <WizardField label={ui("Why do you need it?")} required error={fieldErrors.description}
        hint={wt("descriptionHint", { count: description.length })}>
        {({ id, describedBy, invalid }) => (
          <Textarea id={id} name="description" rows={7} aria-describedby={describedBy} aria-invalid={invalid}
            placeholder={ui("e.g. My father is 68. After a stroke last month he cannot walk on his own. A wheelchair would help him move around the house safely.")}
              value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000}
              className={`placeholder:text-xs ${invalid ? "border-[var(--ck-role-accent)]" : ""}`} />
        )}
      </WizardField>
          </section>
        </div>
        <div className="min-w-0 space-y-5">
          <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="urgency-heading">
            <h3 id="urgency-heading" className="mb-4 text-[11px] font-bold uppercase tracking-wide text-[#1e3a60] dark:text-blue-200"><UiText>3. How soon do you need it?</UiText></h3>
            <fieldset className="space-y-1">
        <legend className="sr-only"><UiText>How soon do you need it?</UiText></legend>
        {/* Design 4 (owner pick, 2026-12-02): what each level means, in plain
            words. Same NORMAL / HIGH / CRITICAL values as before. */}
        <div className="flex flex-col gap-2">
          {URGENCIES.map((u) => (
            <button key={u.value} type="button" onClick={() => setUrgency(u.value)}
              aria-pressed={urgency === u.value}
              className={`rounded-xl px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e3a60] ${urgency === u.value ? "border-2 border-[#1e3a60] bg-[#eef4fc] dark:border-blue-300 dark:bg-slate-800" : "border border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"}`}>
              <span className="block text-sm font-bold text-stone-900 dark:text-stone-100">{u.label}</span>
              <span className="mt-0.5 block text-xs text-stone-500 dark:text-stone-400">{u.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {/* Live tier preview */}
      {category && (
        <div className="rounded-xl sm:rounded-2xl bg-[#1e3a60]/8 border border-[#1e3a60]/20 p-3 sm:p-4 flex items-start gap-3">
          <Shield className="w-4 h-4 text-[#1e3a60] dark:text-blue-200 mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-bold text-[#1e3a60] dark:text-blue-200">{TIER_LABELS[tier]}</p>
            <p className="text-xs text-stone-500 mt-0.5">{wt("tierTatProfileDocs", { tat: TIER_TAT[tier] })}</p>
          </div>
        </div>
      )}
            <div className="rounded-lg border border-red-200 bg-red-50/60 p-3 space-y-3 dark:border-red-900 dark:bg-red-950/20">
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={isEmergency} onChange={(e) => setIsEmergency(e.target.checked)} className="size-4 shrink-0 accent-red-600" />
          <span className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-red-500" /> <UiText>Something terrible just happened, like a flood, fire, accident, or losing your home</UiText>
          </span>
        </label>
        {isEmergency && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-1">
            <WizardField label={ui("What happened?")} required error={fieldErrors.emergencyNature}>
              {({ id, describedBy, invalid }) => (
                <Select value={emergencyNature} onValueChange={setEmergencyNature}>
                  <SelectTrigger id={id} data-field="emergencyNature" aria-describedby={describedBy} aria-invalid={invalid} className="h-11">
                    <SelectValue placeholder={ui("Select")} />
                  </SelectTrigger>
                  <SelectContent>{EMERGENCY_NATURES.map((n) => <SelectItem key={n} value={n}>{n.charAt(0) + n.slice(1).toLowerCase()}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </WizardField>
            <WizardField label={ui("When did it happen?")}>
              {({ id, describedBy }) => (
                <Input id={id} name="incidentDate" type="date" aria-describedby={describedBy}
                  value={incidentDate} onChange={(e) => setIncidentDate(e.target.value)}
                  max={new Date().toISOString().split("T")[0]} className="h-11" />
              )}
            </WizardField>
          </div>
        )}
      </div>
          </section>
        </div>
      </div>
      <RequestMediaSection
        draftId={draftId}
        ensureDraft={ensureDraft}
        mediaError={fieldErrors.media}
        onPhotosChange={setRequestPhotos}
        onPhotoBusyChange={setPhotoBusy}
        video={videoApi}
        onPickVideo={file => void videoApi.upload(file)}
        onRemoveVideo={() => void videoApi.remove()}
      />
    </div>
  );

  // ── Step 2: Location ──────────────────────────────────────────────────────
  // Search, "Use my current location" and the map all move the pin and fill
  // the fields (handlePin); typing the address moves the pin (typedAddress).
  const stepLocation = (
    <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900" aria-label={ui("Location details")}>
      <div className="space-y-4">
        <div role="note" className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/90 p-4 text-xs sm:text-sm text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
          <Info className="mt-0.5 size-4 sm:size-5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
          <div className="space-y-1">
            <p className="font-bold text-blue-950 dark:text-blue-100">
              <UiText>Please provide your complete home delivery address</UiText>
            </p>
            <p className="leading-relaxed text-blue-800/90 dark:text-blue-200/90">
              <UiText>
                It is necessary to enter your accurate home address (including house/flat number, building, street, and area). If a donor chooses to purchase and deliver items directly to you or arrange shipment, this address will be used so the delivery reaches you safely.
              </UiText>
            </p>
          </div>
        </div>
        {/* `data-field="gps"` is the error summary's target: the map has no input
            to focus, so this wrapper is the landing point. */}
        <div data-field="gps" tabIndex={-1} aria-describedby={fieldErrors.gps ? "gps-error" : undefined} className="space-y-2 outline-none">
          <LocationPinPicker
            tone="donee" pin={gpsCoords} fallbackCenter={profileCenter}
            onPick={(lat, lng) => handlePin(lat, lng)} onUnavailable={() => setMapDown(true)} onBusyChange={setPickerBusy}
            showSearch showLocateButton height={300}
            hint={pinAddress.running ? null : undefined}
          />
          {pinAddress.running && (
            <p role="status" className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> <UiText>Looking up the address…</UiText>
            </p>
          )}
          {pinAddress.error && !pinAddress.running && (
            <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">{pinAddress.error}</p>
          )}
          {fieldErrors.gps && <p id="gps-error" role="alert" className="text-xs text-[var(--ck-role-accent)] font-semibold">{fieldErrors.gps}</p>}
          {typedFailed && !fieldErrors.gps && !pinAddress.error && <p role="alert" className="text-xs text-[var(--ck-role-accent)] font-semibold"><UiText>We couldn&apos;t place this address. Drop the pin on the map to continue.</UiText></p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="country" className="text-xs font-bold text-stone-700 dark:text-stone-200"><UiText>Country</UiText><span className="ml-0.5 text-[var(--ck-role-accent)]" aria-hidden>*</span><span className="sr-only"> <UiText>(required)</UiText></span></label>
            <div data-field="countryIso" tabIndex={-1} className="outline-none">
            <SearchableSelect id="country" options={countryOptions} value={countryIso}
              onChange={(iso) => { setCountryIso(iso); setStateIso(""); setCityValue(""); setCityFreeText(""); setForceFreeTextCity(false); typedAddress(); }}
              placeholder={ui("Select country")} searchPlaceholder="Search…" />
            </div>
            {fieldErrors.countryIso && <p role="alert" className="text-xs text-[var(--ck-role-accent)] font-semibold">{fieldErrors.countryIso}</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="state" className="text-xs font-bold text-stone-700 dark:text-stone-200"><UiText>State</UiText><span className="ml-0.5 text-[var(--ck-role-accent)]" aria-hidden>*</span><span className="sr-only"> <UiText>(required)</UiText></span></label>
            {noStateOptions ? <p className="text-xs text-stone-400 italic py-2"><UiText>No states listed</UiText></p> : (
              <div data-field="stateIso" tabIndex={-1} className="outline-none">
              <SearchableSelect id="state" options={stateOptions} value={stateIso}
                onChange={(iso) => { setStateIso(iso); setCityValue(""); setCityFreeText(""); setForceFreeTextCity(false); typedAddress(); }}
                placeholder={ui("Select state")} disabled={!countryIso} searchPlaceholder="Search…" />
              </div>
            )}
            {fieldErrors.stateIso && <p role="alert" className="text-xs text-[var(--ck-role-accent)] font-semibold">{fieldErrors.stateIso}</p>}
          </div>
          <div className="space-y-1">
            <label htmlFor="city" className="text-xs font-bold text-stone-700 dark:text-stone-200"><UiText>City</UiText><span className="ml-0.5 text-[var(--ck-role-accent)]" aria-hidden>*</span><span className="sr-only"> <UiText>(required)</UiText></span></label>
            {/* Both branches carry data-field="city": which one renders depends
                on whether the country has a city list, and the summary link has
                to work either way. */}
            {showCityFreeText ? (
              <Input id="city" placeholder={ui("Enter city")} data-field="city" value={cityFreeText}
                aria-describedby={fieldErrors.city ? "city-error" : undefined}
                aria-invalid={!!fieldErrors.city}
                onChange={(e) => { setCityFreeText(e.target.value); typedAddress(); }}
                className={fieldErrors.city ? "border-[var(--ck-role-accent)]" : ""} />
            ) : (
              // SearchableSelect takes a fixed prop list with no rest spread, so
              // `data-field` cannot go on it. `tabIndex={-1}` makes the wrapper
              // programmatically focusable — focus() and scrollIntoView both
              // work, and it stays out of the Tab order.
              <div data-field="city" tabIndex={-1} className="outline-none">
                <SearchableSelect id="city" options={cityOptions} value={cityValue} onChange={(v) => { setCityValue(v); typedAddress(); }}
                  placeholder={ui("Select city")} disabled={!stateIso && !noStateOptions} searchPlaceholder="Search…" />
              </div>
            )}
            {fieldErrors.city && <p id="city-error" role="alert" className="text-xs text-[var(--ck-role-accent)] font-semibold">{fieldErrors.city}</p>}
          </div>
          <div className="col-span-2 space-y-1">
            <label htmlFor="addressLine" className="text-xs font-bold text-stone-700 dark:text-stone-200">
              <UiText>House / Flat / Building and Street</UiText>
              <span className="ml-1 text-xs font-normal text-stone-500 dark:text-stone-400"><UiText>(for direct deliveries)</UiText></span>
            </label>
            <Input
              id="addressLine"
              name="addressLine"
              placeholder={ui("e.g. Flat 12, Shanti Apartments, Station Road")}
              value={addressLine}
              maxLength={200}
              onChange={(e) => {
                setAddressLine(e.target.value);
                setV("addressLandmark", e.target.value);
              }}
              className="h-11 w-full"
            />
          </div>
          <WizardField label={ui("Locality")} hint={ui("Optional — area or neighbourhood")}>
            {({ id, describedBy }) => (
              <Input id={id} name="locality" aria-describedby={describedBy} placeholder={ui("e.g. Kandivali East")}
                value={locality} onChange={(e) => setLocality(e.target.value)} maxLength={80} className="h-11 w-full" />
            )}
          </WizardField>
          <WizardField label={ui("PIN Code")} required error={fieldErrors.pincode}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="pincode" aria-describedby={describedBy} aria-invalid={invalid} placeholder="e.g. 411001"
                value={pincode} onChange={(e) => { setPincode(e.target.value); typedAddress(); }} maxLength={10} className="h-11 w-full" />
            )}
          </WizardField>
        </div>
        <CourierQuestion value={paysCourier} error={fieldErrors.courier}
          onChange={(v) => { setPaysCourier(v); setFieldErrors((prev) => ({ ...prev, courier: "" })); }} />
      </div>
    </section>
  );

  const isDetailsLayout = step === "need-details" || step === "location" || step === "household-situation";

  const step2 = (
    <div className="space-y-5">
      <fieldset className="space-y-3"><legend className="text-sm font-bold"><UiText>Who is this request for?</UiText></legend><div className="flex flex-wrap gap-4">{[{value:false,label:ui("Myself")},{value:true,label:ui("Someone else")}].map(o => <label key={o.label} className="flex items-center gap-2 text-sm"><input type="radio" name="beneficiary" checked={Boolean(verification.requestingForSomeoneElse) === o.value} onChange={() => setVerification(v => ({...v, requestingForSomeoneElse:o.value, beneficiaryDetails:"",reasonCannotBuy:"",detailedStory:""}))} />{o.label}</label>)}</div></fieldset>
      {verification.requestingForSomeoneElse && <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <WizardField label={ui("Who is this item for, and what is their situation?")} required error={fieldErrors.beneficiaryDetails}>{({id,describedBy,invalid}) => <Textarea id={id} name="beneficiaryDetails" aria-describedby={describedBy} aria-invalid={invalid} value={verification.beneficiaryDetails || ""} maxLength={500} onChange={e => setV("beneficiaryDetails",e.target.value)} />}</WizardField>
        <WizardField label={ui("Why can they not buy this item?")}>{({id}) => <Textarea id={id} value={verification.reasonCannotBuy || ""} maxLength={10000} onChange={e => setV("reasonCannotBuy",e.target.value)} />}</WizardField>
        <WizardField label={ui("Additional details about this person's need")}>{({id}) => <Textarea id={id} value={verification.detailedStory || ""} maxLength={10000} onChange={e => setV("detailedStory",e.target.value)} />}</WizardField>
      </div>}
      {isEmergency && <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:bg-slate-900"><h3 className="font-bold"><UiText>This emergency</UiText></h3><WizardField label={ui("People affected")}>{({id}) => <Input id={id} type="number" min={1} value={verification.peopleAffected ?? ""} onChange={e => setV("peopleAffected",Number(e.target.value))} />}</WizardField><WizardField label={ui("What was lost or damaged?")}>{({id}) => <Textarea id={id} value={verification.lostDamagedDescription || ""} onChange={e => setV("lostDamagedDescription",e.target.value)} />}</WizardField><WizardField label={ui("Priority items needed")}>{({id}) => <Textarea id={id} value={verification.priorityItems || ""} onChange={e => setV("priorityItems",e.target.value)} />}</WizardField></div>}
    </div>
  );

  // ── Step 4: Declarations ──────────────────────────────────────────────────
  /**
   * Which steps may be jumped to from the progress rail.
   *
   * <p>Only backwards. Forward jumps would skip the per-step save in
   * `handleNext` — the draft PATCH after step one, the verification PATCH after
   * step two — so the donee could reach Declarations with nothing persisted and
   * submit a request the server has never seen the details of.
   */
  const educationBlock = (
    <div data-field="educationPurpose" tabIndex={-1} className={`space-y-3 rounded-lg outline-none ${fieldErrors.educationPurpose ? "border-2 border-red-500 p-3" : ""}`}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold"><UiText>What are these educational items for?</UiText> <span className="text-red-600">*</span></legend>
        {([
          ["STUDENT", ui("Studies: I or my child am a student")],
          ["COMMUNITY_LIBRARY", ui("A community library or study centre")],
          ["SELF_STUDY", ui("Self-study or a competitive exam")],
          ["NO_DOCUMENTS", ui("I don't have any of these documents")],
        ] as [EducationPurpose, string][]).map(([value, label]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input type="radio" name="educationPurpose" checked={educationPurpose === value} onChange={() => setV("educationPurpose", value)} />{label}
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-slate-500"><UiText>Asking for a registered NGO, trust or school? Please request from an NGO account instead.</UiText></p>
      {educationPurpose === "COMMUNITY_LIBRARY" && <p className="text-sm text-slate-600"><UiText>Upload the registration certificate, or both a photo of the library and a letter from a local authority.</UiText></p>}
      {educationPurpose === "NO_DOCUMENTS" && <div className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
        <p className="text-sm text-slate-600"><UiText>That's okay. Our team will review your request personally and may call your reference.</UiText></p>
        <WizardField label={ui("Why are these items needed?")} required>{({id}) => <Textarea id={id} value={verification.detailedStory || ""} maxLength={10000} onChange={e => setV("detailedStory", e.target.value)} />}</WizardField>
        <WizardField label={ui("Reference's name (teacher, sarpanch or social worker)")} required>{({id}) => <Input id={id} value={verification.referrerName || ""} maxLength={150} onChange={e => setV("referrerName", e.target.value)} />}</WizardField>
        <WizardField label={ui("Reference's phone number")} required error={refLiveError || undefined}>{({id}) => (
          <div className="flex items-center gap-2"><span className="text-sm text-slate-500">{refDialCode}</span>
            <Input id={id} inputMode="numeric" value={refPhone} maxLength={refMaxLength} onChange={e => setRefPhone(e.target.value.replace(/\D/g, ""))} /></div>
        )}</WizardField>
        <p className="text-xs text-slate-500"><UiText>Only our review team sees this number. It is never shown publicly.</UiText></p>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={Boolean(verification.referrerContactConsent)} onChange={e => setV("referrerContactConsent", e.target.checked)} />
          <UiText>I agree that CauseKind may contact this person to confirm my need.</UiText>
        </label>
      </div>}
      {fieldErrors.educationPurpose && <p role="alert" className="text-sm font-semibold text-red-600"><UiText>Missing or incomplete:</UiText> {fieldErrors.educationPurpose}</p>}
    </div>
  );

  const step3 = (
    <section data-field="documents" tabIndex={-1} className={`mt-5 space-y-4 rounded-xl border bg-white p-5 outline-none dark:bg-slate-900 ${fieldErrors.documents ? "border-2 border-red-500" : "border-slate-200 dark:border-slate-700"}`}>
      <h3 className="font-bold"><UiText>Supporting evidence for this request</UiText></h3>
      {fieldErrors.documents && <p role="alert" className="text-sm font-semibold text-red-600"><UiText>Missing or incomplete:</UiText> {fieldErrors.documents}</p>}
      <p className="text-sm text-slate-500"><UiText>Your identity documents will be included from your profile. Add evidence specific to this need below.</UiText></p>
      {education && educationBlock}
      {slots.filter(d => !REUSABLE_PROFILE_DOCS.includes(d.type)).map(d => (
        <DocSlot key={d.type} label={d.label} required={slotRequired(d.type)} doc={uploadedDocs.get(d.type)} uploading={uploadingDoc === d.type} screening={docScreening.get(d.type)} complete={isDocComplete(d.type)} onUpload={file => void handleDocUpload(d.type, file)} onRemove={() => void handleDocRemove(d.type)} />
      ))}
      {!education && slots.every(d => REUSABLE_PROFILE_DOCS.includes(d.type)) && <p className="text-sm"><UiText>No additional documents are required for this need.</UiText></p>}
    </section>
  );

  const availability = DONEE_REQUEST_STEPS.reduce((acc, s) => {
    const i = doneeStepIndex(s);
    const current = doneeStepIndex(step);
    acc[s] = { complete: i < current, canNavigate: i < current };
    return acc;
  }, {} as Record<DoneeRequestStep, StepAvailability>);

  const isLast = step === LAST_DONEE_STEP;
  /** Continue/Submit look disabled until this step is complete; a tap shows what is missing. */
  const stepIncomplete = Object.keys(stepErrors(step)).length > 0;
  const incompleteCls = stepIncomplete ? " cursor-not-allowed opacity-50" : "";

  /** Focus a field named by the error summary. Ids are set by the step bodies. */
  /**
   * Focus the control an error summary entry names.
   *
   * <p>Matches the selector the other two wizards use
   * (`DonationOfferWizard.tsx:284`) rather than `getElementById`: WizardField
   * generates its ids with `useId`, so they are opaque and cannot be guessed
   * from an error key. `data-field` is the stable handle, and it must equal the
   * key `validateStep` sets — a mismatch fails silently, because a summary link
   * that finds nothing simply does nothing.
   */
  function focusField(field: string) {
    const el = document.querySelector<HTMLElement>(`[name="${field}"], [data-field="${field}"]`);
    if (!el) return;
    el.focus();
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }

  const step4 = (
    <div className="space-y-4 sm:space-y-6">
      {/* Same reasoning as the documents section: the error is about the group,
          so the group is the focus target. */}
      <div className="space-y-2.5" data-field="declarations" tabIndex={-1}>
        {DECLARATIONS.map((d, i) => (
          <label key={i} onClick={() => setDeclarations((prev) => prev.map((v, idx) => idx === i ? !v : v))}
            className={`flex items-start gap-3 p-3.5 rounded-xl sm:rounded-2xl border-2 cursor-pointer transition-all duration-200
              ${declarations[i] ? "border-green-400 bg-green-50 dark:bg-green-950/20 dark:border-green-700" : "border-stone-200 dark:border-zinc-700 hover:border-stone-300"}`}>
            <div className="mt-0.5 shrink-0">
              {declarations[i] ? <CheckCircle2 className="w-5 h-5 text-green-500" /> : <Circle className="w-5 h-5 text-stone-300" />}
            </div>
            <span className="text-sm text-stone-700 dark:text-stone-300 select-none">{d}</span>
          </label>
        ))}
      </div>
      <button type="button" onClick={() => setDeclarations(new Array(DECLARATIONS.length).fill(true))}
        className="text-xs font-black text-[#1e3a60] hover:text-[var(--ck-role-accent)] underline underline-offset-2 transition-colors">
        <UiText>Accept all declarations at once →</UiText>
      </button>
      {fieldErrors.declarations && <p role="alert" className="text-sm text-[var(--ck-role-accent)] font-bold">{fieldErrors.declarations}</p>}

      {/* Photo consent — deliberately NOT part of DECLARATIONS above. Those are
          all required to submit; a consent you cannot decline isn't consent. This
          is opt-in, defaults off, never blocks submission, and is revocable. */}
      <label
        onClick={() => setPhotoConsent((v) => !v)}
        className={`flex items-start gap-3 p-3.5 rounded-xl sm:rounded-2xl border-2 cursor-pointer transition-all duration-200
          ${photoConsent ? "border-[#1e3a60]/40 bg-[#1e3a60]/[0.04] dark:border-blue-700 dark:bg-blue-950/20" : "border-stone-200 dark:border-zinc-700 hover:border-stone-300"}`}>
        <div className="mt-0.5 shrink-0">
          {photoConsent ? <CheckCircle2 className="w-5 h-5 text-[#1e3a60] dark:text-blue-400" /> : <Circle className="w-5 h-5 text-stone-300" />}
        </div>
        <div className="select-none">
          <span className="text-sm font-semibold text-stone-700 dark:text-stone-300">
            <UiText>Show my photo to donors</UiText> <span className="ml-1.5 text-3xs font-bold uppercase tracking-wide text-stone-400"><UiText>(optional)</UiText></span>
          </span>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
            <UiText>Signed-in donors viewing your approved request will see the profile photo you uploaded. Your residence and
            government ID proofs are never shown. You can change this at any time, and your request is treated exactly
            the same either way.</UiText>
          </p>
        </div>
      </label>

      <div className="rounded-xl sm:rounded-2xl bg-stone-50 dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 p-3 sm:p-4 space-y-2">
        <p className="text-xs font-black text-stone-600 dark:text-stone-300 uppercase tracking-widest"><UiText>What happens next</UiText></p>
        {[
          wt("teamVerifies", { tat: TIER_TAT[tier].toLowerCase() }),
          ui("We first search for a matching donor in our private inventory — quietly, before publishing anything"),
          ui("If a match exists, we ask that donor to confirm availability before you're told anything"),
          ui("If no private match exists, your (already verified) request is published so donors can offer to help"),
          ui("Handover is verified via OTP — then your donation certificate is issued"),
        ].map((s, i) => (
          <div key={i} className="flex items-start gap-2 text-xs text-stone-500">
            <span className="font-black text-[var(--ck-role-accent)] shrink-0">{i + 1}.</span>
            <span>{s}</span>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf8f5] dark:bg-zinc-950">
      {/* ── LEFT SIDEBAR ── */}
      <aside className="hidden lg:flex lg:w-[280px] xl:w-[300px] shrink-0 flex-col relative overflow-hidden"
        style={{ background: "linear-gradient(160deg, #0e0904 0%, #1a0f07 50%, #0c1621 100%)" }}>
        <div className="absolute top-16 left-8 w-56 h-56 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(176,74,21,0.22) 0%, transparent 70%)", filter: "blur(40px)" }} />
        <div className="absolute bottom-24 right-4 w-48 h-48 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(30,58,96,0.30) 0%, transparent 70%)", filter: "blur(36px)" }} />

        <div className="relative z-10 flex flex-col h-full p-5 sm:p-8 xl:p-10">
          <div className="mb-8">
            <span className="inline-flex items-center gap-1.5 text-3xs font-black uppercase tracking-widest text-[var(--ck-role-highlight)] bg-[var(--ck-role-accent)]/25 border border-[var(--ck-role-accent)]/40 rounded-full px-3.5 py-1.5">
              <Shield className="w-3 h-3" /> <UiText>Verified Support</UiText>
            </span>
          </div>
          <div className="mb-10">
            <h1 className="text-white text-2xl sm:text-4xl xl:text-5xl font-black leading-none tracking-tight mb-3" style={{ fontFamily: "serif" }}>
              <UiText>Request</UiText><br />
              <span style={{ background: "linear-gradient(90deg, var(--ck-role-secondary), var(--ck-role-highlight))", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}><UiText>Support</UiText></span>
            </h1>
            <p className="text-stone-400 text-sm leading-relaxed">
              <UiText>Tell us what you need. We verify your request privately, then look for a matching donor before anyone else ever hears about it.</UiText>
            </p>
          </div>

          {/* Desktop progress rail — the shared wizard-kit one, so this flow's
              rail behaves identically to the listing and offer wizards
              (completed-node pop, jump-back affordance, nav landmark). */}
          <div className="mb-10">
            <WizardProgressRail
              current={step}
              steps={DONEE_REQUEST_STEPS}
              labels={stepCopy.labels}
              availability={availability}
              onJump={s => goToStep(s, -1)}
              navLabel={ui("Request progress")}
            />
          </div>

          <div className="space-y-2.5 mt-auto">
            {[
              { icon: Shield, title: ui("Privacy First"), desc: ui("Your need stays private unless it must go public") },
              { icon: Lock, title: ui("Documents Secured"), desc: ui("Admin-only, never shown to other users") },
              { icon: Award, title: ui("Donation Certificate"), desc: ui("Official record once fulfilled") },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div key={b.title} className="flex items-center gap-3 px-3.5 py-3 rounded-xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(176,74,21,0.18)", border: "1px solid rgba(176,74,21,0.25)" }}>
                    <Icon className="w-4 h-4 text-[var(--ck-role-secondary)]" />
                  </div>
                  <div>
                    <p className="text-white text-xs font-bold leading-tight">{b.title}</p>
                    <p className="text-white/35 text-3xs">{b.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </aside>

      {/* ── RIGHT PANEL ── */}
      <div className={`flex-1 min-w-0 relative flex flex-col ${isDetailsLayout ? "bg-[#f8fafc] dark:bg-slate-950" : ""}`}>
        {/* Compact mobile progress. Sticky, and never rendered next to the
            desktop rail — both components carry their own breakpoint. */}
        <div className="sticky top-0 z-30 border-b border-stone-200 bg-[#faf8f5] dark:border-zinc-800 dark:bg-zinc-950 lg:hidden">
          <div className="flex items-center justify-between px-4 pt-2">
            <button
              type="button"
              onClick={() => void handleSaveExit()}
              className="flex min-h-[44px] items-center gap-1 text-sm font-medium text-stone-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /> <UiText>Save &amp; exit</UiText>
            </button>
            <DraftSaveStatus status={saveStatus} onRetry={() => void retrySave()} />
          </div>
          <WizardProgressBar
            current={step}
            steps={DONEE_REQUEST_STEPS}
            labels={stepCopy.labels}
            availability={availability}
            onJump={s => goToStep(s, -1)}
            navLabel={ui("Request progress")}
          />
        </div>

        <div className={`relative z-10 flex-1 w-full mx-auto ${isDetailsLayout ? "max-w-[1240px] px-4 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-10" : "max-w-[1240px] px-4 sm:px-8 lg:px-10 py-6 sm:py-10 lg:py-14"}`}>

          <div className="mb-4 hidden items-center justify-between lg:flex">
            <p className="text-2xs font-bold uppercase tracking-wider text-stone-400">
              {wt("stepOf", { n: stepNumber(step), total: DONEE_REQUEST_STEPS.length })}
            </p>
            <DraftSaveStatus status={saveStatus} onRetry={() => void retrySave()} />
          </div>

          {rejectionNote && (
            <div className="mb-6 rounded-xl sm:rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/20 p-3 sm:p-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-amber-800 dark:text-amber-300"><UiText>You&apos;re fixing a rejected request</UiText></p>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 leading-relaxed whitespace-pre-line">{rejectionNote}</p>
                <p className="text-2xs text-stone-400 mt-1.5"><UiText>We&apos;ve brought you to the step that needs attention — everything else is already filled. Use Back to review other steps, then resubmit.</UiText></p>
              </div>
            </div>
          )}

          {/* Completed steps pile up behind the active card. Ghosts are
              siblings of the card, never ancestors — a transformed ancestor
              would break the sticky progress header above and shrink every
              input below the 44px touch target. */}
          <StepCardStack depth={isDetailsLayout ? 0 : doneeStepIndex(step)}>
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.section
                key={step}
                custom={direction}
                variants={cardVariants(reduced)}
                initial="enter" animate="center" exit="exit"
                className={isDetailsLayout ? "relative" : "ck-wizard-step-card rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-16px_rgba(28,25,23,0.25)] sm:p-6 dark:border-zinc-800 dark:bg-zinc-900"}
              >
                {/* Inside the keyed section on purpose: it must enter, travel
                    and exit with the card. Outside AnimatePresence it would sit
                    still while the card moved, and would disturb mode="wait"
                    exit sequencing. */}
                {!isDetailsLayout && <WizardBorderGlow />}

                <div className="ck-wizard-step-card-content">
                  <h2
                    ref={headingRef} tabIndex={-1}
                    className="text-lg font-bold text-stone-900 outline-none sm:text-xl dark:text-stone-100"
                    style={step === "household-situation" ? undefined : { fontFamily: "var(--font-source-serif-4), serif" }}
                  >
                    {step === "household-situation" ? ui("Request context & evidence") : stepCopy.labels[step]}
                    {step === "household-situation" && <span className="ml-3 inline-flex rounded-full border border-blue-100 bg-blue-50 px-2 py-1 align-middle text-[10px] font-semibold text-[#1e3a60] dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200">{TIER_LABELS[tier]}</span>}
                  </h2>
                  <p className="mb-6 mt-2 text-xs leading-relaxed text-stone-500 dark:text-stone-400">{step === "household-situation" ? wt("stepOfOnlyRequest", { n: stepNumber(step), total: DONEE_REQUEST_STEPS.length }) : stepCopy.intros[step]}</p>

                  <div className="mb-3 empty:hidden">
                    <StepErrorSummary
                      errors={Object.fromEntries(Object.entries(fieldErrors).filter(([, v]) => v))}
                      onFocusField={focusField}
                    />
                  </div>

                  {step === "need-details" && step1}
                  {step === "location" && stepLocation}
                  {step === "household-situation" && <div className="space-y-6">{step2}{step3}</div>}
                  {step === "review" && (
                    <DoneeReviewStep
                      title={title}
                      category={category}
                      quantity={quantity || 0}
                      urgency={urgency}
                      description={description}
                      isEmergency={isEmergency}
                      emergencyNature={emergencyNature}
                      incidentDate={incidentDate}
                      city={showCityFreeText ? cityFreeText : cityValue}
                      locality={locality}
                      pincode={pincode}
                      paysCourier={paysCourier}
                      verification={verification}
                      uploadedDocs={uploadedDocs}
                      onEdit={(s) => goToStep(s, -1)}
                    />
                  )}
                  {/* Agree & send lives under the summary (merged 2026-12-02). */}
                  {step === "review" && <div className="mt-6">{step4}</div>}
                </div>
              </motion.section>
            </AnimatePresence>
          </StepCardStack>

        </div>

        {/* Sticky actions. `variant="bar"` because this route hides the global
            mobile dock, so the strip is this wizard's alone — same as the
            listing flow. Save & exit is a real handler now, not the bare Link
            it replaces: that Link navigated away without persisting anything
            typed on the open step. */}
        {step === "need-details" ? (
          <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-8 lg:px-10 pb-6">
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
              <button type="button" onClick={() => void retrySave()} disabled={saveStatus === "saving"} className="min-h-11 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {saveStatus === "saving" ? ui("Saving…") : ui("Save Draft")}
              </button>
              <button type="button" onClick={() => void handleNext()} disabled={submitting || saveStatus === "saving"} aria-disabled={stepIncomplete || undefined} className={"min-h-11 rounded-lg bg-[#1e3a60] px-5 text-xs font-bold text-white transition-colors hover:bg-[#2d5a96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] disabled:opacity-50" + incompleteCls}>{saving ? ui("Saving…") : ui("Continue to Step 2 →")}</button>
            </div>
          </div>
        ) : step === "location" || step === "household-situation" ? (
          <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-3 px-4 pb-6 sm:px-8 lg:px-10">
            <button type="button" onClick={handleBack} disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] disabled:opacity-50 border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ArrowLeft className="size-4" aria-hidden />{wt("backToStep", { n: stepNumber(step) - 1 })}</button>
            <div className="flex flex-wrap gap-2">

              <button type="button" onClick={() => void handleNext()} disabled={saving || checkingLocation || locationBusy || (step === "household-situation" && docsBusy) || saveStatus === "saving"} aria-disabled={stepIncomplete || undefined} className={"inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] disabled:opacity-50 bg-[#1e3a60] text-white hover:bg-[#2d5a96]" + incompleteCls}>{checkingLocation || locationBusy ? ui("Checking location…") : step === "household-situation" && docsBusy ? ui("Checking document…") : saving ? ui("Saving…") : ui("Save & Continue")}<ArrowRight className="size-4" aria-hidden /></button>
            </div>
          </div>
        ) : <WizardNavigation
          canGoBack={doneeStepIndex(step) > 0}
          onBack={handleBack}
          onContinue={() => void (isLast ? handleSubmit() : handleNext())}
          onSaveExit={() => void handleSaveExit()}
          continueLabel={isLast ? ui("Submit for verification") : ui("Continue")}
          isLast={isLast}
          submitting={submitting}
          submitted={submitted}
          savingExit={savingExit}
          variant="bar"
          incomplete={stepIncomplete}
        />}
      </div>
    </div>
  );
}
