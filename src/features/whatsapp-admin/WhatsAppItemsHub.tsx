"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Gift, HandHelping } from "lucide-react";
import { toast } from "@/lib/toast";
import { waMatchRequests, type WhatsAppOpenRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/staff/primitives";
import { WhatsAppTable, waWhen, waPhone } from "./WhatsAppAdminBits";
import { WhatsAppItemDonationsPanel } from "./WhatsAppItemDonationsPanel";
import { WhatsAppDoneeCheck } from "./WhatsAppDoneeCheck";

type Side = "offers" | "requests";

/** Items (2026-12-09): what donors offer and what donees ask for, side by side in one place. */
export function WhatsAppItemsHub() {
  const [side, setSide] = useState<Side>("offers");
  const [requests, setRequests] = useState<WhatsAppOpenRequest[]>([]);
  const waiting = requests.filter((r) => !r.verified).length;

  const loadRequests = useCallback(() => {
    waMatchRequests().then(setRequests).catch(() => toast.error("Could not load donee requests."));
  }, []);
  useEffect(loadRequests, [loadRequests]);
  useWhatsAppAutoRefresh(loadRequests);

  const tab = (id: Side, icon: React.ReactNode, title: string, sub: string, badge?: number) => (
    <button type="button" onClick={() => setSide(id)} aria-pressed={side === id}
      className={`flex flex-1 items-center gap-3 rounded-xl border p-3 text-left transition ${side === id
        ? "border-[#d9467a] bg-[#fdf0f4] ring-2 ring-[#d9467a]/30" : "border-[color:var(--wa-line)] bg-white hover:bg-[#fdf6f9]"}`}>
      <span className={`flex size-10 items-center justify-center rounded-full ${side === id ? "bg-[#d9467a] text-white" : "bg-[#fbe3ec] text-[#b8325f]"}`}>{icon}</span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold">{title}
          {!!badge && <span className="rounded-full bg-[#b8325f] px-2 text-[11px] font-bold leading-5 text-white">{badge}</span>}
        </span>
        <span className="block text-[12.5px] text-[color:var(--st-text-2)]">{sub}</span>
      </span>
    </button>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        {tab("offers", <Gift className="size-5" />, "Donor offers", "Items donors want to give")}
        {tab("requests", <HandHelping className="size-5" />, "Donee requests", "Items donees asked for · approve them here", waiting)}
      </div>
      {side === "offers" ? <WhatsAppItemDonationsPanel /> : <DoneeRequests rows={requests} reload={loadRequests} />}
    </div>
  );
}

function DoneeRequests({ rows, reload }: { rows: WhatsAppOpenRequest[]; reload: () => void }) {
  const [show, setShow] = useState<"waiting" | "verified" | "all">("waiting");
  const [open, setOpen] = useState<number | null>(null);
  const shown = rows.filter((r) => show === "all" || (show === "waiting") !== r.verified);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {([["waiting", "Waiting for approval"], ["verified", "Approved · ready to match"], ["all", "All"]] as const).map(([v, l]) => (
          <button key={v} type="button" className="wa-chip" aria-pressed={show === v}
            style={show === v ? { background: "#d9467a", color: "#fff", borderColor: "#d9467a" } : undefined}
            onClick={() => setShow(v)}>
            {l} ({rows.filter((r) => v === "all" || (v === "waiting") !== r.verified).length})
          </button>
        ))}
        <span className="text-[13px] text-[color:var(--st-text-2)]">Approved requests appear in Matching, where you give them an item.</span>
      </div>
      <WhatsAppTable head={["Request", "Needs", "Urgency", "Donee", "Asked", ""]} empty={shown.length === 0}>
        {shown.map((r) => (
          <Fragment key={r.id}>
            <tr className="border-t align-top">
              <td className="px-3 py-2.5"><span className="font-medium">#{r.id} {r.title}</span>
                <p className="text-[12px] text-slate-500">{r.category ?? ""}</p></td>
              <td className="whitespace-nowrap px-3 py-2.5">{r.remaining} of {r.quantity}</td>
              <td className="px-3 py-2.5">{r.urgency ?? "—"}</td>
              <td className="px-3 py-2.5 text-[13px]">{r.doneeName ?? "—"}{r.city && r.city !== "-" ? `, ${r.city}` : ""}
                {r.doneePhone && <p className="font-mono text-[11px] text-slate-500">{waPhone(r.doneePhone)}</p>}</td>
              <td className="whitespace-nowrap px-3 py-2.5">{waWhen(r.createdAt)}</td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {r.verified ? <StatusBadge label="Approved" tone="success" /> : (
                  <Button size="sm" variant={open === r.id ? "default" : "outline"} onClick={() => setOpen(open === r.id ? null : r.id)}>
                    {open === r.id ? "Close" : "Check & approve"}
                  </Button>
                )}
              </td>
            </tr>
            {open === r.id && (
              <tr className="border-t bg-slate-50"><td colSpan={6} className="px-4 py-4">
                <WhatsAppDoneeCheck request={r} onDone={() => { setOpen(null); reload(); }} />
              </td></tr>
            )}
          </Fragment>
        ))}
      </WhatsAppTable>
    </div>
  );
}
