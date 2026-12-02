"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { PHOTO_COPY } from "@/features/wizard-kit/mediaStatusCopy";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Check, ImagePlus, Loader2, Plus, RefreshCw, Sparkles, Star, TriangleAlert, X } from "lucide-react";
import { CameraCaptureDialog } from "@/components/CameraCaptureDialog";
import { ACCEPT_ATTR, MAX_PHOTOS, MIN_PHOTOS } from "../useListingPhotos";
import { pressProps } from "@/features/wizard-kit/wizardMotion";
import { useTranslations } from "next-intl";
import { photoStatusCopy, approvedCount, photoView } from "../photoStatusCopy";
import type { WizardPhoto } from "../wizardModel";
import { brightenImage, measureImage, qualityTip, type PhotoQuality } from "../photoQuality";
import type { OfferVideoState } from "@/features/donation-offer-wizard/useOfferVideo";
import { OfferVideoField } from "@/features/donation-offer-wizard/steps/OfferVideoField";

/**
 * Step 1 — photos first, because the vision analysis fills the rest of the form
 * from them.
 *
 * <p>Every per-photo control is a real button that is permanently visible. The
 * previous implementation revealed remove on hover, which simply does not exist
 * on touch, and offered no way to choose the main photo other than upload order.
 */
export function PhotosStep({
  photos, error, aiState, prohibited, onAddFiles, onRetryPhoto, onRemovePhoto, onMakeMain, onRetryScreening, onReanalyze,
  video, onPickVideo, onRemoveVideo, phoneHandoff,
}: {
  photos: WizardPhoto[];
  error?: string;
  aiState: { running: boolean; note: string | null; canReanalyze: boolean };
  prohibited: { category: string | null; code: string | null } | null;
  onAddFiles: (files: File[]) => void;
  onRetryPhoto: (id: string) => void;
  onRemovePhoto: (id: string) => void;
  onMakeMain: (id: string) => void;
  /** Re-screen a photo that failed for our reasons, not its content. */
  onRetryScreening?: (id: string) => void;
  onReanalyze: () => void;
  /**
   * The optional item video. All three are optional together: the field simply
   * does not render without them, so this step keeps working anywhere it is
   * mounted without video wiring — including before a draft id exists.
   */
  video?: OfferVideoState;
  onPickVideo?: (file: File) => void;
  onRemoveVideo?: () => void;
  /** Desktop-only "use your phone camera" panel (2026-12-02). */
  phoneHandoff?: ReactNode;
}) {
  const t = useTranslations();
  const reduced = !!useReducedMotion();
  const approved = approvedCount(photos.map(photoView));
  const fileRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const atLimit = photos.length >= MAX_PHOTOS;

  // ── Live photo coach (Phase 2, 2026-12-02) ──────────────────────────────
  // Measured once per photo from its local preview, keyed by the photo's stable
  // id so the verdict survives the preview URL being revoked after upload.
  const [quality, setQuality] = useState<Record<string, PhotoQuality | null>>({});
  /** A ready brightened copy for each photo measured as too dark. */
  const [brighter, setBrighter] = useState<Record<string, File>>({});
  /** The photo a Retake will replace, if any. */
  const [replaceId, setReplaceId] = useState<string | null>(null);

  /**
   * Must keep one identity across renders. CameraCaptureDialog restarts the
   * camera whenever its onOpenChange changes (it is a dependency of its
   * open/close effect), and this step re-renders every few seconds while photos
   * are screened — an inline arrow here made the camera restart in a loop.
   */
  const onCameraOpenChange = useCallback((open: boolean) => {
    setCameraOpen(open);
    if (!open) setTimeout(() => setReplaceId(null), 0);
  }, []);

  const measure = (photo: WizardPhoto, img: HTMLImageElement) => {
    if (!photo.localUrl || photo.id in quality) return;
    const q = measureImage(img);
    setQuality(prev => ({ ...prev, [photo.id]: q }));
    if (q?.dark) {
      void brightenImage(img, q.brightness, photo.file?.name ?? "listing-photo.jpg").then(file => {
        if (file) setBrighter(prev => ({ ...prev, [photo.id]: file }));
      });
    }
  };

  /** Adds new files, first removing the photo being retaken. */
  const addOrReplace = (files: File[]) => {
    if (replaceId) {
      onRemovePhoto(replaceId);
      setReplaceId(null);
    }
    onAddFiles(files);
  };

  const flagged = photos
    .map((photo, i) => ({ photo, i, tip: qualityTip(quality[photo.id]) }))
    .filter(f => f.tip && f.photo.status !== "failed");

  const empty = photos.length === 0;
  const ringDeg = Math.min(1, approved / MIN_PHOTOS) * 360;

  return (
    // Design option A (owner, 2026-10-08): photos on the left, a progress ring and
    // always-open tips on the right; one column on phones.
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-6">
    <div className="min-w-0 space-y-2">
      {/*
        Stacked, not side by side. As flex siblings the badge sat inside the
        paragraph's line box and the sentence read "…fill in the details for
        [0 OF 2 REQUIRED PHOTOS APPROVED] you — you can change anything…". It is
        a status, not an aside, so it goes on its own line above the copy.
      */}
      <div className="space-y-1.5">
        {/*
          Progress against the rule that actually gates Continue — photos the
          server has approved, not photos picked. Without it the donor sees two
          thumbnails, presses Continue, and is refused with no way to tell what
          the wizard was waiting for.

          `aria-live="polite"` so each approval is announced without the whole
          grid being re-read.
        */}
        <p
          aria-live="polite"
          className={`inline-block lg:hidden rounded-full px-2.5 py-1 text-2xs font-black uppercase tracking-wide ${
            approved >= MIN_PHOTOS
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-stone-300"
          }`}
        >
          {t("listingWizard.photo.progress", { approved, required: MIN_PHOTOS })}
        </p>
        <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          Add {MIN_PHOTOS} to {MAX_PHOTOS} clear photos. We use them to fill in the form for you. You
          can change anything later.
        </p>
      </div>

      <div className={`grid grid-cols-2 gap-2 ${empty ? "lg:hidden" : ""}`}>
        <motion.button
          type="button"
          onClick={() => setCameraOpen(true)}
          disabled={atLimit}
          {...pressProps(reduced)}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--ck-role-accent)]/40 bg-[var(--ck-role-soft)] px-3 py-2 text-sm font-bold text-[var(--ck-role-accent)] transition-colors hover:bg-[var(--ck-role-soft)]/70 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
        >
          <Camera className="h-4 w-4" aria-hidden /> Take photo
        </motion.button>

        <motion.button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={atLimit}
          {...pressProps(reduced)}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-stone-300 px-3 py-2 text-sm font-bold text-stone-600 transition-colors hover:bg-stone-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-700 dark:text-stone-300 dark:hover:bg-zinc-800"
        >
          <ImagePlus className="h-4 w-4" aria-hidden /> Choose photo
        </motion.button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT_ATTR}
        multiple
        className="sr-only"
        onChange={e => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ""; // allow re-picking the same file after a removal
          if (files.length) addOrReplace(files);
        }}
      />

      {/*
        The grid always renders, even with no photos, because the two required
        slots are drawn as placeholders rather than implied by a number in the
        copy. "Add 2–5 photos" told a donor how many but not *what of* — and the
        second photo is the one that decides whether a recipient can judge the
        item, so it is worth naming: an angle, a label, or the damage.
      */}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:auto-rows-[150px] lg:gap-3">
          <AnimatePresence initial={false}>
            {photos.map((photo, i) => {
              // Local preview first: remoteUrl is "" until screening approves the photo.
              const src = photo.localUrl || photo.remoteUrl || "";
              const isMain = i === 0;
              return (
                <motion.li
                  key={photo.id}
                  layout={!reduced}
                  initial={reduced ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.18 }}
                  className="relative overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <div className="aspect-square w-full lg:aspect-auto lg:h-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {src && <img src={src} alt={`Item photo ${i + 1}`} onLoad={e => measure(photo, e.currentTarget)} className="h-full w-full object-cover" />}
                  </div>

                  {/* Coach verdict, top right. Advice only — the server decides. */}
                  {quality[photo.id] && photo.status !== "failed" && (
                    <span
                      className={`absolute right-1 top-1 rounded-full px-1.5 py-0.5 text-4xs font-black uppercase ${
                        qualityTip(quality[photo.id])
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {quality[photo.id]!.dark ? "Too dark"
                        : quality[photo.id]!.bright ? "Too bright"
                        : quality[photo.id]!.blurry ? "Blurry?"
                        : "Looks good"}
                    </span>
                  )}

                  {photo.status === "uploading" && (
                    <div className="absolute inset-0 grid place-items-center bg-black/35">
                      <Loader2 className="h-5 w-5 animate-spin text-white" aria-hidden />
                      <span className="sr-only">Uploading photo {i + 1}</span>
                    </div>
                  )}

                  {photo.status === "failed" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-red-900/70 p-2 text-center">
                      <p className="text-3xs font-bold text-white">Upload failed</p>
                      {/* The server's own reason ("too large", "already added"), not a bare "failed". */}
                      {photo.error && (
                        <p role="alert" className="text-4xs leading-snug text-white/90">{photo.error}</p>
                      )}
                      <button
                        type="button"
                        onClick={() => onRetryPhoto(photo.id)}
                        className="flex min-h-[32px] items-center gap-1 rounded-full bg-white px-2.5 text-2xs font-black text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden /> Retry
                      </button>
                    </div>
                  )}

                  {/*
                    Screening state, on the photo it belongs to.

                    <p>The old design had one aggregate banner under the whole
                    grid saying something might be prohibited — and then told the
                    donor they could continue anyway. It named no photo, so with
                    three uploaded there was no way to tell which one was the
                    problem, and it blocked nothing.
                  */}
                  {photo.status === "uploaded" && photo.moderationStatus
                    && photo.moderationStatus !== "APPROVED" && (
                    <div
                      className={`absolute inset-x-0 bottom-0 top-0 flex flex-col items-center justify-center gap-1 p-2 text-center ${
                        photo.moderationStatus === "REJECTED"
                          ? "bg-red-900/75"
                          : photo.moderationStatus === "REVIEW_REQUIRED" || photo.moderationStatus === "FAILED"
                            ? "bg-amber-900/75"
                            : "bg-black/55"
                      }`}
                    >
                      {(photo.moderationStatus === "QUARANTINED"
                        || photo.moderationStatus === "MODERATING_VISUAL") && (
                        <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden />
                      )}
                      <p className="text-3xs font-black uppercase tracking-wide text-white">
                        {t(photoStatusCopy(photoView(photo)).labelKey)}
                      </p>
                      {photoStatusCopy(photoView(photo)).detailKey && (
                        <p
                          id={`photo-reason-${photo.id}`}
                          className="text-4xs leading-snug text-white/90"
                        >
                          {t(photoStatusCopy(photoView(photo)).detailKey as string)}
                        </p>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1">
                        {photoStatusCopy(photoView(photo)).actions.includes("retry") && (
                          <button
                            type="button"
                            onClick={() => onRetryScreening?.(photo.id)}
                            aria-label={t("listingWizard.photo.action.retryLabel", { n: i + 1 })}
                            aria-describedby={`photo-reason-${photo.id}`}
                            className="flex min-h-11 items-center gap-1 rounded-full bg-white px-3 text-2xs font-black text-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                          >
                            <RefreshCw className="h-3 w-3" aria-hidden />
                            {t("listingWizard.photo.action.retry")}
                          </button>
                        )}
                        {photoStatusCopy(photoView(photo)).actions.includes("remove") && (
                          <button
                            type="button"
                            onClick={() => onRemovePhoto(photo.id)}
                            aria-label={t("listingWizard.photo.action.removeLabel", { n: i + 1 })}
                            aria-describedby={`photo-reason-${photo.id}`}
                            className="flex min-h-11 items-center gap-1 rounded-full bg-white/90 px-3 text-2xs font-black text-stone-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                          >
                            {t("listingWizard.photo.action.remove")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {isMain && photo.status === "uploaded" && (
                    <span className="absolute left-1 top-1 rounded-full bg-[var(--ck-role-accent)] px-1.5 py-0.5 text-4xs font-black uppercase text-white">
                      Main
                    </span>
                  )}

                  {/* Always visible — hover-only controls are unusable on touch. */}
                  <div className="absolute bottom-1 left-1 right-1 flex items-center justify-between gap-1">
                    {/* Approved only. A rejected photo offered a "Make main"
                        button, which would have made the listing's cover the one
                        photo that can never be shown. */}
                    {!isMain && photo.status === "uploaded" && photo.moderationStatus === "APPROVED" ? (
                      <button
                        type="button"
                        onClick={() => onMakeMain(photo.id)}
                        aria-label={`Make photo ${i + 1} the main photo`}
                        className="flex min-h-11 items-center gap-1 rounded-full bg-white/90 px-3 text-3xs font-black text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
                      >
                        <Star className="h-3 w-3" aria-hidden /> Main
                      </button>
                    ) : <span />}
                    <button
                      type="button"
                      onClick={() => onRemovePhoto(photo.id)}
                      aria-label={`Remove photo ${i + 1}`}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/90 text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>

          {/*
            One placeholder per still-unfilled required slot.

            Counted against `photos.length`, not against approved: a slot the
            donor has already filled is not empty just because its photo is
            still being checked, and drawing a second "add a photo here" tile
            beside a photo that is mid-screening reads as though it was lost.
          */}
          {Array.from({ length: Math.max(0, MIN_PHOTOS - photos.length) }).map((_, idx) => {
            const slot = photos.length + idx;
            if (slot === 0) {
              return (
                <li
                  key="slot-0"
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-stone-300 bg-stone-50/60 p-2 text-center dark:border-zinc-700 dark:bg-zinc-900/40 lg:col-span-2 lg:row-span-2 lg:aspect-auto lg:gap-2 lg:rounded-2xl lg:border-2 lg:border-[var(--ck-role-accent)]/35 lg:bg-[var(--ck-role-soft)]/50 lg:p-4"
                >
                  <Camera className="hidden h-9 w-9 text-[var(--ck-role-accent)] lg:block" strokeWidth={1.5} aria-hidden />
                  <span className="text-3xs font-black uppercase tracking-wide text-stone-500 dark:text-stone-400 lg:text-xs lg:text-[var(--ck-role-accent)]">
                    {t("listingWizard.photo.slotMain")}
                  </span>
                  <span className="text-4xs leading-snug text-stone-400 dark:text-stone-500 lg:text-sm lg:text-stone-600">
                    {t("listingWizard.photo.slotMainHint")}
                  </span>
                  <span className="mt-0.5 rounded-full bg-stone-200 px-1.5 py-0.5 text-5xs font-black uppercase text-stone-600 dark:bg-zinc-800 dark:text-stone-400 lg:hidden">
                    {t("listingWizard.photo.slotRequired")}
                  </span>
                  <span className="hidden gap-2 lg:flex">
                    <button type="button" onClick={() => setCameraOpen(true)} disabled={atLimit}
                      className="flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--ck-role-accent)] px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]">
                      <Camera className="h-4 w-4" aria-hidden /> Take photo
                    </button>
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={atLimit}
                      className="flex min-h-[46px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 text-sm font-bold text-stone-700 hover:bg-stone-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-200">
                      <ImagePlus className="h-4 w-4" aria-hidden /> Choose
                    </button>
                  </span>
                </li>
              );
            }
            return (
              <li
                key={`slot-${slot}`}
                className="flex aspect-square lg:aspect-auto lg:h-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-stone-300 bg-stone-50/60 p-2 text-center dark:border-zinc-700 dark:bg-zinc-900/40 lg:rounded-2xl lg:border-2"
              >
                <span className="text-3xs font-black uppercase tracking-wide text-stone-500 dark:text-stone-400">
                  {t(slot === 0 ? "listingWizard.photo.slotMain" : "listingWizard.photo.slotSecond")}
                </span>
                <span className="text-4xs leading-snug text-stone-400 dark:text-stone-500">
                  {t(slot === 0 ? "listingWizard.photo.slotMainHint" : "listingWizard.photo.slotSecondHint")}
                </span>
                <span className="mt-0.5 rounded-full bg-stone-200 px-1.5 py-0.5 text-5xs font-black uppercase text-stone-600 dark:bg-zinc-800 dark:text-stone-400">
                  {t("listingWizard.photo.slotRequired")}
                </span>
              </li>
            );
          })}

          {!atLimit && (
            <li className="hidden lg:block">
              <button type="button" onClick={() => fileRef.current?.click()}
                className="flex aspect-square lg:aspect-auto h-auto lg:h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-200 bg-stone-50/40 p-2 text-sm font-bold text-stone-500 hover:border-[var(--ck-role-accent)]/40 hover:text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-800 dark:bg-zinc-900/30">
                <Plus className="h-5 w-5" aria-hidden />
                {photos.length < MIN_PHOTOS
                  ? `You can add ${MAX_PHOTOS - MIN_PHOTOS} more (optional)`
                  : `Add more (${MAX_PHOTOS - photos.length} left)`}
              </button>
            </li>
          )}
        </ul>

      {error && <p role="alert" className="text-2xs font-semibold text-red-600 dark:text-red-400">{error}</p>}

      {/* Photo coach: one card per photo that could be better, with a fix. */}
      {flagged.length > 0 && (
        <ul className="space-y-2" aria-live="polite">
          {flagged.map(({ photo, i, tip }) => (
            <li key={photo.id} className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="text-2xs font-bold text-amber-900 dark:text-amber-200">Photo {i + 1}: {tip}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => { setReplaceId(photo.id); setCameraOpen(true); }}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--ck-role-accent)] px-4 text-2xs font-bold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden /> Retake
                </button>
                {brighter[photo.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      const file = brighter[photo.id];
                      onRemovePhoto(photo.id);
                      onAddFiles([file]);
                    }}
                    className="flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-400 bg-white px-4 text-2xs font-bold text-stone-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:bg-zinc-900 dark:text-stone-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden /> Brighten it for me
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuality(prev => ({ ...prev, [photo.id]: null }))}
                  className="min-h-11 rounded-xl px-3 text-2xs font-bold text-stone-600 underline underline-offset-2 dark:text-stone-300"
                >
                  Keep it
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Below the photo controls, not beside them: photos are required and the
          video is not, so it must not compete for the same attention. The field
          is shared with the offer wizard — same states, same copy, same
          fail-closed behaviour when the deployment has no ffmpeg. */}
      {video && onPickVideo && onRemoveVideo && (
        <OfferVideoField state={video} onPick={onPickVideo} onRemove={onRemoveVideo} />
      )}

      {phoneHandoff}

      {/* AI status — never blocks the form. */}
      {(aiState.running || aiState.note || aiState.canReanalyze) && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start gap-2">
            {aiState.running
              ? <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ck-role-accent)]" aria-hidden />
              : <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ck-role-accent)]" aria-hidden />}
            <div className="min-w-0 flex-1">
              <p className="text-2xs font-semibold text-stone-700 dark:text-stone-200" aria-live="polite">
                {aiState.running
                  ? "Reading your photos…"
                  : aiState.note ?? "We filled in the details from your photos. You can check them on the next page."}
              </p>
              <p className="mt-0.5 text-2xs text-stone-400">You can keep going while we read your photos.</p>
              {aiState.canReanalyze && !aiState.running && (
                <button
                  type="button"
                  onClick={onReanalyze}
                  className="mt-1.5 flex min-h-[32px] items-center gap-1 text-2xs font-bold text-[var(--ck-role-accent)] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden /> Read my photos again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {prohibited && (
        <div role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
          <p className="flex items-center gap-1.5 text-2xs font-black uppercase tracking-wide text-amber-800 dark:text-amber-300">
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden /> Is this item allowed?
          </p>
          {/*
            Advisory, and now honestly labelled as such.

            <p>This banner comes from the *autofill* analysis, which reads the
            photos to suggest a title and condition. It is not the safety
            screening — that happens per photo, on the card, and is what
            actually blocks Continue.

            <p>It used to end "You can still continue — our team makes the final
            decision during review", which was true of this advisory note and
            completely wrong as a statement about prohibited content: nothing
            stopped a listing whose photos had just been flagged. The gate is
            real now, so this line no longer has to pretend to be one, and must
            not imply the opposite either.
          */}
          <p className="mt-1 text-2xs leading-relaxed text-amber-800 dark:text-amber-300">
            {t(prohibited.code
              ? (PHOTO_COPY.reasons[prohibited.code] ?? PHOTO_COPY.genericReason)
              : PHOTO_COPY.genericReason)}{" "}
            We check each photo on its own. If one can&apos;t be used, we mark it on
            the photo.
          </p>
        </div>
      )}

      <details className="rounded-xl border border-stone-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900 lg:hidden">
        <summary className="cursor-pointer text-2xs font-bold text-stone-600 dark:text-stone-300">
          What makes a good photo?
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-2xs text-stone-500 dark:text-stone-400">
          <li>Take it in daylight, on a plain background.</li>
          <li>One photo of the whole item. One of any damage.</li>
          <li>Show any label or model number.</li>
          <li>Keep people, faces and papers out of the photo.</li>
        </ul>
      </details>

      <CameraCaptureDialog
        open={cameraOpen}
        onOpenChange={onCameraOpenChange}
        // Rear camera: you photograph an object, not yourself. Mirroring follows
        // from that automatically — a mirrored item photo shows every label,
        // model number and serial back to front.
        facingMode="environment"
        title="Photograph the item"
        instructions="Fill the photo with the item. Use daylight and a plain background."
        filenamePrefix="listing-photo"
        onCapture={file => addOrReplace([file])}
        // The dialog's own fallback when the camera cannot start — closes it and
        // opens the file picker, so a permission denial is never a dead end.
        onChoosePhoto={() => { setCameraOpen(false); fileRef.current?.click(); }}
      />
    </div>

    <aside className="hidden flex-col gap-5 self-start rounded-2xl bg-stone-50 p-5 dark:bg-zinc-900/60 lg:flex">
      <div className="flex items-center gap-4">
        <div
          className="grid h-16 w-16 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(var(--ck-role-accent) ${ringDeg}deg, rgba(120,113,108,0.18) ${ringDeg}deg)` }}
          aria-hidden
        >
          <span className="grid h-[52px] w-[52px] place-items-center rounded-full bg-stone-50 text-base font-black text-stone-800 dark:bg-zinc-900 dark:text-stone-100">
            {Math.min(approved, MIN_PHOTOS)}/{MIN_PHOTOS}
          </span>
        </div>
        <div>
          <p className="text-base font-black text-stone-800 dark:text-stone-100">Photos approved</p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {approved >= MIN_PHOTOS ? "All set. You can go on." : `You need ${MIN_PHOTOS} to go on`}
          </p>
        </div>
      </div>
      <div className="h-px bg-stone-200 dark:bg-zinc-800" />
      <div className="space-y-3">
        <p className="text-2xs font-black uppercase tracking-[0.12em] text-[var(--ck-role-accent)]">What makes a good photo</p>
        {[
          "Take it in daylight, on a plain background.",
          "One photo of the whole item. One of any damage.",
          "Show any label or model number.",
          "Keep people, faces and papers out of the photo.",
        ].map(tip => (
          <p key={tip} className="flex items-start gap-2 text-sm leading-snug text-stone-700 dark:text-stone-300">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" strokeWidth={2.5} aria-hidden />
            {tip}
          </p>
        ))}
      </div>
    </aside>
    </div>
  );
}
