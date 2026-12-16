"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { waApproveRequest, waRejectRequest, type WhatsAppOpenRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { WhatsAppUploads } from "./WhatsAppRegistrationsPanel";

/** Account phones may be stored as 10 digits; WhatsApp chats use 91XXXXXXXXXX. */
export function waChatPhone(p: string | null) {
  if (!p) return null;
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
}

/**
 * "Check & verify" a donee (2026-12-09): their intro video, ID, address proof and selfie, then approve
 * or reject the request. Used on Registrations and on Items → Donee requests.
 */
export function WhatsAppDoneeCheck({ request, onDone }: { request: WhatsAppOpenRequest; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, ok: string, fail: string) {
    setBusy(true);
    try {
      await action();
      toast.success(ok);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : fail);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="text-sm">
        <p className="font-semibold">Check this request from {request.doneeName ?? "the donee"} before approving</p>
        <p className="text-[13px] text-slate-600">
          Is the item and the reason real and reasonable? Their documents are below if you need them.
        </p>
        <p className="mt-2 text-[13px]"><b>Asked for:</b> {request.quantity} × {request.title}{request.urgency ? ` · ${request.urgency}` : ""}</p>
        {request.reason && <p className="mt-1 text-[13px]"><b>Why they need it:</b> {request.reason}</p>}
      </div>
      <WhatsAppUploads phone={waChatPhone(request.doneePhone)} userId={request.doneeUserId} />
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <Button disabled={busy} onClick={() => run(() => waApproveRequest(request.id),
          "Request approved. The donee was told on WhatsApp; it is ready for Matching.", "Could not approve.")}>
          Approve request
        </Button>
        <input value={reason} onChange={(e) => setReason(e.target.value)}
          placeholder="Reason for rejecting (sent to the donee)" className="h-9 min-w-[240px] flex-1 rounded-md border px-2 text-sm" />
        <Button variant="destructive" disabled={busy || !reason.trim()}
          onClick={() => run(() => waRejectRequest(request.id, reason.trim()),
            "Rejected. The donee was told on WhatsApp.", "Could not reject.")}>
          Reject
        </Button>
      </div>
    </div>
  );
}
