"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  WA_REPORT_REASONS, waReports, waReviewReport, whatsAppPages, whatsAppTotal, type WhatsAppReportRow,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/staff/primitives";
import { WhatsAppPager, WhatsAppSelect, WhatsAppTable, waWhen, waPhone } from "./WhatsAppAdminBits";

const REASON = Object.fromEntries(WA_REPORT_REASONS);

/** Numbers the team reported from the Inbox, with the reason, newest first. */
export function WhatsAppReportsPanel() {
  const [rows, setRows] = useState<WhatsAppReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("OPEN");

  const load = useCallback(() => {
    waReports({ status, page }).then((p) => { setRows(p.content); setPages(whatsAppPages(p)); setTotal(whatsAppTotal(p)); })
      .catch(() => toast.error("Could not load reports."));
  }, [status, page]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);

  async function review(id: number) {
    try {
      await waReviewReport(id);
      toast.success("Marked as reviewed.");
      load();
    } catch {
      toast.error("Could not update the report.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <WhatsAppSelect label="Status" value={status} onChange={(v) => { setPage(0); setStatus(v); }}
          options={[["OPEN", "To review"], ["REVIEWED", "Reviewed"], ["", "All"]]} />
        <span className="text-sm text-[color:var(--st-text-2)]">{total} reports</span>
      </div>
      <WhatsAppTable head={["Phone", "Name", "Reason", "Details", "Reported by", "When", "Status", ""]} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id} className="border-t align-top">
            <td className="px-3 py-2.5 font-mono text-xs">{waPhone(r.phone)}</td>
            <td className="px-3 py-2.5">{r.contactName ?? "—"}</td>
            <td className="px-3 py-2.5 font-medium">{REASON[r.reason] ?? r.reason}</td>
            <td className="max-w-[260px] whitespace-pre-wrap px-3 py-2.5 text-[13px]">{r.note ?? "—"}</td>
            <td className="px-3 py-2.5 text-[13px]">{r.reportedBy}</td>
            <td className="px-3 py-2.5">{waWhen(r.createdAt)}</td>
            <td className="px-3 py-2.5">
              <StatusBadge label={r.status === "OPEN" ? "To review" : "Reviewed"} tone={r.status === "OPEN" ? "waiting" : "success"} />
              {r.reviewedBy && <p className="mt-1 text-[11px] text-slate-500">{r.reviewedBy}, {waWhen(r.reviewedAt)}</p>}
            </td>
            <td className="px-3 py-2.5">
              {r.status === "OPEN" && <Button size="sm" variant="outline" onClick={() => review(r.id)}>Mark reviewed</Button>}
            </td>
          </tr>
        ))}
      </WhatsAppTable>
      <WhatsAppPager page={page} pages={pages} onPage={setPage} />
    </div>
  );
}
