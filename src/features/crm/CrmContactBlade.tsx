"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import {
  crmClearDoNotCall, crmSetDoNotCall,
  type CrmContact,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { CrmActivityLog, CrmLogCallForm } from "./CrmContactActivity";
import { CrmGiving, CrmWhatsAppChat } from "./CrmContactExtras";
import { roleLabel } from "./CrmSourceBadge";

const OUTCOME_LABELS: Record<string, string> = {
  CONNECTED: "Connected", NO_ANSWER: "No answer", BUSY: "Busy",
  SWITCHED_OFF: "Switched off", WRONG_NUMBER: "Wrong number", CALLBACK: "Callback",
};

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";
}

/** One contact on one screen: who they are, record the call, and what happened before. */
export function CrmContactBlade({ contact, canManage, onBack, onChanged, position, onPrevious, onNext }: {
  contact: CrmContact; canManage: boolean; onBack: () => void; onChanged: () => void;
  position: string; onPrevious?: () => void; onNext?: () => void;
}) {
  const [reasonFor, setReasonFor] = useState<"set" | "clear" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [logKey, setLogKey] = useState(0);

  function changed() {
    setLogKey((k) => k + 1);
    onChanged();
  }

  async function saveReason() {
    if (!reasonFor || !reason.trim()) return;
    setBusy(true);
    try {
      await (reasonFor === "clear" ? crmClearDoNotCall(contact.userId, reason.trim()) : crmSetDoNotCall(contact.userId, reason.trim()));
      setReasonFor(null);
      setReason("");
      changed();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save that.");
    } finally {
      setBusy(false);
    }
  }

  const status: [string, string][] = [
    ["Assigned to", contact.assignedCallerName ?? "Unassigned"],
    ["Last call", contact.lastCallAt
      ? `${OUTCOME_LABELS[contact.lastCallOutcome ?? ""] ?? contact.lastCallOutcome} · ${formatIst(contact.lastCallAt)}`
      : "Not called"],
    ["Next follow-up", contact.nextFollowUpAt ? formatIst(contact.nextFollowUpAt) : "None"],
  ];

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Back to contacts
        </button>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {position}
          <Button size="sm" variant="outline" aria-label="Previous contact" disabled={!onPrevious} onClick={onPrevious}>
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button size="sm" variant="outline" aria-label="Next contact" disabled={!onNext} onClick={onNext}>
            <ChevronRight className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <section className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold">{contact.fullName}</h1>
            <p className="text-sm text-muted-foreground">
              {[roleLabel(contact.role), contact.city].filter(Boolean).join(" · ")}
            </p>
            {contact.email && <p className="text-sm text-muted-foreground">{contact.email}</p>}
            <p className="text-xs text-muted-foreground">Registered {formatIst(contact.registeredAt)}</p>
          </div>
          {!contact.doNotCall && contact.phone && (
            <a href={`tel:${contact.phone}`}
              className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
              <Phone className="size-4" aria-hidden /> Call {contact.phone}
            </a>
          )}
        </div>
        <dl className="grid gap-3 border-t pt-3 sm:grid-cols-3">
          {status.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-sm font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {contact.role !== "NGO_PARTNER" && (
          <p className="border-t pt-3 text-sm"><span className="text-muted-foreground">Donated: </span><b><CrmGiving userId={contact.userId} /></b></p>
        )}
        {contact.identityReview && <p className="text-xs text-destructive">This number was reported as wrong.</p>}
      </section>

      {contact.doNotCall && (
        <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">
          This person asked not to be called{contact.doNotCallReason ? `: ${contact.doNotCallReason}` : "."}
        </p>
      )}
      {/* Kept for do-not-call contacts too: notes, and a call they made to us, are still recorded. */}
      <CrmLogCallForm userId={contact.userId} role={contact.role} assignedCallerId={contact.assignedCallerId} onChanged={changed} />

      <CrmActivityLog key={logKey} userId={contact.userId} />

      {!contact.doNotCall && contact.phone && <CrmWhatsAppChat phone={contact.phone} />}

      {reasonFor ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input className="w-full sm:w-96" maxLength={500} value={reason} autoFocus aria-label="Reason"
            placeholder={reasonFor === "clear" ? "Why can we call again?" : "What did they say?"}
            onChange={(e) => setReason(e.target.value)} />
          <Button size="sm" disabled={!reason.trim() || busy} onClick={saveReason}>Save</Button>
          <Button size="sm" variant="ghost" onClick={() => setReasonFor(null)}>Cancel</Button>
        </div>
      ) : (!contact.doNotCall || canManage) && (
        <button type="button" className={`text-xs hover:underline ${contact.doNotCall ? "text-blue-700" : "text-red-700"}`}
          onClick={() => { setReasonFor(contact.doNotCall ? "clear" : "set"); setReason(""); }}>
          {contact.doNotCall ? "Clear do not call" : "Do not call this person"}
        </button>
      )}
    </div>
  );
}
