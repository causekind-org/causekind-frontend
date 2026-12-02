"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus, Loader2, TriangleAlert } from "lucide-react";
import {
  getListingPhoneSession, uploadListingPhonePhoto,
  type ListingPhoneSession, type ListingPhoto,
} from "@/lib/api";
import { compressDisplayPhoto } from "@/lib/imageCompression";
import { ACCEPT_ATTR } from "../useListingPhotos";

/**
 * The phone side of "start on the computer, shoot on the phone" (2026-12-02).
 *
 * <p>No login (owner-approved): the token in the link's #fragment is the only
 * permission, and it only reaches one listing draft for 30 minutes. Photos go
 * through the same server checks as on the computer, and the computer's wizard
 * pulls them in by itself.
 */
const TERMINAL = new Set(["APPROVED", "REJECTED", "REVIEW_REQUIRED", "FAILED", "DELETED"]);

function statusWords(p: ListingPhoto): { text: string; tone: "ok" | "wait" | "bad" } {
  switch (p.status) {
    case "APPROVED": return { text: "Approved", tone: "ok" };
    case "REJECTED": return { text: "Can't be used", tone: "bad" };
    case "REVIEW_REQUIRED": return { text: "Our team will check it", tone: "wait" };
    case "FAILED": return { text: "Couldn't check. Retry on your computer", tone: "bad" };
    default: return { text: "Checking…", tone: "wait" };
  }
}

export function PhonePhotoPage() {
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<ListingPhoneSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
    if (t) setToken(t);
    else setError("This link is missing its code. Scan the QR code on your computer again.");
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      setSession(await getListingPhoneSession(token));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "This link has expired.");
    }
  }, [token]);

  useEffect(() => { void refresh(); }, [refresh]);

  // Keep the statuses fresh while anything is still being checked.
  const pending = session?.photos.some(p => !TERMINAL.has(p.status)) ?? false;
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => void refresh(), 3000);
    return () => clearInterval(timer);
  }, [pending, refresh]);

  const photos = (session?.photos ?? []).filter(p => p.status !== "DELETED");
  const max = session?.maxPhotos ?? 5;
  const atLimit = photos.length + uploading >= max;

  const addFiles = async (files: File[]) => {
    if (!token) return;
    setUploadError(null);
    const room = Math.max(0, max - photos.length - uploading);
    const batch = files.slice(0, room);
    if (files.length > room) setUploadError(`Only ${max} photos fit. We added the first ${room}.`);
    for (const file of batch) {
      setUploading(n => n + 1);
      try {
        await uploadListingPhonePhoto(token, await compressDisplayPhoto(file));
      } catch (e) {
        setUploadError(e instanceof Error ? e.message : "We couldn't add that photo.");
      } finally {
        setUploading(n => n - 1);
      }
    }
    await refresh();
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length) void addFiles(files);
  };

  if (error && !session) {
    return (
      <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <TriangleAlert className="h-8 w-8 text-amber-600" aria-hidden />
        <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">This link doesn&apos;t work</h1>
        <p className="text-sm text-stone-600 dark:text-stone-300">{error}</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-stone-500" aria-label="Loading" />
      </main>
    );
  }

  const approved = photos.filter(p => p.status === "APPROVED").length;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-5 px-5 py-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-stone-500">Adding photos to</p>
        <h1 className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
          {session.title?.trim() || "Your item"}
        </h1>
        <p className="mt-2 text-sm text-stone-600 dark:text-stone-300">
          Photos you add here show up on your computer by themselves. Daylight and a plain background work best.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={atLimit}
          className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-[#a8461b] px-3 text-base font-bold text-white disabled:opacity-40"
        >
          <Camera className="h-5 w-5" aria-hidden /> Take photo
        </button>
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          disabled={atLimit}
          className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-3 text-base font-bold text-stone-700 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-200"
        >
          <ImagePlus className="h-5 w-5" aria-hidden /> Gallery
        </button>
      </div>
      <input ref={cameraRef} type="file" accept={ACCEPT_ATTR} capture="environment" className="sr-only" onChange={onPick} />
      <input ref={galleryRef} type="file" accept={ACCEPT_ATTR} multiple className="sr-only" onChange={onPick} />

      <p className="text-sm font-semibold text-stone-700 dark:text-stone-200" aria-live="polite">
        {photos.length} of {max} photos · {approved} approved
        {uploading > 0 && <> · sending {uploading}…</>}
      </p>
      {uploadError && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">{uploadError}</p>}

      <ul className="grid grid-cols-3 gap-2">
        {photos.map((p, i) => {
          const s = statusWords(p);
          return (
            <li key={p.id} className="relative aspect-square overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800">
              {p.url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={p.url} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                : <div className="grid h-full w-full place-items-center"><Loader2 className={`h-5 w-5 text-stone-400 ${s.tone === "wait" ? "animate-spin" : ""}`} aria-hidden /></div>}
              <span className={`absolute inset-x-0 bottom-0 px-1 py-0.5 text-center text-[10px] font-bold ${
                s.tone === "ok" ? "bg-emerald-700 text-white" : s.tone === "bad" ? "bg-red-700 text-white" : "bg-black/60 text-white"
              }`}>
                {s.text}
              </span>
            </li>
          );
        })}
      </ul>

      {approved >= 2 && (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          That&apos;s enough photos. Go back to your computer to finish. You can close this page.
        </p>
      )}
      {error && <p className="text-sm text-amber-700">{error}</p>}
    </main>
  );
}
