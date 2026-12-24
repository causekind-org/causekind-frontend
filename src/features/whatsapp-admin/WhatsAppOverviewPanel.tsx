"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useEffect, useState } from "react";
import { AlertTriangle, Box, CheckCircle2, Inbox, LifeBuoy, Send, UserCheck, UserX, XCircle } from "lucide-react";
import { GlassCard, CardTitle, MetricTile } from "@/components/staff/primitives";
import { waOverview, type WhatsAppOverview } from "@/lib/api";
import { waWhen } from "./WhatsAppAdminBits";

export type WhatsAppAdminView = "overview" | "inbox" | "items" | "matching" | "messages" | "templates" | "campaigns" | "consent" | "reports" | "human" | "registrations" | "fundraisers";

function Check({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  const Icon = ok ? CheckCircle2 : XCircle;
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm">
      <Icon className={`size-4 ${ok ? "text-emerald-600" : "text-red-600"}`} />
      <span className="font-medium">{label}</span>
      {detail && <span className="text-[color:var(--st-text-2)]">{detail}</span>}
    </li>
  );
}

/** Today's numbers and whether WhatsApp is set up. Shows only whether secrets are set, never their values. */
export function WhatsAppOverviewPanel({ onOpen }: { onOpen: (v: WhatsAppAdminView) => void }) {
  const [data, setData] = useState<WhatsAppOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    waOverview().then(setData).catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  };
  useEffect(load, []);
  useWhatsAppAutoRefresh(load);

  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!data) return <p className="text-sm text-[color:var(--st-text-2)]">Loading…</p>;
  const h = data.health;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Messages in today" value={data.incomingToday} icon={Inbox} tone="pink" onOpen={() => onOpen("inbox")} />
        <MetricTile label="Messages out today" value={data.outgoingToday} icon={Send} tone="teal" onOpen={() => onOpen("messages")} />
        <MetricTile label="Failed (last 7 days)" value={data.failedLast7Days} icon={AlertTriangle} tone="red"
          hint={`${data.waitingToSend} waiting to send`} onOpen={() => onOpen("messages")} />
        <MetricTile label="New item donations" value={data.newItemDonations} icon={Box} tone="pink" onOpen={() => onOpen("items")} />
        <MetricTile label="Open 'talk to a human'" value={data.openSupportRequests} icon={LifeBuoy} tone="pink" onOpen={() => onOpen("inbox")} />
        <MetricTile label="Opted in" value={data.optedIn} icon={UserCheck} tone="pink" onOpen={() => onOpen("consent")} />
        <MetricTile label="Opted out" value={data.optedOut} icon={UserX} tone="neutral" onOpen={() => onOpen("consent")} />
      </div>

      <GlassCard solid>
        <CardTitle title="WhatsApp health" description="Settings come from the server; secret values are never shown here." />
        <ul className="grid gap-x-8 sm:grid-cols-2">
          <Check ok={h.enabled} label="WhatsApp switched on" detail={h.enabled ? "" : "WHATSAPP_ENABLED is false"} />
          <Check ok={h.sendingReady} label="Ready to send" detail={`API ${h.apiVersion}`} />
          <Check ok={h.phoneNumberSet} label="Business number set" />
          <Check ok={h.webhookSecretSet} label="Webhook secret set" />
          <Check ok={h.donorFlowSet} label="Donor details form" detail={h.flowsMode} />
          <Check ok={h.itemFlowSet} label="Item details form" detail={h.flowsMode} />
          <Check ok={h.allowlistSize === 0} label="Open to everyone"
            detail={h.allowlistSize > 0 ? `test mode: only ${h.allowlistSize} numbers get replies` : ""} />
          <Check ok={!!h.lastIncomingAt} label="Last message received" detail={waWhen(h.lastIncomingAt)} />
          <Check ok label="Payments on WhatsApp" detail={h.paymentsEnabled ? "on" : "off (on hold)"} />
        </ul>
      </GlassCard>
    </div>
  );
}
