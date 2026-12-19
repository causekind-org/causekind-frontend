"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useRef, useState } from "react";
import { Clock, RefreshCw, Search, Send } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waCloseSupport, waConversations, waReply, waThread, whatsAppPages, whatsAppTotal,
  type WhatsAppConversationRow, type WhatsAppThread,
} from "@/lib/api";
import { waWhen, waPhone } from "./WhatsAppAdminBits";
import { WhatsAppAttachButton, WhatsAppChatActions } from "./WhatsAppChatActions";
import { WhatsAppDeliveryTick } from "./WhatsAppDeliveryTick";
import { WhatsAppSentOptions } from "./WhatsAppSentOptions";

type Filter = "all" | "waiting" | "human" | "open" | "archived";
const FILTERS: [Filter, string][] = [["all", "All"], ["waiting", "Waiting"], ["human", "Wants a human"], ["open", "Window open"], ["archived", "Archived"]];

function initials(name: string | null, phone: string) {
  const n = (name ?? "").trim();
  if (!n) return phone.slice(-2);
  return n.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

function hoursLeft(iso: string | null) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return null;
  const h = Math.floor(ms / 3_600_000);
  return `${h}h ${Math.floor((ms % 3_600_000) / 60_000)}m left`;
}

/**
 * WhatsApp-style Inbox: chats on the left, the conversation on the right (last 200
 * messages, kept 90 days). Free-text replies only while the 24-hour window is open.
 */
export function WhatsAppInboxPanel({ email }: { email: string }) {
  const [rows, setRows] = useState<WhatsAppConversationRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [thread, setThread] = useState<WhatsAppThread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const seen = useRef("");
  // Every refresh signs a new link for the same file, which would reload photos and videos: keep the first one.
  const media = useRef(new Map<string, { url: string; at: number }>());

  const loadList = useCallback(() => {
    waConversations({ q, waiting: filter === "waiting" || filter === "human" || undefined, archived: filter === "archived" || undefined, page })
      .then((p) => { setRows(p.content); setPages(whatsAppPages(p)); setTotal(whatsAppTotal(p)); setLoaded(true); })
      .catch(() => { setLoaded(true); toast.error("Could not load the inbox."); });
  }, [q, filter, page]);

  const loadThread = useCallback((phone: string) => {
    const keep = (key: string, url: string | null | undefined) => {
      if (!url) return url;
      const old = media.current.get(key);
      if (old && Date.now() - old.at < 10 * 60_000) return old.url; // links last 15 minutes
      media.current.set(key, { url, at: Date.now() });
      return url;
    };
    waThread(phone).then((t) => setThread({
      ...t,
      messages: t.messages.map((m) => ({ ...m, photoUrl: keep(`p${m.id}`, m.photoUrl), videoUrl: keep(`v${m.id}`, m.videoUrl) })),
    })).catch(() => toast.error("Could not load this chat."));
  }, []);

  useEffect(loadList, [loadList]);
  useEffect(() => { if (open) loadThread(open); }, [open, loadThread]);
  // Jump to the end when a chat is opened, or for a new message while already at the end; never while reading older ones.
  useEffect(() => {
    if (!thread) { seen.current = ""; return; }
    const last = `${thread.phone}:${thread.messages.at(-1)?.id ?? 0}`;
    if (last === seen.current) return;
    const opened = !seen.current.startsWith(`${thread.phone}:`);
    seen.current = last;
    if (opened || atBottom.current) bottom.current?.scrollIntoView({ block: "end" });
  }, [thread]);
  // New messages arrive by webhook: look for them every few seconds.
  useWhatsAppAutoRefresh(() => { loadList(); if (open) loadThread(open); });

  const shown = rows.filter((r) => filter === "human" ? r.openSupport : filter === "open" ? r.windowOpen : true);

  async function send() {
    if (!thread || !text.trim()) return;
    setBusy(true);
    try {
      await waReply(thread.phone, text.trim());
      setText("");
      toast.success("Reply sent to WhatsApp.");
      setTimeout(() => { loadThread(thread.phone); loadList(); }, 1500);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  async function resolve() {
    if (!thread?.openSupportId) return;
    try {
      await waCloseSupport(thread.openSupportId);
      toast.success("Marked as resolved.");
      loadThread(thread.phone);
      loadList();
    } catch {
      toast.error("Could not close the request.");
    }
  }

  const left = thread ? hoursLeft(thread.windowClosesAt) : null;

  return (
    <div className="wa-inbox">
      <aside className="wa-inbox-list">
        <div className="space-y-3 border-b border-[#f8d7e3] p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[17px] font-bold">WhatsApp Inbox</p>
              <p className="text-[11.5px] text-[#8a7680]">{email}</p>
            </div>
            <button type="button" aria-label="Refresh" onClick={loadList} className="rounded-full p-2 text-[#6b5a62] hover:bg-[#fdeef3]">
              <RefreshCw className="size-4" />
            </button>
          </div>
          <label className="flex items-center gap-2 rounded-lg bg-[#fdeef3] px-3">
            <Search className="size-4 text-[#8a7680]" />
            <input className="h-9 flex-1 bg-transparent text-sm text-[#3a2a30] outline-none placeholder:text-[#8a7680]"
              placeholder="Search phone number" inputMode="tel" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setPage(0); setFilter(id); }}
                className={`h-7 rounded-full px-3 text-[12px] font-medium ${filter === id ? "bg-[#d9467a] text-[#ffffff]" : "bg-[#fdeef3] text-[#6b5a62] hover:bg-[#fbe3ec]"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loaded && shown.length === 0 && (
            <div className="px-6 py-12 text-center text-sm text-[#8a7680]">
              <p className="font-semibold text-[#3a2a30]">No chats yet</p>
              <p className="mt-1">Chats appear here once someone messages the CauseKind WhatsApp number. Only messages from now on are saved.</p>
            </div>
          )}
          {shown.map((r) => (
            <button key={r.phone} type="button" className="wa-inbox-row" aria-current={open === r.phone} onClick={() => setOpen(r.phone)}>
              <span className="wa-avatar">{initials(r.name, r.phone)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] font-medium">{r.name || waPhone(r.phoneMasked)}</span>
                  <span className={`shrink-0 text-[11px] ${r.waiting ? "text-[#d9467a]" : "text-[#8a7680]"}`}>{waWhen(r.lastAt)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-[#8a7680]">
                  {r.lastDirection === "OUT" && <WhatsAppDeliveryTick status={r.lastStatus} />}
                  <span className="truncate">{r.lastMessage}</span>
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {r.accountId && <span className="wa-tag bg-[#e3f0fb] text-[#1d5f99]">{r.accountRole === "DONOR" ? "Donor" : r.accountRole === "DONEE" ? "Donee" : r.accountRole} account #{r.accountId}</span>}
                  {r.openSupport && <span className="wa-tag bg-[#fde2e2] text-[#b42318]">Wants a human</span>}
                  {r.takenOverBy && <span className="wa-tag bg-[#efe7fb] text-[#6b3fb5]">Taken over</span>}
                  {r.archived && <span className="wa-tag bg-[#fbe3ec] text-[#6b5a62]">Archived</span>}
                  {r.waiting && <span className="wa-tag bg-[#e6f6ec] text-[#1f7a44]">Customer replied</span>}
                  {!r.windowOpen && <span className="wa-tag bg-[#fbe3ec] text-[#6b5a62]">Window closed</span>}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-[#f8d7e3] px-3 py-2 text-[12px] text-[#8a7680]">
          <span>{total} conversations</span>
          {pages > 1 && (
            <span className="flex gap-2">
              <button type="button" disabled={page <= 0} onClick={() => setPage(page - 1)} className="disabled:opacity-40">‹ Prev</button>
              <span>{page + 1}/{pages}</span>
              <button type="button" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Next ›</button>
            </span>
          )}
        </div>
      </aside>

      <section className="wa-chat">
        {!thread ? (
          <div className="m-auto max-w-sm px-6 text-center">
            <p className="text-[22px] font-light text-[#3a2a30]">CauseKind WhatsApp</p>
            <p className="mt-2 text-sm text-[#8a7680]">Pick a chat on the left to read it and reply. Messages are kept for 90 days.</p>
          </div>
        ) : (
          <>
            <header className="wa-chat-head">
              <div className="flex min-w-0 items-center gap-3">
                <span className="wa-avatar !size-10">{initials(thread.name, thread.phone)}</span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{thread.name || "Unknown name"}</p>
                  <p className="text-[12px] text-[#8a7680]">
                    <span className="font-mono">{waPhone(thread.phone)}</span>
                    {thread.email && <> · {thread.email}</>}
                    {thread.city && <> · {thread.city}</>}
                  </p>
                </div>
                <span className={`wa-tag ml-2 ${left ? "bg-[#e6f6ec] text-[#1f7a44]" : "bg-[#fbe3ec] text-[#6b5a62]"}`}>
                  <Clock className="size-3" /> {left ? `Window: ${left}` : "Window closed"}
                </span>
                {thread.openSupportId && <span className="wa-tag bg-[#fde2e2] text-[#b42318]">Wants a human</span>}
                {thread.takenOverBy && <span className="wa-tag bg-[#efe7fb] text-[#6b3fb5]" title={`Bot is paused. Taken over by ${thread.takenOverBy}`}>Bot paused · {thread.takenOverBy}</span>}
                {thread.accountId
                  ? <span className="wa-tag bg-[#e3f0fb] text-[#1d5f99]">{thread.accountRole === "DONOR" ? "Donor" : thread.accountRole === "DONEE" ? "Donee" : thread.accountRole} account #{thread.accountId}</span>
                  : <span className="wa-tag bg-[#fbe3ec] text-[#6b5a62]">No account yet</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {thread.openSupportId && (
                  <button type="button" onClick={resolve}
                    className="shrink-0 rounded-full border border-[#d9467a] px-3 py-1.5 text-[12.5px] font-semibold text-[#d9467a] hover:bg-[#d9467a]/10">
                    Mark resolved
                  </button>
                )}
                <WhatsAppChatActions thread={thread}
                  onChanged={() => { loadThread(thread.phone); loadList(); }}
                  onDeleted={() => { setOpen(null); setThread(null); loadList(); }} />
              </div>
            </header>

            <div className="wa-chat-body space-y-1.5" onScroll={(e) => {
              const el = e.currentTarget;
              atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}>
              {thread.messages.length === 0 && <p className="text-center text-sm text-[#8a7680]">No messages in the last 90 days.</p>}
              {thread.messages.map((m) => (
                <div key={m.id} className={`flex ${m.direction === "OUT" ? "justify-end" : "justify-start"}`}>
                  <div className={`wa-bubble ${m.direction === "OUT" ? "wa-bubble-out" : "wa-bubble-in"}`}>
                    {m.photoUrl && m.type === "document" ? (
                      <a href={m.photoUrl} target="_blank" rel="noopener noreferrer" className="mb-1 block font-medium underline">
                        Open document
                      </a>
                    ) : m.photoUrl ? (
                      <a href={m.photoUrl} target="_blank" rel="noopener noreferrer" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not optimisable */}
                        <img src={m.photoUrl} alt="Photo sent on WhatsApp" className="mb-1 max-h-64 max-w-[16rem] rounded-lg object-cover" />
                      </a>
                    ) : null}
                    {m.videoUrl ? (
                      <video src={m.videoUrl} controls preload="metadata" className="mb-1 max-h-72 max-w-[18rem] rounded-lg" />
                    ) : null}
                    {(m.photoUrl && m.body === "[Photo]") || (m.videoUrl && m.body === "[video]") || (m.photoUrl && m.body === "[document]") ? null : (m.body || `[${m.type}]`)}
                    <time>{waWhen(m.at)}</time>
                    {m.direction === "OUT" && (
                      <div className="flex justify-end"><WhatsAppDeliveryTick status={m.status} withReason /></div>
                    )}
                    {m.options && <WhatsAppSentOptions options={m.options} />}
                  </div>
                </div>
              ))}
              <div ref={bottom} />
            </div>

            <footer className="wa-chat-foot">
              {thread.windowOpen ? (
                <div className="flex items-end gap-2">
                  <WhatsAppAttachButton phone={thread.phone} onSent={() => { loadThread(thread.phone); loadList(); }} />
                  <textarea rows={1} maxLength={4096} placeholder="Type a reply"
                    className="wa-dark-input min-h-[42px] flex-1 resize-none px-3 py-2.5 text-sm outline-none"
                    value={text} onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <button type="button" aria-label="Send reply" disabled={busy || !text.trim()} onClick={send}
                    className="flex size-[42px] items-center justify-center rounded-full bg-[#d9467a] text-[#ffffff] disabled:opacity-40">
                    <Send className="size-5" />
                  </button>
                </div>
              ) : (
                <p className="py-1 text-center text-[13px] text-[#8a7680]">
                  The 24-hour window is closed. WhatsApp only allows free replies and files within 24 hours of the person&apos;s last
                  message. Use the ➤ Send a template button at the top to start the chat again.
                </p>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
