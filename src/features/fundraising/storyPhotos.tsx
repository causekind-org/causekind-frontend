"use client";

import { Fragment, useRef, useState } from "react";
import { Bold, Heading2, ImagePlus, List, Trash2 } from "lucide-react";
import { UiText, useUiText } from "@/components/UiText";
import { ApiError, fundraisingCampaigns } from "@/lib/api";

import { BULLET, HEADING, MAX_STORY_PHOTOS, MAX_STORY_TEXT, MAX_STORY_TOTAL, PHOTO_LINE, boldRuns, storyBlocks, storyPhotos, storyTextLength, textParts } from "./storyText";
export { MAX_STORY_PHOTOS, MAX_STORY_TEXT, plainStory, storyBlocks, storyPhotos, storyTextLength } from "./storyText";

/** A line with its `**bold**` runs. */
function Line({ text }: { text: string }) {
  return <>{boldRuns(text).map((r, i) => r.bold ? <strong key={i} className="font-bold text-[#1F140D] dark:text-stone-100">{r.text}</strong> : <Fragment key={i}>{r.text}</Fragment>)}</>;
}

/** The story with its headings, bold text, lists and photos, for the public page and reviewers. */
export function StoryBody({ story, className = "" }: { story: string | null | undefined; className?: string }) {
  return (
    <div className={`flex flex-col gap-4 text-[17px] leading-relaxed text-[#2E2219] dark:text-stone-200 ${className}`}>
      {storyBlocks(story).map((b, i) => b.kind === "photo"
        ? (
          <figure key={i} className="m-0 flex flex-col gap-1.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.url} alt={b.alt} loading="lazy" className="max-h-[480px] w-full rounded-2xl bg-[#EFE4D8] object-cover dark:bg-zinc-800" />
            {b.alt && <figcaption className="text-[13px] text-[#6B5A4E] dark:text-stone-400">{b.alt}</figcaption>}
          </figure>
        )
        : textParts(b.text).map((p, j) => p.kind === "heading"
          ? <h3 key={`${i}-${j}`} className="m-0 mt-2 text-[20px] font-extrabold leading-snug tracking-tight text-[#1F140D] dark:text-stone-100 ck-user-text"><Line text={p.text} /></h3>
          : p.kind === "list"
            ? <ul key={`${i}-${j}`} className="m-0 flex list-disc flex-col gap-1 ps-6 marker:text-[#E07032] ck-user-text">{p.items.map((it, k) => <li key={k}><Line text={it} /></li>)}</ul>
            : <p key={`${i}-${j}`} className="m-0 whitespace-pre-line ck-user-text">{p.text.split("\n").map((l, k) => <Fragment key={k}>{k > 0 && "\n"}<Line text={l} /></Fragment>)}</p>))}
    </div>
  );
}

const tool = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e8c4a8] bg-white px-3 text-sm font-bold text-[#963b10] transition-colors hover:border-[#E07032] hover:bg-[#fff8f2] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-900 dark:text-orange-200";

/**
 * The story box with a small toolbar: Bold and Heading (each turns off again when used on text
 * that already has it), a bulleted List, and Add photo, which places the photo where the cursor
 * is. Photos are listed under the box with their description and Remove, and don't count towards
 * the 5000 characters. Used for a draft and for a live-page edit.
 */
export function StoryEditor({ id, campaignId, value, onChange, rows = 14, className }: {
  id: string; campaignId: number; value: string; onChange: (v: string) => void; rows?: number; className?: string;
}) {
  const ui = useUiText();
  const box = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photos = storyPhotos(value);
  const full = photos.length >= MAX_STORY_PHOTOS;
  const used = storyTextLength(value);

  // Text typed beyond the allowance is refused, as a maxLength would; photos never count.
  const change = (next: string) => {
    if (storyTextLength(next) > MAX_STORY_TEXT && storyTextLength(next) > used) return;
    setError(null);
    onChange(next);
  };
  // Apply an edit and put the selection back where the donor expects it.
  const apply = (next: string, start: number, end: number) => {
    change(next);
    requestAnimationFrame(() => { const el = box.current; if (el) { el.focus(); el.setSelectionRange(start, end); } });
  };
  const sel = () => ({ a: box.current?.selectionStart ?? value.length, b: box.current?.selectionEnd ?? value.length });

  const bold = () => {
    const { a, b } = sel();
    const picked = value.slice(a, b);
    if (value.slice(a - 2, a) === "**" && value.slice(b, b + 2) === "**") {
      return apply(value.slice(0, a - 2) + picked + value.slice(b + 2), a - 2, b - 2); // unbold around the selection
    }
    if (picked.length > 4 && picked.startsWith("**") && picked.endsWith("**")) {
      return apply(value.slice(0, a) + picked.slice(2, -2) + value.slice(b), a, b - 4); // unbold a selected bold run
    }
    const word = picked || ui("bold text");
    // Spaces at the edges stay outside the marks, or the text wouldn't show as bold.
    const lead = word.match(/^\s*/)![0], trail = word.match(/\s*$/)![0], core = word.trim() || ui("bold text");
    apply(`${value.slice(0, a)}${lead}**${core}**${trail}${value.slice(b)}`, a + lead.length + 2, a + lead.length + 2 + core.length);
  };
  // Heading and List work on whole lines: on when any picked line lacks it, off when all have it.
  const lines = (test: RegExp, on: (l: string) => string, off: (l: string) => string) => {
    const { a, b } = sel();
    const from = value.lastIndexOf("\n", a - 1) + 1;
    const toNl = value.indexOf("\n", b);
    const to = toNl === -1 ? value.length : toNl;
    const picked = value.slice(from, to).split("\n");
    const all = picked.every((l) => test.test(l.trim()) || !l.trim());
    const next = picked.map((l) => (!l.trim() || PHOTO_LINE.test(l.trim()) ? l : all ? off(l) : test.test(l.trim()) ? l : on(l))).join("\n");
    apply(value.slice(0, from) + next + value.slice(to), from, from + next.length);
  };
  const heading = () => lines(HEADING, (l) => `## ${l.trim()}`, (l) => l.trim().replace(/^#{1,3}\s+/, ""));
  const list = () => lines(BULLET, (l) => `- ${l.trim()}`, (l) => l.replace(/^\s*[-*•]\s+/, ""));

  const add = async (file: File) => {
    setBusy(true); setError(null);
    try {
      const { url } = await fundraisingCampaigns.uploadStoryPhoto(campaignId, file);
      const { b: at } = sel();
      const before = value.slice(0, at).replace(/[ \t]*$/, "");
      const after = value.slice(at).replace(/^[ \t]*/, "");
      const line = `![](${url})`;
      const next = `${before}${before && !before.endsWith("\n") ? "\n" : ""}${line}${after.startsWith("\n") ? "" : "\n"}${after}`;
      if (next.length > MAX_STORY_TOTAL) { setError(ui("This story can't hold more photos.")); return; }
      onChange(next);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ui("The photo didn't upload. Try again."));
    } finally { setBusy(false); }
  };
  // Rewrite one photo's line (a new description), or drop it.
  const edit = (url: string, alt: string | null) => {
    const ls = value.split(/\r?\n/);
    const i = ls.findIndex((l) => { const m = PHOTO_LINE.exec(l.trim()); return m?.[2] === url; });
    if (i < 0) return;
    if (alt === null) ls.splice(i, 1); else ls[i] = `![${alt.replace(/[\]\r\n]/g, "").slice(0, 300)}](${url})`;
    onChange(ls.join("\n"));
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div role="toolbar" aria-label={ui("Format your story")} aria-controls={id} className="flex flex-wrap items-center gap-2">
        {/* onMouseDown keeps the selection in the story box while the button is pressed. */}
        <button type="button" className={tool} onMouseDown={(e) => e.preventDefault()} onClick={bold} title={ui("Bold, or remove bold")}><Bold size={16} aria-hidden /><UiText>Bold</UiText></button>
        <button type="button" className={tool} onMouseDown={(e) => e.preventDefault()} onClick={heading} title={ui("Heading, or back to normal text")}><Heading2 size={16} aria-hidden /><UiText>Heading</UiText></button>
        <button type="button" className={tool} onMouseDown={(e) => e.preventDefault()} onClick={list}><List size={16} aria-hidden /><UiText>List</UiText></button>
        <label className={`${tool} ${busy || full ? "pointer-events-none opacity-50" : ""}`} onMouseDown={(e) => e.preventDefault()}>
          <ImagePlus size={16} aria-hidden />{busy ? ui("Uploading…") : ui("Add photo")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || full}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} />
        </label>
        <span className="text-xs text-[#6B5A4E]">{full ? ui("This story has the most photos it can hold.") : <>{ui("Click in your story where a photo should go.")} {photos.length}/{MAX_STORY_PHOTOS}</>}</span>
      </div>
      <textarea ref={box} id={id} className={className} rows={rows} maxLength={MAX_STORY_TOTAL} value={value}
        onChange={(e) => change(e.target.value)} style={{ resize: "vertical", lineHeight: 1.6 }} />
      <p className={`m-0 text-xs ${used >= MAX_STORY_TEXT ? "font-semibold text-red-700" : "text-[#6B5A4E]"}`}>
        {used.toLocaleString("en-IN")} / {MAX_STORY_TEXT.toLocaleString("en-IN")} {ui("characters (photos don't count)")} · <UiText>Select text and press Bold to make it bold, or press it again to remove it.</UiText>
      </p>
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
