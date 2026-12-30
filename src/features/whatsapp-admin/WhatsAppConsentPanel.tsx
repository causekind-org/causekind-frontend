"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  waConsentCatchUp, waConsents, waWebsiteOptIn, waWebsiteOptInPreview, whatsAppPages, whatsAppTotal,
  type WhatsAppConsentRow, type WhatsAppWebsiteOptInPreview,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/staff/primitives";
import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";
import { WhatsAppPager, WhatsAppSelect, WhatsAppTable, waTone, waWhen, waPhone } from "./WhatsAppAdminBits";

const SOURCE: Record<string, string> = {
  PROFILE: "Website profile", WHATSAPP_START: "Sent START", WHATSAPP_STOP: "Sent STOP", FIRST_MESSAGE: "Wrote to us first", DONATION: "Donated",
  WEBSITE_USER: "Website user, confirmed by the team", SIGNUP: "Box on the register page", DONATION_BOX: "Box on the donation page", DONATION_FORM: "Unticked while donating",
};

/** A saved choice is only ever changed by the person. A super admin can add people who have no choice saved yet. */
export function WhatsAppConsentPanel({ isSuperAdmin = false }: { isSuperAdmin?: boolean }) {
  const [rows, setRows] = useState<WhatsAppConsentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [website, setWebsite] = useState<WhatsAppWebsiteOptInPreview | null>(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(() => {
    waConsents({ status, q, page }).then((p) => { setRows(p.content); setPages(whatsAppPages(p)); setTotal(whatsAppTotal(p)); })
      .catch(() => toast.error("Could not load consent."));
  }, [status, q, page]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);

  async function checkWebsiteUsers() {
    setChecking(true);
    try {
      const p = await waWebsiteOptInPreview();
      if (p.canAdd === 0) toast.success("Every website user with a usable number already has a saved choice.");
      else setWebsite(p);
    } catch {
      toast.error("Could not count the website users.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="space-y-4">
      {website && (
        <WhatsAppConfirmDialog title={`Opt in ${website.canAdd} website users?`}
          message={`Do this only if these people agreed to WhatsApp messages from CauseKind. ${website.unverified} of the ${website.canAdd} numbers were never verified with a code, so some may belong to someone else. They will get campaigns and also updates such as receipts. Left out: ${website.optedOut} who said STOP and ${website.noUsableNumber} without a usable number. ${website.alreadyOptedIn} are already opted in.`}
          reasonLabel="Where and when did they agree? (kept in the audit log)"
          confirmLabel="Yes, they agreed. Opt them in"
          onConfirm={async (note) => { const r = await waWebsiteOptIn(note); toast.success(`${r.optedIn} website users opted in.`); load(); }}
          onClose={() => setWebsite(null)} />
      )}
      {confirm && (
        <WhatsAppConfirmDialog title="Opt in everyone who wrote to us or donated?"
          message="Everyone who ever messaged the bot, donated money or pledged items, and has no saved choice yet, will be marked as opted in. People who said STOP stay opted out. This is safe to repeat."
          confirmLabel="Yes, opt them in"
          onConfirm={async () => { const r = await waConsentCatchUp(); toast.success(`${r.optedIn} numbers opted in.`); load(); }}
          onClose={() => setConfirm(false)} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <WhatsAppSelect label="Status" value={status} onChange={(v) => { setPage(0); setStatus(v); }}
          options={[["", "All"], ["OPTED_IN", "Opted in"], ["OPTED_OUT", "Opted out"]]} />
        <Input className="max-w-xs" inputMode="tel" placeholder="Search phone" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
        <span className="text-sm text-[color:var(--st-text-2)]">{total} numbers</span>
        {isSuperAdmin && (
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setConfirm(true)}>Opt in everyone who wrote to us or donated</Button>
            <Button size="sm" variant="outline" disabled={checking} onClick={checkWebsiteUsers}>Opt in website users who agreed</Button>
          </div>
        )}
      </div>
      <WhatsAppTable head={["Name", "Phone", "Status", "How", "Opted in", "Opted out", "Account"]} empty={rows.length === 0}>
        {rows.map((c) => (
          <tr key={c.id} className="border-t">
            <td className="max-w-52 truncate px-3 py-2.5 font-medium" title={c.name ?? undefined}>{c.name || <span className="font-normal text-[color:var(--st-text-2)]">No name</span>}</td>
            <td className="px-3 py-2.5 font-mono text-xs">{waPhone(c.phone)}</td>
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
