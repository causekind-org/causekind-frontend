"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCheck, Clock, RefreshCw, Search, Send } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waCloseSupport, waConversations, waReply, waThread, whatsAppPages, whatsAppTotal,
  type WhatsAppConversationRow, type WhatsAppThread,
} from "@/lib/api";
import { waWhen } from "./WhatsAppAdminBits";

type Filter = "all" | "waiting" | "human" | "open";
const FILTERS: [Filter, string][] = [["all", "All"], ["waiting", "Waiting"], ["human", "Wants a human"], ["open", "Window open"]];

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

  const loadList = useCallback(() => {
    waConversations({ q, waiting: filter === "waiting" || filter === "human" || undefined, page })
      .then((p) => { setRows(p.content); setPages(whatsAppPages(p)); setTotal(whatsAppTotal(p)); setLoaded(true); })
      .catch(() => { setLoaded(true); toast.error("Could not load the inbox."); });
  }, [q, filter, page]);

  const loadThread = useCallback((phone: string) => {
    waThread(phone).then(setThread).catch(() => toast.error("Could not load this chat."));
  }, []);

  useEffect(loadList, [loadList]);
  useEffect(() => { if (open) loadThread(open); }, [open, loadThread]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [thread]);
  // New messages arrive by webhook: refresh every 20 seconds while the page is open.
  useEffect(() => {
    const t = setInterval(() => { loadList(); if (open) loadThread(open); }, 20_000);
    return () => clearInterval(t);
  }, [loadList, loadThread, open]);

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
        <div className="space-y-3 border-b border-[#222e35] p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[17px] font-bold">WhatsApp Inbox</p>
              <p className="text-[11.5px] text-[#8696a0]">{email}</p>
            </div>
            <button type="button" aria-label="Refresh" onClick={loadList} className="rounded-full p-2 text-[#aebac1] hover:bg-[#202c33]">
              <RefreshCw className="size-4" />
            </button>
          </div>
          <label className="flex items-center gap-2 rounded-lg bg-[#202c33] px-3">
            <Search className="size-4 text-[#8696a0]" />
            <input className="h-9 flex-1 bg-transparent text-sm text-[#e9edef] outline-none placeholder:text-[#8696a0]"
              placeholder="Search phone number" inputMode="tel" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => { setPage(0); setFilter(id); }}
                className={`h-7 rounded-full px-3 text-[12px] font-medium ${filter === id ? "bg-[#00a884] text-[#111b21]" : "bg-[#202c33] text-[#aebac1] hover:bg-[#2a3942]"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loaded && shown.length === 0 && (
            <div className="px-6 py-12 text-center text-sm text-[#8696a0]">
              <p className="font-semibold text-[#e9edef]">No chats yet</p>
              <p className="mt-1">Chats appear here once someone messages the CauseKind WhatsApp number. Only messages from now on are saved.</p>
            </div>
          )}
          {shown.map((r) => (
            <button key={r.phone} type="button" className="wa-inbox-row" aria-current={open === r.phone} onClick={() => setOpen(r.phone)}>
              <span className="wa-avatar">{initials(r.name, r.phone)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[15px] font-medium">{r.name || r.phoneMasked}</span>
                  <span className={`shrink-0 text-[11px] ${r.waiting ? "text-[#00a884]" : "text-[#8696a0]"}`}>{waWhen(r.lastAt)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1 truncate text-[13px] text-[#8696a0]">
                  {r.lastDirection === "OUT" && <CheckCheck className="size-3.5 shrink-0 text-[#53bdeb]" />}
                  <span className="truncate">{r.lastMessage}</span>
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {r.openSupport && <span className="wa-tag bg-[#5c1f1f] text-[#ffb4b4]">Wants a human</span>}
                  {r.waiting && <span className="wa-tag bg-[#0b3d33] text-[#4ade80]">Customer replied</span>}
                  {!r.windowOpen && <span className="wa-tag bg-[#2a3942] text-[#aebac1]">Window closed</span>}
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-[#222e35] px-3 py-2 text-[12px] text-[#8696a0]">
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
            <p className="text-[22px] font-light text-[#e9edef]">CauseKind WhatsApp</p>
            <p className="mt-2 text-sm text-[#8696a0]">Pick a chat on the left to read it and reply. Messages are kept for 90 days.</p>
          </div>
        ) : (
          <>
            <header className="wa-chat-head">
              <div className="flex min-w-0 items-center gap-3">
                <span className="wa-avatar !size-10">{initials(thread.name, thread.phone)}</span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{thread.name || "Unknown name"}</p>
                  <p className="font-mono text-[12px] text-[#8696a0]">+{thread.phone}</p>
                </div>
                <span className={`wa-tag ml-2 ${left ? "bg-[#0b3d33] text-[#4ade80]" : "bg-[#2a3942] text-[#aebac1]"}`}>
                  <Clock className="size-3" /> {left ? `Window: ${left}` : "Window closed"}
                </span>
                {thread.openSupportId && <span className="wa-tag bg-[#5c1f1f] text-[#ffb4b4]">Wants a human</span>}
                {thread.accountId
                  ? <span className="wa-tag bg-[#0b2f4a] text-[#7cc4ff]">{thread.accountRole === "DONOR" ? "Donor" : thread.accountRole} account #{thread.accountId}</span>
                  : <span className="wa-tag bg-[#2a3942] text-[#aebac1]">No account yet</span>}
              </div>
              {thread.openSupportId && (
                <button type="button" onClick={resolve}
                  className="shrink-0 rounded-full border border-[#00a884] px-3 py-1.5 text-[12.5px] font-semibold text-[#00a884] hover:bg-[#00a884]/10">
                  Mark resolved
                </button>
              )}
            </header>

            <div className="wa-chat-body space-y-1.5">
              {thread.messages.length === 0 && <p className="text-center text-sm text-[#8696a0]">No messages in the last 90 days.</p>}
              {thread.messages.map((m) => (
                <div key={m.id} className={`flex ${m.direction === "OUT" ? "justify-end" : "justify-start"}`}>
                  <div className={`wa-bubble ${m.direction === "OUT" ? "wa-bubble-out" : "wa-bubble-in"}`}>
                    {m.body || `[${m.type}]`}
                    <time>{waWhen(m.at)}</time>
                  </div>
                </div>
              ))}
              <div ref={bottom} />
            </div>

            <footer className="wa-chat-foot">
              {thread.windowOpen ? (
                <div className="flex items-end gap-2">
                  <textarea rows={1} maxLength={4096} placeholder="Type a reply"
                    className="wa-dark-input min-h-[42px] flex-1 resize-none px-3 py-2.5 text-sm outline-none"
                    value={text} onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <button type="button" aria-label="Send reply" disabled={busy || !text.trim()} onClick={send}
                    className="flex size-[42px] items-center justify-center rounded-full bg-[#00a884] text-[#111b21] disabled:opacity-40">
                    <Send className="size-5" />
                  </button>
                </div>
              ) : (
                <p className="py-1 text-center text-[13px] text-[#8696a0]">
                  The 24-hour window is closed. WhatsApp only allows free replies within 24 hours of the person&apos;s last message.
                </p>
              )}
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
