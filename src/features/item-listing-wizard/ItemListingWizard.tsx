"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFurthestStep } from "@/features/wizard-kit/useFurthestStep";
import { useLocationPinHandlers } from "@/hooks/useLocationPinHandlers";
import { useRouter } from "@/hooks/useAppRouter";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { useLocale } from "next-intl";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  analyzeListingImages, createListingPhoneLink, getProfile, submitItemListing,
  type ItemListing, type ListingImageAnalysis,
} from "@/lib/api";
import { trackListItem } from "@/lib/metaEvents";

import { WizardProgressBar, WizardProgressRail, type StepAvailability } from "@/features/wizard-kit/WizardProgress";
import { WizardNavigation } from "@/features/wizard-kit/WizardNavigation";
import { DraftSaveStatus } from "@/features/wizard-kit/DraftSaveStatus";
import { StepErrorSummary } from "@/features/wizard-kit/StepErrorSummary";
import { StepCardStack } from "@/features/wizard-kit/StepCardStack";
import { WizardBorderGlow } from "@/features/wizard-kit/WizardBorderGlow";
import { MissingFieldCoach, type CoachItem } from "@/features/wizard-kit/MissingFieldCoach";
import { PhotosStep } from "./steps/PhotosStep";
import { PhoneHandoffPanel } from "./steps/PhoneHandoffPanel";
import { useOfferVideo, LISTING_VIDEO_ENDPOINTS } from "@/features/donation-offer-wizard/useOfferVideo";
import { BasicsStep } from "./steps/BasicsStep";
import { ConditionDetailsStep } from "./steps/ConditionDetailsStep";
import { LocationStep, type LocationStepHandle } from "./steps/LocationStep";
import { ReviewSubmitStep } from "./steps/ReviewSubmitStep";
import { useListingDraft } from "./useListingDraft";
import { useListingPhotos } from "./useListingPhotos";
import { materialDigest } from "./wizardSerializer";
import { parseCity } from "./wizardLocation";
import { fieldsFor } from "./wizardFields";
import { cardVariants } from "@/features/wizard-kit/wizardMotion";
import { STEP_FIELDS, validateAll, validateStep, stepForField } from "./wizardSchema";
import {
  EDITOR_STEPS, WIZARD_STEPS, emptyModel, screenFor, isSubcategoryValid, modelFromListing,
  needsDimensions, needsWorkingStatus, normalizeWorkingStatus, stepCountWord, stepIndex, uploadedUrls,
  type WizardMode, type WizardModel, type WizardPhoto, type WizardStep,
} from "./wizardModel";

const STEP_LABELS: Record<WizardStep, string> = {
  photos: "Add photos",
  basics: "Item basics",
  condition: "Condition & details",
  location: "Item location",
  review: "Check & submit",
};

/** Card headings, where they differ from the rail label. */
const STEP_HEADINGS: Partial<Record<WizardStep, string>> = {
  location: "Where is the item?",
};

const STEP_INTROS: Record<WizardStep, string> = {
  photos: "Good, clear photos help a lot.",
  basics: "What is it, and how many?",
  condition: "How is it doing, and what should a recipient know?",
  location: "We use this to match your item with needs within 10 km of you.",
  review: "We wrote this from your photos. Fix anything that looks wrong.",
};

/** Plain names for the "Still needed" popup. */
const FIELD_LABELS: Record<string, string> = {
  photos: "Photos", category: "Category", subcategory: "Type of item", title: "Item name",
  quantity: "How many", brand: "Brand", model: "Model", approximateAge: "How old it is",
  condition: "Condition", workingStatus: "Does it work?", noDefects: "Damage", knownDefects: "Damage",
  accessoriesIncluded: "What comes with it", dimensions: "Size", approximateWeight: "Weight",
  description: "Description", latitude: "Pickup pin on the map", countryIso: "Country", stateIso: "State",
  city: "City", locality: "Area", pincode: "Pickup PIN code", declarationsConfirmed: "Your agreement",
};
/** Screen order, so the popup walks top to bottom. */
const FIELD_ORDER: string[] = (["photos", "basics", "condition", "location", "review"] as const)
  .flatMap(s => STEP_FIELDS[s] as readonly string[]);

const GROUP_TITLES = {
  ownership: "Ownership & accuracy",
  safety: "Safety & conduct",
  screening: "Screening & process",
};

/**
 * The canonical listing wizard — create, draft-resume and NEEDS_INFORMATION
 * resubmit all render this. Keeping one component is the point: the previous
 * create and edit pages had drifted into different validation and different
 * payloads for the same listing.
 */
export function ItemListingWizard({
  mode, listing, initialDraftId, initialStep, adminNote, onDraftCreated, stepTitleIsH2 = false,
}: {
  mode: WizardMode;
  /** True when the route layout already renders the page h1 (/items/new). */
  stepTitleIsH2?: boolean;
  /** Hydration source for draft / needs-info. */
  listing?: ItemListing | null;
  initialDraftId?: number | null;
  initialStep?: WizardStep;
  adminNote?: string | null;
  /**
   * Fired once, when a draft id first exists. The route owns the URL rewrite —
   * the wizard deliberately knows nothing about route shapes, and doing the
   * `router.replace` in here made the page's own draft-id handling circular.
   */
  onDraftCreated?: (id: number) => void;
}) {
  const router = useRouter();
  const reduced = !!useReducedMotion();
  const locale = useLocale();
  const isRtl = locale === "ar" || locale === "ur";

  const [model, setModel] = useState<WizardModel>(() => listing ? modelFromListing(listing) : emptyModel);
  // A legacy initialStep naming a field group lands on the check screen with that group open.
  const [step, setStepRaw] = useState<WizardStep>(screenFor(initialStep ?? "photos"));
  const [direction, setDirection] = useState(1);
  /** The field group open for editing on the check screen, if any. */
  /** The "Still needed" popup after a Submit with gaps. */
  const [coach, setCoach] = useState<{ items: CoachItem[]; index: number } | null>(null);
  const [openSection, setOpenSection] = useState<WizardStep | null>(
    initialStep && EDITOR_STEPS.includes(initialStep) ? initialStep : null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [savingExit, setSavingExit] = useState(false);
  /** The donor's profile coordinates: where the map starts when the listing has no pin. */
  const [profileCenter, setProfileCenter] = useState<{ lat: number; lng: number } | null>(null);

  const [aiRunning, setAiRunning] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set());
  const [uncertain, setUncertain] = useState<Set<string>>(new Set());
  const [prohibited, setProhibited] = useState<{ category: string | null; code: string | null } | null>(null);

  /** Fields the donor has touched — the AI may never overwrite these. */
  const dirtyRef = useRef<Set<string>>(new Set());
  const headingRef = useRef<HTMLHeadingElement>(null);
  // /items/new puts a server-rendered h1 in its layout (crawlers read raw HTML),
  // so the step title is an h2 there; the edit page has no other h1.
  const StepHeading = stepTitleIsH2 ? "h2" : "h1";
  const scrollRef = useRef<HTMLDivElement>(null);
  /**
   * The photo set the current AI note describes, or null if none.
   *
   * <p>This replaced a plain `hasRun` boolean, which was wrong in two ways. It
   * latched true forever, so adding or removing a photo never re-ran the
   * analysis — and because a ref survives React Fast Refresh and draft resume,
   * the note from an old run stayed on screen describing photos that were no
   * longer there. A donor could swap in completely different photos and still be
   * told "Nothing could be read from these photos with confidence".
   *
   * <p>Keying on the actual URL list means the note is either about the photos
   * currently on screen or it is not shown at all.
   */
  const analysedKeyRef = useRef<string | null>(mode === "create" ? null : "__existing__");
  const modelRef = useRef(model);
  useEffect(() => { modelRef.current = model; }, [model]);

  const draft = useListingDraft({
    initialId: initialDraftId ?? listing?.id ?? null,
    onDraftCreated,
  });
  const { queueSave, queueSaveNow, flush, ensureDraft, markSavedBaseline } = draft;

  // The optional item video, shared with the offer wizard.
  //
  // The draft id can be null here — unlike the offer wizard, this draft is
  // created lazily — so the hook is given 0 as a placeholder and the FIELD is
  // only rendered once a real id exists. Capability is a global endpoint and
  // takes no id, so asking it early is harmless; nothing that needs the id can
  // be reached while the control is hidden.
  // ensureDraft creates the listing on demand, so picking a video brings a draft
  // into being exactly as picking a photo does. Before this the hook took
  // draft.draftId, which is null on a fresh listing, and the field stayed hidden
  // until a photo had been added.
  const videoApi = useOfferVideo(ensureDraft, LISTING_VIDEO_ENDPOINTS);

  /*
    Restore the server's media when reopening an existing draft.

    Photos and the video both live as rows the server owns, and neither travels
    in the listing payload — so without this a donor resuming a draft saw an
    empty Step 1 while the rows carried on existing, the submission gate carried
    on counting them, and "Record video" answered "this listing already has a
    video" about one they could not see.

    Keyed on the id and run once: `hydrate` replaces local photo state wholesale,
    so re-running it would discard anything picked since.
  */
  /*
    Only for a draft that already existed when this wizard opened.

    Keying on `draft.draftId` alone is wrong and was: that id also appears the
    moment `ensureDraft` creates a listing for the *first photo being uploaded*,
    so hydration fired mid-upload, fetched a photo list the POST had not landed
    in yet, and — because it replaces local state wholesale — wiped the very
    photos it raced. The symptom was a donor picking two photos and watching the
    grid empty itself back to "0 of 2".
  */
  const openedWithId = useRef<number | null>(initialDraftId ?? listing?.id ?? null);
  const hydratedRef = useRef<number | null>(null);
  useEffect(() => {
    const id = draft.draftId;
    if (id == null || id !== openedWithId.current || hydratedRef.current === id) return;
    hydratedRef.current = id;
    void photoApi.hydrate(id).catch(() => { /* an empty step is the safe fallback */ });
    void videoApi.hydrate(id);
    // photoApi/videoApi are stable enough for this one-shot; the id guard is
    // what actually prevents a repeat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.draftId]);

  // Hydrated data is already what the server holds; without this baseline the
  // status chip would claim "Not saved" the instant an edit screen opened.
  const baselineRef = useRef(false);
  useEffect(() => {
    if (listing && !baselineRef.current) {
      baselineRef.current = true;
      markSavedBaseline(modelFromListing(listing));
    }
  }, [listing, markSavedBaseline]);

  /** Declarations are void once the listing materially changes. */
  const confirmedDigestRef = useRef<string | null>(null);
  const [declarationsInvalidated, setDeclarationsInvalidated] = useState(false);

  const setField = useCallback(<K extends keyof WizardModel>(key: K, value: WizardModel[K]) => {
    dirtyRef.current.add(key as string);
    setModel(prev => {
      let next: WizardModel = { ...prev, [key]: value };

      // Category drives three conditional fields. Clearing them here (rather
      // than only hiding them) is what stops a stale value reappearing in
      // review or being kept by the PATCH.
      // Category (and now subcategory, since it can carry overrides) decides
      // which optional fields exist. Anything the new pair hides is CLEARED, not
      // merely hidden — otherwise a donor who fills a model under Electronics
      // then switches to Furniture carries an invisible model into review and
      // into the PATCH.
      if (key === "category" || key === "subcategory") {
        if (key === "category" && !isSubcategoryValid(value as string, next.subcategory)) {
          next.subcategory = "";
        }
        for (const hidden of fieldsFor(next.category, next.subcategory).hiddenKeys()) {
          next[hidden] = "";
        }
      }
      if (key === "noDefects" && value === true) next.knownDefects = "";
      if (key === "countryIso") { next.stateIso = ""; next.city = ""; }
      if (key === "stateIso") next.city = "";

      // A material edit after agreeing voids the confirmation — including any
      // `true` the server already stored from an earlier save.
      if (key !== "declarationsConfirmed" && confirmedDigestRef.current) {
        if (materialDigest(next) !== confirmedDigestRef.current) {
          next = { ...next, declarationsConfirmed: false };
          confirmedDigestRef.current = null;
          setDeclarationsInvalidated(true);
        }
      }
      if (key === "declarationsConfirmed" && value === true) {
        confirmedDigestRef.current = materialDigest(next);
        setDeclarationsInvalidated(false);
      }

      modelRef.current = next;
      queueSave(next);
      return next;
    });

    // Once an error is showing, correcting the field should clear it promptly.
    setErrors(prev => (prev[key as string] ? { ...prev, [key as string]: "" } : prev));
  }, [queueSave]);

  const setPhotos = useCallback((updater: (prev: WizardPhoto[]) => WizardPhoto[]) => {
    setModel(prev => {
      const next = { ...prev, photos: updater(prev.photos) };
      modelRef.current = next;
      return next;
    });
  }, []);

  const onUrlsChanged = useCallback(() => {
    // Photo changes are worth an immediate save; waiting out the debounce risks
    // losing an upload if the tab closes.
    queueSaveNow(modelRef.current);
  }, [queueSaveNow]);

  const photoApi = useListingPhotos({
    photos: model.photos,
    setPhotos,
    // Photos now belong to a listing, so one has to exist before the first
    // upload rather than alongside it. `ensureDraft` is single-flight, so
    // several files picked at once still produce one draft.
    ensureListingId: ensureDraft,
    onUrlsChanged,
    onRejected: msg => toast.error(msg),
  });

  const addFiles = photoApi.addFiles;

  // Phone handoff (Phase 3): the link needs a draft id, so ensureDraft makes one.
  const createPhoneLink = useCallback(async () => createListingPhoneLink(await ensureDraft()), [ensureDraft]);
  const syncNew = photoApi.syncNew;
  const syncPhonePhotos = useCallback(async () => {
    const id = draft.draftId;
    if (id != null) await syncNew(id);
  }, [draft.draftId, syncNew]);

  // ── AI analysis ───────────────────────────────────────────────────────────
  const applyAnalysis = useCallback((r: ListingImageAnalysis) => {
    if (!r.aiAvailable) {
      setAiNote(r.note ?? "We can't read photos right now. Please fill in the details yourself.");
      return;
    }
    if (r.prohibited) {
      setProhibited({ category: r.prohibitedCategory, code: r.prohibitedCode });
    }

    const filled = new Set<string>();
    const current = modelRef.current;
    const next: WizardModel = { ...current };
    const canSet = (k: string) => !dirtyRef.current.has(k);

    // Category and subcategory are one decision: applying a category without
    // its subcategory (or vice versa) can leave an incompatible pair.
    if (r.category && canSet("category") && !next.category) {
      next.category = r.category;
      filled.add("category");
      if (r.subcategory && canSet("subcategory") && isSubcategoryValid(r.category, r.subcategory)) {
        next.subcategory = r.subcategory;
        filled.add("subcategory");
      }
    } else if (r.subcategory && canSet("subcategory") && !next.subcategory
               && isSubcategoryValid(next.category, r.subcategory)) {
      next.subcategory = r.subcategory;
      filled.add("subcategory");
    }

    const simple: [keyof WizardModel, string | null][] = [
      ["title", r.title], ["brand", r.brand], ["model", r.model],
      ["condition", r.condition], ["approximateAge", r.approximateAge],
      ["description", r.description],
    ];
    for (const [key, value] of simple) {
      if (value && canSet(key as string) && !next[key]) {
        (next[key] as string) = value;
        filled.add(key as string);
      }
    }

    // Normalised, never assigned raw: the service returns WORKING /
    // PARTIALLY_WORKING / NOT_WORKING, which no <option> here matches. An
    // unrecognised value resolves to "" and is dropped rather than written.
    const normalizedWorking = normalizeWorkingStatus(r.workingStatus);
    if (normalizedWorking && canSet("workingStatus") && !next.workingStatus && needsWorkingStatus(next.category)) {
      next.workingStatus = normalizedWorking;
      filled.add("workingStatus");
    }
    if (needsDimensions(next.category)) {
      if (r.dimensions && canSet("dimensions") && !next.dimensions) { next.dimensions = r.dimensions; filled.add("dimensions"); }
      if (r.approximateWeight && canSet("approximateWeight") && !next.approximateWeight) { next.approximateWeight = r.approximateWeight; filled.add("approximateWeight"); }
    }
    if (r.knownDefects && canSet("knownDefects") && !next.knownDefects && !next.noDefects) {
      if (r.knownDefects === "NONE") next.noDefects = true;
      else { next.knownDefects = r.knownDefects; filled.add("knownDefects"); }
    }

    modelRef.current = next;
    setModel(next);
    queueSave(next);

    setAiFilled(filled);
    setUncertain(new Set(r.uncertainFields ?? []));

    if (filled.size > 0) {
      toast.success(
        `We filled in ${filled.size} thing${filled.size === 1 ? "" : "s"} from your photos. Please check them.`
      );
    }

    // Say what was filled AND why the rest is blank. A bare "filled in from your
    // photos" reads as a failure when three of eight fields populate, when in
    // fact age is never inferred (a photo cannot tell you how old something is)
    // and brand/model are only taken from a legible label — both deliberate
    // accuracy rules, not gaps.
    setAiNote(
      filled.size
        ? `We filled in ${filled.size} thing${filled.size === 1 ? "" : "s"} from your photos. Please check them. Add the age yourself, and the brand if there is no label.`
        : "We couldn't tell much from these photos. Please fill in the details yourself.",
    );
  }, [queueSave]);

  // Read through a ref so runAnalysis keeps a stable identity. It is a dependency
  // of the debounced auto-run effect below, and an identity that changed on every
  // photo-state tick would clear the pending timer before it could ever fire.
  const photosRef = useRef(model.photos);
  useEffect(() => { photosRef.current = model.photos; }, [model.photos]);

  const runAnalysis = useCallback(async (customUrls?: string[]) => {
    const urls = customUrls && customUrls.length > 0 ? customUrls : uploadedUrls(photosRef.current);
    if (urls.length < 1) return;
    analysedKeyRef.current = urls.join("|");
    setAiRunning(true);
    setAiNote(null);
    try {
      const res = await analyzeListingImages(urls);
      applyAnalysis(res);
    } catch (err) {
      console.error("AI photo analysis failed", err);
      setAiNote("We couldn't read your photos. Try again, or fill in the details yourself.");
      toast.error("We couldn't read your photos. Try again, or fill in the details yourself.");
    } finally {
      setAiRunning(false);
    }
  }, [applyAnalysis]);

  const isUploading = model.photos.some(p => p.status === "uploading" || p.status === "pending");
  const uploadedList = uploadedUrls(model.photos);
  const uploadedCount = uploadedList.length;
  // The identity of the photo set, not its size: swapping one photo for another
  // leaves the count unchanged but must still invalidate the previous analysis.
  const uploadedKey = uploadedList.join("|");

  useEffect(() => {
    if (mode !== "create") return;

    // All photos removed — drop the note with them rather than leaving it to
    // describe an empty picker.
    if (uploadedCount < 1) {
      analysedKeyRef.current = null;
      setAiNote(null);
      setAiFilled(new Set());
      setUncertain(new Set());
      setProhibited(null);
      return;
    }

    if (isUploading) return;                              // wait for the set to settle
    if (analysedKeyRef.current === uploadedKey) return;   // already analysed these

    // Coalesce: a donor adding three photos one at a time would otherwise spend
    // three analysis calls, each superseded by the next. One call once they stop.
    const timer = setTimeout(() => {
      analysedKeyRef.current = uploadedKey;
      void runAnalysis(uploadedKey.split("|"));
    }, 700);
    return () => clearTimeout(timer);
  }, [uploadedKey, uploadedCount, isUploading, mode, runAnalysis]);

  // ── Profile prefill — never over a value the donor already set ─────────────
  const prefilledRef = useRef(false);
  useEffect(() => {
    let isMounted = true;
    if (prefilledRef.current) return;
    prefilledRef.current = true;
    getProfile()
      .then(p => {
        if (!isMounted) return;
        if (p.latitude != null && p.longitude != null) setProfileCenter({ lat: p.latitude, lng: p.longitude });
        if (mode !== "create") return;
        setModel(prev => {
          // The profile stores city in the same flattened "City, StateIso,
          // CountryIso" shape, so it is parsed rather than dropped into the city
          // box whole. parseCity falls back to free text for older profiles.
          // There is no postal code on UserProfile, so the donor always supplies
          // that themselves — which is why the location step opens in edit mode
          // for a new listing rather than offering a half-empty summary.
          const parsed = parseCity(p.city);
          const next = {
            ...prev,
            countryIso: dirtyRef.current.has("countryIso") ? prev.countryIso : (parsed.countryIso || prev.countryIso),
            stateIso: dirtyRef.current.has("stateIso") ? prev.stateIso : (prev.stateIso || parsed.stateIso),
            city: dirtyRef.current.has("city") ? prev.city : (prev.city || parsed.city),
            // No coordinates from the profile: the donor places this listing's
            // pin on step 4 (the map only opens on the profile location).
          };
          modelRef.current = next;
          return next;
        });
      })
      .catch(() => { /* prefill is best-effort and must never block the form */ });
    return () => { isMounted = false; };
  }, [mode]);

  // ── Item location: map pin → address ─────────────────────────────────────
  /**
   * The pin is the source of truth for coordinates; the address fields follow
   * it (shared lookup: usePinAddress). A lookup value replaces a field; a field
   * the lookup has nothing for is left as the donor typed it. `onlyEmpty` is
   * for pins we placed ourselves (the profile location), which never overwrite.
   */
  const commitLocation = useCallback((next: WizardModel) => {
    setModel(next);
    queueSave(next);
  }, [queueSave]);
  const clearPinError = useCallback(() => {
    setErrors(e => (e.latitude || e.longitude ? { ...e, latitude: "", longitude: "" } : e));
  }, []);
  const { lookup, handlePin, handleGeocodeTyped } = useLocationPinHandlers({
    modelRef, commit: commitLocation, clearPinError, profileCenter,
  });

  // ── Navigation ────────────────────────────────────────────────────────────
  const focusField = useCallback((field: string) => {
    const target = stepForField(field);
    const screen = screenFor(target);
    if (screen !== step) { setDirection(-1); setStepRaw(screen); }
    if (EDITOR_STEPS.includes(target)) setOpenSection(target);
    // Two frames: the editor has to mount before its field can take focus.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[name="${field}"], [data-field="${field}"]`);
      el?.focus();
      el?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }));
  }, [step, reduced, setStepRaw]);

  const goTo = useCallback((next: WizardStep, dir: number) => {
    setDirection(dir);
    setErrors({});
    setOpenSection(null);
    setStepRaw(next);
  }, [setStepRaw]);

  /**
   * Continue waits on the photos step while the photos are still uploading,
   * being screened, or being read by the AI (including the short pause before
   * the read starts), so the donor never moves on with details the AI is about
   * to fill in, or with photos that have no verdict yet.
   */
  const analysisDue = mode === "create" && uploadedCount >= 1 && !isUploading && analysedKeyRef.current !== uploadedKey;
  const photosBusy: string | null = step !== "photos" ? null
    : isUploading ? "Uploading photos…"
    : photoApi.screening ? "Checking photos…"
    : aiRunning || analysisDue ? "Reading your photos…"
    : null;

  const locationRef = useRef<LocationStepHandle>(null);
  /** Step 4 is working out a new location (GPS, search, pin lookup, typed address). */
  const [locationBusy, setLocationBusy] = useState(false);
  const locationHeld = step === "review" && openSection === "location" && locationBusy;
  const [checkingLocation, setCheckingLocation] = useState(false);
  /** On the location step: wait for any pending lookup. False = stay on the step. */
  const settleLocation = useCallback(async () => {
    if (step !== "review" || openSection !== "location" || !locationRef.current) return true;
    setCheckingLocation(true);
    try { return await locationRef.current.flush(); } finally { setCheckingLocation(false); }
  }, [step, openSection]);

  const handleContinue = useCallback(async () => {
    if (photosBusy || locationHeld) return;
    if (!(await settleLocation())) return;
    // modelRef: the lookup may have just moved the pin.
    const model = modelRef.current;
    // On the last screen Submit checks everything at once (handleSubmit), so the
    // "Still needed" popup can walk through every gap, not just the agreement.
    if (step === "review") { void handleSubmitRef.current(); return; }
    const stepErrors = validateStep(step, model);
    if (Object.keys(stepErrors).length) {
      setErrors(stepErrors);
      const first = Object.keys(stepErrors)[0];
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[name="${first}"]`);
        el?.focus();
        el?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      });
      return;
    }

    const idx = stepIndex(step);
    if (idx < WIZARD_STEPS.length - 1) {
      // Transition starts now. The save queue keeps running behind it — the old
      // flow awaited the network and then a 380ms timer before moving.
      goTo(WIZARD_STEPS[idx + 1], 1);
      // Arriving at the check screen: open the first group the AI could not
      // complete (usually the pickup PIN code), so the donor sees what is left.
      if (WIZARD_STEPS[idx + 1] === "review") {
        const firstGap = EDITOR_STEPS.find(s => Object.keys(validateStep(s, model)).length > 0);
        if (firstGap) setOpenSection(firstGap);
      }
    } else {
      // Through the ref: this callback is not rebuilt when the model changes,
      // and a captured handleSubmit validated the model as it was on arrival at
      // review (declarations unticked), so ticking them never took effect.
      void handleSubmitRef.current();
    }
  }, [step, goTo, reduced, settleLocation, photosBusy, locationHeld]);

  const handleBack = useCallback(() => {
    const idx = stepIndex(step);
    if (idx > 0) goTo(WIZARD_STEPS[idx - 1], -1);
  }, [step, goTo]);

  const handleSaveExit = useCallback(async () => {
    if (!(await settleLocation())) return;
    setSavingExit(true);
    const ok = await flush(modelRef.current);
    setSavingExit(false);
    if (!ok) { toast.error("We couldn't save your draft. Check your connection and try again."); return; }
    router.push("/dashboard");
  }, [flush, router, settleLocation]);

  const handleSubmit = useCallback(async () => {
    // The live model, not a render's copy: Submit can arrive through handleContinue.
    const model = modelRef.current;
    const allErrors = validateAll(model);
    if (Object.keys(allErrors).length) {
      setErrors(allErrors);
      const items: CoachItem[] = Object.entries(allErrors)
        .filter(([, msg]) => msg)
        .sort(([a], [b]) => FIELD_ORDER.indexOf(a) - FIELD_ORDER.indexOf(b))
        .map(([field, message]) => ({ field, label: FIELD_LABELS[field] ?? field, message }));
      showCoachItem(items[0].field);
      setCoach({ items, index: 0 });
      return;
    }

    setSubmitting(true);
    try {
      const id = await ensureDraft();
      // Never submit stale data: the newest snapshot must be confirmed first.
      const saved = await flush(model);
      if (!saved) {
        toast.error("We couldn't save your latest changes, so we didn't submit. Please retry.");
        return;
      }
      await submitItemListing(id);
      setSubmitted(true);
      trackListItem({ mode });
      toast.success(mode === "needs-info" ? "Resubmitted for review." : "Submitted for review.");
      router.push("/dashboard");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }, [step, ensureDraft, flush, mode, router, setStepRaw]);
  const handleSubmitRef = useRef(handleSubmit);

  /** Brings a missing field on screen: its screen, and its editor if it has one. */
  function showCoachItem(field: string) {
    const target = stepForField(field);
    const screen = screenFor(target);
    if (screen !== step) { setDirection(-1); setStepRaw(screen); }
    if (EDITOR_STEPS.includes(target)) setOpenSection(target);
  }
  const coachNext = useCallback(() => {
    setCoach(c => {
      if (!c || c.index >= c.items.length - 1) return c;
      showCoachItem(c.items[c.index + 1].field);
      return { ...c, index: c.index + 1 };
    });
    // showCoachItem only calls state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);
  const coachClose = useCallback(() => setCoach(null), []);
  handleSubmitRef.current = handleSubmit;

  // ── Progress availability ─────────────────────────────────────────────────
  // Done = continued past AND still valid; going back keeps later checks.
  const reached = useFurthestStep(draft.draftId != null ? `ck-listing-reached-${draft.draftId}` : null, WIZARD_STEPS, step);
  const stepValid = useMemo(() => {
    const out = {} as Record<WizardStep, boolean>;
    for (const s of WIZARD_STEPS) out[s] = Object.keys(validateStep(s, model)).length === 0;
    return out;
  }, [model]);
  const availability = useMemo(() => {
    const savedSnapshot = draft.isSnapshotSaved(model);
    const out = {} as Record<WizardStep, StepAvailability>;
    for (const s of WIZARD_STEPS) {
      const i = stepIndex(s);
      const complete = i < reached && stepValid[s];
      out[s] = {
        complete,
        // Only a completed step whose data the server has confirmed is safe to
        // jump back to; future steps are never reachable from the rail.
        canNavigate: complete && savedSnapshot,
      };
    }
    return out;
  }, [reached, stepValid, model, draft]);

  /** Field groups on the check screen that still fail validation. */
  const needsInput = useMemo(
    () => new Set(EDITOR_STEPS.filter(s => Object.keys(validateStep(s, model)).length > 0)),
    [model],
  );

  // Focus the new step heading so keyboard and screen-reader users land in the
  // right place rather than at the top of the document.
  useEffect(() => {
    headingRef.current?.focus();
  }, [step]);

  const isLast = step === "review";

  const continueLabel = isLast
    ? (mode === "needs-info" ? "Resubmit for review" : "Submit for review")
    : "Continue";

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      {/* flex-col on mobile too. It was `lg:flex` only, so below lg the inner
          column had no height context, `flex-1` collapsed to content height and
          the footer sat directly under the form — leaving the rest of the
          100dvh as dead space beneath it. */}
      <div data-ck-cancels-bottom-pad className="flex min-h-[calc(100svh-3.5rem)] flex-col justify-between bg-[#faf8f5] -mb-[calc(var(--ck-bottom-chrome)+0.5rem)] lg:mb-0 dark:bg-zinc-950 lg:min-h-[100dvh] lg:flex-row">
        {/* Desktop sidebar — preserved concept, now carrying the journey rail. */}
        <aside className="hidden w-[300px] shrink-0 flex-col justify-between bg-gradient-to-b from-[#1c0905] via-[#3a1d0e] to-[#241206] p-7 text-white lg:flex">
          <div>
            <button
              type="button"
              onClick={() => router.back()}
              className="mb-8 flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-white/60 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-highlight)]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /> Back
            </button>
            <h2 className="mb-1 text-2xl font-bold" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
              {mode === "needs-info" ? "Update your listing" : "List an item"}
            </h2>
            <p className="mb-8 text-sm text-white/50">{stepCountWord()} short steps. We save as you go.</p>
            <WizardProgressRail current={step} steps={WIZARD_STEPS} navLabel="Listing progress" labels={STEP_LABELS} availability={availability} onJump={s => goTo(s, -1)} />
          </div>
          <p className="text-2xs text-white/35">We keep your name and address private until we find a match.</p>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {/* Mobile sticky progress — never rendered alongside the desktop rail. */}
          <div className="sticky top-0 z-30 border-b border-stone-200 bg-[#faf8f5] dark:border-zinc-800 dark:bg-zinc-950 lg:hidden">
            <div className="flex items-center justify-between px-4 pt-2">
              <button
                type="button"
                onClick={() => router.back()}
                className="flex min-h-[44px] items-center gap-1 text-sm font-medium text-stone-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /> Back
              </button>
              <DraftSaveStatus status={draft.status} onRetry={draft.retry} />
            </div>
            <WizardProgressBar current={step} steps={WIZARD_STEPS} navLabel="Listing progress" labels={STEP_LABELS} availability={availability} onJump={s => goTo(s, -1)} />
          </div>

          <div ref={scrollRef} className="flex-1 px-4 py-5">
            {/* Both screens take the whole area beside the left bar on desktop:
                photos since 2026-10-08 (design option A), check & submit since
                2026-12-02 (design H, "use the full page"). */}
            <div className={`mx-auto w-full max-w-[680px] lg:max-w-[1160px]`}>
              <div className="mb-4 hidden items-center justify-between lg:flex">
                <p className="text-2xs font-bold uppercase tracking-wider text-stone-400">
                  Step {stepIndex(step) + 1} of {WIZARD_STEPS.length}
                </p>
                <DraftSaveStatus status={draft.status} onRetry={draft.retry} />
              </div>

              {mode === "needs-info" && adminNote && (
                <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 text-2xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Our team asked for more information
                  </p>
                  <p className="mt-1 text-2xs leading-relaxed text-amber-800 dark:text-amber-300">{adminNote}</p>
                </div>
              )}

              {/* One card per step, sitting on a pile of the steps already done.
                  The pile is decorative siblings, not a wrapper — see
                  StepCardStack for why that distinction matters here. */}
              <StepCardStack depth={stepIndex(step)}>
              <AnimatePresence mode="wait" initial={false} custom={isRtl ? -direction : direction}>
                <motion.section
                  key={step}
                  custom={isRtl ? -direction : direction}
                  variants={cardVariants(reduced)}
                  initial="enter" animate="center" exit="exit"
                  className="ck-wizard-step-card rounded-2xl border border-stone-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-16px_rgba(28,25,23,0.25)] sm:p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {/* Decorative only. Inside the keyed section on purpose, so it
                      enters, moves and exits with the card — a wrapper outside
                      AnimatePresence would sit still while the card animated,
                      and would disturb mode="wait" exit sequencing. */}
                  <WizardBorderGlow />

                  <div className="ck-wizard-step-card-content">
                  <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                  <StepHeading
                    ref={headingRef}
                    tabIndex={-1}
                    className="text-base font-bold text-stone-900 outline-none sm:text-lg dark:text-stone-100"
                    style={{ fontFamily: "var(--font-source-serif-4), serif" }}
                  >
                    {STEP_HEADINGS[step] ?? STEP_LABELS[step]}
                  </StepHeading>
                  <p className="mb-2 mt-0.5 text-xs text-stone-500 dark:text-stone-400">{STEP_INTROS[step]}</p>
                  </div>
                  </div>

                  <div className="mb-2 empty:hidden">
                    <StepErrorSummary errors={Object.fromEntries(Object.entries(errors).filter(([, v]) => v))} onFocusField={focusField} />
                  </div>

                  {step === "photos" && (
                    <PhotosStep
                      photos={model.photos}
                      error={errors.photos}
                      aiState={{ running: aiRunning, note: aiNote, canReanalyze: uploadedCount >= 1 }}
                      prohibited={prohibited}
                      onAddFiles={addFiles}
                      onRetryPhoto={photoApi.retryPhoto}
                      onRemovePhoto={photoApi.removePhoto}
                      onMakeMain={photoApi.makeMain}
                      onRetryScreening={photoApi.retryScreening}
                      video={videoApi}
                      onPickVideo={file => void videoApi.upload(file)}
                      onRemoveVideo={() => void videoApi.remove()}
                      onReanalyze={() => void runAnalysis()}
                      phoneHandoff={
                        <PhoneHandoffPanel
                          onCreateLink={createPhoneLink}
                          onSync={syncPhonePhotos}
                        />
                      }
                    />
                  )}
                  {step === "review" && aiRunning && (
                    <p className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-2xs font-semibold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                      Still reading your photos. The details will fill in by themselves.
                    </p>
                  )}
                  {step === "review" && (
                    <ReviewSubmitStep
                      video={videoApi}
                      model={model}
                      errors={errors}
                      groupTitles={GROUP_TITLES}
                      declarationsInvalidated={declarationsInvalidated}
                      onJump={s => (screenFor(s) === "photos" ? goTo("photos", -1) : setOpenSection(s))}
                      onChange={setField}
                      resubmit={mode === "needs-info"}
                      openSection={openSection}
                      onCloseSection={() => void settleLocation().then(ok => { if (ok) setOpenSection(null); })}
                      uncertain={uncertain}
                      needsInput={needsInput}
                      editors={{
                        basics: <BasicsStep model={model} errors={errors} aiFilled={aiFilled} uncertain={uncertain} onChange={setField} />,
                        condition: <ConditionDetailsStep model={model} errors={errors} aiFilled={aiFilled} uncertain={uncertain} onChange={setField} />,
                        location: (
                          <LocationStep
                            model={model} errors={errors} lookup={lookup} profileCenter={profileCenter}
                            onChange={(k, v) => setField(k, v as WizardModel[typeof k])} onPin={handlePin} onGeocodeTyped={handleGeocodeTyped} controlRef={locationRef}
                            onBusyChange={setLocationBusy}
                          />
                        ),
                      }}
                    />
                  )}
                  </div>
                </motion.section>
              </AnimatePresence>
              </StepCardStack>
            </div>
          </div>

          {coach && (
            <MissingFieldCoach items={coach.items} index={coach.index} onNext={coachNext} onClose={coachClose} />
          )}

          <WizardNavigation
            canGoBack={stepIndex(step) > 0}
            onBack={handleBack}
            onContinue={() => void handleContinue()}
            onSaveExit={() => void handleSaveExit()}
            continueLabel={continueLabel}
            advancing={checkingLocation || locationHeld || !!photosBusy}
            advancingLabel={checkingLocation || locationHeld ? "Checking location…" : photosBusy ?? undefined}
            isLast={isLast}
            submitting={submitting}
            submitted={submitted}
            savingExit={savingExit}
          />
        </div>
      </div>
    </MotionConfig>
  );
}
