"use client";

import { useEffect, useState } from "react";
import { crmGiving, crmWhatsAppThread } from "@/lib/api";
import { Button } from "@/components/ui/button";

/** "Gave ₹5,000 in 3 donations". Completed money donations made with this account. */
export function CrmGiving({ userId }: { userId: number }) {
  const [text, setText] = useState("…");
  useEffect(() => {
    crmGiving(userId)
      .then((g) => setText(g.count
        ? `₹${Number(g.total).toLocaleString("en-IN")} in ${g.count} donation${g.count === 1 ? "" : "s"}`
        : "No money donations yet"))
      .catch(() => setText("Could not load"));
  }, [userId]);
  return <>{text}</>;
}

type Messages = Awaited<ReturnType<typeof crmWhatsAppThread>>["messages"];

/** The person's WhatsApp chat with us, loaded only when asked for. */
export function CrmWhatsAppChat({ phone }: { phone: string }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Messages | null>(null);
  const [error, setError] = useState<string | null>(null);
  const digits = phone.replace(/\D/g, "");
  const number = digits.length === 10 ? `91${digits}` : digits;

  useEffect(() => {
    if (!open) return;
    crmWhatsAppThread(number)
      .then((t) => { setMessages(t.messages); setError(null); })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the chat."));
  }, [open, number]);

  return (
    <section className="space-y-2 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">WhatsApp chat</h2>
        <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)}>{open ? "Hide" : "Show chat"}</Button>
      </div>
      {open && (error ? <p className="text-sm text-muted-foreground">{error}</p>
        : messages === null ? <p className="text-sm text-muted-foreground">Loading…</p>
        : messages.length === 0 ? <p className="text-sm text-muted-foreground">No messages in the last 90 days.</p> : (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {messages.map((m) => (
            <li key={m.id} className={`w-fit max-w-[80%] rounded-lg border p-2 text-sm ${m.direction === "OUT" ? "ml-auto bg-muted/60" : ""}`}>
              <p className="whitespace-pre-wrap break-words">{m.body || `(${m.type})`}</p>
              <p className="text-[11px] text-muted-foreground">
                {m.direction === "IN" ? "Them" : "CauseKind"} · {new Date(m.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}
              </p>
            </li>
          ))}
        </ul>
      ))}
    </section>
  );
}
