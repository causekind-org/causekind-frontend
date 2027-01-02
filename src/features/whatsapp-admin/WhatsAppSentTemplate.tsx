"use client";

import { useEffect, useState } from "react";
import { ExternalLink, FileText, Phone, Reply } from "lucide-react";
import { waMetaTemplates, type WhatsAppMetaTemplate, type WhatsAppSentTemplateInfo } from "@/lib/api";

/** Meta's wording by template name. "loading" and "failed" are told apart so the bubble can say which. */
export type WhatsAppTemplateTexts = { state: "loading" | "ready" | "failed"; byName: Map<string, WhatsAppMetaTemplate> };

const KEEP_MS = 10 * 60_000;
let cached: { at: number; byName: Map<string, WhatsAppMetaTemplate> } | null = null;

/** The same name can exist in several languages; ours are sent in English. */
function index(rows: WhatsAppMetaTemplate[]) {
  const byName = new Map<string, WhatsAppMetaTemplate>();
  const score = (t: WhatsAppMetaTemplate) => (t.language.startsWith("en") ? 2 : 0) + (t.status === "APPROVED" ? 1 : 0);
  for (const t of rows) {
    const old = byName.get(t.name);
    if (!old || score(t) > score(old)) byName.set(t.name, t);
  }
  return byName;
}

/** Asks Meta only once a chat with a template is on screen, then keeps the answer for 10 minutes. */
export function useWhatsAppTemplateTexts(needed: boolean): WhatsAppTemplateTexts {
  const [texts, setTexts] = useState<WhatsAppTemplateTexts>({ state: "loading", byName: new Map() });
  useEffect(() => {
    if (!needed) return;
    if (cached && Date.now() - cached.at < KEEP_MS) { setTexts({ state: "ready", byName: cached.byName }); return; }
    let gone = false;
    waMetaTemplates()
      .then((rows) => {
        cached = { at: Date.now(), byName: index(rows) };
        if (!gone) setTexts({ state: "ready", byName: cached.byName });
      })
      .catch(() => { if (!gone) setTexts({ state: "failed", byName: new Map() }); });
    return () => { gone = true; };
  }, [needed]);
  return texts;
}

/** Puts the values into {{1}}, {{2}}…; a value we did not keep shows as •••. */
export function fillWhatsAppTemplate(text: string, params: string[] | null | undefined) {
  return text.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params?.[Number(n) - 1] || "•••");
}

/** One line for the chat list. */
export function whatsAppTemplatePreview(sent: WhatsAppSentTemplateInfo, texts: WhatsAppTemplateTexts) {
  const body = texts.byName.get(sent.name)?.body;
  return body ? fillWhatsAppTemplate(body, sent.params).replace(/\s+/g, " ") : `Template: ${sent.name}`;
}

/** A template we sent, written out as the person got it, with its name on top. */
export function WhatsAppSentTemplate({ sent, texts }: { sent: WhatsAppSentTemplateInfo; texts: WhatsAppTemplateTexts }) {
  const t = texts.byName.get(sent.name);
  return (
    <>
      <span className="mb-1 block text-[11px] font-semibold text-[#8a2350]">Template: {sent.name}</span>
      {sent.mediaUrl && sent.mediaKind === "IMAGE" && (
        <a href={sent.mediaUrl} target="_blank" rel="noopener noreferrer" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not optimisable */}
          <img src={sent.mediaUrl} alt="Picture on top of this message" className="mb-1.5 max-h-72 max-w-full rounded-lg object-contain" />
        </a>
      )}
      {sent.mediaUrl && sent.mediaKind === "VIDEO" && <video src={sent.mediaUrl} controls preload="metadata" className="mb-1.5 max-h-72 max-w-full rounded-lg" />}
      {sent.mediaUrl && sent.mediaKind === "DOCUMENT" && (
        <a href={sent.mediaUrl} target="_blank" rel="noopener noreferrer" className="mb-1.5 flex items-center gap-1.5 font-medium underline">
          <FileText className="size-4 shrink-0" aria-hidden /> Open the PDF
        </a>
      )}
      {t?.header && !(sent.mediaUrl && t.header.startsWith("[")) && <span className="mb-1 block font-semibold">{t.header}</span>}
      {t?.body ? fillWhatsAppTemplate(t.body, sent.params) : (
        <span className="text-[13px] text-[#6b5a62]">
          {texts.state === "loading" ? "Loading the message…"
            : texts.state === "failed" ? "The message text could not be loaded from Meta."
              : "This template is no longer at Meta, so its text cannot be shown."}
        </span>
      )}
      {t?.footer && <span className="mt-1 block text-[12px] text-[#8a7680]">{t.footer}</span>}
      {!!t?.buttonDetails.length && (
        <ul aria-label="Buttons the person sees" className="mt-1.5 divide-y divide-[#f3c3d4] border-t border-[#f3c3d4]">
          {t.buttonDetails.map((b, i) => {
            const Icon = b.type === "URL" ? ExternalLink : b.type === "PHONE_NUMBER" ? Phone : Reply;
            return (
              <li key={i} className="flex items-center justify-center gap-1.5 px-2 py-1.5 text-center text-[13px] font-semibold text-[#b8325f]">
                <Icon className="size-3.5 shrink-0" aria-hidden />{b.text}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
