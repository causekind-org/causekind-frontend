"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Archive, ArchiveRestore, Bot, Flag, Headset, Paperclip, Send, Trash2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { waPhone } from "./WhatsAppAdminBits";
import {
  WA_REPORT_REASONS, waArchiveChat, waDeleteChat, waOpenMatch, waReportChat, waSendChatAttachment, waSendChatTemplate,
  waTakeOverChat, waTemplates, type WhatsAppTemplateStats, type WhatsAppThread,
} from "@/lib/api";

type Dialog = null | "template" | "report" | "delete";

function IconButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: ReactNode; active?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick}
      className={`flex size-9 items-center justify-center rounded-full ${active ? "bg-[#d9467a]/20 text-[#d9467a]" : "text-[#6b5a62] hover:bg-[#fbe3ec]"}`}>
      {children}
    </button>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label={title}
      onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-[#fdeef3] p-5 text-[#3a2a30] shadow-xl border border-[#f8d7e3]" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[16px] font-semibold">{title}</p>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1 text-[#6b5a62] hover:bg-[#fbe3ec]">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const field = "wa-dark-input w-full px-3 py-2 text-sm outline-none";
const primary = "rounded-full bg-[#d9467a] px-4 py-2 text-[13px] font-semibold text-[#ffffff] disabled:opacity-40";
const secondary = "rounded-full px-4 py-2 text-[13px] font-semibold text-[#6b5a62] hover:bg-[#fbe3ec]";

/**
 * The icons at the top right of a chat: send template, take over / hand back to the bot,
 * archive, report and delete. {@code onChanged} reloads the chat and the list.
 */
export function WhatsAppChatActions({ thread, onChanged, onDeleted }: {
  thread: WhatsAppThread; onChanged: () => void; onDeleted: () => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [openMatch, setOpenMatch] = useState(false);
  const phone = thread.phone;
  const takenOver = !!thread.takenOverBy;

  async function run(action: () => Promise<unknown>, done: string, after: () => void = onChanged) {
    try {
      await action();
      toast.success(done);
      after();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-1">
      <IconButton label="Send a template" onClick={() => setDialog("template")}><Send className="size-[18px]" /></IconButton>
      <button type="button" onClick={() => run(() => waTakeOverChat(phone, !takenOver),
        takenOver ? "Handed back to the bot." : "You took over. The bot will not reply in this chat.")}
        title={takenOver ? "Let the bot answer again" : "Stop the bot and answer this person yourself"}
        className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold ${takenOver
          ? "border border-[#d9467a] text-[#d9467a] hover:bg-[#d9467a]/10" : "text-[#6b5a62] hover:bg-[#fbe3ec]"}`}>
        {takenOver ? <Bot className="size-4" /> : <Headset className="size-4" />}
        {takenOver ? "Hand back to bot" : "Take over"}
      </button>
      <IconButton label={thread.archived ? "Move back to inbox" : "Archive chat"}
        onClick={() => run(() => waArchiveChat(phone, !thread.archived), thread.archived ? "Moved back to the inbox." : "Chat archived.")}>
        {thread.archived ? <ArchiveRestore className="size-[18px]" /> : <Archive className="size-[18px]" />}
      </IconButton>
      <IconButton label="Delete chat" onClick={() => {
        setOpenMatch(false);
        setDialog("delete");
        waOpenMatch(phone).then((r) => setOpenMatch(r.open)).catch(() => {});
      }}><Trash2 className="size-[18px]" /></IconButton>
      <IconButton label="Report this number" onClick={() => setDialog("report")}><Flag className="size-[18px]" /></IconButton>

      {dialog === "delete" && (
        <Modal title="Delete this chat?" onClose={() => setDialog(null)}>
          <p className="text-sm text-[#6b5a62]">
            All messages with {waPhone(phone)} and the bot&apos;s progress will be deleted. This cannot be undone.
            Donations, accounts and receipts are not affected. If this number has no account, its saved name and email are removed too.
          </p>
          {openMatch && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-medium text-amber-900">
              This number is in an unfinished item match. Deleting the chat will not cancel it, so the bot may still
              ask them about it. To stop that, cancel the match in Matching.
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setDialog(null)}>Cancel</button>
            <button type="button" className="rounded-full bg-[#ea0038] px-4 py-2 text-[13px] font-semibold text-white"
              onClick={() => { setDialog(null); run(() => waDeleteChat(phone), "Chat deleted.", onDeleted); }}>Delete</button>
          </div>
        </Modal>
      )}
      {dialog === "report" && <ReportDialog phone={phone} onClose={() => setDialog(null)} onDone={onChanged} />}
      {dialog === "template" && <TemplateDialog phone={phone} onClose={() => setDialog(null)} onDone={onChanged} />}
    </div>
  );
}

function ReportDialog({ phone, onClose, onDone }: { phone: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const needsNote = reason === "OTHER";

  async function submit() {
    setBusy(true);
    try {
      await waReportChat(phone, reason, note);
      toast.success("Reported. The team can see it under Reported.");
      onClose();
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Report this number" onClose={onClose}>
      <p className="mb-3 text-sm text-[#6b5a62]">Why are you reporting {waPhone(phone)}?</p>
      <div className="space-y-2">
        {WA_REPORT_REASONS.map(([id, label]) => (
          <label key={id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[#fbe3ec]">
            <input type="radio" name="wa-report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} />
            {label}
          </label>
        ))}
      </div>
      <textarea rows={3} maxLength={1000} className={`${field} mt-3`}
        placeholder={needsNote ? "Please write the reason" : "Add details (optional)"} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondary} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={busy || !reason || (needsNote && !note.trim())} onClick={submit}>Report</button>
      </div>
    </Modal>
  );
}

function TemplateDialog({ phone, onClose, onDone }: { phone: string; onClose: () => void; onDone: () => void }) {
  const [templates, setTemplates] = useState<WhatsAppTemplateStats[]>([]);
  const [name, setName] = useState("");
  const [params, setParams] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const chosen = templates.find((t) => t.name === name);

  useEffect(() => { waTemplates().then(setTemplates).catch(() => toast.error("Could not load templates.")); }, []);

  async function submit() {
    setBusy(true);
    try {
      await waSendChatTemplate(phone, name, params);
      toast.success("Template sent.");
      onClose();
      setTimeout(onDone, 1500);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the template.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Send a template" onClose={onClose}>
      <p className="mb-3 text-sm text-[#6b5a62]">
        Approved templates can be sent anytime, even after the 24-hour window has closed.
      </p>
      <select aria-label="Template" className={field} value={name}
        onChange={(e) => { setName(e.target.value); const t = templates.find((x) => x.name === e.target.value); setParams(Array(t?.paramCount ?? 0).fill("")); }}>
        <option value="">Choose a template</option>
        {templates.map((t) => <option key={t.name} value={t.name}>{t.name.replaceAll("_", " ")}</option>)}
      </select>
      {chosen && params.map((v, i) => (
        <input key={i} className={`${field} mt-2`} placeholder={`Value ${i + 1}${i === 0 ? " (usually the person's name)" : ""}`} value={v}
          onChange={(e) => setParams(params.map((p, j) => (j === i ? e.target.value : p)))} />
      ))}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondary} onClick={onClose}>Cancel</button>
        <button type="button" className={primary} disabled={busy || !chosen || params.some((p) => !p.trim())} onClick={submit}>Send</button>
      </div>
    </Modal>
  );
}

const ACCEPT = "image/jpeg,image/png,video/mp4,video/3gpp,application/pdf,.doc,.docx,.xls,.xlsx,.txt";

/** 📎 in the reply box: pick a photo, video or document, add a caption, send. */
export function WhatsAppAttachButton({ phone, onSent }: { phone: string; onSent: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!file) return;
    setBusy(true);
    try {
      await waSendChatAttachment(phone, file, caption);
      toast.success("File sent.");
      setFile(null);
      setCaption("");
      setTimeout(onSent, 1000);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send the file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" aria-label="Attach a photo, video or document" title="Attach a photo, video or document"
        onClick={() => input.current?.click()}
        className="flex size-[42px] shrink-0 items-center justify-center rounded-full text-[#6b5a62] hover:bg-[#fbe3ec]">
        <Paperclip className="size-5" />
      </button>
      <input ref={input} type="file" hidden accept={ACCEPT}
        onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      {file && (
        <Modal title="Send a file" onClose={() => setFile(null)}>
          <p className="text-sm text-[#6b5a62]">
            {file.type.startsWith("image/") ? "📷 Photo" : file.type.startsWith("video/") ? "🎥 Video" : "📄 Document"}: {file.name}
            {" "}({(file.size / 1024 / 1024).toFixed(1)} MB)
          </p>
          {file.type.startsWith("image/") && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={URL.createObjectURL(file)} alt="" className="mt-3 max-h-60 w-full rounded-lg object-contain" />
          )}
          <input className={`${field} mt-3`} maxLength={1024} placeholder="Add a caption (optional)" value={caption}
            onChange={(e) => setCaption(e.target.value)} />
          <p className="mt-2 text-[12px] text-[#8a7680]">Photos up to 5 MB; videos and documents up to 10 MB.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className={secondary} onClick={() => setFile(null)}>Cancel</button>
            <button type="button" className={primary} disabled={busy} onClick={send}>{busy ? "Sending…" : "Send"}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
