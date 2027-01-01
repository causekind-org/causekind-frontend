"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { waMessage, waMessages, waRetry, whatsAppPages, type WhatsAppMessageDetail, type WhatsAppMessageRow } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { GlassCard, StatusBadge } from "@/components/staff/primitives";
import { WhatsAppPager, WhatsAppSelect, WhatsAppTable, waTone, waWhen, waPhone } from "./WhatsAppAdminBits";
import { whatsAppErrorInWords } from "./whatsAppErrors";

/** Everything sent through the outbox: templates, replies, item updates. Super admins can retry a failed one. */
export function WhatsAppMessageLogPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppMessageRow[]>([]);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [detail, setDetail] = useState<WhatsAppMessageDetail | null>(null);

  const load = useCallback(() => {
    waMessages({ status, page }).then((p) => { setRows(p.content); setPages(whatsAppPages(p)); })
      .catch(() => toast.error("Could not load the message log."));
  }, [status, page]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);

  async function retry(id: number) {
    try {
      const r = await waRetry(id);
      toast.success(`Retried: now ${r.status.toLowerCase()}.`);
      load();
      if (detail?.id === id) setDetail(await waMessage(id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not retry.");
    }
  }

  return (
    <div className="space-y-4">
      <WhatsAppSelect label="Status" value={status} onChange={(v) => { setPage(0); setStatus(v); }}
        options={[["", "All"], ["SENT", "Sent"], ["FAILED", "Failed"], ["RETRY", "Retrying"], ["PENDING", "Pending"], ["SKIPPED", "Skipped"]]} />
      <WhatsAppTable head={["When", "To", "What", "Status", "Delivery", "Tries", "Error", ""]} empty={rows.length === 0}>
        {rows.map((m) => (
          <tr key={m.id} className="border-t align-top">
            <td className="px-3 py-2.5 whitespace-nowrap">{waWhen(m.createdAt)}</td>
            <td className="px-3 py-2.5 font-mono text-xs">{waPhone(m.phoneMasked)}</td>
            <td className="px-3 py-2.5">{m.templateName ?? m.kind.toLowerCase()}</td>
            <td className="px-3 py-2.5"><StatusBadge label={m.status} tone={waTone(m.status)} /></td>
            <td className="px-3 py-2.5">{m.deliveryStatus ?? "—"}</td>
            <td className="px-3 py-2.5">{m.attempts}</td>
            <td className="max-w-[280px] px-3 py-2.5 text-xs text-red-700"><span className="line-clamp-3" title={whatsAppErrorInWords(m.error)}>{whatsAppErrorInWords(m.error)}</span></td>
            <td className="space-x-1 px-3 py-2.5 text-right whitespace-nowrap">
              <Button size="sm" variant="ghost" onClick={() => waMessage(m.id).then(setDetail).catch(() => toast.error("Could not open it."))}>View</Button>
              {isSuperAdmin && m.status === "FAILED" && <Button size="sm" variant="outline" onClick={() => retry(m.id)}>Retry</Button>}
            </td>
          </tr>
        ))}
      </WhatsAppTable>
      <WhatsAppPager page={page} pages={pages} onPage={setPage} />

      {detail && (
        <GlassCard solid>
          <div className="flex items-start justify-between">
            <h2 className="text-lg font-semibold">Message #{detail.id} to {waPhone(detail.phone)}</h2>
            <Button size="sm" variant="ghost" onClick={() => setDetail(null)}>Close</Button>
          </div>
          <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Type</dt><dd>{detail.templateName ?? detail.kind}</dd></div>
            <div><dt className="font-semibold">Status</dt><dd>{detail.status} · {detail.deliveryStatus ?? "no delivery report yet"}</dd></div>
            <div><dt className="font-semibold">Next try</dt><dd>{waWhen(detail.nextAttemptAt)}</dd></div>
            <div><dt className="font-semibold">Reason key</dt><dd className="break-all font-mono text-xs">{detail.idempotencyKey}</dd></div>
            {detail.params && <div className="sm:col-span-2"><dt className="font-semibold">Template values</dt><dd className="break-all">{detail.params}</dd></div>}
            {detail.body && <div className="sm:col-span-2"><dt className="font-semibold">Text</dt><dd className="whitespace-pre-wrap">{detail.body}</dd></div>}
            {detail.error && <div className="sm:col-span-2"><dt className="font-semibold">Error</dt><dd className="text-red-700">{whatsAppErrorInWords(detail.error)}</dd></div>}
          </dl>
        </GlassCard>
      )}
    </div>
  );
}
