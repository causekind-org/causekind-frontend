/**
 * Photos inside a fundraiser story (owner, 2026-12-18). A photo is a line of its own in the story
 * text, `![description](url)`, pointing at that fundraiser's story-photo upload. The server refuses
 * any other link (FundraiserStoryPhotos); the page draws only lines of this exact shape, and shows
 * anything else as plain text.
 */
export const PHOTO_LINE = /^!\[([^\]\r\n]{0,300})\]\((https?:\/\/[^)\s]+\/campaign-story\/\d+\/[0-9a-fA-F-]{36}\.(?:jpe?g|png|webp))\)\s*$/;
export const MAX_STORY_PHOTOS = 8;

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

/** The story without its photo lines, for previews, cards and the page description. */
export const plainStory = (story: string | null | undefined) =>
  storyBlocks(story).flatMap((b) => (b.kind === "text" ? [b.text] : [])).join("\n\n");

