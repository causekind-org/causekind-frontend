"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { waTemplates, type WhatsAppTemplateStats } from "@/lib/api";
import { WhatsAppTable } from "./WhatsAppAdminBits";
import { WhatsAppMetaTemplates } from "./WhatsAppMetaTemplates";
import { WhatsAppTemplateTest } from "./WhatsAppTemplateTest";

/** Templates at Meta (see, create, delete) and then a test send, then delivery counts of the ones CauseKind sends. */
export function WhatsAppTemplatesPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppTemplateStats[]>([]);

  useEffect(() => {
    waTemplates().then(setRows).catch(() => toast.error("Could not load templates."));
  }, []);

  return (
    <div className="space-y-6">
      <WhatsAppMetaTemplates isSuperAdmin={isSuperAdmin} />
      {isSuperAdmin && <WhatsAppTemplateTest />}

      <div className="border-t pt-6"><h2 className="text-lg font-semibold">Sent by CauseKind: counts and test</h2><p className="text-sm text-[color:var(--st-text-2)]">How the templates our bot sends are doing.</p></div>
      <WhatsAppTable head={["Template", "Values", "Sent", "Delivered", "Read", "Failed", "Waiting", "Skipped"]} empty={rows.length === 0}>
        {rows.map((t) => (
          <tr key={t.name} className="border-t">
            <td className="px-3 py-2.5 font-mono text-xs">{t.name}</td>
            <td className="px-3 py-2.5">{t.paramCount}</td>
            <td className="px-3 py-2.5">{t.sent}</td>
            <td className="px-3 py-2.5">{t.delivered}</td>
            <td className="px-3 py-2.5">{t.read}</td>
            <td className={`px-3 py-2.5 ${t.failed ? "font-semibold text-red-700" : ""}`}>{t.failed}</td>
            <td className="px-3 py-2.5">{t.queued}</td>
            <td className="px-3 py-2.5">{t.skipped}</td>
          </tr>
        ))}
      </WhatsAppTable>
      <p className="text-xs text-[color:var(--st-text-2)]">These numbers count only messages sent from this website. Meta counts every message sent from our WhatsApp account, for the dates chosen there, so the two can differ. Phone codes are counted for the last 90 days.</p>
      <p className="text-xs text-[color:var(--st-text-2)]">Skipped usually means the person has not opted in, or WhatsApp is switched off.</p>
    </div>
  );
}
