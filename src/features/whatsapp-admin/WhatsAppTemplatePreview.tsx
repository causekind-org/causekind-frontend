import type { ReactNode } from "react";
import { ExternalLink, FileText, Film, ImageIcon, Phone, Reply } from "lucide-react";

export type WhatsAppPreviewButton = { type: string; text: string };

/** What sits on top of the message. `url` only for a picture just chosen; a file already at Meta has none. */
export type WhatsAppPreviewMedia = { kind: "image" | "video" | "document"; url?: string | null; name?: string | null };

const MARKS: [string, (inner: ReactNode, key: number) => ReactNode][] = [
  ["*", (x, k) => <strong key={k}>{x}</strong>], ["_", (x, k) => <em key={k}>{x}</em>], ["~", (x, k) => <s key={k}>{x}</s>],
];

/** WhatsApp's own marks: *bold*, _italic_, ~struck~. As there, a mark counts only around whole words on one line. */
export function whatsAppFormat(text: string): ReactNode[] {
  const parts = text.split(/(?<![\p{L}\p{N}])([*_~])(?=\S)([^\n]*?\S)\1(?![\p{L}\p{N}])/u);
  const out: ReactNode[] = [];
  // split() gives: plain text, the mark, the marked text, plain text, …
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) out.push(parts[i]);
    const mark = MARKS.find(([m]) => m === parts[i + 1]);
    if (mark) out.push(mark[1](whatsAppFormat(parts[i + 2]), i));
  }
  return out;
}

/** {{1}} becomes its example; one without an example stays visible, so nobody forgets it. */
function fill(text: string, examples: string[]) {
  return text.replace(/\{\{(\d+)\}\}/g, (all, n: string) => examples[Number(n) - 1]?.trim() || all);
}

/** The template as the person will see it on their phone, like Meta's own "Your template" box. */
export function WhatsAppTemplatePreview({ header, media, body, examples, footer, buttons }: {
  header?: string | null; media?: WhatsAppPreviewMedia | null; body: string; examples: string[]; footer?: string | null; buttons: WhatsAppPreviewButton[];
}) {
  const MediaIcon = media?.kind === "video" ? Film : media?.kind === "document" ? FileText : ImageIcon;
  const labelled = buttons.filter((b) => b.text.trim());
  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      <p className="border-b px-4 py-2.5 text-sm font-semibold">Preview</p>
      <div className="bg-[#e6ddd4] px-4 py-5">
        <div data-testid="whatsapp-preview" className="w-full max-w-[20rem] overflow-hidden rounded-lg rounded-tl-none bg-white text-[14px] leading-[1.4] text-[#111b21] shadow-sm">
          {media && (media.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- the file just chosen, from this browser
            <img src={media.url} alt="" className="max-h-56 w-full object-cover p-1" />
          ) : (
            <span className="m-1 flex items-center gap-2 rounded-md bg-[#f0f2f5] px-3 py-4 text-[13px] text-[#54656f]">
              <MediaIcon className="size-5 shrink-0" aria-hidden />
              <span className="min-w-0 truncate">{media.name || { image: "Picture", video: "Video", document: "PDF" }[media.kind]}</span>
            </span>
          ))}
          <div className="px-3 pb-2 pt-2 [overflow-wrap:anywhere]">
            {header?.trim() && <p className="mb-1 font-semibold">{header}</p>}
            {body.trim() ? <p className="whitespace-pre-wrap">{whatsAppFormat(fill(body, examples))}</p>
              : <p className="text-[#667781]">Your message will show here.</p>}
            {footer?.trim() && <p className="mt-1 text-[13px] text-[#667781]">{footer}</p>}
          </div>
          {labelled.length > 0 && (
            <ul aria-label="Buttons the person sees" className="divide-y divide-[#e9edef] border-t border-[#e9edef]">
              {labelled.map((b, i) => {
                const Icon = b.type === "URL" ? ExternalLink : b.type === "PHONE_NUMBER" ? Phone : Reply;
                return (
                  <li key={i} className="flex items-center justify-center gap-1.5 px-3 py-2.5 text-center font-medium text-[#027a5b]">
                    <Icon className="size-4 shrink-0" aria-hidden />{b.text}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
