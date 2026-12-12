"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  crmAddNote, crmCallers, crmHistory, crmLogCall, crmSaveFollowup,
  type CrmActivity, type CrmCallOutcome, type CrmCallPurpose, type CrmCaller,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dropdown } from "@/components/ui/glide-select";

const OUTCOMES: { value: CrmCallOutcome; label: string }[] = [
  { value: "CONNECTED", label: "Connected" },
  { value: "NO_ANSWER", label: "No answer" },
  { value: "BUSY", label: "Busy" },
  { value: "SWITCHED_OFF", label: "Switched off" },
  { value: "WRONG_NUMBER", label: "Wrong number" },
  { value: "CALLBACK", label: "Callback" },
];

const fieldClass = "h-9 w-full rounded-md border bg-background px-2 text-sm";

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}

/** One history entry as a sentence. */
function sentence(a: CrmActivity) {
  if (a.kind === "CALL") {
    const outcome = OUTCOMES.find((o) => o.value === a.outcome)?.label ?? a.outcome;
    return `${a.callerName ?? "Someone"} called: ${outcome}${a.purpose ? ` (${a.purpose.toLowerCase()})` : ""}`;
  }
  if (a.kind === "NOTE") return "Note added";
  if (a.kind === "ACCESS") return "Phone number was viewed";
  return `${a.fieldName} changed from ${a.oldValue ?? "None"} to ${a.newValue ?? "None"}`;
}

/** A Date as the value a datetime-local input takes, in the browser's own time. */
function localInput(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

const QUICK: [string, () => Date][] = [
  ["In 1h", () => new Date(Date.now() + 3_600_000)],
  ["In 4h", () => new Date(Date.now() + 4 * 3_600_000)],
  ["Tomorrow 10am", () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d; }],
  ["In 2 days", () => new Date(Date.now() + 2 * 86_400_000)],
  ["Next week", () => new Date(Date.now() + 7 * 86_400_000)],
];

/** One form for a call, a note or a follow-up: the button says which will be saved. */
export function CrmLogCallForm({ userId, role, assignedCallerId, onChanged }: {
  userId: number; role: string; assignedCallerId: number | null; onChanged: () => void;
}) {
  const [outcome, setOutcome] = useState<CrmCallOutcome | "">("");
  const [purpose, setPurpose] = useState<CrmCallPurpose>("SUPPORT");
  const [callers, setCallers] = useState<CrmCaller[]>([]);
  const [picked, setPicked] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    crmCallers().then(setCallers).catch(() => toast.error("Could not load the caller names."));
  }, []);

  // "Called by" starts as whoever the contact is assigned to.
  const callerId = picked || (callers.some((c) => c.id === assignedCallerId) ? String(assignedCallerId) : "");
  const note = notes.trim();
  const label = outcome ? "Save call" : note ? "Save note" : "Save follow-up";
  const ready = outcome ? !!callerId && (outcome !== "CALLBACK" || !!followUpAt) : !!(note || followUpAt);

  async function save() {
    setBusy(true);
    try {
      const due = followUpAt ? new Date(followUpAt).toISOString() : null;
      if (outcome) {
        await crmLogCall(userId, {
          clientRequestId: requestId, outcome, purpose, callerId: Number(callerId), notes, followUpAt: due,
        });
      } else {
        if (note) await crmAddNote(userId, note);
        if (due) await crmSaveFollowup(userId, due);
      }
      toast.success("Saved.");
      setOutcome(""); setNotes(""); setFollowUpAt(""); setRequestId(crypto.randomUUID());
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-base font-semibold">After you call</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">Outcome
          <Dropdown aria-label="Call outcome" className={fieldClass} value={outcome}
            onChange={(e) => setOutcome(e.target.value as CrmCallOutcome)}>
            <option value="" disabled>Choose</option>
            {OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Dropdown>
        </label>
        <label className="space-y-1 text-sm">Purpose
          <Dropdown aria-label="Purpose of the call" className={fieldClass} value={purpose}
            onChange={(e) => setPurpose(e.target.value as CrmCallPurpose)}>
            <option value="SUPPORT">Support</option>
            <option value="ONBOARDING">Onboarding</option>
            {role === "DONOR" && <option value="FUNDRAISING">Fundraising</option>}
            {role === "NGO_PARTNER" && <option value="REGISTRATION">Registration help</option>}
          </Dropdown>
        </label>
        <label className="space-y-1 text-sm">Called by
          <Dropdown aria-label="Called by" className={fieldClass} value={callerId} onChange={(e) => setPicked(e.target.value)}>
            <option value="" disabled>Choose</option>
            {callers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Dropdown>
        </label>
      </div>
      {callers.length === 0 && (
        <p className="text-xs text-destructive">No caller names yet. A manager can add them under Follow-ups and report.</p>
      )}
      <Textarea aria-label="Notes" placeholder="What was said? (you can also save only a note)" value={notes}
        onChange={(e) => setNotes(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        {QUICK.map(([text, when]) => (
          <Button key={text} type="button" size="sm" variant="outline" onClick={() => setFollowUpAt(localInput(when()))}>{text}</Button>
        ))}
        {followUpAt && <Button type="button" size="sm" variant="ghost" onClick={() => setFollowUpAt("")}>Clear</Button>}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">Call again on (IST, {outcome === "CALLBACK" ? "needed" : "optional"})
          <input type="datetime-local" className={fieldClass} value={followUpAt} onChange={(e) => setFollowUpAt(e.target.value)} />
        </label>
        <Button className="ml-auto" disabled={!ready || busy} onClick={save}>{label}</Button>
      </div>
    </section>
  );
}

/** The contact's permanent history, newest first, one sentence each. */
export function CrmActivityLog({ userId }: { userId: number }) {
  const [items, setItems] = useState<CrmActivity[] | null>(null);

  const load = useCallback(() => {
    crmHistory(userId).then((p) => setItems(p.items)).catch(() => toast.error("Could not load the history."));
  }, [userId]);

  useEffect(load, [load]);

  return (
    <section className="space-y-2 rounded-lg border bg-card p-4">
      <h2 className="text-base font-semibold">History</h2>
      {items === null ? <p className="text-sm text-muted-foreground">Loading…</p>
        : items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet. Calls and notes will show here.</p> : (
        <ul className="divide-y">
          {items.map((a) => (
            <li key={a.id} className="py-2">
              <p className="text-sm font-medium">{sentence(a)}</p>
              {(a.kind === "CALL" || a.kind === "NOTE") && a.notes && <p className="whitespace-pre-wrap text-sm">{a.notes}</p>}
              <p className="text-xs text-muted-foreground">{formatIst(a.occurredAt)} IST · by {a.actorEmail}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
