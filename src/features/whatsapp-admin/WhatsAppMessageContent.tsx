import { FileText, MapPin } from "lucide-react";
import type { WhatsAppChatLine } from "@/lib/api";
import { WhatsAppSentTemplate, whatsAppTemplatePreview, type WhatsAppTemplateTexts } from "./WhatsAppSentTemplate";

/** "[Photo] caption" → label "Photo", rest "caption". Older lines were saved as "[video]", "[reaction]"… */
const LABEL = /^\[(photo|image|video|document|voice note|audio|sticker|reaction|contacts?|location|order|unsupported)\]\s*/i;
const PIN = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\n|$)/;

function split(body: string | null) {
  const label = body?.match(LABEL)?.[1].toLowerCase() ?? null;
  return { label, rest: (body ?? "").replace(LABEL, "") };
}

/** One line about an earlier message, for the quote above a reply or reaction. */
function preview(m: WhatsAppChatLine, texts: WhatsAppTemplateTexts) {
  if (m.template) return whatsAppTemplatePreview(m.template, texts);
  const { label, rest } = split(m.body);
  const name = label ? label[0].toUpperCase() + label.slice(1) : "";
  return [name, rest.replace(/\s+/g, " ")].filter(Boolean).join(": ") || m.type;
}

const link = "mb-1 flex items-center gap-1.5 font-medium underline";

/** Everything inside a chat bubble: what is being answered, the photo/video/voice note/file, and the text. */
export function WhatsAppMessageContent({ message: m, all, texts }: {
  message: WhatsAppChatLine; all: WhatsAppChatLine[]; texts: WhatsAppTemplateTexts;
}) {
  if (m.template) return <WhatsAppSentTemplate sent={m.template} texts={texts} />;

  const quoted = m.replyTo ? all.find((x) => x.id === m.replyTo) : undefined;
  const quote = m.replyTo == null ? null : (
    <span className="mb-1 block max-w-[min(18rem,100%)] truncate rounded border-l-2 border-[#d9467a] bg-[#fdeef3] px-2 py-1 text-[12px] text-[#6b5a62]">
      {quoted ? `${quoted.direction === "OUT" ? "CauseKind" : "Them"}: ${preview(quoted, texts)}` : "An earlier message"}
    </span>
  );

  if (m.type === "reaction") {
    const text = m.body === "[reaction]" ? "Reacted with an emoji (it was not saved at that time)" : m.body;
    return <>{quote}{text}</>;
  }

  const { label, rest } = split(m.body);
  const hasFile = !!(m.photoUrl || m.videoUrl || m.audioUrl);
  if (hasFile) {
    const [first, ...more] = rest.split("\n");
    const isDocument = m.type === "document";
    const caption = isDocument ? more.join("\n") : rest;
    return (
      <>
        {quote}
        {m.photoUrl && isDocument && (
          <a href={m.photoUrl} target="_blank" rel="noopener noreferrer" className={link}>
            <FileText className="size-4 shrink-0" /> <span className="break-all">{first || "Open document"}</span>
          </a>
        )}
        {m.photoUrl && !isDocument && (
          <a href={m.photoUrl} target="_blank" rel="noopener noreferrer" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not optimisable */}
            <img src={m.photoUrl} alt={m.type === "sticker" ? "Sticker sent on WhatsApp" : "Photo sent on WhatsApp"}
              className={m.type === "sticker" ? "mb-1 size-32 object-contain" : "mb-1 max-h-64 max-w-[min(16rem,100%)] rounded-lg object-cover"} />
          </a>
        )}
        {m.videoUrl && <video src={m.videoUrl} controls preload="metadata" className="mb-1 max-h-72 max-w-[min(18rem,100%)] rounded-lg" />}
        {m.audioUrl && (
          <>
            <span className="mb-1 block text-[12px] text-[#6b5a62]">{label === "audio" ? "Audio" : "Voice note"}</span>
            <audio src={m.audioUrl} controls preload="metadata" className="mb-1 w-64 max-w-full" />
          </>
        )}
        {caption}
      </>
    );
  }

  const pin = m.type === "location" ? m.body?.match(PIN) : null;
  if (pin) {
    return (
      <>
        {quote}
        <a href={`https://www.google.com/maps?q=${pin[1]},${pin[2]}`} target="_blank" rel="noopener noreferrer" className={link}>
          <MapPin className="size-4 shrink-0" /> Open location on the map
        </a>
        {m.body!.replace(PIN, "")}
      </>
    );
  }

  const fileMissing = m.direction === "IN" && ["image", "video", "document", "audio", "sticker"].includes(m.type);
  return (
    <>
      {quote}
      {m.body || `[${m.type}]`}
      {fileMissing && <span className="mt-0.5 block text-[12px] text-[#8a7680]">This file was not saved here, so it can&apos;t be opened.</span>}
    </>
  );
}
