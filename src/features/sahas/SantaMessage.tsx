"use client";

import { useState } from "react";
import { UiText, useUiText } from "@/components/UiText";

const MAX = 300;
/** The airmail edge of the Secret Santa letters. */
const airmail = { background: "repeating-linear-gradient(-45deg,#a4161a 0 14px,#fffdf7 14px 28px,#1d6b4f 28px 42px,#fffdf7 42px 56px)" };

/** After a Secret Santa donation: a small letter back to the children. */
export function SantaMessage({ onSend, onClose }: { onSend: (text: string) => Promise<void>; onClose: () => void }) {
  const ui = useUiText();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true); setError(null);
    try {
      await onSend(text.trim());
      setSent(true);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : ui("Couldn't send your message. Please try again."));
    } finally { setBusy(false); }
  };

  return (
    <div className="rounded-lg p-2 shadow-md" style={airmail}>
      <div className="relative flex flex-col gap-2 rounded-sm bg-[#fffdf7] p-4 text-start text-[#1d2a25]">
        <button type="button" onClick={onClose} aria-label={ui("Close")}
          className="absolute end-1.5 top-1.5 flex h-9 w-9 items-center justify-center rounded-full text-xl leading-none text-[#55635c] hover:bg-[#1d2a25]/10 hover:text-[#1d2a25]">
          <span aria-hidden="true">×</span>
        </button>
        {sent ? (
          <p role="status" className="m-0 px-8 text-center text-[15px] font-semibold"><UiText>Your message is posted. Thank you for writing.</UiText></p>
        ) : <>
          <label htmlFor="santa-message" className="pe-9 text-[15px] font-semibold"><UiText>Write a small message for the children</UiText></label>
          <textarea id="santa-message" rows={4} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={ui("Merry Christmas! I hope you enjoy your gift.")}
            className="w-full resize-none rounded-md border border-[#9aa8a0] bg-white p-3 text-base focus:border-[#a4161a] focus:outline-none" />
          <p className="m-0 flex justify-between gap-3 text-xs text-[#55635c]">
            <span><UiText>Our team reads it first. Please leave out phone numbers and links.</UiText></span><span className="shrink-0">{text.length}/{MAX}</span>
          </p>
          {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
          <button type="button" disabled={busy || !text.trim()} onClick={() => void send()} className="min-h-[48px] w-full rounded-md bg-[#a4161a] px-4 text-[15px] font-semibold text-white hover:bg-[#7f1013] disabled:opacity-50">
            {busy ? <UiText>Sending…</UiText> : <UiText>Send message</UiText>}
          </button>
        </>}
      </div>
    </div>
  );
}
