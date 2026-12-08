"use client";

import { useFocusAboveBar } from "@/features/wizard-kit/useFocusAboveBar";
import { EXTERNAL_LINK_REL, linkDomain, safeExternalUrl } from "@/lib/externalLink";
import { openDatePicker } from "@/lib/openDatePicker";
import { OtherSpecifyField } from "@/features/ngo-registration/components/OtherSpecifyField";
import { otherTextError } from "@/features/ngo-registration/ngoRegistrationModel";
import { UploadedFilePreview } from "@/features/ngo-registration/components/UploadedFilePreview";
import { FilePreviewDialog } from "@/components/FilePreviewDialog";
import type { UploadedFile } from "@/features/ngo-registration/ngoRegistrationModel";
import { fromStoredPhone } from "@/features/ngo-drives/phoneCountries";
import React, { useEffect, useRef, useState, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "@/lib/toast";
import { TimePicker } from "@/components/ui/time-picker";
import { useAuth } from "@/hooks/useAuth";
import {
  getMyNgoApplication,
  createNgoDrive,
  updateNgoDrive,
  getNgoDriveDetail,
  uploadNgoDriveReferencePhoto,
  deleteUnusedNgoDrivePhoto,
  getNgoDriveDraft,
  getNgoDrivePhotoPreviews,
  saveNgoDriveDraft,
  deleteNgoDriveDraft,
  ApiError,
  type DriveCategoryDetails,
  type DrivePhotoItem,
  type PublicNgoDrive,
} from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Loader2, ArrowLeft, ArrowRight, UploadCloud, X, CheckCircle2, ShieldCheck, Layers, ChevronLeft, Shield, Eye } from "lucide-react";
import { compressImageIfNeeded } from "@/lib/imageCompression";
import { ALL_REQUEST_CATEGORIES as CATEGORIES } from "@/lib/categoryVisuals";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { WizardProgressBar, WizardProgressRail } from "@/features/wizard-kit/WizardProgress";
import { StepErrorSummary } from "@/features/wizard-kit/StepErrorSummary";
import { StepCardStack } from "@/features/wizard-kit/StepCardStack";
import { clothingForText, clothingSizesText } from "@/features/ngo-drives/driveCategoryDetails";
import { WizardField } from "@/features/wizard-kit/WizardField";
import { DraftSaveStatus } from "@/features/wizard-kit/DraftSaveStatus";
import { cardVariants } from "@/features/wizard-kit/wizardMotion";
import type { SaveStatus } from "@/features/wizard-kit/types";
import { useNgoStatus } from "@/components/ngo-landing/useNgoStatus";

import {
  WIZARD_DRIVE_CONDITIONS,
  wizardConditionHelper,
  normalizeLegacyCondition,
  driveConditionLabel,
  driveConditionRule,
  type DriveCondition,
} from "@/features/ngo-drives/driveConditions";
import { DriveDetailView } from "@/features/ngo-drives/components/DriveDetailView";
import { DriveLocationStep, RADIUS_PRESETS, radiusKm } from "@/features/ngo-drives/components/DriveLocationStep";
import type { LocationStepHandle } from "@/features/item-listing-wizard/steps/LocationStep";
import { useLocationPinHandlers, type LocationFields } from "@/hooks/useLocationPinHandlers";
import {
  CLOTHING_FITS,
  categoryDetailRows,
  showsRequireClean,
  showsWorkingOrder,
} from "@/features/ngo-drives/driveCategoryDetails";

import { UiText, useUiText } from "@/components/UiText";
import { useTranslations } from "next-intl";
import { useDriveCopy } from "@/features/ngo-drives/driveCopy";
import { CategoryName } from "@/components/CategoryName";
/** Matches the backend's limit on drive details. */
const DETAILS_MAX = 500;

export { WORKING_ORDER_CATEGORIES, REQUIRE_CLEAN_CATEGORIES } from "@/features/ngo-drives/driveCategoryDetails";

/**
 * The handover mode choice (drop off / pick up / both) is hidden for now: every drive is
 * saved as BOTH, which the backend and the handover flow handle. Set true to show it again.
 */
export const SHOW_HANDOVER_MODE = false;

/** Role of the person behind the drive: letters, spaces and . , - &, 2 to 60 characters. Same rule as the backend. */
export const ROLE_PATTERN = /^[A-Za-z][A-Za-z .,&-]{1,59}$/;

/** Today + days as YYYY-MM-DD in India time (the backend checks needed-by dates in IST). */
export function istDatePlus(days: number, now: number = Date.now()): string {
  return new Date(now + 330 * 60_000 + days * 86_400_000).toISOString().slice(0, 10);
}

/** The needed-by rule: 3 to 90 days from today (IST). */
export function neededByError(neededBy: string, now: number = Date.now()): string {
  if (!neededBy) return "Date is required";
  if (neededBy < istDatePlus(3, now) || neededBy > istDatePlus(90, now)) return "Date must be 3-90 days from today";
  return "";
}

/** The handover hours rule: "to" must be after "from" ("HH:mm" strings compare in order). */
export function hoursError(from: string, to: string): string {
  return from && to && to <= from ? "End time must be after start time" : "";
}


const DAY_WORDS: Record<string, string> = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };

/** The handover mode in words, with the pickup radius where pickup applies. */
type HandoverWords = "dropOffWords" | "pickupWords" | "pickupWithinWords" | "bothWords" | "bothWithinWords";
const HANDOVER_WORDS_EN: Record<HandoverWords, (km?: number) => string> = {
  dropOffWords: () => "Donors drop the items off at the drive address",
  pickupWords: () => "I pick up from donors",
  pickupWithinWords: (km) => `I pick up from donors within ${km} km`,
  bothWords: () => "I pick up from donors; donors farther away drop off at the drive address",
  bothWithinWords: (km) => `I pick up from donors within ${km} km; donors farther away drop off at the drive address`,
};
/** `t` translates the sentence; English by default. */
export function handoverModeInWords(mode: string, radius: number | null,
  t: (key: HandoverWords, values?: { km: number }) => string = (key, v) => HANDOVER_WORDS_EN[key](v?.km)): string {
  if (mode === "DROP_OFF") return t("dropOffWords");
  if (mode === "PICKUP") return radius != null ? t("pickupWithinWords", { km: radius }) : t("pickupWords");
  return radius != null ? t("bothWithinWords", { km: radius }) : t("bothWords");
}

export const HANDOVER_MODES = [
  { value: "DROP_OFF", label: "Drop-off only" },
  { value: "PICKUP", label: "Pickup only" },
  { value: "BOTH", label: "Both" },
] as const;

export function formatDateDDMMYYYY(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

type NgoDriveStep = "drive-type" | "drive-location" | "drive-details" | "beneficiaries-handover" | "review-declarations";

const NGO_DRIVE_STEPS: NgoDriveStep[] = ["drive-location", "drive-details", "beneficiaries-handover", "review-declarations"];
function useNgoDriveStepCopy(): { labels: Record<NgoDriveStep, string>; intros: Record<NgoDriveStep, string> } {
  const ui = useUiText();
  return {
    labels: {
      "drive-type": ui("Drive Type"),
      "drive-location": ui("Where is this drive?"),
      "drive-details": ui("Drive details"),
      "beneficiaries-handover": ui("Beneficiaries & handover"),
      "review-declarations": ui("Review & declarations"),
    },
    intros: {
      "drive-type": ui("Choose what to collect"),
      "drive-location": ui("Donors near this place will see that you can pick up their items."),
      "drive-details": ui("Tell givers exactly what you need."),
      "beneficiaries-handover": ui("Donors near you pledge the items."),
      "review-declarations": ui("Review and confirm."),
    },
  };
}

function ngoStepIndex(s: NgoDriveStep) { return NGO_DRIVE_STEPS.indexOf(s); }

/** ?step= in the URL: one browser history entry per step, and a refresh stays on the step. */
const STEP_SLUGS: Record<NgoDriveStep, string> = {
  "drive-type": "type",
  "drive-location": "location",
  "drive-details": "details",
  "beneficiaries-handover": "beneficiaries",
  "review-declarations": "review",
};
export function stepFromSlug(slug: string | null | undefined): NgoDriveStep | null {
  const hit = (Object.keys(STEP_SLUGS) as NgoDriveStep[]).find(k => STEP_SLUGS[k] === slug);
  return hit ?? null;
}
const STEP_ORDER: NgoDriveStep[] = ["drive-type", ...NGO_DRIVE_STEPS];
function stepNumber(s: NgoDriveStep) { return ngoStepIndex(s) + 1; }

const BENEFICIARY_GROUPS = [
  "Children", "Students", "Elderly", "Women", "Families", "Patients", "People with disabilities", "Animals", "Community", "Other"
];
const DROP_OFF_DAYS = [
  { id: "MON", label: "Mon" },
  { id: "TUE", label: "Tue" },
  { id: "WED", label: "Wed" },
  { id: "THU", label: "Thu" },
  { id: "FRI", label: "Fri" },
  { id: "SAT", label: "Sat" },
  { id: "SUN", label: "Sun" },
] as const;
const UNITS = [
  { id: "PIECES", label: "Pieces" },
  { id: "SETS", label: "Sets" },
  { id: "PAIRS", label: "Pairs" },
  { id: "KG", label: "Kg" },
  { id: "BOXES", label: "Boxes" },
  { id: "PACKETS", label: "Packets" },
] as const;
const URGENCIES = [
  { value: "NORMAL", label: "Normal" },
  { value: "HIGH", label: "High" },
  { value: "CRITICAL", label: "Critical" },
];

/** An old drive's single group (or a stored "A,B") as a list. */
function splitGroups(value: unknown): string[] {
  return typeof value === "string" ? value.split(",").map(g => g.trim()).filter(Boolean) : [];
}

/** A drive photo in the shape the registration wizard's file card takes (shown from its preview link). */
const plainUrl = (u: unknown) => (typeof u === "string" && u.includes("X-Amz-Signature=") ? u.slice(0, u.indexOf("?")) : u);

/**
 * A saved draft's signed links have expired: strip them and ask the server for fresh ones. Without
 * an answer the photo has no preview (the file card shows its fallback), never a stale link.
 */
async function refreshDraftPhotoLinks(p: any, demo: boolean) {
  const photos: any[] = Array.isArray(p.photos) ? p.photos : [];
  for (const x of photos) { x.url = plainUrl(x.url); delete x.previewUrl; }
  if (p.coverPhoto) { p.coverPhoto.url = plainUrl(p.coverPhoto.url); delete p.coverPhoto.previewUrl; }
  p.changemakerPhotoUrl = plainUrl(p.changemakerPhotoUrl);
  p.changemakerPhotoPreviewUrl = "";
  const urls = [...photos.map((x) => x.url), p.coverPhoto?.url, p.changemakerPhotoUrl].filter((u) => typeof u === "string" && u);
  if (demo || urls.length === 0) return;
  let fresh: Record<string, string> = {};
  try { fresh = (await getNgoDrivePhotoPreviews(urls)) ?? {}; } catch { return; }
  for (const x of photos) if (fresh[x.url]) x.previewUrl = fresh[x.url];
  if (p.coverPhoto && fresh[p.coverPhoto.url]) p.coverPhoto.previewUrl = fresh[p.coverPhoto.url];
  if (fresh[p.changemakerPhotoUrl]) p.changemakerPhotoPreviewUrl = fresh[p.changemakerPhotoUrl];
}

function drivePhotoFile(photo: { url: string; previewUrl?: string }, name: string): UploadedFile {
  return { name, s3Url: photo.previewUrl || photo.url, mimeType: "image/jpeg" };
}

function NewNgoDriveForm() {
  const ui = useUiText();
  const df = useTranslations("driveFlow");
  const wt = useTranslations("wizardFlow");
  const dc = useDriveCopy();
  const { labels: STEP_LABELS, intros: STEP_INTROS } = useNgoDriveStepCopy();
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  useFocusAboveBar();
  const searchParams = useSearchParams();
  // "Edit & resubmit" from /ngo/drives/[id]: same form, pre-filled, saved with PUT.
  const editParam = searchParams?.get("edit");
  const editId = editParam && /^\d+$/.test(editParam) ? Number(editParam) : null;
  const [editLoadError, setEditLoadError] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [changemakerUploading, setChangemakerUploading] = useState(false);
  const { isVerified, isPhotosDue, lockReason, photosDueRequestName, isLoading: statusLoading, error: statusError, refresh: refreshStatus, canStartDrive, driveLockReason } = useNgoStatus();

  // The last status that finished loading without an error.
  const [settled, setSettled] = useState<{ isVerified: boolean; isPhotosDue: boolean; canStartDrive: boolean } | null>(null);
  useEffect(() => {
    if (!statusLoading && !statusError) setSettled({ isVerified, isPhotosDue, canStartDrive });
  }, [statusLoading, statusError, isVerified, isPhotosDue, canStartDrive]);

  const [ngoContactName, setNgoContactName] = useState("");
  const [ngoContactPhone, setNgoContactPhone] = useState("");
  const [registeredOfficeAddress, setRegisteredOfficeAddress] = useState("");
  const [ngoApp, setNgoApp] = useState<any>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // ?type=items comes from the "Start a Drive" popup, which already chose the type.
  const firstStep: NgoDriveStep = "drive-location";
  const slugStep = stepFromSlug(searchParams?.get("step"));
  const urlStep = slugStep === "drive-type" ? null : slugStep;
  const [step, setStep] = useState<NgoDriveStep>(urlStep ?? firstStep);
  const [direction, setDirection] = useState(1);
  const reduced = !!useReducedMotion();

  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const headingRef = useRef<HTMLHeadingElement>(null);

  const IS_NGO_DEMO_MODE = process.env.NEXT_PUBLIC_NGO_DEMO_MODE === "true";
  const userIdentifier = user?.id ?? user?.userId ?? (user?.email ? user.email.toLowerCase().replace(/[^a-z0-9]/g, "_") : "anonymous");
  const DRAFT_KEY = `ngo-drive-draft-${userIdentifier}`;
  const DEMO_DRIVES_KEY = `ngo-demo-drives-${userIdentifier}`;

  // Step 1: Drive parameters
  const [title, setTitle] = useState("");
  const [tagline, setTagline] = useState("");
  const [category, setCategory] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState<number | "">("");
  const [unit, setUnit] = useState<"PIECES" | "SETS" | "PAIRS" | "KG" | "BOXES" | "PACKETS">("PIECES");
  const [photos, setPhotos] = useState<DrivePhotoItem[]>([]);
  // The drive cover (a real photo of the NGO's work), separate from the reference photos.
  const [coverPhoto, setCoverPhoto] = useState<DrivePhotoItem | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  // One preview popup for the drive's photos (cover, reference photos, changemaker), as in the registration wizard.
  const [drivePreviewIndex, setDrivePreviewIndex] = useState<number | null>(null);

  // Step 1: Urgency & item requirements
  const [urgency, setUrgency] = useState<"NORMAL" | "HIGH" | "CRITICAL">("NORMAL");
  const [condition, setCondition] = useState<DriveCondition>("NEW_ONLY");
  const [mustBeWorking, setMustBeWorking] = useState(false);
  const [requireClean, setRequireClean] = useState(false);
  // Clothing sizing / Furniture dimensions (shown for those categories only).
  const [sizesNeeded, setSizesNeeded] = useState("");
  const [clothesFor, setClothesFor] = useState("");
  const [lengthCm, setLengthCm] = useState("");
  const [breadthCm, setBreadthCm] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [material, setMaterial] = useState("");
  const [needsAssembly, setNeedsAssembly] = useState(false);

  // Step 1: Drive story & details
  const [details, setDetails] = useState("");
  const [whoFor, setWhoFor] = useState("");
  const [whyNow, setWhyNow] = useState("");
  const [whatChanges, setWhatChanges] = useState("");
  const [legacyDescription, setLegacyDescription] = useState("");

  // Step 1: Drive location
  const [locationArea, setLocationArea] = useState("");
  const [locationCity, setLocationCity] = useState("");
  // Step 1: where the drive is (shared location step) and how far the NGO picks up from.
  const [driveLoc, setDriveLoc] = useState<LocationFields>({ countryIso: "IN", stateIso: "", city: "", locality: "", pincode: "" });
  const driveLocRef = useRef<LocationFields>(driveLoc);
  /** The NGO's full drop-off address (10-300 chars), shown to donors. */
  const [dropOffAddress, setDropOffAddress] = useState("");
  const [radiusChoice, setRadiusChoice] = useState("10");
  const [customRadius, setCustomRadius] = useState("");
  const locationStepRef = useRef<LocationStepHandle>(null);
  const [locationBusy, setLocationBusy] = useState(false);
  const commitDriveLoc = useCallback((next: LocationFields) => {
    driveLocRef.current = next;
    setDriveLoc(next);
    // The drive's area and city are the location step's locality and city.
    setLocationArea(next.locality);
    setLocationCity(next.city);
  }, []);
  const clearDrivePinError = useCallback(() => {
    setFieldErrors(e => (e.latitude || e.longitude ? { ...e, latitude: "", longitude: "" } : e));
  }, []);
  const warnDriveOutsideIndia = useCallback(() => {
    toast.error(ui("NGO drives are only available in India for now. Please pick a location in India."));
  }, [ui]);
  const { lookup: driveLookup, handlePin: handleDrivePin, handleGeocodeTyped: handleDriveGeocodeTyped } = useLocationPinHandlers({
    modelRef: driveLocRef, commit: commitDriveLoc, clearPinError: clearDrivePinError, profileCenter: null,
    onlyCountry: "IN", onOutsideCountry: warnDriveOutsideIndia,
  });
  const setDriveLocField = useCallback(<K extends keyof LocationFields>(key: K, value: LocationFields[K]) => {
    commitDriveLoc({ ...driveLocRef.current, [key]: value });
  }, [commitDriveLoc]);
  /** Restores a saved location (draft or drive being edited). */
  const restoreDriveLoc = useCallback((d: Record<string, unknown>) => {
    commitDriveLoc({
      countryIso: (d.locationCountry as string) || "IN",
      stateIso: (d.locationState as string) || "",
      city: (d.locationCity as string) || "",
      locality: (d.locationArea as string) || "",
      pincode: (d.locationPincode as string) || "",
      latitude: typeof d.locationLatitude === "number" ? d.locationLatitude : undefined,
      longitude: typeof d.locationLongitude === "number" ? d.locationLongitude : undefined,
    });
    setDropOffAddress(typeof d.dropOffAddress === "string" ? d.dropOffAddress : "");
    const r = typeof d.pickupRadiusKm === "number" ? d.pickupRadiusKm : null;
    if (r != null) {
      if ((RADIUS_PRESETS as readonly number[]).includes(r)) { setRadiusChoice(String(r)); setCustomRadius(""); }
      else { setRadiusChoice("custom"); setCustomRadius(String(r)); }
    }
  }, [commitDriveLoc]);

  // Step 2: Beneficiaries
  const [beneficiaryGroups, setBeneficiaryGroups] = useState<string[]>([]);
  // The NGO's own group when "Other" is picked: stored as typed ("Other" until something is typed).
  const otherGroup = beneficiaryGroups.find((g) => g === "Other" || !BENEFICIARY_GROUPS.includes(g)) ?? null;
  const [beneficiaryCount, setBeneficiaryCount] = useState<number | "">("");
  const [beneficiaryDescription, setBeneficiaryDescription] = useState("");

  // Step 2: Timeline & Handover
  const [neededBy, setNeededBy] = useState("");
  const [availableDays, setAvailableDays] = useState<("MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN")[]>([]);
  const [availableFrom, setAvailableFrom] = useState("");
  const [availableTo, setAvailableTo] = useState("");
  const [handoverMode, setHandoverMode] = useState<"DROP_OFF" | "PICKUP" | "BOTH">("BOTH");

  // Step 2: Who is behind the drive (changemaker)
  const [changemakerName, setChangemakerName] = useState("");
  const [changemakerRole, setChangemakerRole] = useState("");
  const [changemakerPhotoUrl, setChangemakerPhotoUrl] = useState("");
  const [changemakerPhotoKey, setChangemakerPhotoKey] = useState("");
  const [changemakerPreviewUrl, setChangemakerPreviewUrl] = useState("");
  const [changemakerWhy, setChangemakerWhy] = useState("");

  // Step 2: Contact person
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  // More handover contacts after the primary (contactName/contactPhone): up to 5 people in all.
  const [contactEmail, setContactEmail] = useState("");
  const [extraContacts, setExtraContacts] = useState<{ name: string; phone: string; email: string }[]>([]);
  // An edited drive's people: they keep their stored email, and an older drive under 3 isn't blocked.
  const [storedPhones, setStoredPhones] = useState<string[]>([]);
  // Country code for the contact phone; India by default. Never prefilled from the account.
const [altContact, setAltContact] = useState("");
  const [pastWorkUrl, setPastWorkUrl] = useState("");

  // Step 3 (Declarations)
  const [declAccurate, setDeclAccurate] = useState(false);
  const [declUsedOnly, setDeclUsedOnly] = useState(false);
  const [declProof, setDeclProof] = useState(false);
  const [declFaces, setDeclFaces] = useState(false);
  const [declNotDuplicate, setDeclNotDuplicate] = useState(false);
  const [declFalseInfo, setDeclFalseInfo] = useState(false);
  const [declContact, setDeclContact] = useState(false);

  // Load prefills from NGO application
  useEffect(() => {
    if (!user) return;
    getMyNgoApplication().then(app => {
      if (app) {
        setNgoApp(app);
        const appData = app as any;
        if (appData.representativeName) setNgoContactName(appData.representativeName);
        const contactPhone = appData.organizationPhone || appData.mobileNumber || user?.phone;
        if (contactPhone) setNgoContactPhone(contactPhone);
        if (appData.registeredOfficeAddress) setRegisteredOfficeAddress(appData.registeredOfficeAddress);
        if (appData.city || appData.area) commitDriveLoc({
          ...driveLocRef.current,
          city: driveLocRef.current.city || appData.city || "",
          locality: driveLocRef.current.locality || appData.area || "",
        });
      } else if (IS_NGO_DEMO_MODE) {
        try {
          const appObj = JSON.parse(localStorage.getItem(`ngo-application-${userIdentifier}`) || localStorage.getItem(`ngo-demo-application-${userIdentifier}`) || "{}");
          setNgoApp(appObj);
          if (appObj.representativeName) setNgoContactName(appObj.representativeName);
          const demoPhone = appObj.organizationPhone || appObj.mobileNumber || user?.phone;
          if (demoPhone) setNgoContactPhone(demoPhone);
          if (appObj.registeredOfficeAddress) setRegisteredOfficeAddress(appObj.registeredOfficeAddress);
          if (appObj.city || appObj.area) commitDriveLoc({
            ...driveLocRef.current,
            city: driveLocRef.current.city || appObj.city || "",
            locality: driveLocRef.current.locality || appObj.area || "",
          });
        } catch {}
      }
    }).catch(() => {});
  }, [user, userIdentifier, IS_NGO_DEMO_MODE]);

  // Load draft or edit drive
  const [draftLoaded, setDraftLoaded] = useState(false);

  /** Category fields from a drive (numbers) or a draft (strings). */
  function restoreCategoryDetails(cd: unknown) {
    const d = (cd && typeof cd === "object" ? cd : {}) as Record<string, unknown>;
    const str = (v: unknown) => (v === null || v === undefined || v === "" ? "" : String(v));
    setSizesNeeded(clothingSizesText(d));
    setClothesFor(clothingForText(d));
    setLengthCm(str(d.lengthCm)); setBreadthCm(str(d.breadthCm)); setHeightCm(str(d.heightCm));
    setWeightKg(str(d.weightKg)); setMaterial(typeof d.material === "string" ? d.material : "");
    setNeedsAssembly(Boolean(d.needsAssembly));
  }
  /** The wizard URL with ?step= set (edit and type kept). */
  const stepUrl = useCallback((next: NgoDriveStep) => {
    const params = new URLSearchParams(window.location.search);
    params.set("step", STEP_SLUGS[next]);
    return `${window.location.pathname}?${params.toString()}`;
  }, []);

  const showStep = useCallback((next: NgoDriveStep, history: "push" | "replace" | "none", dir?: number) => {
    setStep(prev => {
      setDirection(dir ?? (STEP_ORDER.indexOf(next) >= STEP_ORDER.indexOf(prev) ? 1 : -1));
      return next;
    });
    setFieldErrors({});
    if (history === "push") window.history.pushState(null, "", stepUrl(next));
    else if (history === "replace") window.history.replaceState(null, "", stepUrl(next));
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    if (headingRef.current) headingRef.current.focus();
  }, [reduced, stepUrl]);

  useEffect(() => {
    if (!user || draftLoaded || editId === null) return;
    let active = true;
    getNgoDriveDetail(editId).then(d => {
      if (!active) return;
      if (d.status !== "CHANGES_REQUESTED" && d.status !== "PENDING_REVIEW") {
        setEditLoadError(ui("Only drives under review or with changes requested can be edited."));
        return;
      }
      setTitle(d.title || "");
      setTagline(d.tagline || "");
      setCategory(d.category || "");
      setItemName(d.itemName || "");
      setQuantity(d.quantityNeeded || "");
      setUnit((d.unit as typeof unit) || "PIECES");
      setUrgency((d.urgency as typeof urgency) || "NORMAL");
      setCondition(normalizeLegacyCondition(d.itemCondition));
      setMustBeWorking(Boolean(d.mustBeWorking));
      setRequireClean(Boolean(d.requireClean));
      restoreCategoryDetails(d.categoryDetails);
      setDetails(d.details || "");

      setCoverPhoto(d.coverPhotoUrl ? { url: d.coverPhotoUrl } : null);
      // Photos migration
      if (Array.isArray(d.photos) && d.photos.length > 0) {
        setPhotos(d.photos.map(p => ({ url: p.url, storageKey: p.storageKey, sortOrder: p.sortOrder })));
      } else if (d.referencePhotoUrl && !d.referencePhotoUrl.startsWith("data:")) {
        setPhotos([{ url: d.referencePhotoUrl, storageKey: d.referencePhotoKey || undefined }]);
      } else {
        setPhotos([]);
      }

      // Story answers & legacy description
      setWhoFor(d.whoFor || "");
      setWhyNow(d.whyNow || "");
      setWhatChanges(d.whatChanges || "");
      if (!d.whoFor && !d.whyNow && !d.whatChanges && d.description) {
        setLegacyDescription(d.description);
      }

      // Location
      restoreDriveLoc(d as unknown as Record<string, unknown>);

      // Beneficiaries
      setBeneficiaryGroups(d.beneficiaryGroups?.length ? d.beneficiaryGroups : splitGroups(d.beneficiaryGroup));
      setBeneficiaryCount(d.beneficiaryCount || "");
      setBeneficiaryDescription(d.beneficiaryDescription || "");

      // Handover
      setNeededBy(d.neededBy || "");
      setAvailableDays(((d.availableDays || "").split(",").filter(Boolean)) as typeof availableDays);
      setAvailableFrom((d.availableFrom || "").slice(0, 5));
      setAvailableTo((d.availableTo || "").slice(0, 5));
      setHandoverMode(d.handoverMode === "DROP_OFF" || d.handoverMode === "PICKUP" || d.handoverMode === "BOTH" ? d.handoverMode : "BOTH");

      // Changemaker
      setChangemakerName(d.changemakerName || "");
      setChangemakerRole(d.changemakerRole || "");
      setChangemakerPhotoUrl(d.changemakerPhotoUrl && !d.changemakerPhotoUrl.startsWith("data:") ? d.changemakerPhotoUrl : "");
      setChangemakerPhotoKey(d.changemakerPhotoKey || "");
      setChangemakerWhy(d.changemakerWhy || "");

      // Contact
      setContactName(d.contactName || "");
      setContactPhone(fromStoredPhone(d.contactPhone).digits);
      // Older drives have only their single contact.
      setContactEmail(d.handoverContacts?.[0]?.email ?? "");
      setExtraContacts((d.handoverContacts ?? []).slice(1).map((c) => ({ name: c.name ?? "", phone: fromStoredPhone(c.phone ?? "").digits, email: c.email ?? "" })));
      setStoredPhones(d.handoverContacts?.length
        ? d.handoverContacts.map((c) => fromStoredPhone(c.phone ?? "").digits)
        : d.contactPhone ? [fromStoredPhone(d.contactPhone).digits] : []);
      setAltContact(d.altContact || "");
      setPastWorkUrl(d.pastWorkUrl || "");

      // A drive that already has its location opens at the details; older drives add it first.
      // A refresh keeps the step in the URL.
      if (!urlStepRef.current) showStep(d.locationLatitude != null && d.pickupRadiusKm != null ? "drive-details" : "drive-location", "replace");
      setDraftLoaded(true);
    }).catch(() => { if (active) setEditLoadError(ui("We couldn't load this drive. Please try again.")); });
    return () => { active = false; };
  }, [user, draftLoaded, editId]);

  useEffect(() => {
    if (!user || draftLoaded || editId !== null) return;
    let active = true;
    (async () => {
    try {
      let local: any = null;
      try { local = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { local = null; }
      const server: any = IS_NGO_DEMO_MODE ? null : await getNgoDriveDraft().then(r => r?.payload ?? null).catch(() => null);
      if (!active) return;
      // The server draft restores on another device; the local copy is the fallback.
      const p = server && (!local || Number(server.savedAt || 0) >= Number(local.savedAt || 0)) ? server : local;
      if (p) {
        await refreshDraftPhotoLinks(p, IS_NGO_DEMO_MODE);
        if (!active) return;
        setTitle(p.title || "");
        setTagline(p.tagline || "");
        setCategory(p.category || "");
        setItemName(p.itemName || "");
        setQuantity(p.quantity || "");
        setUnit(p.unit || "PIECES");
        setUrgency(p.urgency || "NORMAL");
        setCondition(normalizeLegacyCondition(p.condition));
        setMustBeWorking(Boolean(p.mustBeWorking));
        setRequireClean(Boolean(p.requireClean));
        restoreCategoryDetails(p.categoryDetails);
        setDetails(p.details || "");

        setCoverPhoto(p.coverPhoto && typeof p.coverPhoto.url === "string" ? p.coverPhoto : null);
        // Photos draft migration
        if (Array.isArray(p.photos) && p.photos.length > 0) {
          setPhotos(p.photos);
        } else if (typeof p.referencePhotoUrl === "string" && p.referencePhotoUrl && !p.referencePhotoUrl.startsWith("data:")) {
          setPhotos([{ url: p.referencePhotoUrl }]);
        } else {
          setPhotos([]);
        }

        // Story answers & legacy description
        setWhoFor(p.whoFor || "");
        setWhyNow(p.whyNow || "");
        setWhatChanges(p.whatChanges || "");
        if (!p.whoFor && !p.whyNow && !p.whatChanges && p.description) {
          setLegacyDescription(p.description);
        }

        // Location
        restoreDriveLoc(p as unknown as Record<string, unknown>);

        // Beneficiaries
        setBeneficiaryGroups(Array.isArray(p.beneficiaryGroups) ? p.beneficiaryGroups : splitGroups(p.beneficiaryGroup));
        setBeneficiaryCount(p.beneficiaryCount || "");
        setBeneficiaryDescription(p.beneficiaryDescription || "");

        // Handover
        setNeededBy(p.neededBy || "");
        setAvailableDays(p.availableDays || []);
        setAvailableFrom(p.availableFrom || "");
        setAvailableTo(p.availableTo || "");
        setHandoverMode(p.handoverMode === "DROP_OFF" || p.handoverMode === "PICKUP" || p.handoverMode === "BOTH" ? p.handoverMode : "BOTH");

        // Changemaker
        setChangemakerName(p.changemakerName || "");
        setChangemakerRole(p.changemakerRole || "");
        setChangemakerPhotoUrl(typeof p.changemakerPhotoUrl === "string" && !p.changemakerPhotoUrl.startsWith("data:") ? p.changemakerPhotoUrl : "");
        setChangemakerPhotoKey(p.changemakerPhotoKey || "");
        setChangemakerPreviewUrl(typeof p.changemakerPhotoPreviewUrl === "string" ? p.changemakerPhotoPreviewUrl : "");
        setChangemakerWhy(p.changemakerWhy || "");

        // Contact
        setContactName(p.contactName || "");
        setContactPhone(fromStoredPhone(p.contactPhone).digits);
        setContactEmail(p.contactEmail || "");
        setExtraContacts(Array.isArray(p.extraContacts) ? p.extraContacts.slice(0, 4).map((c: { name?: string; phone?: string; email?: string }) => ({ name: c.name ?? "", phone: c.phone ?? "", email: c.email ?? "" })) : []);
        setAltContact(p.altContact || "");
        setPastWorkUrl(p.pastWorkUrl || "");

        // Declarations
        if (p.declarations) {
          setDeclAccurate(p.declarations.accurate || false);
          setDeclUsedOnly(p.declarations.usedOnlyForBeneficiaries || false);
          setDeclProof(p.declarations.proofWithin48h || false);
          setDeclFaces(p.declarations.facesWithConsent || false);
          setDeclNotDuplicate(p.declarations.notDuplicate || false);
          setDeclFalseInfo(p.declarations.falseInfoConsequences || false);
          setDeclContact(p.declarations.contactConsent || false);
        }
      }
    } catch {}
    if (active) setDraftLoaded(true);
    })();
    return () => { active = false; };
  }, [user, draftLoaded, DRAFT_KEY, editId, IS_NGO_DEMO_MODE]);

  // Changing the category hides the fields it does not use, and clears them.
  useEffect(() => {
    if (!showsWorkingOrder(category)) setMustBeWorking(false);
    if (!showsRequireClean(category)) setRequireClean(false);
    if (category !== "Clothing") { setSizesNeeded(""); setClothesFor(""); }
    if (!showsWorkingOrder(category)) setMustBeWorking(false);
    if (!showsRequireClean(category)) setRequireClean(false);
    if (category !== "Furniture") {
      setLengthCm(""); setBreadthCm(""); setHeightCm(""); setWeightKg(""); setMaterial(""); setNeedsAssembly(false);
    }
  }, [category]);

  /** The category fields as the backend stores them; undefined for other categories. */
  function categoryDetailsPayload(): DriveCategoryDetails | undefined {
    if (category === "Clothing") return { sizesNeeded: sizesNeeded.trim(), clothesFor: clothesFor.trim() };
    if (category === "Furniture") {
      return {
        lengthCm: Number(lengthCm), breadthCm: Number(breadthCm), heightCm: Number(heightCm),
        weightKg: weightKg ? Number(weightKg) : undefined, material: material.trim() || undefined, needsAssembly,
      };
    }
    return undefined;
  }

  // Set default contacts when prefills load and draft is empty
  useEffect(() => {
    if (draftLoaded) {
      if (!contactName && ngoContactName) setContactName(ngoContactName);
      // The contact phone and alternate contact are left for the NGO to type.
    }
  }, [ngoContactName, contactName, draftLoaded]);

  const serverSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveDraft = useCallback(async (flush = false) => {
    if (!draftLoaded) return;
    setSaveStatus("saving");
    try {
      const saveObj = {
        savedAt: Date.now(),
        step, // lets admins see which drive-wizard step the NGO is on
        categoryDetails: { sizesNeeded, clothesFor, lengthCm, breadthCm, heightCm, weightKg, material, needsAssembly },
        changemakerPhotoPreviewUrl: changemakerPreviewUrl,
        title, tagline, category, itemName, quantity, unit, urgency, condition, mustBeWorking, requireClean, details,
        photos, coverPhoto, whoFor, whyNow, whatChanges, legacyDescription, locationArea, locationCity,
        locationCountry: driveLoc.countryIso, locationState: driveLoc.stateIso, locationPincode: driveLoc.pincode,
        locationLatitude: driveLoc.latitude, locationLongitude: driveLoc.longitude, dropOffAddress,
        pickupRadiusKm: radiusKm(radiusChoice, customRadius),
        beneficiaryGroups, beneficiaryCount, beneficiaryDescription,
        neededBy, availableDays, availableFrom, availableTo, handoverMode,
        changemakerName, changemakerRole, changemakerPhotoUrl, changemakerPhotoKey, changemakerWhy,
        contactName, contactPhone: contactPhone.trim() ? `+91${contactPhone.trim()}` : "", contactEmail, extraContacts, altContact, pastWorkUrl,
        declarations: { accurate: declAccurate, usedOnlyForBeneficiaries: declUsedOnly, proofWithin48h: declProof, facesWithConsent: declFaces, notDuplicate: declNotDuplicate, falseInfoConsequences: declFalseInfo, contactConsent: declContact }
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(saveObj));
      // The server copy (owner only, one per NGO) restores on another device. Debounced while typing.
      if (!IS_NGO_DEMO_MODE && editId === null) {
        if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
        if (flush) await saveNgoDriveDraft(saveObj).catch(() => {});
        else serverSaveTimer.current = setTimeout(() => { void saveNgoDriveDraft(saveObj).catch(() => {}); }, 1500);
      }
      setSaveStatus("saved");
    } catch {
      setSaveStatus("error");
    }
  }, [
    draftLoaded, title, tagline, category, itemName, quantity, unit, urgency, condition, mustBeWorking, requireClean, details,
    sizesNeeded, clothesFor, lengthCm, breadthCm, heightCm, weightKg, material, needsAssembly, changemakerPreviewUrl, IS_NGO_DEMO_MODE, editId,
    photos, coverPhoto, whoFor, whyNow, whatChanges, legacyDescription, locationArea, locationCity, driveLoc, dropOffAddress, radiusChoice, customRadius,
    beneficiaryGroups, beneficiaryCount, beneficiaryDescription,
    neededBy, availableDays, availableFrom, availableTo, handoverMode,
    changemakerName, changemakerRole, changemakerPhotoUrl, changemakerPhotoKey, changemakerWhy,
    contactName, contactPhone, contactEmail, extraContacts, altContact, pastWorkUrl,
    declAccurate, declUsedOnly, declProof, declFaces, declNotDuplicate, declFalseInfo, declContact, DRAFT_KEY, step
  ]);

  useEffect(() => {
    if (draftLoaded && editId === null) saveDraft();
  }, [draftLoaded, saveDraft, editId]);
  useEffect(() => () => { if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current); }, []);

  useEffect(() => {
    if (authLoading || user) return;
    const next = editId !== null ? `/ngo/drives/new?edit=${editId}` : "/ngo/drives/new";
    console.warn("[NGO REDIRECT] reason: not logged in");
    router.replace(`/login?next=${encodeURIComponent(next)}`);
  }, [authLoading, user, editId, router]);

  // Redirect only when the NGO is confirmed not verified.
  useEffect(() => {
    if (authLoading || !user || !settled || settled.isVerified) return;
    console.warn("[NGO REDIRECT] reason: NGO is not verified");
    if (lockReason) toast.error(lockReason);
    router.replace("/dashboard/ngo");
  }, [authLoading, user, settled, lockReason, router]);

  // Each step is a history entry, so the browser's Back goes to the previous step.
  const goToStep = useCallback((next: NgoDriveStep, dir: number) => showStep(next, "push", dir), [showStep]);

  // Browser Back/Forward changed ?step=: show that step.
  useEffect(() => {
    if (urlStep && urlStep !== step) showStep(urlStep, "none");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow the URL only
  }, [urlStep]);

  // First visit: the entry before the wizard becomes the NGO dashboard, so Back from the first
  // step leaves to /dashboard/ngo (never to an older page such as /profile). The {_N} entry is
  // not Next.js state, so Back to it reloads the dashboard. A refresh (step already in the URL) keeps its history.
  const urlStepRef = useRef(urlStep);
  const historySeeded = useRef(false);
  useEffect(() => {
    if (historySeeded.current || urlStepRef.current) return;
    historySeeded.current = true;
    const wizardUrl = stepUrl(step);
    window.history.replaceState({ _N: true }, "", "/dashboard/ngo");
    window.history.pushState(null, "", wizardUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (photos.length + files.length > 5) {
      toast.error(ui("You can upload a maximum of 5 photos."));
      e.target.value = "";
      return;
    }
    setPhotoUploading(true);
    try {
      const uploadedItems: DrivePhotoItem[] = [];
      for (const file of files) {
        if (file.size > 10 * 1024 * 1024) {
          toast.error(df("fileTooLarge", { name: file.name }));
          continue;
        }
        const compressed = await compressImageIfNeeded(file);
        const { url, previewUrl } = await uploadNgoDriveReferencePhoto(compressed);
        uploadedItems.push({ url, previewUrl });
      }
      if (uploadedItems.length > 0) {
        setPhotos(prev => [...prev, ...uploadedItems]);
        toast.success(`Photo${uploadedItems.length > 1 ? "s" : ""} uploaded`);
      }
    } catch (err: any) {
      toast.error(err?.message || ui("Failed to attach photo"));
    } finally {
      setPhotoUploading(false);
      e.target.value = "";
    }
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast.error(df("fileTooLarge", { name: file.name })); return; }
    setCoverUploading(true);
    try {
      const { url, previewUrl } = await uploadNgoDriveReferencePhoto(await compressImageIfNeeded(file));
      if (coverPhoto) discardPhoto(coverPhoto.url);
      setCoverPhoto({ url, previewUrl });
      toast.success(ui("Cover photo uploaded"));
    } catch (err: any) {
      toast.error(err?.message || ui("Failed to attach photo"));
    } finally {
      setCoverUploading(false);
    }
  }

  /** A removed or replaced photo: the server deletes the file unless a drive still uses it. */
  function discardPhoto(url: string | undefined) {
    if (url && !IS_NGO_DEMO_MODE) void deleteUnusedNgoDrivePhoto(url).catch(() => {});
  }

  function handleRemovePhoto(index: number) {
    discardPhoto(photos[index]?.url);
    setPhotos(prev => prev.filter((_, i) => i !== index));
  }

  function handleRemoveCover() {
    discardPhoto(coverPhoto?.url);
    setCoverPhoto(null);
  }

  function handleRemoveChangemakerPhoto() {
    discardPhoto(changemakerPhotoUrl);
    setChangemakerPhotoUrl(""); setChangemakerPhotoKey(""); setChangemakerPreviewUrl("");
  }

  /** Replace one reference photo in place (the old file is deleted if nothing uses it). */
  const replaceIndex = useRef<number | null>(null);
  async function handleReplacePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const idx = replaceIndex.current;
    replaceIndex.current = null;
    if (!file || idx == null) return;
    if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} is larger than 10 MB.`); return; }
    setPhotoUploading(true);
    try {
      const { url, previewUrl } = await uploadNgoDriveReferencePhoto(await compressImageIfNeeded(file));
      discardPhoto(photos[idx]?.url);
      setPhotos((prev) => prev.map((p, i) => (i === idx ? { url, previewUrl } : p)));
    } catch (err: any) {
      toast.error(err?.message || "Failed to attach photo");
    } finally {
      setPhotoUploading(false);
    }
  }

  function handleMakeCover(index: number) {
    if (index <= 0 || index >= photos.length) return;
    setPhotos(prev => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      return [item, ...copy];
    });
  }

  async function handleChangemakerPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error(ui("Photo is larger than 5 MB."));
      e.target.value = "";
      return;
    }
    setChangemakerUploading(true);
    try {
      const compressed = await compressImageIfNeeded(file);
      const { url, previewUrl } = await uploadNgoDriveReferencePhoto(compressed);
      if (changemakerPhotoUrl) discardPhoto(changemakerPhotoUrl);
      setChangemakerPhotoUrl(url);
      setChangemakerPreviewUrl(previewUrl);
      setChangemakerPhotoKey("");
      toast.success(ui("Photo uploaded"));
    } catch (err: any) {
      toast.error(err?.message || ui("Failed to upload photo"));
    } finally {
      setChangemakerUploading(false);
      e.target.value = "";
    }
  }

  /** Everything still wrong on a step (pure: nothing is shown until a field is left or Next runs). */
  function stepErrors(s: NgoDriveStep): Record<string, string> {
    const e: Record<string, string> = {};
    if (s === "drive-location") {
      if (!driveLoc.countryIso) e.countryIso = ui("Choose the country");
      else if (driveLoc.countryIso !== "IN") e.countryIso = ui("NGO drives are only available in India for now.");
      if (!driveLoc.stateIso) e.stateIso = ui("Choose the state");
      if (!driveLoc.city.trim() || driveLoc.city.length > 100) e.city = ui("Enter the city");
      if (driveLoc.locality.length > 100) e.locality = ui("Locality cannot exceed 100 characters");
      if (!/^[1-9][0-9]{5}$/.test(driveLoc.pincode.trim())) e.pincode = ui("Enter a 6-digit PIN code");
      { const a = dropOffAddress.trim(); if (a.length < 10 || a.length > 300) e.dropOffAddress = a ? "Enter the full address in 10 to 300 characters" : "Enter the full address of the NGO / drop-off point"; }
      if (driveLoc.latitude == null || driveLoc.longitude == null) e.latitude = ui("Drop the pin on the map");
      if (radiusKm(radiusChoice, customRadius) == null) e.pickupRadiusKm = ui("Choose a distance from 1 to 500 km");
    }
    if (s === "drive-details") {
      if (!title.trim() || title.length < 10 || title.length > 80) e.title = ui("Title must be 10-80 characters");
      if (tagline.trim() && tagline.length > 100) e.tagline = ui("Tagline cannot exceed 100 characters");
      if (!category) e.category = ui("Category is required");
      if (!itemName.trim() || itemName.length < 2 || itemName.length > 60) e.itemName = ui("Item name must be 2-60 characters");
      if (quantity === "" || quantity < 2 || quantity > 10000) e.quantity = ui("Drives collect in bulk: ask for 2 to 10000");
      if (!unit) e.unit = ui("Unit is required");
      if (photos.length > 5) e.photos = ui("Up to 5 reference photos");
      if (!condition) e.condition = ui("Condition is required");
      if (!details.trim()) e.details = ui("Add the details donors need");
      else if (details.length > DETAILS_MAX) e.details = `Details cannot exceed ${DETAILS_MAX} characters`;
      if (!whoFor.trim() || whoFor.length < 10 || whoFor.length > 300) e.whoFor = ui("Who is this for must be 10-300 characters");
      if (!whyNow.trim() || whyNow.length < 10 || whyNow.length > 300) e.whyNow = ui("Why now must be 10-300 characters");
      if (!whatChanges.trim() || whatChanges.length < 10 || whatChanges.length > 300) e.whatChanges = ui("What will change must be 10-300 characters");
      if (category === "Clothing") {
        if (sizesNeeded.trim().length < 2 || sizesNeeded.trim().length > 120) e.sizes = "Sizes needed must be 2-120 characters";
        if (clothesFor.trim().length < 2 || clothesFor.trim().length > 80) e.fits = "Who the clothes are for must be 2-80 characters";
      }
      if (category === "Furniture") {
        const cm = (v: string) => { const n = Number(v); return v.trim() !== "" && n > 0 && n <= 1000; };
        if (!cm(lengthCm)) e.lengthCm = "Length must be 1 to 1000 cm";
        if (!cm(breadthCm)) e.breadthCm = "Breadth must be 1 to 1000 cm";
        if (!cm(heightCm)) e.heightCm = "Height must be 1 to 1000 cm";
        if (weightKg.trim() && !(Number(weightKg) > 0 && Number(weightKg) <= 2000)) e.weightKg = "Weight must be 1 to 2000 kg";
        if (material.length > 60) e.material = "Material cannot exceed 60 characters";
      }
    }
    if (s === "beneficiaries-handover") {
      if (beneficiaryGroups.length === 0) e.beneficiaryGroups = "Choose at least one beneficiary group";
      else if (otherGroup != null && otherTextError(otherGroup)) e.beneficiaryGroups = "Please specify the beneficiary group (2–60 letters)";
      if (beneficiaryCount === "" || beneficiaryCount < 1) e.beneficiaryCount = ui("Enter how many people will benefit (at least 1)");
      if (!beneficiaryDescription.trim() || beneficiaryDescription.length > 120) e.beneficiaryDescription = ui("About the beneficiaries must be 1-120 characters");
      { const err = neededByError(neededBy); if (err) e.neededBy = err; }
      if (SHOW_HANDOVER_MODE && !handoverMode) e.handoverMode = ui("Select a handover mode");
      if (availableDays.length === 0) e.availableDays = ui("Select at least one day");
      if (!availableFrom) e.availableFrom = ui("Select a start time");
      if (!availableTo) e.availableTo = ui("Select an end time");
      else if (hoursError(availableFrom, availableTo)) e.availableTo = hoursError(availableFrom, availableTo);
      if (!changemakerName.trim() || changemakerName.length > 100) e.changemakerName = ui("Name is required (up to 100 characters)");
      if (!ROLE_PATTERN.test(changemakerRole.trim())) e.changemakerRole = "Role must be 2-60 letters (spaces and . , - & allowed), not numbers";
      if (!changemakerPhotoUrl) e.changemakerPhoto = ui("Photo of the person leading this drive is required");
      if (!changemakerWhy.trim() || changemakerWhy.length < 30 || changemakerWhy.length > 300) e.changemakerWhy = ui("Why you do this work must be 30-300 characters (2 to 3 lines)");
      if (!contactName.trim()) e.contactName = "Handover contact name is required";
      if (!/^[6-9]\d{9}$/.test(contactPhone.trim())) e.contactPhone = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9";
      extraContacts.forEach((c, i) => {
        if (c.name.trim().length < 2) e[`extraContacts.${i}.name`] = "Enter this person's name";
        if (!/^[6-9]\d{9}$/.test(c.phone.trim())) e[`extraContacts.${i}.phone`] = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9";
        const emailProblem = contactEmailError(c.email, c.phone);
        if (emailProblem) e[`extraContacts.${i}.email`] = emailProblem;
        // Repeats of someone already listed: say so, rather than a vague count error.
        const earlier = [{ phone: contactPhone, email: contactEmail }, ...extraContacts.slice(0, i)];
        const who = (j: number) => (j === 0 ? "the first contact" : `Contact ${j + 1}`);
        const samePhone = earlier.findIndex((p) => p.phone.trim() && p.phone.trim() === c.phone.trim());
        if (samePhone >= 0 && !e[`extraContacts.${i}.phone`]) e[`extraContacts.${i}.phone`] = `Same number as ${who(samePhone)}. Each contact must be a different person with their own number.`;
        const sameEmail = earlier.findIndex((p) => p.email.trim() && p.email.trim().toLowerCase() === c.email.trim().toLowerCase());
        if (sameEmail >= 0 && !e[`extraContacts.${i}.email`]) e[`extraContacts.${i}.email`] = `Same email as ${who(sameEmail)}. Each contact needs their own email.`;
      });
      { const emailProblem = contactEmailError(contactEmail, contactPhone);
        if (emailProblem) e.contactEmail = emailProblem; }
      { const required = editId === null ? MIN_HANDOVER_CONTACTS : Math.min(MIN_HANDOVER_CONTACTS, storedPhones.length);
        const people = new Set([contactPhone, ...extraContacts.map((c) => c.phone)].map((p) => p.trim()).filter(Boolean)).size;
        const listed = [contactPhone, ...extraContacts.map((c) => c.phone)].map((p) => p.trim()).filter(Boolean).length;
        if (people < required) e.handoverContacts = listed > people
          ? `You've added the same details more than once. Add at least ${required} different people.`
          : `Add at least ${required} different people`; }
      if (altContact.trim()) {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(altContact.trim());
        const isPhone = /^\d{10}$/.test(altContact.trim());
        if (!isEmail && !isPhone) e.altContact = ui("Alternate contact must be a valid email or 10-digit phone");
      }
      if (pastWorkUrl.trim()) {
        if (!safeExternalUrl(pastWorkUrl)) e.pastWorkUrl = ui("Enter a website address, like www.ourngo.org");
      }
    }
    return e;
  }

  /** Email is needed for anyone new; someone already on the drive keeps what is stored. */
  function contactEmailError(email: string, phone: string): string | null {
    const value = email.trim();
    if (value) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 255 ? null : "Enter a valid email address";
    return storedPhones.includes(phone.trim()) ? null : "Enter this person's email";
  }

  function validateStep(s: NgoDriveStep): boolean {
    const e = stepErrors(s);
    setFieldErrors(e);
    return Object.keys(e).length === 0;
  }

  // The step's button stays grey until this is empty. Errors appear per field: when it is left, then follow its value.
  const liveErrors = stepErrors(step);
  const liveErrorsKey = JSON.stringify(liveErrors);
  const leftFields = useRef(new Set<string>());
  useEffect(() => { leftFields.current.clear(); }, [step]);
  useEffect(() => {
    const live = JSON.parse(liveErrorsKey) as Record<string, string>;
    setFieldErrors((prev) => {
      let next = prev;
      for (const k of new Set([...leftFields.current, ...Object.keys(prev).filter((x) => prev[x])])) {
        if (!leftFields.current.has(k) && !(k in live) && !isLiveField.current.has(k)) continue;
        const v = live[k] ?? "";
        if ((prev[k] ?? "") !== v) next = { ...next, [k]: v };
      }
      return next;
    });
    Object.keys(live).forEach((k) => isLiveField.current.add(k));
  }, [liveErrorsKey]);
  // Keys this form validates itself (a server-sent error on any other key stays until the next submit).
  const isLiveField = useRef(new Set<string>());

  function handleFieldLeft(ev: React.FocusEvent<HTMLElement>) {
    const t = ev.target as HTMLInputElement;
    const key = t.name || t.id;
    if (!key) return;
    leftFields.current.add(key);
    const message = liveErrors[key];
    setFieldErrors((prev) => ((prev[key] ?? "") === (message ?? "") ? prev : { ...prev, [key]: message ?? "" }));
  }

  const stepIsValid = Object.keys(liveErrors).length === 0;
  const allStepsValid = NGO_DRIVE_STEPS.filter((s) => !editParam || s !== "drive-location").every((s) => Object.keys(stepErrors(s)).length === 0);
  const incompleteHint = (
    <p id="step-incomplete-hint" data-testid="step-incomplete-hint" className="basis-full text-right text-2xs text-slate-500 dark:text-slate-400 max-md:order-first max-md:text-left">
      <UiText>Complete the required fields to continue.</UiText> {Object.values(liveErrors)[0] ?? ""}
    </p>
  );
  const GREEN = "bg-ngo-700 text-white hover:bg-ngo-800";
  const GREY = "cursor-not-allowed bg-slate-300 text-slate-600 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-300";

  async function handleNext() {
    if (step === "drive-location" && locationStepRef.current && !(await locationStepRef.current.flush())) return;
    if (!validateStep(step)) { toast.error(ui("Please fix the highlighted fields")); return; }
    const i = ngoStepIndex(step);
    if (i < NGO_DRIVE_STEPS.length - 1) goToStep(NGO_DRIVE_STEPS[i + 1], 1);
  }

  const contactsKey = JSON.stringify([contactName, contactPhone, contactEmail, extraContacts]);
  const [savedContactsKey, setSavedContactsKey] = useState<string | null>(null);
  const [contactsJustSaved, setContactsJustSaved] = useState(false);
  useEffect(() => { if (draftLoaded && savedContactsKey === null) setSavedContactsKey(contactsKey); }, [draftLoaded, savedContactsKey, contactsKey]);
  const contactsUnsaved = savedContactsKey !== null && savedContactsKey !== contactsKey;

  /** Checks only the contacts, then stores them at once (the draft; an edited drive saves on Submit). */
  async function saveContacts() {
    const all = stepErrors("beneficiaries-handover");
    const problems = Object.fromEntries(Object.entries(all).filter(([k]) => /^(contact|extraContacts|handoverContacts)/.test(k)));
    setFieldErrors((prev) => ({ ...Object.fromEntries(Object.entries(prev).filter(([k]) => !/^(contact|extraContacts|handoverContacts)/.test(k))), ...problems }));
    setContactsJustSaved(false);
    if (Object.keys(problems).length > 0) return;
    await saveDraft(true);
    setSavedContactsKey(contactsKey);
    setContactsJustSaved(true);
  }

  /** Back: the previous step; from the first step, the NGO dashboard. */
  function handleBack() {
    if (step === firstStep || step === "drive-type") { router.push("/dashboard/ngo"); return; }
    const i = ngoStepIndex(step);
    goToStep(i > 0 ? NGO_DRIVE_STEPS[i - 1] : "drive-type", -1);
  }

  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** Deletes the draft here and on the server (which also deletes its photos no drive uses). */
  async function handleDiscardDraft() {
    setConfirmDiscard(false);
    if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
    try {
      if (!IS_NGO_DEMO_MODE) await deleteNgoDriveDraft();
      localStorage.removeItem(DRAFT_KEY);
      toast.success("Draft discarded");
      router.push("/dashboard/ngo");
    } catch {
      toast.error("We couldn't discard the draft. Please try again.");
    }
  }

  async function handleSaveExit() {
    await saveDraft(true);
    toast.success(ui("Draft saved"));
    router.push("/dashboard/ngo");
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const payload = {
        driveType: "ITEMS" as const,
        title: title.trim(),
        tagline: tagline.trim() || undefined,
        category,
        itemName: itemName.trim(),
        quantity: Number(quantity),
        unit,
        condition,
        mustBeWorking,
        requireClean,
        categoryDetails: categoryDetailsPayload(),
        details: details.trim(),
        photos: photos.map((p, idx) => ({ url: p.url, storageKey: p.storageKey, sortOrder: idx })),
        // The card image: the cover, else the first reference photo.
        referencePhotoUrl: coverPhoto?.url || photos[0]?.url || undefined,
        coverPhotoUrl: coverPhoto?.url || undefined,
        coverPhotoKey: coverPhoto?.storageKey || undefined,
        whoFor: whoFor.trim(),
        whyNow: whyNow.trim(),
        whatChanges: whatChanges.trim(),
        locationArea: driveLoc.locality.trim(),
        locationCity: driveLoc.city.trim(),
        locationCountry: driveLoc.countryIso,
        locationState: driveLoc.stateIso,
        locationPincode: driveLoc.pincode.trim(),
        locationLatitude: driveLoc.latitude,
        locationLongitude: driveLoc.longitude,
        dropOffAddress: dropOffAddress.trim(),
        pickupRadiusKm: radiusKm(radiusChoice, customRadius),
        urgency,
        beneficiaryGroups,
        beneficiaryCount: Number(beneficiaryCount),
        beneficiaryDescription: beneficiaryDescription.trim(),
        neededBy,
        availableDays,
        availableFrom,
        availableTo,
        // Hidden choice: every drive is BOTH (see SHOW_HANDOVER_MODE).
        handoverMode: SHOW_HANDOVER_MODE ? handoverMode : "BOTH" as const,
        changemakerName: changemakerName.trim(),
        changemakerRole: changemakerRole.trim(),
        changemakerPhotoUrl: changemakerPhotoUrl || undefined,
        changemakerPhotoKey: changemakerPhotoKey || undefined,
        changemakerWhy: changemakerWhy.trim(),
        contactName: contactName.trim(),
        // The handover page's Call button dials this number (handoverDetails.contactPhone).
        contactPhone: `+91${contactPhone.trim()}`,
        // Every handover contact, first = primary (the one the Call button uses).
        handoverContacts: [
          { name: contactName.trim(), phone: `+91${contactPhone.trim()}`, email: contactEmail.trim() || undefined },
          ...extraContacts.map((c) => ({ name: c.name.trim(), phone: `+91${c.phone.trim()}`, email: c.email.trim() || undefined })),
        ],
        altContact: altContact.trim() || undefined,
        pastWorkUrl: safeExternalUrl(pastWorkUrl) || undefined,
        declarationsVersion: "v2",
        declarations: {
          accurate: declAccurate,
          usedOnlyForBeneficiaries: declUsedOnly,
          proofWithin48h: declProof,
          facesWithConsent: declFaces,
          notDuplicate: declNotDuplicate,
          falseInfoConsequences: declFalseInfo,
          contactConsent: declContact,
        },
      };

      if (IS_NGO_DEMO_MODE) {
        const newDrive = {
          id: Date.now(),
          ...payload,
          status: "PENDING_VERIFICATION",
          createdAt: new Date().toISOString(),
          userId: user?.id,
          itemsPledged: 0,
        };
        const existing = JSON.parse(localStorage.getItem(DEMO_DRIVES_KEY) || "[]");
        localStorage.setItem(DEMO_DRIVES_KEY, JSON.stringify([newDrive, ...existing]));
      } else if (editId !== null) {
        await updateNgoDrive(editId, payload);
      } else {
        await createNgoDrive(payload);
      }
      
      if (editId === null) {
        localStorage.removeItem(DRAFT_KEY);
        if (serverSaveTimer.current) clearTimeout(serverSaveTimer.current);
        // The new drive uses the draft's photos, so the server keeps them.
        if (!IS_NGO_DEMO_MODE) void deleteNgoDriveDraft().catch(() => {});
      }
      setSubmitted(true);
    } catch (e) {
      const body = e instanceof ApiError ? (e.data as { fieldErrors?: { field?: string; message?: string }[] } | undefined) : undefined;
      const errors = (body?.fieldErrors ?? []).filter(f => f?.message);
      if (errors.length > 0) {
        const byField: Record<string, string> = {};
        errors.forEach(f => { if (f.field && f.field !== "drive") byField[f.field] = f.message!; });
        setFieldErrors(byField);
        toast.error(errors.map(f => f.message).join(" · "));
      } else {
        toast.error(e instanceof Error && e.message ? e.message : ui("Something went wrong. Please try again."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const allDeclarationsChecked = declAccurate && declUsedOnly && declProof && declFaces && declNotDuplicate && declFalseInfo && declContact;

  function toggleAllDeclarations(checked: boolean) {
    setDeclAccurate(checked);
    setDeclUsedOnly(checked);
    setDeclProof(checked);
    setDeclFaces(checked);
    setDeclNotDuplicate(checked);
    setDeclFalseInfo(checked);
    setDeclContact(checked);
  }

  if (authLoading || !user) return <FormSkeleton />;
  if (editLoadError) {
    return (
      <div role="alert" className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col items-center pt-24 px-4 text-center">
        <button type="button" onClick={() => router.push("/dashboard/ngo")} className="mb-6 inline-flex min-h-11 items-center gap-2 self-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ArrowLeft className="size-4" aria-hidden />Back</button>
        <h1 className="text-xl font-bold text-stone-900 dark:text-white mb-2"><UiText>This drive can&apos;t be edited</UiText></h1>
        <p className="text-stone-500 mb-6">{editLoadError}</p>
        <Link href="/dashboard/ngo" className="px-6 py-2.5 rounded-full bg-ngo-700 text-white font-bold hover:bg-ngo-600"><UiText>Go to dashboard</UiText></Link>
      </div>
    );
  }
  if (!settled) {
    if (statusError && !statusLoading) {
      return (
        <div role="alert" className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col items-center pt-24 px-4 text-center">
          <button type="button" onClick={() => router.push("/dashboard/ngo")} className="mb-6 inline-flex min-h-11 items-center gap-2 self-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ArrowLeft className="size-4" aria-hidden />Back</button>
          <h1 className="text-xl font-bold text-stone-900 dark:text-white mb-2"><UiText>We couldn&apos;t check your NGO status</UiText></h1>
          <p className="text-stone-500 mb-6">{statusError}</p>
          <button type="button" onClick={() => void refreshStatus()} className="px-6 py-2.5 rounded-full bg-ngo-700 text-white font-bold hover:bg-ngo-600">
            <UiText>Try again</UiText>
          </button>
        </div>
      );
    }
    return <FormSkeleton />;
  }

  if (settled.isVerified && !settled.canStartDrive && editId === null && !submitted) {
    return (
      <div className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col items-center pt-24 px-4 text-center">
        <button type="button" onClick={() => router.push("/dashboard/ngo")} className="mb-6 inline-flex min-h-11 items-center gap-2 self-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ArrowLeft className="size-4" aria-hidden />Back</button>
        <div className="w-12 h-12 text-stone-300 dark:text-zinc-700 mb-4"><ShieldCheck className="w-full h-full" /></div>
        <h1 className="text-xl font-bold text-stone-900 dark:text-white mb-2"><UiText>One drive at a time</UiText></h1>
        <p className="text-stone-500 mb-6 max-w-md ck-user-text">{driveLockReason}</p>
        <Link href="/dashboard/ngo" className="px-6 py-2.5 rounded-full bg-ngo-700 text-white font-bold hover:bg-ngo-600">
          <UiText>Go to dashboard</UiText>
        </Link>
      </div>
    );
  }

  if (settled.isVerified && settled.isPhotosDue && editId === null) {
    return (
      <div className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col items-center pt-24 px-4 text-center">
        <button type="button" onClick={() => router.push("/dashboard/ngo")} className="mb-6 inline-flex min-h-11 items-center gap-2 self-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ArrowLeft className="size-4" aria-hidden />Back</button>
        <div className="w-12 h-12 text-stone-300 dark:text-zinc-700 mb-4"><ShieldCheck className="w-full h-full" /></div>
        <h1 className="text-xl font-bold text-stone-900 dark:text-white mb-2"><UiText>Handover photos due</UiText></h1>
        <p className="text-stone-500 mb-6">{df("uploadHandoverPhotosFirst", { name: photosDueRequestName || ui("your recent handover") })}</p>
        <Link href="/ngo/handovers" className="px-6 py-2.5 rounded-full bg-ngo-700 text-white font-bold hover:bg-ngo-600">
          <UiText>Go to Handovers &amp; Photos</UiText>
        </Link>
        <Link href="/dashboard/ngo" className="mt-3 text-sm font-bold text-ngo-700 hover:underline">
          <UiText>Go to dashboard</UiText>
        </Link>
      </div>
    );
  }

  // "Drive submitted!" as a popup over the form. One drive at a time, so no "Start another drive" button here.
  const submittedPopup = submitted ? (
    <Dialog open onOpenChange={() => { /* closed with the buttons only */ }}>
      <DialogContent data-ck-role-theme="ngo" data-testid="drive-submitted" showCloseButton={false} className="block max-w-md p-8 text-center">
        <div className="w-16 h-16 bg-ngo-100 dark:bg-ngo-900/30 text-ngo-700 dark:text-ngo-300 rounded-2xl flex items-center justify-center mx-auto mb-6">
          <ShieldCheck className="w-8 h-8" aria-hidden />
        </div>
        <DialogTitle className="text-2xl font-bold text-stone-900 dark:text-stone-100 mb-2"><UiText>Drive submitted!</UiText></DialogTitle>
        <DialogDescription className="text-stone-500 dark:text-stone-400 text-sm mb-6 leading-relaxed">
          <UiText>Our team is reviewing your drive to ensure all details and safeguards are met. It usually goes live within 2 to 4 hours.</UiText>
        </DialogDescription>
        <div className="space-y-3">
          <Link href="/dashboard/ngo" className="block w-full py-3 px-4 rounded-xl bg-ngo-700 hover:bg-ngo-800 text-white font-bold text-sm transition-colors">
            <UiText>Go to NGO dashboard</UiText>
          </Link>
          <Link href="/dashboard/ngo?tab=drives" aria-describedby="one-drive-note"
            className="block w-full py-3 px-4 rounded-xl border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-stone-200 font-semibold text-sm hover:bg-stone-50 dark:hover:bg-zinc-800">
            <UiText>View my drives</UiText>
          </Link>
          <p id="one-drive-note" className="text-xs text-stone-500 dark:text-stone-400"><UiText>You can start another drive once this one is completed with proof.</UiText></p>
        </div>
      </DialogContent>
    </Dialog>
  ) : null;

  const availability = NGO_DRIVE_STEPS.reduce((acc, s) => {
    const i = ngoStepIndex(s);
    const current = ngoStepIndex(step as NgoDriveStep);
    acc[s] = { complete: i < current, canNavigate: i < current };
    return acc;
  }, {} as Record<NgoDriveStep, { complete: boolean; canNavigate: boolean }>);

  function focusField(field: string) {
    const el = document.querySelector<HTMLElement>(`[name="${field}"], [data-field="${field}"]`);
    if (!el) return;
    el.focus();
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }

  const drivePreviewFiles = [
    ...(coverPhoto ? [{ key: "cover", name: ui("Drive cover"), url: coverPhoto.previewUrl || coverPhoto.url, mimeType: "image/jpeg" }] : []),
    ...photos.map((p, i) => ({ key: `ref-${i}`, name: `${ui("Reference photo")} ${i + 1}`, url: p.previewUrl || p.url, mimeType: "image/jpeg" })),
    ...(changemakerPhotoUrl ? [{ key: "changemaker", name: ui("Changemaker"), url: changemakerPreviewUrl || changemakerPhotoUrl, mimeType: "image/jpeg" }] : []),
  ];

  const minDateStr = istDatePlus(3);
  const maxDateStr = istDatePlus(90);

  const showWorkingOrderOption = showsWorkingOrder(category);
  const showRequireCleanOption = showsRequireClean(category);
  // Shown as soon as the times change; Next stays disabled while it is wrong.
  const hoursProblem = hoursError(availableFrom, availableTo);
  const chipClass = (active: boolean) => `px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${active ? "bg-ngo-700 border-ngo-700 text-white" : "bg-white border-stone-200 text-stone-600 hover:bg-stone-50"}`;

  const step1 = (
    <div className="grid items-start gap-5 md:grid-cols-2">
      {/* Left Column */}
      <div className="min-w-0 space-y-5">
        {/* 1. Drive Parameters */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="params-heading">
          <h3 id="params-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>1. Drive Parameters</UiText></h3>
          
          <WizardField label={ui("Drive title")} required error={fieldErrors.title} hint={`${title.length}/80`}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="title" maxLength={80} placeholder={ui("e.g. Winter blankets for Kandivali Elder Shelter")} value={title} onChange={e => setTitle(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          <WizardField label={ui("Short tagline")} error={fieldErrors.tagline} hint={`${tagline.length}/100`}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="tagline" maxLength={100} placeholder={ui("e.g. 50 students are sitting in class without a pen")} value={tagline} onChange={e => setTagline(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>
          
          <WizardField label={ui("Category")} required error={fieldErrors.category}>
            {({ id, describedBy, invalid }) => (
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id={id} data-field="category" aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`}>
                  <SelectValue placeholder={ui("Select category")} />
                </SelectTrigger>
                <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}><CategoryName id={c} /></SelectItem>)}</SelectContent>
              </Select>
            )}
          </WizardField>
  
          <WizardField label={ui("Item name")} required error={fieldErrors.itemName}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="itemName" maxLength={60} placeholder={ui("e.g. Blankets")} value={itemName} onChange={e => setItemName(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>
  
          <div className="grid grid-cols-2 gap-4">
            <WizardField label={ui("Quantity")} required error={fieldErrors.quantity}>
              {({ id, describedBy, invalid }) => (
                <Input id={id} name="quantity" type="number" min={2} max={10000} placeholder="e.g. 40" value={quantity} onChange={e => setQuantity(e.target.value ? Number(e.target.value) : "")} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
              )}
            </WizardField>
            <WizardField label={ui("Unit")} required error={fieldErrors.unit}>
              {({ id, describedBy, invalid }) => (
                <Select value={unit} onValueChange={setUnit as any}>
                  <SelectTrigger id={id} data-field="unit" aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {UNITS.map(u => <SelectItem key={u.id} value={u.id}>{u.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
            </WizardField>
          </div>

        </section>

        {/* 4. Drive Story */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="story-heading">
          <h3 id="story-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>2. Drive Story</UiText></h3>
          
          <WizardField label={ui("Details")} required error={fieldErrors.details} hint={df("detailsHint", { count: details.length, max: DETAILS_MAX })}>
            {({ id, describedBy, invalid }) => (
              <Textarea id={id} name="details" rows={3} value={details} onChange={e => setDetails(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid || details.length > DETAILS_MAX ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          {legacyDescription && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="font-semibold mb-1"><UiText>Previous description (rewrite into the three sections below):</UiText></p>
              <p className="whitespace-pre-wrap ck-user-text">{legacyDescription}</p>
            </div>
          )}

          <WizardField label={ui("Who is this for?")} required error={fieldErrors.whoFor} hint={df("whoForHint", { count: whoFor.length })}>
            {({ id, describedBy, invalid }) => (
              <Textarea id={id} name="whoFor" rows={3} placeholder={ui("e.g. 50 children residing in our rural learning center...")} value={whoFor} onChange={e => setWhoFor(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid || whoFor.length > 300 ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          <WizardField label={ui("Why now?")} required error={fieldErrors.whyNow} hint={df("whyNowHint", { count: whyNow.length })}>
            {({ id, describedBy, invalid }) => (
              <Textarea id={id} name="whyNow" rows={3} placeholder={ui("e.g. The monsoon season has started and leaky roofs damaged the previous stock...")} value={whyNow} onChange={e => setWhyNow(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid || whyNow.length > 300 ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          <WizardField label={ui("What will change after donors give?")} required error={fieldErrors.whatChanges} hint={df("whatChangesHint", { count: whatChanges.length })}>
            {({ id, describedBy, invalid }) => (
              <Textarea id={id} name="whatChanges" rows={3} placeholder={ui("e.g. Students will attend school daily without falling sick...")} value={whatChanges} onChange={e => setWhatChanges(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid || whatChanges.length > 300 ? "border-red-500" : ""}`} />
            )}
          </WizardField>
        </section>

      </div>
  
      {/* Right Column */}
      <div className="min-w-0 space-y-5">
        {/* 2. Urgency Classification */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="urgency-heading">
          <h3 id="urgency-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>3. Urgency Classification</UiText></h3>
          <fieldset className="space-y-1">
            <legend className="text-xs font-bold text-stone-700 dark:text-stone-200 mb-1"><UiText>Urgency Level</UiText></legend>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {URGENCIES.map(u => (
                <button key={u.value} type="button" onClick={() => setUrgency(u.value as any)}
                  aria-pressed={urgency === u.value}
                  className={`min-h-10 flex-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${urgency === u.value ? "bg-white text-ngo-900 shadow-sm dark:bg-slate-700 dark:text-ngo-200" : "text-slate-500 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700"}`}>
                  {u.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-stone-500 mt-2"><UiText>Use High or Critical only when the need is time-sensitive.</UiText></p>
          </fieldset>
        </section>
  
        {/* 3. Item Requirements */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="item-req-heading">
          <h3 id="item-req-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>4. Item Requirements</UiText></h3>
          
          <WizardField label={ui("Condition accepted")} required error={fieldErrors.condition} hint={wizardConditionHelper(condition) ? dc(wizardConditionHelper(condition)) : undefined}>
            {({ id, describedBy, invalid }) => (
              <Select value={condition} onValueChange={setCondition as any}>
                <SelectTrigger id={id} data-field="condition" aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WIZARD_DRIVE_CONDITIONS.map(c => <SelectItem key={c.value} value={c.value}>{dc(c.label)}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </WizardField>

          {showWorkingOrderOption && (
            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={mustBeWorking}
                onChange={e => setMustBeWorking(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-ngo-600 focus:ring-ngo-500"
              />
              <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                <UiText>Items must be in working order</UiText>
              </span>
            </label>
          )}

          {showRequireCleanOption && (
            <label className="flex items-center gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={requireClean}
                onChange={e => setRequireClean(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-ngo-600 focus:ring-ngo-500"
              />
              <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                <UiText>Items must be washed and clean</UiText>
              </span>
            </label>
          )}

          {category === "Clothing" && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700" data-testid="clothing-sizing">
              <p className="text-xs font-bold text-stone-700 dark:text-stone-200">Sizing<span className="text-red-500">*</span></p>
              <WizardField label="Sizes needed" required error={fieldErrors.sizes} hint="e.g. S, M, L or 0–2 yrs, 6–8 yrs">
                {({ id, describedBy, invalid }) => (
                  <Input id={id} name="sizes" maxLength={120} value={sizesNeeded} onChange={e => setSizesNeeded(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} />
                )}
              </WizardField>
              <WizardField label="Who are the clothes for?" required error={fieldErrors.fits} hint="e.g. Men, Women, Boys 6–12 yrs">
                {({ id, describedBy, invalid }) => (
                  <Input id={id} name="fits" maxLength={80} value={clothesFor} onChange={e => setClothesFor(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} />
                )}
              </WizardField>
            </div>
          )}

          {category === "Furniture" && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700" data-testid="furniture-dimensions">
              <p className="text-xs font-bold text-stone-700 dark:text-stone-200">Dimensions<span className="text-red-500">*</span></p>
              <div className="grid grid-cols-3 gap-2">
                {([["lengthCm", "Length (cm)", lengthCm, setLengthCm], ["breadthCm", "Breadth (cm)", breadthCm, setBreadthCm], ["heightCm", "Height (cm)", heightCm, setHeightCm]] as const).map(([name, label, value, set]) => (
                  <WizardField key={name} label={label} required error={fieldErrors[name]}>
                    {({ id, describedBy, invalid }) => (
                      <Input id={id} name={name} type="number" inputMode="decimal" min={1} max={1000} value={value} onChange={e => set(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
                    )}
                  </WizardField>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <WizardField label="Approx. weight (kg)" error={fieldErrors.weightKg} hint="Optional">
                  {({ id, describedBy, invalid }) => (
                    <Input id={id} name="weightKg" type="number" inputMode="decimal" min={1} max={2000} value={weightKg} onChange={e => setWeightKg(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
                  )}
                </WizardField>
                <WizardField label="Material" error={fieldErrors.material} hint="Optional, e.g. wood">
                  {({ id, describedBy, invalid }) => (
                    <Input id={id} name="material" maxLength={60} value={material} onChange={e => setMaterial(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
                  )}
                </WizardField>
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input type="checkbox" checked={needsAssembly} onChange={e => setNeedsAssembly(e.target.checked)} className="w-4 h-4 rounded border-slate-300 text-ngo-600 focus:ring-ngo-500" />
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">Needs assembly</span>
              </label>
            </div>
          )}
        </section>

        {/* Photos: the drive cover and the optional reference photos */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="photos-heading">
          <h3 id="photos-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>Photos</UiText></h3>
          <div className="space-y-2" data-testid="drive-cover-field">
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-200"><UiText>Drive cover photo</UiText> <span className="text-stone-400 font-normal"><UiText>(optional)</UiText></span></p>
            <p className="text-2xs text-stone-500 dark:text-stone-400"><UiText>A real photo of your work, such as volunteers with collected items or a past distribution. Landscape, no identifiable faces of children.</UiText></p>
            {coverPhoto ? (
              <UploadedFilePreview
                file={drivePhotoFile(coverPhoto, ui("Drive cover"))}
                kind="photo"
                label={ui("Drive cover")}
                onPreview={() => setDrivePreviewIndex(0)}
                onReplace={() => document.getElementById("cover-upload")?.click()}
                onRemove={handleRemoveCover}
                disabled={coverUploading}
              />
            ) : (
              <button type="button" onClick={() => document.getElementById("cover-upload")?.click()} disabled={coverUploading}
                className="flex aspect-[16/9] w-full max-w-xs flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 text-xs font-semibold text-slate-600 hover:border-ngo-600 dark:border-zinc-700 dark:text-slate-300">
                {coverUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UploadCloud className="w-5 h-5 mb-1" /><UiText>Add cover photo</UiText></>}
              </button>
            )}
            <input id="cover-upload" type="file" accept="image/jpeg, image/png, image/webp" className="hidden" onChange={handleCoverUpload} />
          </div>
          {/* Reference photos (optional, 0 to 5): shown only on the drive page */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-200 block">
              <UiText>Reference photos: how you&apos;d like the items to look</UiText> <span className="text-stone-400 font-normal">{df("optionalCount", { count: photos.length, max: 5 })}</span>
            </label>
            <p className="text-xs text-stone-500"><UiText>Show the need, not identifiable faces of children without consent.</UiText></p>
            {fieldErrors.photos && <p className="text-xs text-red-500">{fieldErrors.photos}</p>}
            
            <div className="space-y-2 pt-1">
              {photos.map((photo, idx) => (
                <div key={photo.url + idx} className="space-y-1">
                  <UploadedFilePreview
                    file={drivePhotoFile(photo, `${ui("Reference photo")} ${idx + 1}`)}
                    kind="photo"
                    label={`${ui("Reference photo")} ${idx + 1}`}
                    onPreview={() => setDrivePreviewIndex(drivePreviewFiles.findIndex((f) => f.key === `ref-${idx}`))}
                    onReplace={() => { replaceIndex.current = idx; document.getElementById("photo-replace-upload")?.click(); }}
                    onRemove={() => handleRemovePhoto(idx)}
                    disabled={photoUploading}
                  />
                  {idx === 0 ? (
                    <span className="inline-block bg-ngo-700 text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"><UiText>Cover</UiText></span>
                  ) : (
                    <button type="button" onClick={() => handleMakeCover(idx)} className="text-2xs font-bold text-ngo-700 hover:underline dark:text-ngo-300">
                      <UiText>Make cover</UiText>
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">

              {photos.length < 5 && (
                <button
                  type="button"
                  onClick={() => document.getElementById("photos-upload")?.click()}
                  disabled={photoUploading}
                  className="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 dark:border-zinc-700 hover:border-ngo-600 dark:hover:border-ngo-400 flex flex-col items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                >
                  <UploadCloud className="w-5 h-5 mb-1" />
                  {photoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : ui("Add photo")}
                </button>
              )}
              <input
                id="photos-upload"
                type="file"
                multiple
                accept="image/jpeg, image/png, image/webp"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <input id="photo-replace-upload" type="file" accept="image/jpeg, image/png, image/webp" className="hidden" onChange={handleReplacePhoto} />
            </div>
            <p className="text-2xs text-stone-400"><UiText>Show donors the kind of items you want, e.g. a sample blanket. Up to 5 images, 10 MB each.</UiText></p>
          </div>
        </section>
      </div>
    </div>
  );

  const step2 = (
    <div className="grid items-start gap-5 md:grid-cols-2">
      {/* Left Column */}
      <div className="min-w-0 space-y-5">
        {/* 1. Who Benefits */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="who-heading">
          <h3 id="who-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>1. Who Benefits</UiText></h3>
          
          <WizardField label="Groups" required error={fieldErrors.beneficiaryGroups} hint="Choose all that apply.">
            {({ id, describedBy }) => (
              <div id={id} data-field="beneficiaryGroups" aria-describedby={describedBy} className="flex flex-wrap gap-2">
                {BENEFICIARY_GROUPS.map(g => {
                  // "Other" is on while the list holds the NGO's own group (or "Other" before it is typed).
                  const active = g === "Other" ? otherGroup != null : beneficiaryGroups.includes(g);
                  return (
                    <button key={g} type="button" aria-pressed={active} className={chipClass(active)}
                      onClick={() => setBeneficiaryGroups(prev => g === "Other"
                        ? (active ? prev.filter(x => x !== otherGroup) : [...prev, "Other"])
                        : active ? prev.filter(x => x !== g) : [...prev, g])}>{g}</button>
                  );
                })}
              </div>
            )}
          </WizardField>
          {otherGroup != null && (
            <OtherSpecifyField id="beneficiaryGroupOther" label={ui("Please specify the group")} value={otherGroup}
              onChange={(text) => setBeneficiaryGroups(prev => prev.map(x => (x === otherGroup ? text.replace(/,/g, "") || "Other" : x)))} />
          )}
  
          <WizardField label={ui("How many people will benefit?")} required error={fieldErrors.beneficiaryCount} hint={ui("People or families helped, not the number of items.")}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="beneficiaryCount" type="number" min={1} value={beneficiaryCount} onChange={e => setBeneficiaryCount(e.target.value ? Number(e.target.value) : "")} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          <WizardField label={ui("About the beneficiaries")} required error={fieldErrors.beneficiaryDescription} hint={`${beneficiaryDescription.length}/120`}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="beneficiaryDescription" maxLength={120} placeholder={ui("e.g. Class 5 students at a municipal school")} value={beneficiaryDescription} onChange={e => setBeneficiaryDescription(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>
        </section>
  
        {/* 2. Timeline */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="timeline-heading">
          <h3 id="timeline-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>2. Timeline</UiText></h3>
          <WizardField label={ui("Needed by")} required error={fieldErrors.neededBy}>
            {({ id, describedBy, invalid }) => (
              <div>
                <Input id={id} name="neededBy" type="date" onClick={openDatePicker} min={minDateStr} max={maxDateStr} value={neededBy} onChange={e => setNeededBy(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
                {neededBy && (
                  <p className="text-xs text-stone-500 mt-1">{df("neededByColon", { date: formatDateDDMMYYYY(neededBy) })}</p>
                )}
              </div>
            )}
          </WizardField>
        </section>

        {/* 4. Who is behind the drive */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="changemaker-heading">
          <h3 id="changemaker-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>3. Who is Behind the Drive</UiText></h3>

          <div className="grid grid-cols-2 gap-4">
            <WizardField label={ui("Name")} required error={fieldErrors.changemakerName} hint={`${changemakerName.length}/100`}>
              {({ id, describedBy, invalid }) => (
                <Input id={id} name="changemakerName" maxLength={100} placeholder={ui("e.g. Priya Nair")} value={changemakerName} onChange={e => setChangemakerName(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
              )}
            </WizardField>
            <WizardField label={ui("Role")} required error={fieldErrors.changemakerRole} hint={`${changemakerRole.length}/60`}>
              {({ id, describedBy, invalid }) => (
                <Input id={id} name="changemakerRole" type="text" maxLength={60} placeholder={ui("e.g. Program Coordinator")} value={changemakerRole} onChange={e => setChangemakerRole(e.target.value.replace(/[^A-Za-z .,&-]/g, ""))} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
              )}
            </WizardField>
          </div>

          <div>
            <label className="text-xs font-bold text-stone-700 dark:text-stone-200 block mb-1">
              <UiText>Photo</UiText><span className="text-red-500">*</span>
            </label>
            {fieldErrors.changemakerPhoto && <p className="text-xs text-red-500 mb-1">{fieldErrors.changemakerPhoto}</p>}
            <div className="flex items-center gap-4">
              {!changemakerPhotoUrl && <button
                type="button"
                onClick={() => document.getElementById("changemaker-photo-upload")?.click()}
                disabled={changemakerUploading}
                className="flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-zinc-700 rounded-lg hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <UploadCloud className="w-4 h-4" />
                {changemakerUploading ? ui("Uploading…") : ui("Upload Photo")}
              </button>}
              <input
                id="changemaker-photo-upload"
                type="file"
                accept="image/jpeg, image/png, image/webp"
                className="hidden"
                onChange={handleChangemakerPhotoUpload}
              />
              {changemakerPhotoUrl && (
                <UploadedFilePreview
                  className="flex-1 min-w-0"
                  file={drivePhotoFile({ url: changemakerPhotoUrl, previewUrl: changemakerPreviewUrl }, ui("Changemaker"))}
                  kind="photo"
                  label={ui("Changemaker")}
                  onPreview={() => setDrivePreviewIndex(drivePreviewFiles.findIndex((f) => f.key === "changemaker"))}
                  onReplace={() => document.getElementById("changemaker-photo-upload")?.click()}
                  onRemove={handleRemoveChangemakerPhoto}
                  disabled={changemakerUploading}
                />
              )}
            </div>
            <p className="text-2xs text-stone-500 mt-1.5"><UiText>Max 5 MB. JPG, PNG, WEBP.</UiText></p>
          </div>

          <WizardField label={ui("Why you do this work")} required error={fieldErrors.changemakerWhy} hint={df("twoToThreeLines", { count: changemakerWhy.length })}>
            {({ id, describedBy, invalid }) => (
              <Textarea id={id} name="changemakerWhy" rows={3} placeholder={ui("e.g. Having grown up in this community, ensuring every child has school supplies has been my personal calling for 6 years.")} value={changemakerWhy} onChange={e => setChangemakerWhy(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border ${invalid || changemakerWhy.length > 300 ? "border-red-500" : ""}`} />
            )}
          </WizardField>
        </section>
      </div>
  
      {/* Right Column */}
      <div className="min-w-0 space-y-5">
        {/* 3. Handover Availability */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="handover-heading">
          <h3 id="handover-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300"><UiText>4. Handover Availability</UiText></h3>
          <div className="p-3 bg-ngo-50 dark:bg-ngo-900/20 border border-ngo-100 dark:border-ngo-800 rounded-lg text-xs text-ngo-800 dark:text-ngo-200 leading-relaxed mb-4">
            <UiText>Your address is shown on the drive page. Your drive contact person&apos;s phone number is shared with a donor only after you accept their offer.</UiText>
          </div>

          {SHOW_HANDOVER_MODE && (
          <fieldset className="space-y-1">
            <legend className="text-xs font-bold text-stone-700 dark:text-stone-200 mb-1"><UiText>Handover mode*</UiText></legend>
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {HANDOVER_MODES.map(m => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setHandoverMode(m.value)}
                  aria-pressed={handoverMode === m.value}
                  className={`min-h-10 flex-1 rounded-md px-2 py-2 text-xs font-semibold transition-colors ${handoverMode === m.value ? "bg-white text-ngo-900 shadow-sm dark:bg-slate-700 dark:text-ngo-200" : "text-slate-500 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700"}`}
                >
                  {dc(m.label)}
                </button>
              ))}
            </div>
            {fieldErrors.handoverMode && <p className="text-xs text-red-500 mt-1">{fieldErrors.handoverMode}</p>}
          </fieldset>
          )}
          
          <WizardField label={ui("Available days")} required error={fieldErrors.availableDays} hint={ui("Days you can receive items or do pickups.")}>
            {({ id, describedBy }) => (
              <div id={id} data-field="availableDays" aria-describedby={describedBy} className="flex flex-wrap gap-2">
                {(() => {
                  const allSelected = DROP_OFF_DAYS.every(d => availableDays.includes(d.id));
                  return (
                    <button type="button" aria-pressed={allSelected}
                      onClick={() => setAvailableDays(allSelected ? [] : DROP_OFF_DAYS.map(d => d.id))}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${allSelected ? 'bg-ngo-700 border-ngo-700 text-white' : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'}`}>
                      <UiText>All</UiText>
                    </button>
                  );
                })()}
                {DROP_OFF_DAYS.map(day => {
                  const active = availableDays.includes(day.id);
                  return (
                    <button key={day.id} type="button" onClick={() => setAvailableDays(prev => active ? prev.filter(d => d !== day.id) : [...prev, day.id])} className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${active ? 'bg-ngo-700 border-ngo-700 text-white' : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-50'}`}>
                      {dc(day.label)}
                    </button>
                  );
                })}
              </div>
            )}
          </WizardField>
          
          <div className="grid grid-cols-2 gap-4">
            <WizardField label={ui("From (time)")} required error={fieldErrors.availableFrom}>
              {({ id, describedBy, invalid }) => (
                <TimePicker id={id} name="availableFrom" value={availableFrom} onChange={setAvailableFrom} aria-describedby={describedBy} aria-invalid={invalid} invalid={invalid} />
              )}
            </WizardField>
            <WizardField label={ui("To (time)")} required error={hoursProblem || fieldErrors.availableTo}>
              {({ id, describedBy, invalid }) => (
                <TimePicker id={id} name="availableTo" value={availableTo} onChange={setAvailableTo} aria-describedby={describedBy} aria-invalid={invalid} invalid={invalid} />
              )}
            </WizardField>
          </div>
          {nightHours(availableFrom, availableTo) && (
            <p role="status" data-testid="night-hours-warning" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <UiText>These hours are at night (before 7 AM or after 9 PM). Did you mean PM? Donors and pickups will use exactly these times.</UiText>
            </p>
          )}
        </section>
  
        {/* 5. Contact Person */}
        <section className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900 space-y-4" aria-labelledby="contact-heading">
          <h3 id="contact-heading" className="text-[11px] font-bold uppercase tracking-wide text-ngo-700 dark:text-ngo-300">5. Handover contact: the person who handles pickup and drop-off</h3>
          <p className="text-2xs text-stone-500">Donors call this number from the handover page once you accept their offer.</p>

          <WizardField label="Name" required error={fieldErrors.contactName}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="contactName" placeholder={ui("e.g. Rahul Sharma")} value={contactName} onChange={e => setContactName(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>
          
          <WizardField label="Phone" required error={fieldErrors.contactPhone}>
            {({ id, describedBy, invalid }) => (
              <div className="flex gap-2">
                <span className="flex h-11 shrink-0 items-center rounded-md border border-input bg-slate-50 px-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300" aria-hidden>+91</span>
                <Input id={id} name="contactPhone" type="tel" inputMode="numeric" maxLength={10} placeholder={ui("Mobile number")} value={contactPhone} onChange={e => setContactPhone(e.target.value.replace(/\D/g, ""))} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
              </div>
            )}
          </WizardField>

          <WizardField label={ui("Email")} required={!storedPhones.includes(contactPhone.trim())} error={fieldErrors.contactEmail} hint={ui("We send the pickup link here if this person is assigned")}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="contactEmail" type="email" placeholder={ui("name@example.org")} value={contactEmail} onChange={e => setContactEmail(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          {/* More people who handle pickup and drop-off; the first contact above is the primary. */}
          {extraContacts.map((c, i) => (
            <div key={i} data-testid="extra-contact" className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-stone-700 dark:text-stone-200">{ui("Contact")} {i + 2}</p>
                <button type="button" onClick={() => setExtraContacts((prev) => prev.filter((_, j) => j !== i))} aria-label={`Remove contact ${i + 2}`}
                  className="text-xs font-semibold text-red-600 hover:underline">{ui("Remove")}</button>
              </div>
              <Input aria-label={`Contact ${i + 2} name`} name={`extraContacts.${i}.name`} placeholder={ui("Name")} value={c.name}
                onChange={(e) => setExtraContacts((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="h-11" />
              {fieldErrors[`extraContacts.${i}.name`] && <p className="text-xs text-red-500">{fieldErrors[`extraContacts.${i}.name`]}</p>}
              <div className="flex gap-2">
                <span className="flex h-11 shrink-0 items-center rounded-md border border-input bg-slate-50 px-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300" aria-hidden>+91</span>
                <Input aria-label={`Contact ${i + 2} phone`} name={`extraContacts.${i}.phone`} type="tel" inputMode="numeric" maxLength={10} placeholder={ui("Mobile number")} value={c.phone}
                  onChange={(e) => setExtraContacts((prev) => prev.map((x, j) => (j === i ? { ...x, phone: e.target.value.replace(/\D/g, "") } : x)))} className="h-11" />
              </div>
              {fieldErrors[`extraContacts.${i}.phone`] && <p className="text-xs text-red-500">{fieldErrors[`extraContacts.${i}.phone`]}</p>}
              <Input aria-label={`Contact ${i + 2} email`} name={`extraContacts.${i}.email`} type="email" placeholder={ui("Email")} value={c.email}
                onChange={(e) => setExtraContacts((prev) => prev.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} className="h-11" />
              {fieldErrors[`extraContacts.${i}.email`] && <p className="text-xs text-red-500">{fieldErrors[`extraContacts.${i}.email`]}</p>}
            </div>
          ))}
          {extraContacts.length < 4 && (
            <button type="button" onClick={() => setExtraContacts((prev) => [...prev, { name: "", phone: "", email: "" }])}
              className="text-xs font-bold text-ngo-700 hover:underline dark:text-ngo-300">+ {ui("Add another person")}</button>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="button" onClick={() => void saveContacts()} disabled={saveStatus === "saving"}
              className="min-h-11 rounded-lg bg-ngo-700 px-4 text-xs font-bold text-white hover:bg-ngo-800 disabled:opacity-50">{ui("Save contacts")}</button>
            {contactsUnsaved ? <span data-testid="contacts-unsaved" className="text-xs text-amber-700 dark:text-amber-400">{ui("You have unsaved changes to these contacts.")}</span>
              : contactsJustSaved ? <span role="status" className="text-xs font-semibold text-ngo-700 dark:text-ngo-300">{editId !== null ? ui("Saved, applied when you submit the changes") : ui("Saved")}</span> : null}
          </div>
          {liveErrors.handoverContacts && <p data-testid="contacts-minimum" className="text-xs text-amber-700 dark:text-amber-300">{liveErrors.handoverContacts}</p>}

          <WizardField label={ui("Alternate contact (phone or email)")} error={fieldErrors.altContact} hint={ui("Optional: phone or email")}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="altContact" placeholder={ui("e.g. alternate@ngo.org or 9876543210")} value={altContact} onChange={e => setAltContact(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>

          <WizardField label={ui("Past work link")} error={fieldErrors.pastWorkUrl} hint={ui("Optional: Website, Instagram page or earlier drive photos")}>
            {({ id, describedBy, invalid }) => (
              <Input id={id} name="pastWorkUrl" type="text" inputMode="url" placeholder={ui("https://instagram.com/our_ngo or https://ourngo.org")} value={pastWorkUrl} onChange={e => setPastWorkUrl(e.target.value)} aria-describedby={describedBy} aria-invalid={invalid} className={`w-full box-border h-11 ${invalid ? "border-red-500" : ""}`} />
            )}
          </WizardField>
        </section>
      </div>
    </div>
  );

  const DECLARATIONS = [
    { id: "declAccurate", checked: declAccurate, setter: setDeclAccurate, text: ui("The information in this drive is true and accurate to the best of our knowledge.") },
    { id: "declUsedOnly", checked: declUsedOnly, setter: setDeclUsedOnly, text: ui("Donated items will be used only for the beneficiaries described here, and will never be sold, rented, or exchanged for money.") },
    { id: "declProof", checked: declProof, setter: setDeclProof, text: ui("We will upload handover photos within 48 hours of distributing the items, and understand we can't start a new drive until this one is completed and its photos are approved.") },
    { id: "declFaces", checked: declFaces, setter: setDeclFaces, text: ui("People's faces, including the person leading this drive, will appear in photos only with their consent (a guardian's consent for children).") },
    { id: "declNotDuplicate", checked: declNotDuplicate, setter: setDeclNotDuplicate, text: ui("This drive is not a duplicate of another active drive on CauseKind.") },
    { id: "declFalseInfo", checked: declFalseInfo, setter: setDeclFalseInfo, text: ui("We understand that false information may lead to this drive being removed and our NGO's verification being suspended.") },
    { id: "declContact", checked: declContact, setter: setDeclContact, text: ui("We consent to CauseKind contacting the listed contact person to verify this drive.") },
  ];

  const step3 = (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        <h3 className="mb-4 text-sm font-bold text-stone-800 dark:text-stone-100"><UiText>Drive summary</UiText></h3>
        
        {/* Photos thumbnails strip */}
        {photos.length > 0 && (
          <div className="mb-4 pb-4 border-b border-stone-100 dark:border-slate-800">
            <span className="text-xs text-stone-500 block mb-2">{df("photosCount", { count: photos.length })}</span>
            <div className="flex gap-2 flex-wrap">
              {photos.map((p, idx) => (
                <div key={p.url + idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 dark:border-zinc-700">
                  <button type="button" aria-label={`Preview photo ${idx + 1}`} className="block h-full w-full" onClick={() => setDrivePreviewIndex(drivePreviewFiles.findIndex((f) => f.key === `ref-${idx}`))}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed storage link */}
                    <img src={p.previewUrl || p.url} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                  </button>
                  {idx === 0 && (
                    <span className="absolute bottom-0 inset-x-0 bg-ngo-700 text-white text-[8px] font-bold text-center py-0.5">
                      <UiText>Cover</UiText>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3 text-sm">
          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Title & Item</UiText></span>
            <span className="font-medium text-right max-w-[200px] sm:max-w-md truncate text-stone-900 dark:text-stone-100">
              {title}
              {tagline && <span className="block text-xs font-normal text-stone-500 italic mt-0.5">{tagline}</span>}
              <span className="text-stone-400 text-xs block">{quantity} {UNITS.find(u => u.id === unit)?.label}</span>
            </span>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800" data-testid="review-category">
            <span className="text-stone-500"><UiText>Category</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100">{dc(category) || category}</span>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800" data-testid="review-urgency">
            <span className="text-stone-500"><UiText>Urgency</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100">
              {urgency === "CRITICAL" ? ui("Critical") : urgency === "HIGH" ? ui("High") : ui("Normal")}
            </span>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Condition accepted</UiText></span>
            <span className="font-medium text-right max-w-[200px] sm:max-w-md text-stone-900 dark:text-stone-100">
              {dc(driveConditionLabel(condition))}
              {mustBeWorking && <span className="block text-2xs text-amber-600 dark:text-amber-400"><UiText>Must be in working order</UiText></span>}
              {requireClean && <span className="block text-2xs text-sky-600 dark:text-sky-400"><UiText>Items must be washed and clean</UiText></span>}
            </span>
          </div>

          {categoryDetailRows(category, categoryDetailsPayload()).map(r => (
            <div key={r.label} className="flex justify-between gap-4 pb-2 border-b border-stone-100 dark:border-slate-800" data-testid="review-category-detail">
              <span className="text-stone-500">{r.label}</span>
              <span className="font-medium text-right text-stone-900 dark:text-stone-100 ck-user-text">{r.value}</span>
            </div>
          ))}

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Drive location</UiText></span>
            <span className="ck-user-text font-medium text-right max-w-[200px] sm:max-w-md text-stone-900 dark:text-stone-100">
              {[driveLoc.locality, driveLoc.city, driveLoc.stateIso, driveLoc.pincode].filter(Boolean).join(", ") || `${locationArea}, ${locationCity}`}
            </span>
          </div>

          <div className="flex justify-between gap-4 pb-2 border-b border-stone-100 dark:border-slate-800" data-testid="review-dropoff-address">
            <span className="text-stone-500">Drop-off address</span>
            <span className="font-medium text-right max-w-[200px] sm:max-w-md break-words text-stone-900 dark:text-stone-100">
              {dropOffAddress.trim() || [driveLoc.locality, driveLoc.city, driveLoc.pincode].filter(Boolean).join(", ")}
            </span>
          </div>

          <div className="pb-2 border-b border-stone-100 dark:border-slate-800 space-y-1.5">
            <span className="text-stone-500 block"><UiText>Drive story</UiText></span>
            <div className="text-xs space-y-1 pl-2 border-l-2 border-ngo-600/40 text-stone-700 dark:text-stone-300">
              <p className="ck-user-text"><strong className="text-stone-900 dark:text-stone-100"><UiText>Who for:</UiText></strong> {whoFor}</p>
              <p className="ck-user-text"><strong className="text-stone-900 dark:text-stone-100"><UiText>Why now:</UiText></strong> {whyNow}</p>
              <p><strong className="text-stone-900 dark:text-stone-100"><UiText>What changes:</UiText></strong> {whatChanges}</p>
              {details.trim() && (
                <p className="ck-user-text"><strong className="text-stone-900 dark:text-stone-100"><UiText>Details:</UiText></strong> {details}</p>
              )}
            </div>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>People who will benefit</UiText></span>
            <span className="font-medium text-right max-w-[240px] text-stone-900 dark:text-stone-100">
              {beneficiaryCount} {beneficiaryGroups.join(", ")}
              {beneficiaryDescription && <span className="block text-xs font-normal text-stone-500 ck-user-text">{beneficiaryDescription}</span>}
            </span>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Needed by</UiText></span>
            <span className="font-medium text-stone-900 dark:text-stone-100">{formatDateDDMMYYYY(neededBy)}</span>
          </div>

          {SHOW_HANDOVER_MODE && (
          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Handover mode</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100" data-testid="review-handover-mode">
              {handoverModeInWords(handoverMode, radiusKm(radiusChoice, customRadius), (key, v) => df(key, v))}
            </span>
          </div>
          )}
          <div className="flex justify-between gap-4 pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Pickup radius</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100">
              {radiusKm(radiusChoice, customRadius) != null ? df("kmValue", { km: radiusKm(radiusChoice, customRadius) ?? 0 }) : ui("Not set")}
            </span>
          </div>
          <div className="flex justify-between gap-4 pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Available days</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100" data-testid="review-days">
              {availableDays.length ? availableDays.map(d => (DAY_WORDS[d] ? dc(DAY_WORDS[d]) : d)).join(", ") : ui("Not set")}
            </span>
          </div>
          <div className="flex justify-between gap-4 pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500"><UiText>Handover hours</UiText></span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100">
              {availableFrom && availableTo ? df("timeRange", { from: availableFrom, to: availableTo }) : ui("Not set")}
            </span>
          </div>

          <div className="pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500 block mb-1"><UiText>Who is behind the drive</UiText></span>
            <div className="flex items-center gap-3">
              {changemakerPhotoUrl && (
                <img src={changemakerPreviewUrl || changemakerPhotoUrl} alt={changemakerName} className="w-10 h-10 rounded-full object-cover border border-stone-200" />
              )}
              <div>
                <p className="font-semibold text-stone-900 dark:text-stone-100 ck-user-text">{changemakerName} <span className="text-xs font-normal text-stone-500">({changemakerRole})</span></p>
                <p className="ck-user-text text-xs text-stone-600 dark:text-stone-400 italic">&ldquo;{changemakerWhy}&rdquo;</p>
              </div>
            </div>
          </div>

          <div className="flex justify-between pb-2 border-b border-stone-100 dark:border-slate-800">
            <span className="text-stone-500">Handover contact</span>
            <span className="font-medium text-right text-stone-900 dark:text-stone-100 ck-user-text">
              {contactName}<br />
              <span className="text-stone-400 text-xs">+91 {contactPhone}{contactEmail.trim() ? ` · ${contactEmail.trim()}` : ""}</span>
              {extraContacts.map((c, i) => (
                <span key={i} className="block text-stone-500 text-xs ck-user-text">{c.name} · +91 {c.phone}{c.email.trim() ? ` · ${c.email.trim()}` : ""}</span>
              ))}
              {altContact && <span className="block text-stone-400 text-xs">Alt: {altContact}</span>}
            </span>
          </div>
        </div>

        <div className="mt-4 flex gap-4">
          <button onClick={() => goToStep("drive-details", -1)} className="text-xs font-bold text-ngo-600 dark:text-ngo-400 hover:underline"><UiText>Edit Details</UiText></button>
          <button onClick={() => goToStep("beneficiaries-handover", -1)} className="text-xs font-bold text-ngo-600 dark:text-ngo-400 hover:underline"><UiText>Edit Handover</UiText></button>
        </div>
      </section>
  
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100"><UiText>Final confirmation</UiText></h3>

        {DECLARATIONS.map(d => (
          <label key={d.id} className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${d.checked ? 'border-ngo-500 bg-ngo-50 dark:bg-ngo-900/20' : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'}`}>
            <div className={`mt-0.5 flex w-5 h-5 shrink-0 items-center justify-center rounded-full border ${d.checked ? 'border-ngo-600 bg-ngo-600' : 'border-stone-300 bg-white dark:border-slate-600 dark:bg-slate-800'}`}>
              {d.checked && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
            </div>
            <span className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">{d.text}</span>
            <input type="checkbox" className="sr-only" checked={d.checked} onChange={() => d.setter(!d.checked)} />
          </label>
        ))}
        <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
          {/* Master "Tick all", after the last declaration (keyboard order: declarations, Tick all, Submit) */}
          <label className={`flex items-start gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${allDeclarationsChecked ? 'border-ngo-500 bg-ngo-50 dark:bg-ngo-900/20' : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'}`}>
            <div className={`mt-0.5 flex w-5 h-5 shrink-0 items-center justify-center rounded-full border ${allDeclarationsChecked ? 'border-ngo-600 bg-ngo-600' : 'border-stone-300 bg-white dark:border-slate-600 dark:bg-slate-800'}`}>
              {allDeclarationsChecked && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
            </div>
            <span className="text-sm font-bold text-stone-900 dark:text-stone-100 leading-relaxed"><UiText>Tick all declarations</UiText></span>
            <input type="checkbox" className="sr-only" checked={allDeclarationsChecked} onChange={e => toggleAllDeclarations(e.target.checked)} />
          </label>
        </div>
        <div className="text-center pt-2">
           {!allDeclarationsChecked && <p className="text-xs text-stone-500"><UiText>Tick all declarations to submit.</UiText></p>}
        </div>
      </section>
    </div>
  );

  const previewDrive: PublicNgoDrive = {
    id: editId ?? 0,
    title: title || ui("Untitled Drive"),
    tagline: tagline || null,
    category: category || "Other",
    itemName: itemName || "Items",
    quantityNeeded: typeof quantity === "number" ? quantity : 0,
    unit: unit || "PIECES",
    condition: condition,
    conditionRule: driveConditionRule(condition),
    details: details || "",
    referencePhotoUrl: coverPhoto?.previewUrl || coverPhoto?.url || photos[0]?.previewUrl || photos[0]?.url || null,
    photoUrls: photos.map((p) => p.previewUrl || p.url).filter(Boolean),
    description: [whoFor, whyNow, whatChanges].filter(Boolean).join("\n\n") || legacyDescription || "",
    whoFor: whoFor || null,
    whyNow: whyNow || null,
    whatChanges: whatChanges || null,
    mustBeWorking: mustBeWorking,
    requireClean: requireClean,
    locationArea: locationArea || null,
    locationCity: locationCity || null,
    urgency: urgency,
    beneficiaryGroup: beneficiaryGroups.join(", "),
    beneficiaryGroups,
    categoryDetails: categoryDetailsPayload() ?? null,
    beneficiaryCount: typeof beneficiaryCount === "number" ? beneficiaryCount : 0,
    beneficiaryDescription: beneficiaryDescription || null,
    neededBy: neededBy || new Date().toISOString().split("T")[0],
    availableDays: availableDays,
    availableFrom: availableFrom || "",
    availableTo: availableTo || "",
    handoverMode: SHOW_HANDOVER_MODE ? handoverMode : "BOTH",
    changemakerName: changemakerName || null,
    changemakerRole: changemakerRole || null,
    changemakerPhotoUrl: changemakerPreviewUrl || changemakerPhotoUrl || null,
    changemakerWhy: changemakerWhy || null,
    pastWorkUrl: pastWorkUrl || null,
    quantityPledged: 0,
    quantityReceived: 0,
    stillNeeded: typeof quantity === "number" ? quantity : 0,
    status: "LIVE",
    ngoOrganizationName: ngoApp?.organizationName || ui("Verified NGO"),
    ngoCity: ngoApp?.city || locationCity || "",
    verified: Boolean(isVerified || settled?.isVerified),
    ngo: {
      organizationName: ngoApp?.organizationName || ui("Verified NGO"),
      city: ngoApp?.city || locationCity || null,
      legalStructure: ngoApp?.legalStructure || null,
      registrationNumber: ngoApp?.registrationNumber || null,
      yearOfEstablishment: ngoApp?.yearOfEstablishment || null,
      registeredOfficeAddress: registeredOfficeAddress || ngoApp?.registeredOfficeAddress || null,
      verifiedAt: ngoApp?.verifiedAt || null,
      website: ngoApp?.website || null,
      trackRecord: null,
    },
    driveType: "ITEMS",
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#faf8f5] dark:bg-zinc-950" style={{ "--ck-role-accent": "var(--color-ngo-600)", "--ck-role-hover": "var(--color-ngo-700)", "--ck-role-secondary": "var(--color-ngo-300)", "--ck-role-highlight": "white" } as React.CSSProperties}>
      {submittedPopup}
      <FilePreviewDialog files={drivePreviewFiles} index={drivePreviewIndex != null && drivePreviewIndex >= 0 ? drivePreviewIndex : null}
        onIndexChange={setDrivePreviewIndex} onClose={() => setDrivePreviewIndex(null)} />
      
      {/* ── LEFT SIDEBAR ── */}
      <aside className="hidden lg:flex lg:w-[280px] xl:w-[300px] shrink-0 flex-col relative overflow-hidden bg-ngo-950"
             style={{ background: "linear-gradient(160deg, #022c22 0%, #064e3b 50%, #022c22 100%)" }}>
        
        <div className="absolute top-16 left-8 w-56 h-56 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(16,185,129,0.22) 0%, transparent 70%)", filter: "blur(40px)" }} />
        <div className="absolute bottom-24 right-4 w-48 h-48 rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(52,211,153,0.30) 0%, transparent 70%)", filter: "blur(36px)" }} />

        <div className="relative z-10 flex flex-col h-full p-5 sm:p-8 xl:p-10">
          <div className="mb-8">
            <span className="inline-flex items-center gap-1.5 text-3xs font-black uppercase tracking-widest text-[var(--ck-role-highlight)] bg-[var(--ck-role-accent)]/25 border border-[var(--ck-role-accent)]/40 rounded-full px-3.5 py-1.5">
              <ShieldCheck className="w-3 h-3" /> <UiText>VERIFIED NGO</UiText>
            </span>
          </div>
          <div className="mb-10">
            <h1 className="text-white text-2xl sm:text-4xl xl:text-5xl font-black leading-none tracking-tight mb-3" style={{ fontFamily: "serif" }}>
              {df.rich("startADriveHeading", { br: () => <br />, accent: (chunks) => <span style={{ color: "var(--ck-color-ngo-300)" }}>{chunks}</span> })}
            </h1>
            <p className="text-ngo-100/70 text-sm leading-relaxed">
              <UiText>Tell givers exactly what you need. Donors near you pledge the items, and every handover ends with proof.</UiText>
            </p>
          </div>

          <div className="mb-10">
            <WizardProgressRail
              current={step as NgoDriveStep}
              steps={NGO_DRIVE_STEPS}
              labels={STEP_LABELS}
              availability={availability}
              onJump={s => goToStep(s as NgoDriveStep, -1)}
              navLabel={ui("Drive progress")}
            />
          </div>

          <div className="space-y-2.5 mt-auto">
            <div className="flex items-center gap-3 px-3.5 py-3 rounded-xl border border-white/10 bg-white/5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border border-ngo-500/30 bg-ngo-500/20">
                <Shield className="w-4 h-4 text-[var(--ck-role-secondary)]" />
              </div>
              <div>
                <p className="text-white text-xs font-bold leading-tight"><UiText>Privacy first</UiText></p>
                <p className="text-white/50 text-3xs"><UiText>Your address is shown on the drive page. Your drive contact person&apos;s phone number is shared with a donor only after you accept their offer.</UiText></p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── RIGHT PANEL ── */}
      <div className="flex-1 min-w-0 relative flex flex-col">
        {/* Mobile progress */}
        <div className="sticky top-0 z-30 border-b border-stone-200 bg-[#faf8f5] dark:border-zinc-800 dark:bg-zinc-950 lg:hidden">
          <div className="flex items-center justify-between px-4 pt-2">
            <button onClick={() => void handleSaveExit()} className="flex min-h-[44px] items-center gap-1 text-sm font-medium text-stone-500 focus-visible:outline-2 focus-visible:outline-ngo-600">
              <ChevronLeft className="h-4 w-4" /> <UiText>Save &amp; exit</UiText>
            </button>
            {editId === null && (
              <button type="button" onClick={() => setConfirmDiscard(true)} className="flex min-h-[44px] items-center text-sm font-medium text-red-600 hover:underline focus-visible:outline-2 focus-visible:outline-ngo-600">
                Discard draft
              </button>
            )}
            <DraftSaveStatus status={saveStatus} onRetry={() => void saveDraft()} />
            <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
              <DialogContent data-ck-role-theme="ngo" className="block max-w-sm p-6">
                <DialogTitle className="text-lg font-bold text-stone-900 dark:text-stone-100">Discard this draft?</DialogTitle>
                <DialogDescription className="mt-2 text-sm text-stone-500 dark:text-stone-400">
                  Everything you entered and the photos you uploaded for it will be deleted. This can&apos;t be undone.
                </DialogDescription>
                <div className="mt-6 flex justify-end gap-2">
                  <button type="button" onClick={() => setConfirmDiscard(false)} className="min-h-11 rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">Keep draft</button>
                  <button type="button" onClick={() => void handleDiscardDraft()} className="min-h-11 rounded-lg bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700">Discard</button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          <WizardProgressBar current={step as NgoDriveStep} steps={NGO_DRIVE_STEPS} labels={STEP_LABELS} availability={availability} onJump={s => goToStep(s as NgoDriveStep, -1)} navLabel={ui("Drive progress")} />
        </div>

        <div className="relative z-10 w-full mx-auto max-w-[1040px] px-4 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-10">
          <div className="mb-4 hidden items-center justify-between lg:flex">
            <p className="text-2xs font-bold uppercase tracking-wider text-stone-400">
              {wt("stepOf", { n: stepNumber(step), total: NGO_DRIVE_STEPS.length })}
            </p>
            <DraftSaveStatus status={saveStatus} onRetry={() => void saveDraft()} />
          </div>

          <StepCardStack depth={ngoStepIndex(step as NgoDriveStep)}>
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.section onBlur={handleFieldLeft} key={step} custom={direction} variants={cardVariants(reduced)} initial="enter" animate="center" exit="exit" className="ck-wizard-step-card rounded-2xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-16px_rgba(28,25,23,0.25)] sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="ck-wizard-step-card-content outline-none" tabIndex={-1}>
                  <h2 ref={headingRef} className="text-lg font-bold text-stone-900 sm:text-xl dark:text-stone-100" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
                    {STEP_LABELS[step as NgoDriveStep]}
                  </h2>
                  <p className="mb-6 mt-2 text-xs leading-relaxed text-stone-500 dark:text-stone-400">{STEP_INTROS[step as NgoDriveStep]}</p>
                  
                  <div className="mb-3 empty:hidden">
                    <StepErrorSummary errors={Object.fromEntries(Object.entries(fieldErrors).filter(([, v]) => v))} onFocusField={focusField} />
                  </div>

                  {step === "drive-location" && (
                    <DriveLocationStep
                      model={driveLoc} errors={fieldErrors} lookup={driveLookup} profileCenter={null}
                      onChange={setDriveLocField} onPin={handleDrivePin} onGeocodeTyped={handleDriveGeocodeTyped}
                      controlRef={locationStepRef} onBusyChange={setLocationBusy}
                      radiusChoice={radiusChoice} customRadius={customRadius}
                      onRadiusChoice={setRadiusChoice} onCustomRadius={setCustomRadius}
                      registeredOfficeAddress={registeredOfficeAddress}
                    />
                  )}
                  {step === "drive-location" && (
                    <div className="mt-5">
                      <label htmlFor="dropOffAddress" className="mb-1.5 block text-sm font-semibold text-stone-800 dark:text-stone-200">
                        Full address of the NGO / drop-off point <span className="text-red-600" aria-hidden>*</span>
                      </label>
                      <textarea
                        id="dropOffAddress" name="dropOffAddress" required rows={3} maxLength={300}
                        value={dropOffAddress}
                        onChange={(ev) => { setDropOffAddress(ev.target.value); if (fieldErrors.dropOffAddress) setFieldErrors(p => ({ ...p, dropOffAddress: "" })); }}
                        aria-invalid={!!fieldErrors.dropOffAddress}
                        aria-describedby={fieldErrors.dropOffAddress ? "dropOffAddress-error" : "dropOffAddress-hint"}
                        placeholder="Building, street, landmark, area, city, PIN"
                        className={`min-h-11 w-full rounded-lg border bg-white px-3 py-2 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 dark:bg-slate-900 dark:text-stone-100 ${fieldErrors.dropOffAddress ? "border-red-500 dark:border-red-500" : "border-slate-200 dark:border-slate-700"}`}
                      />
                      {fieldErrors.dropOffAddress ? (
                        <p id="dropOffAddress-error" role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400 ck-user-text">{fieldErrors.dropOffAddress}</p>
                      ) : (
                        <p id="dropOffAddress-hint" className="mt-1 text-xs text-stone-500 dark:text-stone-400">Donors who drop off items come here. {dropOffAddress.trim().length}/300</p>
                      )}
                    </div>
                  )}
                  {step === "drive-details" && step1}
                  {step === "beneficiaries-handover" && step2}
                  {step === "review-declarations" && step3}
                </div>
              </motion.section>
            </AnimatePresence>
          </StepCardStack>
        </div>

        {/* BOTTOM ACTION BUTTONS */}
        {step === "drive-location" || step === "drive-details" ? (
          <div data-ck-wizard="actions" className="mx-auto w-full max-w-[1040px] px-4 sm:px-8 lg:px-10 pb-6 mt-auto">
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800 max-md:flex-wrap max-md:gap-2">
              <button type="button" onClick={handleBack} disabled={submitting} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3 max-md:gap-1"><ArrowLeft className="size-4" aria-hidden />{step === "drive-details" ? <><span className="md:hidden">Back</span><span className="max-md:hidden">Back to Step 1</span></> : "Back"}</button>
              <button type="button" onClick={() => void saveDraft()} disabled={saveStatus === "saving"} className="min-h-11 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {saveStatus === "saving" ? ui("Saving…") : ui("Save Draft")}
              </button>
              <button type="button" onClick={() => { if (stepIsValid) void handleNext(); }} aria-disabled={!stepIsValid} aria-describedby={stepIsValid ? undefined : "step-incomplete-hint"} disabled={submitting || saveStatus === "saving"} className={`min-h-11 rounded-lg px-5 text-xs font-bold transition-colors max-md:min-w-0 max-md:flex-1 max-md:whitespace-nowrap max-md:px-3 ${stepIsValid ? GREEN : GREY} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed`}>{df("continueToStep", { n: step === "drive-location" ? 2 : 3 })} →</button>
              {!stepIsValid && incompleteHint}
            </div>
          </div>
        ) : step === "beneficiaries-handover" ? (
          <div data-ck-wizard="actions" className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3 px-4 pb-6 sm:px-8 lg:px-10 mt-auto max-md:gap-2">
            <button type="button" onClick={handleBack} disabled={submitting || saveStatus === "saving"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3 max-md:gap-1"><ArrowLeft className="size-4" aria-hidden /><span className="md:hidden"><UiText>Back</UiText></span><span className="max-md:hidden"><UiText>Back to Step 2</UiText></span></button>
            <div className="flex flex-wrap gap-2 max-md:contents">
              <button type="button" onClick={() => void saveDraft()} disabled={saveStatus === "saving"} className="min-h-11 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                {saveStatus === "saving" ? ui("Saving…") : ui("Save Draft")}
              </button>
              <button type="button" onClick={() => { if (stepIsValid) void handleNext(); }} aria-disabled={!stepIsValid} aria-describedby={stepIsValid ? undefined : "step-incomplete-hint"} disabled={submitting || saveStatus === "saving"} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed max-md:min-w-0 max-md:flex-1 max-md:whitespace-nowrap max-md:px-3 ${stepIsValid ? GREEN : GREY}`}>{saveStatus === "saving" ? ui("Saving…") : ui("Save & Continue")}<ArrowRight className="size-4" aria-hidden /></button>
              {!stepIsValid && incompleteHint}
            </div>
          </div>
        ) : (
          <div data-ck-wizard="actions" className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-3 px-4 pb-6 sm:px-8 lg:px-10 mt-auto max-md:gap-2">
             <button type="button" onClick={handleBack} disabled={submitting} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3"><ArrowLeft className="size-4" aria-hidden /><UiText>Back</UiText></button>
             <div className="flex flex-wrap gap-2 max-md:contents">
               <button type="button" onClick={() => setShowPreviewModal(true)} disabled={submitting} className="max-md:order-first max-md:basis-full inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                 <Eye className="size-4" aria-hidden />
                 <UiText>Preview donor page</UiText>
               </button>
               <button type="button" onClick={() => void handleSaveExit()} disabled={submitting || saveStatus === "saving"} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 max-md:shrink-0 max-md:whitespace-nowrap max-md:px-3"><UiText>Save & exit</UiText></button>
               <button type="button" onClick={() => { if (allDeclarationsChecked && allStepsValid) void handleSubmit(); }} aria-disabled={!(allDeclarationsChecked && allStepsValid)} disabled={submitting} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ngo-700 disabled:opacity-50 disabled:cursor-not-allowed max-md:min-w-0 max-md:flex-1 max-md:whitespace-nowrap max-md:px-3 ${allDeclarationsChecked && allStepsValid ? GREEN : GREY}`}>{submitting ? ui("Submitting…") : ui("Submit for verification")}</button>
             </div>
          </div>
        )}
      </div>

      {/* ── Preview Donor Page Modal ── */}
      {showPreviewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={ui("Donor page preview")}
          className="fixed inset-0 z-50 flex flex-col bg-stone-50 dark:bg-zinc-950 overflow-y-auto"
        >
          <div className="sticky top-0 z-50 flex items-center justify-between border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 sm:px-6">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                <Eye className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-stone-900 dark:text-stone-100">
                  <UiText>Donor Page Preview</UiText>
                </p>
                <p className="text-3xs text-stone-500 dark:text-stone-400">
                  <UiText>How this drive will look to donors once published</UiText>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPreviewModal(false)}
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-xs font-bold text-stone-700 shadow-sm hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-ngo-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-stone-200 dark:hover:bg-zinc-700"
            >
              <X className="size-4" aria-hidden="true" />
              <UiText>Close preview</UiText>
            </button>
          </div>
          <div className="flex-1">
            <DriveDetailView drive={previewDrive} mode="preview" />
          </div>
        </div>
      )}
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col pt-12 px-4 animate-pulse">
      <div className="max-w-3xl mx-auto w-full">
        <div className="h-6 bg-stone-200 dark:bg-zinc-800 rounded w-32 mb-8" />
        <div className="h-10 bg-stone-200 dark:bg-zinc-800 rounded w-64 mb-8" />
        <div className="grid sm:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl h-40 border-2 border-stone-100 dark:border-zinc-800" />
          <div className="bg-white dark:bg-zinc-900 rounded-2xl h-40 border-2 border-stone-100 dark:border-zinc-800" />
        </div>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean}> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) return (
      <div className="min-h-screen bg-ngo-50 dark:bg-zinc-950 flex flex-col items-center pt-24 px-4 text-center">
        <div className="w-12 h-12 bg-red-100 dark:bg-red-900/20 text-red-600 rounded-full flex items-center justify-center mb-4">
          <X className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-stone-900 dark:text-white mb-2"><UiText>Something went wrong</UiText></h1>
        <p className="text-stone-500 mb-6">We couldn&apos;t load the form. Please try again.</p>
        <Link href="/dashboard/ngo" className="px-6 py-2.5 rounded-full bg-ngo-700 text-white font-bold hover:bg-ngo-600">
          <UiText>Go to dashboard</UiText>
        </Link>
      </div>
    );
    return this.props.children;
  }
}

const MIN_HANDOVER_CONTACTS = 3;

/** Handover hours that start before 7 AM or end after 9 PM: almost always an AM/PM slip. */
function nightHours(from: string, to: string): boolean {
  const h = (t: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); return m ? Number(m[1]) + Number(m[2]) / 60 : null; };
  const f = h(from), t = h(to);
  if (f == null || t == null) return false;
  return f < 7 || t > 21 || f >= 21;
}

export default function NgoRequestCreationPage() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<FormSkeleton />}>
        <NewNgoDriveForm />
      </Suspense>
    </ErrorBoundary>
  );
}
