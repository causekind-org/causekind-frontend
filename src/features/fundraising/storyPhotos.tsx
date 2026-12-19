"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Bold, Heading2, ImagePlus, List, ListOrdered, Trash2 } from "lucide-react";
import { UiText, useUiText } from "@/components/UiText";
import { ApiError, fundraisingCampaigns } from "@/lib/api";

import { MAX_STORY_PHOTOS, MAX_STORY_TEXT, PHOTO_LINE, boldRuns, storyBlocks, storyPhotos, storyTextLength, textParts } from "./storyText";
import { htmlToStory, pastedHtmlToStory, photoHtml, storyToHtml } from "./storyRich";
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
            ? (p.numbered
              ? <ol key={`${i}-${j}`} className="m-0 flex list-decimal flex-col gap-1 ps-6 marker:font-bold marker:text-[#E07032] ck-user-text">{p.items.map((it, k) => <li key={k}><Line text={it} /></li>)}</ol>
              : <ul key={`${i}-${j}`} className="m-0 flex list-disc flex-col gap-1 ps-6 marker:text-[#E07032] ck-user-text">{p.items.map((it, k) => <li key={k}><Line text={it} /></li>)}</ul>)
            : <p key={`${i}-${j}`} className="m-0 whitespace-pre-line ck-user-text">{p.text.split("\n").map((l, k) => <Fragment key={k}>{k > 0 && "\n"}<Line text={l} /></Fragment>)}</p>))}
    </div>
  );
}

const tool = "inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#e8c4a8] bg-white px-3 text-sm font-bold text-[#963b10] transition-colors hover:border-[#E07032] hover:bg-[#fff8f2] aria-pressed:border-[#E07032] aria-pressed:bg-[#E07032] aria-pressed:text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-900 dark:text-orange-200";

/** How the editor shows the story while it's written: the same look as the page, inside a box. */
const surface = "min-h-[22rem] max-h-[70vh] overflow-y-auto rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-4 py-3 text-[16px] leading-relaxed text-[#2E2219] outline-none focus:border-[#E07032] focus:shadow-[0_0_0_4px_rgba(224,112,50,.14)] dark:border-zinc-700 dark:bg-zinc-950 dark:text-stone-200 [&_p]:m-0 [&_p]:mb-3 [&_h2]:m-0 [&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-[20px] [&_h2]:font-extrabold [&_h2]:text-[#1F140D] [&_ul]:m-0 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:ps-6 [&_ol]:m-0 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:ps-6 [&_b]:font-bold [&_strong]:font-bold [&_figure]:my-3 [&_figure]:select-none [&_figure_img]:max-h-72 [&_figure_img]:w-full [&_figure_img]:rounded-xl [&_figure_img]:object-cover [&_figure]:outline-offset-2 [&_figure:hover]:outline-2 [&_figure:hover]:outline-[#e8c4a8] dark:[&_h2]:text-stone-100";

/**
 * The story editor, made to feel like Word (owner, 2026-12-19): text shows bold, as headings and
 * as lists while it's written. Select text and press Bold (or Ctrl+B) to make it bold, and again
 * to undo it; Heading and the list buttons work the same way. Pasting from ChatGPT, Word or Google
 * Docs keeps bold, headings and lists and drops everything else. Add photo puts the photo where you
 * clicked. The story is saved in the simple stored format (storyRich.ts), so nothing else changes.
 */
export function StoryEditor({ id, campaignId, value, onChange, className: _className }: {
  id: string; campaignId: number; value: string; onChange: (v: string) => void; rows?: number; className?: string;
}) {
  const ui = useUiText();
  const box = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);
  const saved = useRef<Range | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState({ bold: false, heading: false, ul: false, ol: false });
  const photos = storyPhotos(value);
  const full = photos.length >= MAX_STORY_PHOTOS;
  const used = storyTextLength(value);

  // Show the story when it comes from outside (first load, or a photo description edited below).
  // What the editor itself just sent back is left alone, so the cursor never jumps.
  useEffect(() => {
    const el = box.current;
    if (!el || value === emitted.current) return;
    el.innerHTML = storyToHtml(value);
    emitted.current = value;
  }, [value]);

  const read = () => {
    const el = box.current;
    if (!el) return;
    const next = htmlToStory(el);
    emitted.current = next;
    if (next !== value) onChange(next);
  };
  const refresh = () => {
    const el = box.current;
    const s = document.getSelection();
    if (!el || !s || !s.rangeCount || !el.contains(s.anchorNode)) return;
    saved.current = s.getRangeAt(0).cloneRange();
    const block = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
    setState({
      bold: document.queryCommandState("bold"), heading: /^h[1-6]$/.test(block),
      ul: document.queryCommandState("insertUnorderedList"), ol: document.queryCommandState("insertOrderedList"),
    });
  };
  useEffect(() => {
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  });
  // Paragraphs, not bare divs, when Enter is pressed.
  useEffect(() => { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch { /* older browsers */ } }, []);

  const restore = () => {
    const el = box.current;
    if (!el) return;
    el.focus();
    const r = saved.current;
    if (r && el.contains(r.startContainer)) { const s = document.getSelection(); s?.removeAllRanges(); s?.addRange(r); }
  };
  const run = (cmd: string, arg?: string) => { restore(); document.execCommand(cmd, false, arg); read(); refresh(); };
  const bold = () => run("bold");
  const heading = () => run("formatBlock", state.heading ? "P" : "H2");
  const insertStory = (story: string) => {
    restore();
    document.execCommand("insertHTML", false, storyToHtml(story));
    read(); refresh();
  };

  // Pasting keeps bold, headings and lists from ChatGPT, Word or Docs; plain text is read as typed
  // (so **bold** and ## headings from a chat paste in formatted too).
  const paste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const html = e.clipboardData.getData("text/html");
    const text = e.clipboardData.getData("text/plain");
    const story = html ? pastedHtmlToStory(html) : text.replace(/\r\n/g, "\n");
    if (story.trim()) insertStory(story);
  };

  const add = async (file: File) => {
    setBusy(true); setError(null);
    try {
      const { url } = await fundraisingCampaigns.uploadStoryPhoto(campaignId, file);
      restore();
      document.execCommand("insertHTML", false, `${photoHtml(url, "")}<p><br></p>`);
      read(); refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ui("The photo didn't upload. Try again."));
    } finally { setBusy(false); }
  };
  // A photo's description, or removing it, from the list under the editor.
  const edit = (url: string, alt: string | null) => {
    const ls = value.split(/\r?\n/);
    const i = ls.findIndex((l) => { const m = PHOTO_LINE.exec(l.trim()); return m?.[2] === url; });
    if (i < 0) return;
    if (alt === null) ls.splice(i, 1); else ls[i] = `![${alt.replace(/[\]\r\n]/g, "").slice(0, 300)}](${url})`;
    onChange(ls.join("\n"));
  };

  const keep = (e: React.MouseEvent) => e.preventDefault(); // pressing a button keeps the selection in the story
  return (
    <div className="flex flex-col gap-2.5">
      <div role="toolbar" aria-label={ui("Format your story")} aria-controls={id} className="sticky top-[calc(var(--ck-nav-h,4rem)+4px)] z-10 flex flex-wrap items-center gap-2 rounded-xl bg-[#FBF7F2] p-1.5 dark:bg-zinc-900">
        <button type="button" className={tool} aria-pressed={state.bold} onMouseDown={keep} onClick={bold} title={ui("Bold (Ctrl+B). Press again to remove.")}><Bold size={16} aria-hidden /><UiText>Bold</UiText></button>
        <button type="button" className={tool} aria-pressed={state.heading} onMouseDown={keep} onClick={heading} title={ui("Heading. Press again for normal text.")}><Heading2 size={16} aria-hidden /><UiText>Heading</UiText></button>
        <button type="button" className={tool} aria-pressed={state.ul} onMouseDown={keep} onClick={() => run("insertUnorderedList")}><List size={16} aria-hidden /><UiText>Bullets</UiText></button>
        <button type="button" className={tool} aria-pressed={state.ol} onMouseDown={keep} onClick={() => run("insertOrderedList")}><ListOrdered size={16} aria-hidden /><UiText>Numbers</UiText></button>
        <label className={`${tool} ${busy || full ? "pointer-events-none opacity-50" : ""}`} onMouseDown={keep}>
          <ImagePlus size={16} aria-hidden />{busy ? ui("Uploading…") : ui("Add photo")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy || full}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void add(f); }} />
        </label>
      </div>
      <div ref={box} id={id} role="textbox" aria-multiline="true" aria-label={ui("Your story")} contentEditable suppressContentEditableWarning
        className={surface} onInput={read} onBlur={read} onPaste={paste} onKeyUp={refresh} onMouseUp={refresh}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); bold(); }
        }} />
      <p className={`m-0 text-xs ${used > MAX_STORY_TEXT ? "font-semibold text-red-700" : "text-[#6B5A4E]"}`}>
        {used.toLocaleString("en-IN")} / {MAX_STORY_TEXT.toLocaleString("en-IN")} {ui("characters (photos don't count)")}
        {used > MAX_STORY_TEXT && <> · <UiText>Shorten your story to save it.</UiText></>}
        {!full && <> · {ui("Click where a photo should go, then press Add photo.")} {photos.length}/{MAX_STORY_PHOTOS}</>}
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
