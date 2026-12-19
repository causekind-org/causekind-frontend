"use client";

import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { useCallback, useEffect, useState } from "react";
import { useEntityUpdates } from "@/hooks/useEntityUpdates";
import { toast } from "@/lib/toast";
import {
  invalidateRequestCache, waItem, waItems, waUpdateItem, whatsAppPages,
  type WhatsAppItemDetail, type WhatsAppItemSummary,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GlassCard, StatusBadge } from "@/components/staff/primitives";
import { SourceLabel, WhatsAppPager, WhatsAppSelect, WhatsAppTable, waTone, waWhen, waPhone } from "./WhatsAppAdminBits";

const STATUSES = ["NEW", "CONTACTED", "ACCEPTED", "RECEIVED", "REJECTED", "CLOSED"];
const NOTIFY: Record<string, string> = {
  QUEUED: "The donor was told on WhatsApp.",
  WEBSITE: "The donor was told on the website and by email.",
  NOT_SENT_WINDOW_CLOSED: "Saved. The donor was not messaged: their 24-hour window is closed.",
};

/** "Donate an item" offers from WhatsApp, and website items given to CauseKind: review, note, and move through statuses. */
export function WhatsAppItemDonationsPanel({ inventoryOnly = false }: {
  /** In the main admin: only items given to the CauseKind centre. */
  inventoryOnly?: boolean;
}) {
  const choice = inventoryOnly ? "INVENTORY" : "";
  const [rows, setRows] = useState<WhatsAppItemSummary[]>([]);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState(""); // website items start as ACCEPTED, so "NEW" would hide them
  const [source, setSource] = useState("");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<WhatsAppItemDetail | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    waItems({ status, q, source, choice, page })
      .then((p) => { setRows(p.content); setPages(whatsAppPages(p)); })
      .catch(() => toast.error("Could not load item donations."));
  }, [status, q, source, choice, page]);
  useEffect(load, [load]);
  useWhatsAppAutoRefresh(load);
  useEntityUpdates(["INVENTORY_MATCH", "LISTING"], () => { invalidateRequestCache(); load(); });

  function openItem(id: number) {
    waItem(id).then((d) => { setDetail(d); setNote(d.adminNote ?? ""); }).catch(() => toast.error("Could not open it."));
  }

  async function save(newStatus?: string) {
    if (!detail) return;
    setBusy(true);
    try {
      const r = await waUpdateItem(detail.id, { status: newStatus, adminNote: note });
      setDetail(r.item);
      toast.success(NOTIFY[r.donorNotification] ?? "Saved.");
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <WhatsAppSelect label="Status" value={status} onChange={(v) => { setPage(0); setStatus(v); }}
          options={[["", "All statuses"], ...STATUSES.map((s) => [s, s] as [string, string])]} />
        <WhatsAppSelect label="From" value={source} onChange={(v) => { setPage(0); setSource(v); }}
          options={[["", "Website and WhatsApp"], ["WEBSITE", "Website"], ["WHATSAPP", "WhatsApp"]]} />
        <Input className="max-w-xs" placeholder="Search phone, name or item" value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
      </div>

      <WhatsAppTable head={["Item", "Donor", "Phone", "Qty", "Condition", ...(inventoryOnly ? [] : ["Donor chose"]), "Status", "Received"]} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id} className="cursor-pointer border-t hover:bg-slate-50" onClick={() => openItem(r.id)}>
            <td className="px-3 py-2.5"><span className="font-medium">{r.itemName}</span><SourceLabel source={r.source} /></td>
            <td className="px-3 py-2.5">{r.donorName}</td>
            <td className="px-3 py-2.5 font-mono text-xs">{r.phoneMasked ? waPhone(r.phoneMasked) : "—"}</td>
            <td className="px-3 py-2.5">{r.quantity}</td>
            <td className="px-3 py-2.5">{r.condition.replaceAll("_", " ").toLowerCase()}</td>
            {!inventoryOnly && <td className="px-3 py-2.5 whitespace-nowrap">{r.handoverChoice === "INVENTORY" ? "🏬 Send to CauseKind" : "🤝 Give directly"}</td>}
            <td className="px-3 py-2.5"><StatusBadge label={r.status} tone={waTone(r.status)} /></td>
            <td className="px-3 py-2.5">{waWhen(r.createdAt)}</td>
          </tr>
        ))}
      </WhatsAppTable>
      <WhatsAppPager page={page} pages={pages} onPage={setPage} />

      {detail && (
        <GlassCard solid>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">{detail.itemName} × {detail.quantity}<SourceLabel source={detail.source} /></h2>
              <p className="text-sm text-[color:var(--st-text-2)]">
                {detail.donorName} · {detail.phone ? waPhone(detail.phone) : "no phone"} · {detail.donorEmail}{detail.donorCity ? ` · ${detail.donorCity}` : ""}
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setDetail(null)}>Close</Button>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold">Condition</dt><dd>{detail.condition.replaceAll("_", " ").toLowerCase()}</dd></div>
            <div><dt className="font-semibold">Donor chose</dt><dd>{detail.handoverChoice === "INVENTORY" ? `${inventoryOnly ? "" : "🏬 "}Send to CauseKind inventory (we ship it to the donee after you mark it Received)` : "🤝 Give directly (the donor hands it over; match it in Matching → Donor gives directly)"}</dd></div>
            <div className="sm:col-span-2"><dt className="font-semibold">Description</dt><dd>{detail.description || "—"}</dd></div>
            <div><dt className="font-semibold">Last handled by</dt><dd>{detail.handledBy || "—"}</dd></div>
            {detail.source !== "WEBSITE" && <div><dt className="font-semibold">WhatsApp window</dt><dd>{detail.windowOpen ? `open until ${waWhen(detail.windowClosesAt)}` : "closed"}</dd></div>}
          </dl>
          {detail.photoUrls.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {detail.photoUrls.map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="Item photo" className="size-28 rounded-lg border object-cover" />
                </a>
              ))}
            </div>
          )}
          <label className="mt-4 block space-y-1 text-sm font-medium">Internal note
            <Textarea rows={3} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm">Status: <StatusBadge label={detail.status} tone={waTone(detail.status)} /></span>
            {STATUSES.filter((s) => s !== detail.status).map((s) => (
              <Button key={s} size="sm" variant="outline" disabled={busy} onClick={() => save(s)}>Mark {s.toLowerCase()}</Button>
            ))}
            <Button size="sm" disabled={busy} onClick={() => save()}>Save note</Button>
          </div>
          <p className="mt-2 text-xs text-[color:var(--st-text-2)]">{detail.source === "WEBSITE"
            ? "Received, rejected and closed also tell the donor on the website and by email."
            : "Accepted, received and rejected also tell the donor on WhatsApp, if their 24-hour window is open."}</p>
        </GlassCard>
      )}
    </div>
  );
}
