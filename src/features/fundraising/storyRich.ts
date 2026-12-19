/**
 * The bridge between the stored story (plain text with `## `, `**`, `- `, `1. ` and photo lines;
 * see storyText.ts) and the Word-like editor, which shows it formatted (owner, 2026-12-19).
 *
 * Going in, the story becomes simple HTML the editor owns. Coming out, and for anything pasted
 * (ChatGPT, Word, Google Docs, web pages), the HTML is read back into the stored format: only
 * paragraphs, headings, bold, lists and our own photos survive. No other HTML is ever kept, so a
 * paste can't bring scripts, styles or outside images onto the page.
 */
import { MAX_STORY_TEXT, PHOTO_LINE, boldRuns, storyBlocks, storyTextLength, textParts } from "./storyText";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (line: string) => boldRuns(line).map((r) => (r.bold ? `<b>${esc(r.text)}</b>` : esc(r.text))).join("");

/** The editor's photo: not editable inside, removed as a whole. */
export const photoHtml = (url: string, alt: string) =>
  `<figure contenteditable="false" data-photo="${esc(url)}" data-alt="${esc(alt)}"><img src="${esc(url)}" alt="${esc(alt)}"></figure>`;

/** Stored story -> the editor's HTML. */
export function storyToHtml(story: string | null | undefined): string {
  const html = storyBlocks(story).map((b) => b.kind === "photo" ? photoHtml(b.url, b.alt)
    : textParts(b.text).map((p) => p.kind === "heading" ? `<h2>${inline(p.text)}</h2>`
      : p.kind === "list" ? `<${p.numbered ? "ol" : "ul"}>${p.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${p.numbered ? "ol" : "ul"}>`
        : `<p>${p.text.split("\n").map(inline).join("<br>")}</p>`).join("")).join("");
  return html || "<p><br></p>";
}

const BLOCK = new Set(["P", "DIV", "SECTION", "ARTICLE", "BLOCKQUOTE", "PRE", "HEADER", "FOOTER", "MAIN", "TABLE", "TBODY", "THEAD", "TR", "TD", "TH", "UL", "OL", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "FIGURE", "HR"]);
const SKIP = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "IFRAME", "OBJECT", "SVG", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "META", "LINK", "TITLE", "HEAD"]);

/** Bold as the browser, ChatGPT, Word or Google Docs mark it (Docs wraps everything in a normal-weight <b>). */
function isBold(el: HTMLElement) {
  const w = el.style?.fontWeight;
  if (w === "normal" || w === "400" || w === "lighter" || w === "300") return false;
  if (el.tagName === "B" || el.tagName === "STRONG") return true;
  return w === "bold" || w === "bolder" || Number(w) >= 600;
}

/** One line of inline content, with `**` around bold runs and "\n" for line breaks. */
function inlineText(node: Node, bold = false): string {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = (node.textContent ?? "").replace(/[\r\n\t]+/g, " ").replace(/\u00a0/g, " ");
    return bold && t.trim() ? `\u0001${t}\u0002` : t;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";
  const el = node as HTMLElement;
  if (SKIP.has(el.tagName)) return "";
  if (el.tagName === "BR") return "\n";
  const b = bold || isBold(el);
  const inner = Array.from(el.childNodes).map((c) => inlineText(c, b)).join("");
  return BLOCK.has(el.tagName) ? `${inner}\n` : inner;
}

/** The bold markers placed while reading, turned into `**…**` with spaces kept outside. */
function finishLine(raw: string) {
  return raw
    .replace(/\u0002\u0001/g, "")                       // neighbouring bold runs join
    .replace(/\u0001(\s*)([^\u0001\u0002]*?)(\s*)\u0002/g, (_, a: string, t: string, z: string) => (t ? `${a}**${t}**${z}` : `${a}${z}`))
    .replace(/[\u0001\u0002]/g, "")
    .replace(/[ ]{2,}/g, " ");
}

/** Lines of one block, trimmed, empty ones dropped. */
const linesOf = (raw: string) => finishLine(raw).split("\n").map((l) => l.trim()).filter(Boolean);

/**
 * HTML (the editor's, or anything pasted) -> stored story. Blocks are separated by a blank line;
 * list items and heading lines stand on their own.
 */
export function htmlToStory(root: ParentNode): string {
  const out: string[] = [];
  const para: string[] = [];
  const endPara = () => { if (para.length) { out.push(para.join("\n")); para.length = 0; } };
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) { para.push(...linesOf(inlineText(node))); return; }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (SKIP.has(tag)) return;
    if (tag === "FIGURE" && el.dataset.photo) {
      endPara();
      const line = `![${(el.dataset.alt ?? "").replace(/[\]\r\n]/g, "")}](${el.dataset.photo})`;
      if (PHOTO_LINE.test(line)) out.push(line); // only our own uploads come back out
      return;
    }
    if (/^H[1-6]$/.test(tag)) {
      endPara();
      const t = linesOf(inlineText(el)).join(" ").replace(/\*\*/g, "");
      if (t) out.push(`## ${t}`);
      return;
    }
    if (tag === "UL" || tag === "OL") {
      endPara();
      const items = Array.from(el.children).filter((c) => c.tagName === "LI")
        .map((li) => linesOf(inlineText(li)).join(" ")).filter(Boolean);
      if (items.length) out.push(items.map((t, i) => (tag === "OL" ? `${i + 1}. ${t}` : `- ${t}`)).join("\n"));
      return;
    }
    if (tag === "BR") { endPara(); return; }
    // A block made of blocks (Word, Docs and browsers nest divs): read what's inside.
    if (BLOCK.has(tag) && Array.from(el.children).some((c) => BLOCK.has(c.tagName) && c.tagName !== "LI")) {
      endPara();
      el.childNodes.forEach(walk);
      endPara();
      return;
    }
    if (BLOCK.has(tag)) {
      endPara();
      const ls = linesOf(inlineText(el));
      if (ls.length) out.push(ls.join("\n"));
      return;
    }
    // Inline content at the top level (typed straight into the editor) joins the open paragraph.
    para.push(...linesOf(inlineText(el)));
  };
  root.childNodes.forEach(walk);
  endPara();
  return out.join("\n\n");
}

/** Pasted HTML -> stored story text, ready to be shown back in the editor. */
export function pastedHtmlToStory(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return htmlToStory(doc.body);
}

export { MAX_STORY_TEXT, storyTextLength };
