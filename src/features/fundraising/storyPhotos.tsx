"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { UiText, useUiText } from "@/components/UiText";
import { ApiError, fundraisingCampaigns } from "@/lib/api";

import { MAX_STORY_PHOTOS, PHOTO_LINE, storyBlocks, storyPhotos } from "./storyText";
export { MAX_STORY_PHOTOS, plainStory, storyBlocks, storyPhotos } from "./storyText";

/** The story with its photos, for the public page and reviewers. */
export function StoryBody({ story, className = "" }: { story: string | null | undefined; className?: string }) {
  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      {storyBlocks(story).map((b, i) => b.kind === "text"
        ? <p key={i} className="m-0 whitespace-pre-line text-[17px] leading-relaxed text-[#2E2219] dark:text-stone-200 ck-user-text">{b.text}</p>
        : (
          <figure key={i} className="m-0 flex flex-col gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.url} alt={b.alt} loading="lazy" className="max-h-[480px] w-full rounded-2xl bg-[#EFE4D8] object-cover dark:bg-zinc-800" />
            {b.alt && <figcaption className="text-[13px] text-[#6B5A4E] dark:text-stone-400">{b.alt}</figcaption>}
          </figure>
        ))}
    </div>
  );
}

/**
 * The story box with "Add photo": a photo goes in where the cursor is, on its own line, and is
 * listed under the box with its description and Remove. Used for a draft and for a live-page edit.
 */
export function StoryEditor({ id, campaignId, value, onChange, rows = 14, className, maxLength = 5000 }: {
  id: string; campaignId: number; value: string; onChange: (v: string) => void; rows?: number; className?: string; maxLength?: number;
}) {
  const ui = useUiText();
  const box = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = storyPhotos(value);
  const full = photos.length >= MAX_STORY_PHOTOS;

  const add = async (file: File) => {
    setBusy(true); setError(null);
    try {
      const { url } = await fundraisingCampaigns.uploadStoryPhoto(campaignId, file);
      const at = box.current?.selectionEnd ?? value.length;
      const before = value.slice(0, at).replace(/[ \t]*$/, "");
      const after = value.slice(at).replace(/^[ \t]*/, "");
      const line = `![](${url})`;
      const next = `${before}${before && !before.endsWith("\n") ? "\n" : ""}${line}${after.startsWith("\n") ? "" : "\n"}${after}`;
      if (next.length > maxLength) { setError(ui("The story is too long to add another photo. Shorten the text first.")); return; }
      onChange(next);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ui("The photo didn't upload. Try again."));
    } finally { setBusy(false); }
  };
  // Rewrite one photo's line (a new description), or drop it.
  const edit = (url: string, alt: string | null) => {
    const lines = value.split(/\r?\n/);
    const i = lines.findIndex((l) => { const m = PHOTO_LINE.exec(l.trim()); return m?.[2] === url; });
    if (i < 0) return;
    if (alt === null) lines.splice(i, 1); else lines[i] = `![${alt.replace(/[\]\r\n]/g, "").slice(0, 300)}](${url})`;
    onChange(lines.join("\n"));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <textarea ref={box} id={id} className={className} rows={rows} maxLength={maxLength} value={value}
        onChange={(e) => onChange(e.target.value)} style={{ resize: "vertical", lineHeight: 1.6 }} />
      <div className="flex flex-wrap items-center gap-3">
        <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#e8c4a8] bg-[#fff8f2] px-4 text-sm font-bold text-[#963b10] transition-colors hover:border-[#E07032] ${busy || full ? "pointer-events-none opacity-50" : ""}`}>
          <ImagePlus size={17} aria-hidden />{busy ? ui("Uploading…") : ui("Add photo")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || full}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} />
        </label>
        <span className="text-xs text-[#6B5A4E]">
          {full ? ui("This story has the most photos it can hold.") : <><UiText>The photo goes in where your cursor is.</UiText> {photos.length}/{MAX_STORY_PHOTOS}</>}
        </span>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
      {photos.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={ui("Photos in your story")}>
          {photos.map((p) => (
            <li key={p.url} className="flex items-center gap-3 rounded-xl border border-[#EADFD3] bg-white p-2 dark:border-zinc-700 dark:bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
              <input aria-label={ui("Photo description (shown under the photo)")} placeholder={ui("Describe the photo (optional)")} maxLength={300}
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#D9C9B8] bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                value={p.alt} onChange={(e) => edit(p.url, e.target.value)} />
              <button type="button" onClick={() => edit(p.url, null)} aria-label={ui("Remove photo")} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-red-800 hover:bg-red-50">
                <Trash2 size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 text-xs text-[#6B5A4E]"><UiText>Only add photos you took or have permission to use, and that everyone in them agrees to share. No documents, IDs or reports.</UiText></p>
    </div>
  );
}
