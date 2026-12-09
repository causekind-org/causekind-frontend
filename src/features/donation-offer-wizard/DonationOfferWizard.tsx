"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOfferErrorText } from "./offerErrorText";
import { useFurthestStep } from "@/features/wizard-kit/useFurthestStep";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { useLocale } from "next-intl";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  analyzeOfferImages, checkOfferCompatibility, saveFlowBCommitment, submitOffer,
  updateOfferItemDetails, type CompatibilityCheck, type DonationOffer,
} from "@/lib/api";

import { WizardProgressBar, WizardProgressRail, type StepAvailability } from "@/features/wizard-kit/WizardProgress";
import { WizardNavigation } from "@/features/wizard-kit/WizardNavigation";
import { PhotoCaptureDialog, prefersNativeCamera } from "@/features/ngo-drives/components/PhotoCaptureDialog";
import { DraftSaveStatus } from "@/features/wizard-kit/DraftSaveStatus";
import { StepErrorSummary } from "@/features/wizard-kit/StepErrorSummary";
import { StepCardStack } from "@/features/wizard-kit/StepCardStack";
import { cardVariants } from "@/features/wizard-kit/wizardMotion";
import { useWizardDraft } from "@/features/wizard-kit/useWizardDraft";

import { OfferPhotosStep, type ScreeningState } from "./steps/OfferPhotosStep";
import { GuidedPurchaseLayout } from "./GuidedPurchaseLayout";
import { OfferPurchasePlanStep } from "./steps/OfferPurchasePlanStep";
import { OfferDetailsStep } from "./steps/OfferDetailsStep";
import { OfferConditionStep, type CompatState } from "./steps/OfferConditionStep";
import { OfferNeedCard, type OfferNeed } from "./OfferNeedCard";
import type { PassedOfferLocation } from "./OfferLocationGate";
import { OfferReviewStep } from "./steps/OfferReviewStep";
import { useOfferPhotos } from "./useOfferPhotos";
import { useOfferVideo } from "./useOfferVideo";
import {
  emptyOfferModel, firstIncompleteOfferStep, isPurchaseFlow, needsSpecNotes,
  offerModelFrom, offerStepIndex, offerStepsFor, uploadedOfferPhotos,
  type OfferModel, type OfferStep,
} from "./offerModel";
import {
  offerMaterialDigest, offerSnapshotKey, serializeOffer, serializePurchaseCommitment,
} from "./offerSerializer";
import { offerStepForField, validateOfferAll, validateOfferStep } from "./offerSchema";

import { UiText, useUiText } from "@/components/UiText";
import { useTranslations } from "next-intl";
/** Display copy for STEP_LABELS, translated (was a module constant). */
function useStepLabelsCopy(): Record<OfferStep, string> {
  const ui = useUiText();
  return {
  location: ui("Check your location"),
  photos: ui("Show the item"),
  purchasePlan: ui("What you'll buy"),
  details: ui("Tell us about the item"),
  condition: ui("Condition & fit"),
  pickup: ui("Pickup & delivery"),
  review: ui("Review your offer"),
};
}

/** Display copy for STEP_INTROS, translated (was a module constant). */
function useStepIntrosCopy(): Record<OfferStep, string> {
  const ui = useUiText();
  return {
  location: ui("We check that you are close enough to the person who needs this."),
  photos: ui("Good, clear photos help a lot."),
  purchasePlan: ui("Choose how it reaches the recipient, what you plan to buy, and how soon."),
  details: ui("What are you giving, and how much of it?"),
  condition: ui("How is it doing, and what should the recipient know?"),
  pickup: ui("Where would this be collected from?"),
  review: ui("One last look before it goes to the recipient and our team."),
};
}

/** Step count in words, for the sidebar. Two flows, two lengths. */
/** Display copy for STEP_COUNT_WORD, translated (was a module constant). */
function useStepCountWordCopy(): Record<number, string> {
  const ui = useUiText();
  return { 3: ui("Three"), 4: ui("Four"), 5: ui("Five") };
}

/**
 * The five-step donation-offer editor.
 *
 * <p>Composed from the same primitives as the listing wizard — the stack, the
 * glow, the motion variants, the autosave queue — so the two flows animate and
 * persist identically rather than being two lookalike implementations that drift.
 *
 * <p>The draft is created lazily (2026-10-07): picking a flow type no longer
 * creates one, so a donor who only looks around leaves nothing behind (and the
 * donee never sees an empty "DRAFT" offer). `offerId` is null until the first
 * real save — the first autosave, photo upload, check or submit — which calls
 * `createOffer` through the autosave queue's `ensureDraft`. Concurrent callers
 * share one POST.
 */
/**
 * The furthest step a saved draft shows the donor working on. Each step counts
 * only for something the donor entered there — quantity is pre-filled from the
 * request, so it never counts on its own.
 */
function evidencedStepIndex(m: OfferModel, steps: readonly OfferStep[]): number {
  const touched: Partial<Record<OfferStep, boolean>> = {
    photos: uploadedOfferPhotos(m.photos).length > 0,
    purchasePlan: !!(m.fulfilmentMethod || m.purchaseTimeline),
    details: !!(m.approximateAge.trim() || m.accessoriesIncluded.trim() || m.specNotes.trim()),
    condition: !!m.condition,
    location: m.latitude != null && m.longitude != null,
    review: m.declarationsConfirmed,
  };
  let last = 0;
  steps.forEach((s, i) => { if (touched[s]) last = i; });
  return last;
}

export function DonationOfferWizard({
  offerId, requestId, offer, flowType: flowTypeProp, createOffer, requestTitle, requestedQuantity, stillNeededQuantity, adminNote,
  onSubmitted, onExit, onSaveExit, initialLocation = null, onChangeLocation, need,
}: {
  /** The person's need, pinned beside every step (design 1, 2026-12-02). */
  need?: OfferNeed | null;
  /** The request being offered on. */
  requestId: number;
  /** The location the donor just checked before the form (OfferLocationGate); fills the pickup fields. */
  initialLocation?: PassedOfferLocation | null;
  /** Review's "Change location": back to the location check. */
  onChangeLocation?: () => void;
  /** Null for a fresh offer: the draft does not exist until the first save. */
  offerId: number | null;
  /** The flow the donor picked; used when there is no offer yet. */
  flowType?: DonationOffer["flowType"] | null;
  /** Creates the server draft (or returns the resumed one) and resolves it. */
  createOffer: () => Promise<DonationOffer>;
  /** Hydration source — a resumed DRAFT or NEEDS_INFORMATION offer. */
  offer: DonationOffer | null;
  requestTitle: string | null;
  requestedQuantity: number | null;
  /** What the request still needs; caps the quantity field. Null when unknown. */
  stillNeededQuantity?: number | null;
  /** Rejection guidance, kept visible while editing a NEEDS_INFORMATION offer. */
  adminNote?: string | null;
  onSubmitted: (offer: DonationOffer) => void;
  /** Leaves the editor without submitting, after the latest snapshot is saved. */
  onSaveExit?: () => void;
  /** Returns from the editor to the request/offer-type prelude. */
  onExit: () => void;
}) {
  const wt = useTranslations("wizardFlow");
  const STEP_COUNT_WORD = useStepCountWordCopy();
  const STEP_INTROS = useStepIntrosCopy();
  const STEP_LABELS = useStepLabelsCopy();
  const ui = useUiText();
  const reduced = !!useReducedMotion();
  const locale = useLocale();
  const isRtl = locale === "ar" || locale === "ur";

  const flowType = offer?.flowType ?? flowTypeProp ?? null;
  const purchase = isPurchaseFlow(flowType);
  const showSpecNotes = needsSpecNotes(flowType);
  const serializerOpts = useMemo(
    () => ({ includeSpecNotes: showSpecNotes, flowType, maxQuantity: stillNeededQuantity }),
    [showSpecNotes, flowType, stillNeededQuantity],
  );

  /** This flow's steps. Everything that counts, walks or jumps reads this. */
  const steps = useMemo(() => offerStepsFor(flowType), [flowType]);

  // The just-checked location wins over what a draft held: it is the newer answer.
  // Seeded here rather than through setField so opening the form saves nothing
  // (the draft is still created on the first real save).
  const [model, setModel] = useState<OfferModel>(() => ({
    ...(offer ? offerModelFrom(offer) : emptyOfferModel),
    ...(initialLocation ?? {}),
  }));

  /**
   * The committed model, for handlers that need to read it without closing over
   * a stale render — and, more importantly, so the setters below can stay pure
   * `setModel(value)` calls rather than updaters that also cause side effects.
   *
   * <p>Assigned during render, not in an effect: a handler firing between render
   * and commit (a click on a freshly painted control) must not read the previous
   * model. Writing a ref during render is safe here because the value is derived
   * from the render's own state, so a discarded render writes a value that a
   * later one immediately overwrites.
   */
  const modelRef = useRef(model);
  modelRef.current = model;
  /*
    A reload reopens the step the donor was on, not the first unfinished one.

    Without this, refreshing on Photos dropped the donor onto Condition (the
    first incomplete step) as if they had pressed Continue. The remembered step
    is only honoured when it is not PAST the first incomplete step, so a resume
    can still never skip work that is left to do.
  */
  const stepKey = `ck-offer-step-${offerId ?? "new"}`;
  // Furthest step the donor actually reached in this draft (see useFurthestStep).
  const reachedKey = offerId != null ? `ck-offer-reached-${offerId}` : null;
  const [step, setStep] = useState<OfferStep>(() => {
    let resume = offer ? firstIncompleteOfferStep(offerModelFrom(offer), offer.flowType) : steps[0];
    // "First incomplete" skips a step whose fields are pre-filled (quantity comes
    // from the request) even though the donor never saw it. When we know how far
    // they really got, never reopen past that.
    let reachedAt = -1;
    try {
      reachedAt = reachedKey ? steps.indexOf(localStorage.getItem(reachedKey) as OfferStep) : -1;
    } catch { /* storage unavailable — fall back to the draft's own evidence */ }
    // Opened where this browser has no record (another device, cleared storage):
    // judge from what the donor actually entered, never from pre-filled values.
    if (reachedAt < 0 && offer) reachedAt = evidencedStepIndex(offerModelFrom(offer), steps);
    if (reachedAt > -1 && reachedAt < steps.indexOf(resume)) resume = steps[reachedAt];
    try {
      const saved = sessionStorage.getItem(stepKey) as OfferStep | null;
      if (saved && steps.includes(saved) && steps.indexOf(saved) <= steps.indexOf(resume)) return saved;
    } catch { /* storage unavailable — fall back to the resume step */ }
    return resume;
  });
  useEffect(() => {
    try { sessionStorage.setItem(stepKey, step); } catch { /* best-effort */ }
  }, [stepKey, step]);
  const [direction, setDirection] = useState(1);
  const [rawErrors, setErrors] = useState<Record<string, string>>({});
  const offerErrorText = useOfferErrorText();
  // Validation codes from offerSchema → text in the reader's language, at render.
  const errors = useMemo(
    () => Object.fromEntries(Object.entries(rawErrors).map(([k, v]) => [k, offerErrorText(v) ?? v])) as Record<string, string>,
    [rawErrors, offerErrorText],
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [savingExit, setSavingExit] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [screening, setScreening] = useState<ScreeningState>({ kind: "idle" });
  const [compat, setCompat] = useState<CompatibilityCheck | null>(null);
  const [compatState, setCompatState] = useState<CompatState>({ kind: "incomplete" });

  const headingRef = useRef<HTMLHeadingElement>(null);

  /** Last purchase commitment the server confirmed, as a JSON digest. */
  const lastCommitmentRef = useRef<string | null>(null);

  // ── Autosave ──────────────────────────────────────────────────────────────
  const snapshotKey = useCallback((m: OfferModel) => offerSnapshotKey(m, serializerOpts), [serializerOpts]);
  const createDraft = useCallback(async () => (await createOffer()).id, [createOffer]);
  /**
   * One save, two endpoints on the purchase flow.
   *
   * <p>The commitment has its own endpoint and is not part of the item-details
   * PATCH, so autosave has to drive both or the plan would only ever reach the
   * server on submit — and a donor who closed the tab would lose it while the
   * chip said "Saved".
   *
   * <p>Sequential, not parallel, and details first: `saveCommitment` rejects an
   * offer whose flowType is not WILL_PURCHASE, so a failure there should not
   * leave the item details unsaved too.
   */
  const updateDraft = useCallback(
    async (id: number, m: OfferModel) => {
      const result = await updateOfferItemDetails(id, serializeOffer(m, serializerOpts));
      if (purchase) {
        const commitment = serializePurchaseCommitment(m, requestTitle);
        // Only when it actually changed. The plan is entered once on step 1 and
        // then never touched again, but this runs on every autosave and every
        // Continue — so without this check a donor on the details or pickup step
        // pays a second round trip to rewrite a row with identical contents.
        // That is the difference between one and two cold-pool waits on the
        // Neon resume that CLAUDE.md's connection policy deliberately allows.
        //
        // The ref is only advanced after the save resolves, so a failure leaves
        // it stale and the next attempt retries rather than skipping.
        const key = commitment ? JSON.stringify(commitment) : null;
        if (commitment && key !== lastCommitmentRef.current) {
          await saveFlowBCommitment(id, commitment);
          lastCommitmentRef.current = key;
        }
      }
      return result;
    },
    [serializerOpts, purchase, requestTitle],
  );

  const draft = useWizardDraft<OfferModel>({
    initialId: offerId, createDraft, updateDraft, snapshotKey,
  });
  const { queueSave, queueSaveNow, flush, markSavedBaseline, ensureDraft } = draft;

  // Hydrated data is already what the server holds; without this baseline the
  // status chip would claim unsaved changes the instant the editor opened.
  const baselineRef = useRef(false);
  useEffect(() => {
    if (offer && !baselineRef.current) {
      baselineRef.current = true;
      markSavedBaseline(offerModelFrom(offer));
    }
  }, [offer, markSavedBaseline]);

  /** Declarations are void once the offer materially changes. */
  const confirmedDigestRef = useRef<string | null>(null);
  const [declarationsInvalidated, setDeclarationsInvalidated] = useState(false);

  /**
   * <b>Everything with a side effect happens OUTSIDE the updater.</b>
   *
   * <p>This used to compute `next` inside `setModel(prev => …)` and, from in
   * there, call `setDeclarationsInvalidated`, mutate `confirmedDigestRef` and
   * fire `queueSave`. A `useState` updater must be pure: React runs it during
   * render, again eagerly at dispatch when the queue is empty, and twice more
   * under StrictMode in development. So the autosave was queued two or three
   * times per keystroke, `queueSave`'s internal `setStatus` became a
   * render-phase update, and the ref mutation made the declarations logic
   * non-idempotent — the second invocation saw a ref the first had already
   * cleared and took the other branch.
   *
   * <p>Reading `modelRef` instead of `prev` keeps this a pure `setModel(value)`.
   * The ref is written in an effect below, so it always holds the committed
   * model.
   */
  const setField = useCallback(<K extends keyof OfferModel>(key: K, value: OfferModel[K]) => {
    const prev = modelRef.current;
    const next: OfferModel = { ...prev, [key]: value };

    // Unticking defects clears the text, so a stale description cannot ride
    // along in the payload or reappear in Review.
    if (key === "hasKnownDefects" && value === false) next.knownDefects = "";

    // A material edit after agreeing voids the agreement. The donor is
    // submitting a promise about specific content; changing that content
    // afterwards would submit something they never saw.
    let invalidated: boolean | null = null;
    if (key !== "declarationsConfirmed" && confirmedDigestRef.current !== null) {
      if (offerMaterialDigest(next) !== confirmedDigestRef.current) {
        next.declarationsConfirmed = false;
        confirmedDigestRef.current = null;
        invalidated = true;
      }
    }
    if (key === "declarationsConfirmed" && value === true) {
      confirmedDigestRef.current = offerMaterialDigest(next);
      invalidated = false;
    }

    modelRef.current = next; // same reason as setPhotos below
    setModel(next);
    if (invalidated !== null) setDeclarationsInvalidated(invalidated);
    setErrors((prev) => {
      if (!prev[key as string]) return prev;
      const { [key as string]: _, ...rest } = prev;
      return rest;
    });
    queueSave(next);
  }, [queueSave]);

  // A location re-checked while the form is open (Review's "Change location")
  // arrives as a new initialLocation: apply it like any other edit, so it saves.
  const appliedLocationRef = useRef(initialLocation);
  useEffect(() => {
    if (!initialLocation || initialLocation === appliedLocationRef.current) return;
    appliedLocationRef.current = initialLocation;
    (Object.keys(initialLocation) as (keyof PassedOfferLocation)[]).forEach((k) => {
      setField(k, initialLocation[k] as never);
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.latitude;
      delete next.longitude;
      delete next.pickupCity;
      delete next.pickupPincode;
      delete next.pickupLocality;
      return next;
    });
  }, [initialLocation, setField]);

  // ── Photos ────────────────────────────────────────────────────────────────
  const setPhotos = useCallback((updater: (prev: OfferModel["photos"]) => OfferModel["photos"]) => {
    const next = { ...modelRef.current, photos: updater(modelRef.current.photos) };
    // Advance the ref now, not on the next render (2026-10-08). Adding a photo
    // calls this twice back to back — add the tile, then mark it uploading —
    // and the second call read the pre-add list and wrote it back, so the new
    // photo vanished until a reload fetched it from the server.
    modelRef.current = next;
    setModel(next);
    queueSaveNow(next);
  }, [queueSaveNow]);

  /**
   * Monotonic id for the photo set an analysis belongs to.
   *
   * <p>Deleting a photo must invalidate a verdict that was about the old set —
   * otherwise a "prohibited" result from a photo that no longer exists keeps
   * Continue disabled forever, and a late "safe" response can unblock a set that
   * was never checked.
   */
  const screenTokenRef = useRef(0);

  const runScreening = useCallback(async () => {
    const urls = uploadedOfferPhotos(model.photos);
    // A purchase offer's photo is only a reference image; nothing to screen as an item.
    if (urls.length === 0 || purchase) { setScreening({ kind: "idle" }); return; }

    const token = ++screenTokenRef.current;
    setScreening({ kind: "running" });
    try {
      const res = await analyzeOfferImages(await ensureDraft());
      if (token !== screenTokenRef.current) return; // superseded
      if (!res.aiAvailable) {
        setScreening({ kind: "unavailable", note: res.note ?? ui("We couldn't check your photos just now — you can continue.") });
      } else if (res.prohibited) {
        setScreening({ kind: "prohibited", code: res.prohibitedCode, category: res.prohibitedCategory });
      } else {
        setScreening({ kind: "safe" });
      }
    } catch {
      if (token !== screenTokenRef.current) return;
      setScreening({ kind: "unavailable", note: ui("We couldn't check your photos just now — you can continue.") });
    }
  }, [model.photos, ensureDraft]);

  const onPhotoSetChanged = useCallback(() => {
    // Any change invalidates the previous verdict immediately, before the new
    // request even starts.
    screenTokenRef.current += 1;
    setScreening({ kind: "idle" });
  }, []);

  // Desktop browsers ignore <input capture> and open the file picker, so there
  // "Take photo" opens the webcam instead (owner, 2026-10-08). Phones keep the
  // native camera.
  const [cameraOpen, setCameraOpen] = useState(false);
  const takePhoto = useCallback((openNativeCamera: () => void) => {
    if (prefersNativeCamera()) openNativeCamera();
    else setCameraOpen(true);
  }, []);

  const photoApi = useOfferPhotos({
    resolveOfferId: ensureDraft,
    photos: model.photos,
    setPhotos,
    onUrlsChanged: onPhotoSetChanged,
    onRejected: msg => toast.error(msg),
  });

  // The optional item video. Held here rather than inside the photos step so it
  // survives stepping away and back — screening runs on the server and its
  // verdict should not be lost because the donor moved to Details and returned.
  // Lazy: resolves the draft id, creating the draft on first use.
  const resolveOfferId = ensureDraft;
  const videoApi = useOfferVideo(resolveOfferId);

  // Re-screen once uploads settle, keyed on the uploaded set.
  const uploadedKey = uploadedOfferPhotos(model.photos).map(p => p.mediaId ?? p.remoteUrl).join("|");
  const isUploading = model.photos.some(p => p.status === "uploading" || p.status === "pending");
  const screenedKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (isUploading || !uploadedKey) return;
    if (screenedKeyRef.current === uploadedKey) return;
    screenedKeyRef.current = uploadedKey;
    void runScreening();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadedKey, isUploading]);

  // ── Compatibility ─────────────────────────────────────────────────────────
  /**
   * Runs only against data the server has confirmed.
   *
   * <p>Checking local values would report a fit for a quantity the backend has
   * never seen. The revision token drops responses belonging to an older form
   * state, so a slow early check cannot overwrite a newer verdict.
   */
  const compatTokenRef = useRef(0);
  const compatSavedKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const qty = Number(model.quantity);
    if (!Number.isInteger(qty) || qty < 1 || !model.condition) {
      setCompatState({ kind: "incomplete" });
      return;
    }
    const key = `${qty}|${model.condition}`;
    if (compatSavedKeyRef.current === key) return;

    const token = ++compatTokenRef.current;
    setCompatState({ kind: "saving" });

    const timer = setTimeout(() => {
      void (async () => {
        const saved = await flush(model);
        if (token !== compatTokenRef.current) return;
        if (!saved) { setCompatState({ kind: "unavailable" }); return; }

        setCompatState({ kind: "checking" });
        try {
          const check = await checkOfferCompatibility(await ensureDraft());
          if (token !== compatTokenRef.current) return;
          compatSavedKeyRef.current = key;
          setCompat(check);
          setCompatState({ kind: "result", check });
        } catch {
          if (token !== compatTokenRef.current) return;
          setCompatState({ kind: "unavailable" });
        }
      })();
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.quantity, model.condition, ensureDraft]);

  // ── Navigation ────────────────────────────────────────────────────────────
  /**
   * Move to another step.
   *
   * <p>`carryErrors` exists because Submit needs to land the donor on the step
   * that failed WITH the failure visible. It used to call `setErrors(allErrors)`
   * and then `goTo`, which cleared them — both updates in one tick, so React
   * batched them and the empty object won. The donor was thrown to another step
   * with no message and no focus, which reads exactly as "Submit does nothing".
   * Clearing stays the default; carrying is opt-in.
   */
  const goTo = useCallback((next: OfferStep, dir: number, carryErrors?: Record<string, string>) => {
    setDirection(dir);
    setErrors(carryErrors ?? {});
    setStep(next);
  }, []);

  // Focus the new card's heading so a keyboard or screen-reader user lands in
  // the content rather than back at the top of the document.
  useEffect(() => { headingRef.current?.focus(); }, [step]);

  const focusField = useCallback((field: string) => {
    if (field === "latitude" || field === "longitude" || field === "pickupCity" || field === "pickupPincode" || field === "pickupLocality") {
      onChangeLocation?.();
      return;
    }
    const el = document.querySelector<HTMLElement>(`[name="${field}"], [data-field="${field}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [reduced, onChangeLocation]);

  // Screening only ever runs on the photos step, which the purchase flow does
  // not have. Without this guard a stale `prohibited` result from a flow the
  // donor backed out of would silently block submit on a flow with no photos
  // and no way to clear it.
  const photosBlocked = !purchase && screening.kind === "prohibited";

  /**
   * Continue waits on the photos step while photos upload or the AI checks them
   * (including the moment before the check starts), the same as List an item
   * (owner, 26 Nov 2026): a spinner and a label instead of a live button.
   */
  const screeningDue = !purchase && !!uploadedKey && !isUploading && screenedKeyRef.current !== uploadedKey;
  const photosBusy: string | null = step !== "photos" || purchase ? null
    : isUploading ? ui("Uploading photos…")
    : screening.kind === "running" || screeningDue ? ui("Checking photos…")
    : null;

  const handleContinue = useCallback(async () => {
    const stepErrors = validateOfferStep(step, model, flowType, stillNeededQuantity);
    if (step === "photos" && photosBlocked) {
      setErrors({ photos: ui("Remove the photo we cannot accept before continuing.") });
      return;
    }
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      focusField(Object.keys(stepErrors)[0]);
      toast.error("Please fill in the required details before continuing.");
      return;
    }

    const idx = offerStepIndex(step, steps);
    if (idx < steps.length - 1) {
      // Flush before advancing so the next step — and the compatibility check —
      // never reason about data the server has not accepted.
      const saved = await flush(model);
      if (!saved) {
        // The toast is the whole message. This used to also set an error keyed to
        // a field with an EMPTY string, which WizardField and StepErrorSummary
        // both treat as "no error" — it rendered nowhere and only looked like
        // feedback in the source.
        toast.error(ui("We couldn't save your changes. Check your connection and try again."));
        return;
      }
      goTo(steps[idx + 1], 1);
    }
  }, [step, model, photosBlocked, flush, goTo, focusField, steps, flowType, stillNeededQuantity]);

  /** Synchronous guard. Disabled UI alone loses the race on a double tap. */
  const submitLockRef = useRef(false);

  const handleSubmit = useCallback(async (): Promise<boolean> => {
    if (submitLockRef.current || submitted) return false;
    submitLockRef.current = true;
    setSubmitError(null);

    const allErrors = validateOfferAll(model, flowType, stillNeededQuantity);
    if (Object.keys(allErrors).length > 0) {
      const first = Object.keys(allErrors)[0];
      const target = offerStepForField(first, flowType);
      submitLockRef.current = false;
      if (target !== step) {
        // Carry the errors THROUGH the step change — see goTo. Focus has to wait
        // for the new step to mount, hence the frame.
        goTo(target, -1, allErrors);
        requestAnimationFrame(() => focusField(first));
      } else {
        setErrors(allErrors);
        focusField(first);
      }
      return false;
    }
    if (photosBlocked) {
      submitLockRef.current = false;
      setSubmitError(ui("One of your photos shows something we cannot accept. Replace it to submit."));
      return false;
    }

    setSubmitting(true);
    try {
      const saved = await flush(model);
      if (!saved) throw new Error(ui("Your latest changes could not be saved."));
      const result = await submitOffer(await ensureDraft(), true);
      setSubmitted(true);
      onSubmitted(result);
      return true;
    } catch (e) {
      // Stay on Review. A failed submit that navigated away would strand the
      // donor on a status screen for an offer that was never sent.
      setSubmitError(e instanceof Error ? e.message : "We couldn't submit your offer. Please try again.");
      submitLockRef.current = false;
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [model, submitted, photosBlocked, flush, ensureDraft, onSubmitted, step, goTo, focusField, flowType, stillNeededQuantity]);

  const handleSaveExit = useCallback(async () => {
    setSavingExit(true);
    try {
      const saved = await flush(model);
      if (!saved) { toast.error(ui("We couldn't save your changes — please try again.")); return; }
      (onSaveExit ?? onExit)();
    } finally {
      setSavingExit(false);
    }
  }, [flush, model, onExit, onSaveExit]);

  // ── Step availability ─────────────────────────────────────────────────────
  /**
   * Which steps the rail lets the donor jump to.
   *
   * <p><b>A completed step is navigable, full stop.</b> This used to also require
   * `draft.isSnapshotSaved(model)` — one global flag for the whole model — so a
   * failed save, or merely the 650ms debounce after each keystroke, greyed out
   * EVERY node on both the rail and the mobile bar. That is a large part of why
   * the wizard felt like "none of the buttons work". The original worry was a
   * donor editing an unsaved earlier answer, but autosave is unchanged and the
   * edit lands in the same model either way; locking navigation never protected
   * anything, it just stranded people.
   *
   * <p>The dependency is `draft.status`, not `draft`. `useWizardDraft` returns a
   * fresh object literal every render, so depending on it meant this memo never
   * hit — and it is expensive: one `validateOfferStep` per step, each building a
   * whole Zod schema and parsing the model. That was ~5 schema builds and 5
   * parses on EVERY render, which is what turned a re-render into a frozen page.
   */
  const stepValid = useMemo(() => {
    const out = {} as Record<OfferStep, boolean>;
    for (const s of steps) {
      out[s] = Object.keys(validateOfferStep(s, model, flowType, stillNeededQuantity)).length === 0;
    }
    return out;
  }, [model, steps, flowType, stillNeededQuantity]);

  /*
    Done = continued past AND still valid. Validity alone used to tick "Tell us
    about the item" while the donor was on step 1, because its only required
    field (quantity) is pre-filled from the request. Any step already reached
    stays reachable from the rail, so the donor can go back and forward.
  */
  const reached = useFurthestStep(reachedKey, steps, step);
  const availability = useMemo(() => {
    const out = {} as Record<OfferStep, StepAvailability>;
    steps.forEach((s, i) => {
      const complete = i < reached && stepValid[s];
      out[s] = { complete, canNavigate: complete || i <= reached };
    });
    return out;
  }, [steps, stepValid, reached]);

  const isLast = step === "review";

  const stepContent = (
                <AnimatePresence mode="wait" initial={false} custom={isRtl ? -direction : direction}>
                  <motion.section
                    key={step}
                    custom={isRtl ? -direction : direction}
                    variants={cardVariants(reduced)}
                    initial="enter" animate="center" exit="exit"
                    className={`${purchase ? "p-5 sm:p-6 [&_input]:min-h-11 [&_select]:min-h-11 [&_input]:text-base [&_select]:text-base [&_textarea]:text-base" : "p-4 sm:p-5"} ck-wizard-step-card rounded-2xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_8px_24px_-16px_rgba(28,25,23,0.25)] dark:border-zinc-800 dark:bg-zinc-900`}
                  >
                    {/* Decorative only. Inside the keyed section on purpose, so it
                        enters, moves and exits with the card — a wrapper outside
                        AnimatePresence would sit still while the card animated,
                        and would disturb mode="wait" exit sequencing. */}
                    {/* Design 01 (2026-12-01): calm card, no glowing border. */}

                    <div className="ck-wizard-step-card-content">
                      <h1
                        ref={headingRef} tabIndex={-1}
                        className="text-[22px] font-bold leading-tight text-stone-900 outline-none dark:text-stone-100"
                        style={{ fontFamily: "var(--font-source-serif-4), serif" }}
                      >
                        {STEP_LABELS[step]}
                      </h1>
                      <p className="mb-3 mt-1 text-sm text-stone-500 dark:text-stone-400">{STEP_INTROS[step]}</p>

                      <div className="mb-2 empty:hidden">
                        <StepErrorSummary
                          errors={Object.fromEntries(Object.entries(errors).filter(([, v]) => v))}
                          onFocusField={focusField}
                        />
                      </div>

                      {step === "photos" && (
                        <OfferPhotosStep
                          photos={model.photos} error={errors.photos} screening={screening}
                          onAddFiles={photoApi.addFiles}
                          onRetryPhoto={photoApi.retryPhoto}
                          onRemovePhoto={photoApi.removePhoto}
                          onRescreen={() => { screenedKeyRef.current = null; void runScreening(); }}
                          video={videoApi}
                          onPickVideo={file => void videoApi.upload(file)}
                          onRemoveVideo={() => void videoApi.remove()}
                          onTakePhoto={takePhoto}
                        />
                      )}
                      {step === "purchasePlan" && (
                        <OfferPurchasePlanStep
                          model={model} errors={errors} onChange={setField}
                          requestTitle={requestTitle}
                          reference={{ photos: model.photos, onAdd: photoApi.addFiles, onRemove: photoApi.removePhoto }}
                        />
                      )}
                      {step === "details" && (
                        <OfferDetailsStep
                          model={model} errors={errors} onChange={setField}
                          requestedQuantity={requestedQuantity} stillNeededQuantity={stillNeededQuantity} showSpecNotes={showSpecNotes}
                          purchase={purchase}
                        />
                      )}
                      {step === "condition" && (
                        <OfferConditionStep model={model} errors={errors} onChange={setField} compat={compatState} />
                      )}
                      {step === "review" && (
                        <>
                          <OfferReviewStep
                            model={model} errors={errors} requestTitle={requestTitle} compat={compat}
                            declarationsInvalidated={declarationsInvalidated} flowType={flowType}
                            onChange={setField} onEdit={s => goTo(s, -1)} onChangeLocation={onChangeLocation}
                            video={videoApi.video ? <p className="mt-2 text-2xs font-semibold text-stone-600 dark:text-stone-300"><UiText>+ 1 short video</UiText></p> : undefined}
                          />
                          {submitError && (
                            <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-2xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                              {submitError}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </motion.section>
                </AnimatePresence>
  );

  if (purchase) {
    return (
      <MotionConfig reducedMotion={reduced ? "always" : "never"}>
        <GuidedPurchaseLayout
          current={step} steps={steps} labels={STEP_LABELS} availability={availability}
          requestTitle={requestTitle} requestedQuantity={requestedQuantity} stillNeededQuantity={stillNeededQuantity}
          saveStatus={<DraftSaveStatus status={draft.status} onRetry={draft.retry} />}
          onJump={s => {
            const currentIdx = offerStepIndex(step, steps);
            const targetIdx = offerStepIndex(s, steps);
            if (targetIdx > currentIdx) {
              const currentStepErrors = validateOfferStep(step, model, flowType, stillNeededQuantity);
              if (Object.keys(currentStepErrors).length > 0) {
                setErrors(currentStepErrors);
                focusField(Object.keys(currentStepErrors)[0]);
                toast.error("Please fill in the required details before continuing.");
                return;
              }
            }
            goTo(s, targetIdx < currentIdx ? -1 : 1);
          }}
          onExit={onExit} onSaveExit={() => void handleSaveExit()}
          onContinue={() => void (isLast ? handleSubmit() : handleContinue())}
          submitting={submitting} submitted={submitted} savingExit={savingExit}
        >
          {adminNote && <p role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">{wt("teamAskedMore", { note: adminNote })}</p>}
          {stepContent}
        </GuidedPurchaseLayout>
      </MotionConfig>
    );
  }


  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <div data-ck-cancels-bottom-pad className="flex min-h-[calc(100svh-3.5rem)] flex-col justify-between bg-[#faf8f5] -mb-[calc(var(--ck-bottom-chrome)+0.5rem)] lg:mb-0 dark:bg-zinc-950 lg:min-h-[100dvh] lg:flex-row">
        <aside className="hidden w-[300px] shrink-0 flex-col justify-between bg-gradient-to-b from-[#1c0905] via-[#3a1d0e] to-[#241206] p-7 text-white lg:flex">
          <div>
            <button
              type="button"
              onClick={onExit}
              className="mb-8 flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-white/60 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-highlight)]"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /> <UiText>Back</UiText>
            </button>
            <h2 className="mb-1 text-2xl font-bold" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
              <UiText>Offer this item</UiText>
            </h2>
            <p className="mb-8 text-sm text-white/50">
              {wt("shortSteps", { count: STEP_COUNT_WORD[steps.length] ?? steps.length })}
            </p>
            <WizardProgressRail
              current={step} steps={steps} navLabel={ui("Donation offer progress")}
              labels={STEP_LABELS} availability={availability} onJump={s => goTo(s, -1)} />
          </div>
          <p className="text-2xs text-white/35"><UiText>Your name and address stay private until a match is approved.</UiText></p>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          {/* Mobile sticky progress — never rendered alongside the desktop rail. */}
          <div className="sticky top-0 z-30 border-b border-stone-200 bg-[#faf8f5] dark:border-zinc-800 dark:bg-zinc-950 lg:hidden">
            <div className="flex items-center justify-between px-4 pt-2">
              <button
                type="button"
                onClick={onExit}
                className="flex min-h-[44px] items-center gap-1 text-sm font-medium text-stone-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden /> <UiText>Back</UiText>
              </button>
              <DraftSaveStatus status={draft.status} onRetry={draft.retry} />
            </div>
            <WizardProgressBar
              variant="segments"
              current={step} steps={steps} navLabel={ui("Donation offer progress")}
              labels={STEP_LABELS} availability={availability} onJump={s => goTo(s, -1)} />
          </div>

          {/* No extra bottom clearance: the controls are in normal flow below
              this, not overlaying it, and they carry the dock's clearance
              themselves. */}
          <div className="flex-1 px-4 py-5">
            {/* Full width beside the left bar (owner, 2026-12-02): the step on the
                left, the person's need pinned on the right; stacked on phones. */}
            <div className={`mx-auto w-full ${need ? "max-w-[1160px] lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6" : "max-w-[680px]"}`}>
              {need && (
                <div className="mb-4 lg:order-2 lg:sticky lg:top-6 lg:mb-0">
                  <OfferNeedCard need={need} />
                </div>
              )}
              <div className="min-w-0 lg:order-1">
              <div className="mb-4 hidden items-center justify-between lg:flex">
                <p className="text-2xs font-bold uppercase tracking-wider text-stone-400">
                  {wt("stepOf", { n: offerStepIndex(step, steps) + 1, total: steps.length })}
                </p>
                <DraftSaveStatus status={draft.status} onRetry={draft.retry} />
              </div>

              {adminNote && (
                <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <p className="flex items-center gap-1.5 text-2xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> <UiText>Our team asked for more information</UiText>
                  </p>
                  <p className="mt-1 text-2xs leading-relaxed text-amber-800 dark:text-amber-300">{adminNote}</p>
                </div>
              )}

              <StepCardStack depth={offerStepIndex(step, steps)}>
{stepContent}
              </StepCardStack>
              </div>
            </div>
          </div>

          <WizardNavigation
            canGoBack={offerStepIndex(step, steps) > 0}
            onBack={() => goTo(steps[offerStepIndex(step, steps) - 1], -1)}
            onContinue={() => void (isLast ? handleSubmit() : handleContinue())}
            onSaveExit={() => void handleSaveExit()}
            continueLabel={isLast ? ui("Submit donation offer") : ui("Continue")}
          onSlideConfirm={handleSubmit}
          slideLabel={ui("Slide to submit offer")}
          slideDoneLabel={ui("Offer sent")}
            advancing={!!photosBusy}
            advancingLabel={photosBusy ?? undefined}
            isLast={isLast}
            submitting={submitting}
            submitted={submitted}
            savingExit={savingExit}
            // Corner clusters rather than a full-width bar. This route keeps the
            // global dock, so a slab here stacked a third band of chrome over
            // the form and collided with the dock's raised centre button.
            variant="floating"
          />
        </div>
      </div>
      <PhotoCaptureDialog
        open={cameraOpen}
        onCancel={() => setCameraOpen(false)}
        onCaptured={file => { setCameraOpen(false); photoApi.addFiles([file]); }}
      />
    </MotionConfig>
  );
}
