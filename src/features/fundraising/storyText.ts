/**
 * A fundraiser story's text (owner, 2026-12-18/19): photos, headings, bold and lists.
 *
 * - A photo is a line of its own, `![description](url)`, pointing at that fundraiser's story-photo
 *   upload. The server refuses any other link (FundraiserStoryPhotos); the page draws only lines of
 *   this exact shape and shows anything else as plain text.
 * - `## Heading` on its own line, `**bold**` inside a line, and `- item` or `1. item` lines for a list. Nothing
 *   else is formatting, and the page never renders HTML from the story.
 */
export const PHOTO_LINE = /^!\[([^\]\r\n]{0,300})\]\((https?:\/\/[^)\s]+\/campaign-story\/\d+\/[0-9a-fA-F-]{36}\.(?:jpe?g|png|webp))\)\s*$/;
export const MAX_STORY_PHOTOS = 8;
/** Story text allowed, not counting photo lines (the server checks the same). */
export const MAX_STORY_TEXT = 5000;
/** The whole story, photo lines included. */
export const MAX_STORY_TOTAL = 12000;

export type StoryBlock = { kind: "text"; text: string } | { kind: "photo"; url: string; alt: string };

/** The story as text runs and photos, in order. */
export function storyBlocks(story: string | null | undefined): StoryBlock[] {
  const blocks: StoryBlock[] = [];
  let text: string[] = [];
  const flush = () => { const t = text.join("\n").trim(); if (t) blocks.push({ kind: "text", text: t }); text = []; };
  for (const line of (story ?? "").split(/\r?\n/)) {
    const m = PHOTO_LINE.exec(line.trim());
    if (m) { flush(); blocks.push({ kind: "photo", alt: m[1], url: m[2] }); } else text.push(line);
  }
  flush();
  return blocks;
}

/** The story's photos, in order. */
export const storyPhotos = (story: string | null | undefined) =>
  storyBlocks(story).flatMap((b) => (b.kind === "photo" ? [{ url: b.url, alt: b.alt }] : []));

/** How much of the 5000-character allowance the story uses: its text without photo lines. */
export const storyTextLength = (story: string | null | undefined) =>
  (story ?? "").split(/\r?\n/).filter((l) => !PHOTO_LINE.test(l.trim())).join("\n").length;

export const HEADING = /^#{1,3}\s+(.+)$/;
export const BULLET = /^\s*[-*•]\s+(.+)$/;
export const NUMBERED = /^\s*\d{1,3}[.)]\s+(.+)$/;

/**
 * Text split into paragraphs, headings and lists. A paragraph keeps its single line breaks;
 * a blank line starts a new one.
 */
export type TextPart = { kind: "heading"; text: string } | { kind: "list"; items: string[]; numbered?: boolean } | { kind: "para"; text: string };
export function textParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let para: string[] = [];
  const end = () => { const t = para.join("\n").trim(); if (t) parts.push({ kind: "para", text: t }); para = []; };
  for (const line of text.split(/\r?\n/)) {
    const h = HEADING.exec(line.trim());
    const b = BULLET.exec(line);
    const n = b ? null : NUMBERED.exec(line);
    if (h) { end(); parts.push({ kind: "heading", text: h[1].trim() }); }
    else if (b || n) {
      end();
      const numbered = !!n;
      const item = (b ?? n)![1].trim();
      const last = parts[parts.length - 1];
      if (last?.kind === "list" && !!last.numbered === numbered) last.items.push(item); else parts.push({ kind: "list", items: [item], numbered });
    } else if (!line.trim()) end();
    else para.push(line);
  }
  end();
  return parts;
}

/** `**bold**` runs inside a line; a lone `**` stays as typed. */
export function boldRuns(line: string): { text: string; bold: boolean }[] {
  const runs: { text: string; bold: boolean }[] = [];
  const re = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
  let at = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > at) runs.push({ text: line.slice(at, m.index), bold: false });
    runs.push({ text: m[1], bold: true });
    at = m.index + m[0].length;
  }
  if (at < line.length) runs.push({ text: line.slice(at), bold: false });
  return runs;
}

/** The story as plain text, for previews, cards and the page description: no photos or marks. */
export const plainStory = (story: string | null | undefined) =>
  storyBlocks(story).flatMap((b) => (b.kind === "text" ? [b.text] : [])).join("\n\n")
    .split("\n").map((l) => l.replace(HEADING, "$1").replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "$1")).join("\n");
