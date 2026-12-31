"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { waTemplates, waTestSend, type WhatsAppTemplateStats } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardTitle, GlassCard } from "@/components/staff/primitives";
import { WhatsAppSelect, WhatsAppTable, waPhone } from "./WhatsAppAdminBits";
import { WhatsAppMetaTemplates } from "./WhatsAppMetaTemplates";

/** Sent by itself when someone asks for a phone code, so it cannot be sent as a test. */
const LOGIN_CODE = "verify_phone_code";

/** Templates at Meta (see, create, delete) and then a test send, then delivery counts of the ones CauseKind sends. */
export function WhatsAppTemplatesPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppTemplateStats[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [params, setParams] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    waTemplates().then((t) => { setRows(t); if (t[0]) { setName(t[0].name); setParams(Array(t[0].paramCount).fill("")); } })
      .catch(() => toast.error("Could not load templates."));
  }, []);

  const chosen = rows.find((r) => r.name === name);

  async function send() {
    setBusy(true);
    try {
      await waTestSend(name, phone, params);
      toast.success("Test queued. Check the Message log for the result.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <WhatsAppMetaTemplates isSuperAdmin={isSuperAdmin} />
      {isSuperAdmin && chosen && (
        <GlassCard solid>
          <CardTitle title="Send a test" description="Goes through the outbox like a real message. The number must have opted in, and be on the test list while test mode is on." />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Template
              <div><WhatsAppSelect label="Template" value={name}
                onChange={(v) => { setName(v); setParams(Array(rows.find((r) => r.name === v)?.paramCount ?? 0).fill("")); }}
                options={rows.filter((r) => r.name !== LOGIN_CODE).map((r) => [r.name, r.name])} /></div>
            </label>
            <label className="space-y-1 text-sm font-medium">WhatsApp number (10 digits)
              <Input inputMode="tel" placeholder="9876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            {params.map((p, i) => (
              <label key={i} className="space-y-1 text-sm font-medium">Value {`{{${i + 1}}}`}
                <Input value={p} maxLength={200} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
          </div>
          <Button className="mt-4" disabled={busy || phone.replace(/\D/g, "").length < 10 || params.some((p) => !p.trim())} onClick={send}>
            Send test
          </Button>
        </GlassCard>
      )}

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
