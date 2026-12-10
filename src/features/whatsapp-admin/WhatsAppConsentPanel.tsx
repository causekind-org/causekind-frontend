"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { waConsents, whatsAppPages, whatsAppTotal, type WhatsAppConsentRow } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/staff/primitives";
import { WhatsAppPager, WhatsAppSelect, WhatsAppTable, waTone, waWhen } from "./WhatsAppAdminBits";

const SOURCE: Record<string, string> = {
  PROFILE: "Website profile", WHATSAPP_START: "Sent START", WHATSAPP_STOP: "Sent STOP",
};

/** Read-only: only the person can change their choice (website toggle, or STOP / START on WhatsApp). */
export function WhatsAppConsentPanel() {
  const [rows, setRows] = useState<WhatsAppConsentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(() => {
    waConsents({ status, q, page }).then((p) => { setRows(p.content); setPages(whatsAppPages(p)); setTotal(whatsAppTotal(p)); })
      .catch(() => toast.error("Could not load consent."));
  }, [status, q, page]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <WhatsAppSelect label="Status" value={status} onChange={(v) => { setPage(0); setStatus(v); }}
          options={[["", "All"], ["OPTED_IN", "Opted in"], ["OPTED_OUT", "Opted out"]]} />
        <Input className="max-w-xs" inputMode="tel" placeholder="Search phone" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        <span className="text-sm text-[color:var(--st-text-2)]">{total} numbers</span>
      </div>
      <WhatsAppTable head={["Phone", "Status", "How", "Opted in", "Opted out", "Account"]} empty={rows.length === 0}>
        {rows.map((c) => (
          <tr key={c.id} className="border-t">
            <td className="px-3 py-2.5 font-mono text-xs">+{c.phone}</td>
            <td className="px-3 py-2.5"><StatusBadge label={c.status === "OPTED_IN" ? "Opted in" : "Opted out"} tone={waTone(c.status)} /></td>
            <td className="px-3 py-2.5">{SOURCE[c.source] ?? c.source}</td>
            <td className="px-3 py-2.5">{waWhen(c.optedInAt)}</td>
            <td className="px-3 py-2.5">{waWhen(c.optedOutAt)}</td>
            <td className="px-3 py-2.5">{c.userId ? `User #${c.userId}` : "No account"}</td>
          </tr>
        ))}
      </WhatsAppTable>
      <WhatsAppPager page={page} pages={pages} onPage={setPage} />
    </div>
  );
}
