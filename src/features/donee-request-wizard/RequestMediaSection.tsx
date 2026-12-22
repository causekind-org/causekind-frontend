"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Lock, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { deleteRequestMedia, getRequestMedia, uploadRequestPhoto, type RequestMedia } from "@/lib/api";
import { compressDisplayPhoto } from "@/lib/imageCompression";
import { OfferVideoField } from "@/features/donation-offer-wizard/steps/OfferVideoField";
import type { OfferVideoState } from "@/features/donation-offer-wizard/useOfferVideo";

/** Photo screening passed: approved, or held for our team (never rejected). */
export function photoPassed(m: RequestMedia): boolean {
  return m.status === "APPROVED" || m.status === "REVIEW_REQUIRED";
}

/**
 * "Show us why you need it" — design 2, owner pick 2026-12-02. Since 2026-12-22
 * at least one photo OR a short video is required (both welcome), and each is
 * AI-screened (adult content, weapons, drugs…) before the donee can go on.
 *
 * <p>Photos and one short video on a request. <b>Team-only</b> (owner decision):
 * never shown to donors. Photos are screened on upload; the video uses the shared
 * recorder and pipeline. Adding the first photo creates the draft, the same way
 * the form's other uploads do.
 */
const MAX_PHOTOS = 4;
const ACCEPT = "image/jpeg,image/png,image/webp";

function photoLabel(m: RequestMedia): string | null {
  if (m.status === "APPROVED") return null;
  if (m.status === "REJECTED") return "Can't be used";
  if (m.status === "REVIEW_REQUIRED") return "Our team will check it";
  return "Checking…";
}

export function RequestMediaSection({
  draftId, ensureDraft, video, onPickVideo, onRemoveVideo, mediaError, onPhotosChange, onPhotoBusyChange,
}: {
  /** "Add a photo or a video" and screening messages from the step check. */
  mediaError?: string;
  onPhotosChange?: (photos: RequestMedia[]) => void;
  onPhotoBusyChange?: (busy: boolean) => void;
  draftId: number | null;
  ensureDraft: () => Promise<number>;
  video: OfferVideoState;
  onPickVideo: (file: File) => void;
  onRemoveVideo: () => void;
}) {
  const [photos, setPhotos] = useState<RequestMedia[]>([]);
  const [busy, setBusy] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async (id: number) => {
    try {
      setPhotos((await getRequestMedia(id)).filter(m => m.mediaType === "IMAGE"));
    } catch { /* the section stays usable; a failed read is not fatal */ }
  }, []);

  useEffect(() => { if (draftId) void refresh(draftId); }, [draftId, refresh]);
  useEffect(() => { onPhotosChange?.(photos); }, [photos, onPhotosChange]);
  useEffect(() => { onPhotoBusyChange?.(busy > 0); }, [busy, onPhotoBusyChange]);

  const add = async (files: File[]) => {
    const room = Math.max(0, MAX_PHOTOS - photos.length - busy);
    if (files.length > room) toast.error(`You can add up to ${MAX_PHOTOS} photos.`);
    const batch = files.slice(0, room);
    if (!batch.length) return;
    const id = await ensureDraft();
    for (const f of batch) {
      setBusy(n => n + 1);
      try {
        const m = await uploadRequestPhoto(id, await compressDisplayPhoto(f));
        if (m.status === "REJECTED") {
          toast.error("This photo can't be used. Please do not send adult, violent or weapon pictures. Choose another photo.");
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "We couldn't add that photo.");
      } finally {
        setBusy(n => n - 1);
      }
    }
    await refresh(id);
  };

  const remove = async (m: RequestMedia) => {
    if (!draftId) return;
    try {
      await deleteRequestMedia(draftId, m.id);
      setPhotos(p => p.filter(x => x.id !== m.id));
    } catch {
      toast.error("We couldn't remove that photo. Please try again.");
    }
  };

  return (
    <section aria-labelledby="show-us-heading"
      className="min-w-0 rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
      <h3 id="show-us-heading" className="text-[11px] font-bold uppercase tracking-wide text-[#1e3a60] dark:text-blue-200">
        4. Show us why you need it
      </h3>
      <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">
        Add <b>at least one photo or one short video</b>. Both is even better.
      </p>
      <ul className="mt-2 space-y-1 text-xs text-stone-500 dark:text-stone-400">
        <li><b className="text-stone-700 dark:text-stone-200">Why a photo?</b> It shows us the thing you need, or what you have now. For example: the broken old chair, or torn school shoes.</li>
        <li><b className="text-stone-700 dark:text-stone-200">Why a video?</b> In 30 seconds, tell us in your own words who you are and why you need it. It helps us trust your request and approve it faster.</li>
      </ul>
      <p className="mt-2 text-xs text-stone-500 dark:text-stone-400">
        We check every photo and video automatically. Pictures with nudity, adult content, weapons, drugs or violence are not accepted.
      </p>
      {mediaError && <p role="alert" data-field="media" tabIndex={-1} className="mt-2 text-xs font-semibold text-red-600 outline-none dark:text-red-400">{mediaError}</p>}
      <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[#1e3a60] dark:text-blue-200">
        <Lock className="size-3.5" aria-hidden /> Only our team sees these. Donors never do.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className={`rounded-xl border p-4 ${mediaError ? "border-red-400 dark:border-red-700" : "border-slate-200 dark:border-slate-700"}`}>
          <p className="text-sm font-bold text-stone-800 dark:text-stone-100">Photos <span className="font-normal text-stone-500">· up to {MAX_PHOTOS}</span></p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {photos.map((m, i) => (
              <li key={m.id} className="relative size-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                {m.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.url} alt={`Photo ${i + 1}`} className="size-full object-cover" />
                  : <span className="grid size-full place-items-center p-1 text-center text-[10px] font-bold text-stone-600 dark:text-stone-300">{photoLabel(m)}</span>}
                {m.url && photoLabel(m) && (
                  <span className="absolute inset-x-0 bottom-0 bg-black/60 px-1 text-center text-[10px] font-bold text-white">{photoLabel(m)}</span>
                )}
                <button type="button" onClick={() => void remove(m)} aria-label={`Remove photo ${i + 1}`}
                  className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-white/90 text-stone-700">
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
            {Array.from({ length: busy }).map((_, i) => (
              <li key={`busy-${i}`} className="grid size-24 place-items-center rounded-lg border border-dashed border-slate-300">
                <Loader2 className="size-5 animate-spin text-slate-400" aria-label="Uploading" />
              </li>
            ))}
            {photos.length + busy < MAX_PHOTOS && (
              <li>
                <button type="button" onClick={() => fileRef.current?.click()}
                  className="flex size-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-xs font-bold text-stone-600 hover:border-[#1e3a60] dark:border-slate-600 dark:text-stone-300">
                  <ImagePlus className="size-5" aria-hidden /> Add photo
                </button>
              </li>
            )}
          </ul>
          <input ref={fileRef} type="file" accept={ACCEPT} multiple className="sr-only"
            onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) void add(f); }} />
        </div>

        <div data-field="video" tabIndex={-1}
          className={`rounded-xl border p-4 outline-none ${mediaError ? "border-red-400 dark:border-red-700" : "border-slate-200 dark:border-slate-700"}`}>
          <OfferVideoField state={video} onPick={onPickVideo} onRemove={onRemoveVideo} />
        </div>
      </div>
    </section>
  );
}
