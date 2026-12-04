"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waCloseSupport, waConversations, waReply, waThread, whatsAppPages,
  type WhatsAppConversationRow, type WhatsAppThread,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, StatusBadge } from "@/components/staff/primitives";
import { WhatsAppPager, waWhen } from "./WhatsAppAdminBits";

/**
 * Inbox: one row per number, then the chat (last 200 messages, kept 90 days).
 * Free-text replies only while the 24-hour window is open (Meta's rule).
 */
export function WhatsAppInboxPanel() {
  const [rows, setRows] = useState<WhatsAppConversationRow[]>([]);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [waitingOnly, setWaitingOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [thread, setThread] = useState<WhatsAppThread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  const loadList = useCallback(() => {
    waConversations({ q, waiting: waitingOnly || undefined, page })
      .then((p) => { setRows(p.content); setPages(whatsAppPages(p)); })
      .catch(() => toast.error("Could not load the inbox."));
  }, [q, waitingOnly, page]);

  const loadThread = useCallback((phone: string) => {
    waThread(phone).then(setThread).catch(() => toast.error("Could not load this chat."));
  }, []);

  useEffect(loadList, [loadList]);
  useEffect(() => { if (open) loadThread(open); }, [open, loadThread]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [thread]);

  async function send() {
    if (!thread || !text.trim()) return;
    setBusy(true);
    try {
      await waReply(thread.phone, text.trim());
      setText("");
      toast.success("Reply queued.");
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

  return (
    <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
      <div className="space-y-3">
        <div className="flex gap-2">
          <Input placeholder="Search phone" inputMode="tel" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
          <Button size="icon" variant="outline" aria-label="Refresh" onClick={loadList}><RefreshCw className="size-4" /></Button>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={waitingOnly} onChange={(e) => { setPage(0); setWaitingOnly(e.target.checked); }} />
          Only waiting for us
        </label>
        {rows.length === 0 && <EmptyState title="No chats" description="Chats appear here when someone messages the CauseKind number." />}
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.phone}>
              <button type="button" onClick={() => setOpen(r.phone)}
                className={`w-full rounded-xl border bg-white px-3 py-2.5 text-left hover:bg-slate-50 ${open === r.phone ? "ring-2 ring-[color:var(--st-primary)]" : ""}`}>
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{r.name || r.phoneMasked}</span>
                  <span className="shrink-0 text-xs text-[color:var(--st-text-2)]">{waWhen(r.lastAt)}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-[color:var(--st-text-2)]">
                  {r.lastDirection === "OUT" ? "You/bot: " : ""}{r.lastMessage}
                </span>
                <span className="mt-1 flex gap-1.5">
                  {r.openSupport && <StatusBadge label="Wants a human" tone="danger" />}
                  {r.waiting && <StatusBadge label="Waiting" tone="waiting" />}
                  {!r.windowOpen && <StatusBadge label="Window closed" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <WhatsAppPager page={page} pages={pages} onPage={setPage} />
      </div>

      <div className="flex min-h-[520px] flex-col rounded-xl border bg-white">
        {!thread ? (
          <p className="m-auto text-sm text-[color:var(--st-text-2)]">Pick a chat on the left.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div>
                <p className="font-semibold">{thread.name || "Unknown name"}</p>
                <p className="font-mono text-xs text-[color:var(--st-text-2)]">+{thread.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge label={thread.windowOpen ? `Window open until ${waWhen(thread.windowClosesAt)}` : "24h window closed"}
                  tone={thread.windowOpen ? "success" : "neutral"} />
                {thread.openSupportId && <Button size="sm" variant="outline" onClick={resolve}>Mark resolved</Button>}
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto bg-[#efeae2] p-4" style={{ maxHeight: 520 }}>
              {thread.messages.length === 0 && <p className="text-center text-sm text-slate-500">No messages in the last 90 days.</p>}
              {thread.messages.map((m) => (
                <div key={m.id} className={`flex ${m.direction === "OUT" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[75%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm shadow-sm ${m.direction === "OUT" ? "bg-[#d9fdd3]" : "bg-white"}`}>
                    {m.body || `[${m.type}]`}
                    <span className="mt-1 block text-right text-[10.5px] text-slate-500">{waWhen(m.at)}</span>
                  </div>
                </div>
              ))}
              <div ref={bottom} />
            </div>
            <div className="space-y-2 border-t p-3">
              {thread.windowOpen ? (
                <>
                  <Textarea rows={3} maxLength={4096} placeholder="Write a reply…" value={text} onChange={(e) => setText(e.target.value)} />
                  <div className="flex justify-end">
                    <Button disabled={busy || !text.trim()} onClick={send}>Send reply</Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-[color:var(--st-text-2)]">
                  WhatsApp only allows free replies within 24 hours of the person&apos;s last message. Ask them to message us, or contact them another way.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
