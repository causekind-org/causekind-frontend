"use client";

import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";
import { useWhatsAppAutoRefresh } from "@/features/whatsapp-admin/useWhatsAppAutoRefresh";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, FileText, Images, Loader2, Search, ShieldCheck } from "lucide-react";
import {
  waRegistrationUploads, waRegistrations, waRemoveAccount, waRemoveRegistration, waRejectDonee, waVerifyDonee,
  type WhatsAppRegistrationPage, type WhatsAppRegistrationRow, type WhatsAppUpload,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import { waPhone } from "./WhatsAppAdminBits";

type Who = "ALL" | "DONOR" | "DONEE";

const TYPES: { label: string; value: Who }[] = [
  { label: "All", value: "ALL" },
  { label: "Donors", value: "DONOR" },
  { label: "Donees", value: "DONEE" },
];

/** Status filters, in journey order. Must match WhatsAppRegistrationService on the backend. */
const STATUSES: { value: string; label: string; type: "DONOR" | "DONEE" }[] = [
  { value: "DETAILS_GIVEN", label: "Donor: details given, no account", type: "DONOR" },
  { value: "ACCOUNT_CREATED", label: "Donor: account created", type: "DONOR" },
  { value: "ACCOUNT_LINKED", label: "Donor: website account linked", type: "DONOR" },
  { value: "STARTED", label: "Donee: started, form not filled", type: "DONEE" },
  { value: "NEEDS_VIDEO", label: "Donee: video pending", type: "DONEE" },
  { value: "NEEDS_ID", label: "Donee: ID photo pending", type: "DONEE" },
  { value: "NEEDS_ADDRESS", label: "Donee: address proof pending", type: "DONEE" },
  { value: "NEEDS_SELFIE", label: "Donee: selfie pending", type: "DONEE" },
  { value: "PROFILE_COMPLETE", label: "Donee: waiting for verification", type: "DONEE" },
  { value: "VERIFIED", label: "Donee: verified", type: "DONEE" },
  { value: "NOT_VERIFIED", label: "Donee: not verified", type: "DONEE" },
];

const DONE = new Set(["ACCOUNT_CREATED", "ACCOUNT_LINKED", "VERIFIED"]);
/** Donee accounts the team can check now. */
const TO_CHECK = new Set(["PROFILE_COMPLETE", "NOT_VERIFIED"]);
const field = "h-9 rounded-md border bg-background px-2 text-sm";

/** "8 Dec, 2:38 pm" in IST: short enough to stay on one line. */
function shortIst(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}

function AiBadge({ u }: { u: WhatsAppUpload }) {
  if (u.aiVerified === true) return <Badge className="bg-emerald-600">AI: OK{u.aiConfidence ? ` · ${u.aiConfidence}%` : ""}</Badge>;
  if (u.aiVerified === false) return <Badge variant="destructive">AI: rejected</Badge>;
  return <Badge variant="secondary">Team review</Badge>;
}

/** Every photo and video one person sent, grouped (documents, item photos, chat). */
export function WhatsAppUploads({ phone, userId }: { phone: string | null; userId: number | null }) {
  const [items, setItems] = useState<WhatsAppUpload[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    waRegistrationUploads(phone, userId)
      .then((r) => { if (alive) setItems(r); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : "Could not load the uploads."); });
    return () => { alive = false; };
  }, [phone, userId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!items) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading uploads…</p>;
  if (items.length === 0) return <p className="text-sm text-muted-foreground">No photos or videos from this person yet.</p>;

  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.filter((i) => i.group === g).map((u, idx) => (
              <figure key={`${g}-${idx}`} className="overflow-hidden rounded-lg border bg-background">
                <div className="flex h-40 items-center justify-center bg-muted/40">
                  {!u.url ? (
                    <span className="px-2 text-center text-xs text-muted-foreground">Hidden (flagged unsafe)</span>
                  ) : u.kind === "video" ? (
                    <video src={u.url} controls preload="auto" playsInline className="h-full w-full object-contain" />
                  ) : u.kind === "image" ? (
                    <a href={u.url} target="_blank" rel="noopener noreferrer" className="h-full w-full">
                      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
                      <img src={u.url} alt={u.label} className="h-full w-full object-cover" />
                    </a>
                  ) : (
                    <a href={u.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-sm text-primary">
                      <FileText className="size-4" /> Open file
                    </a>
                  )}
                </div>
                <figcaption className="space-y-1 p-2 text-xs">
                  <div className="font-medium">{u.label}</div>
                  <div className="text-muted-foreground">{shortIst(u.at)}</div>
                  {g === "Donee documents" && <AiBadge u={u} />}
                  {u.aiNote && g !== "Donee documents" && <div className="text-muted-foreground">{u.aiNote}</div>}
                  {u.aiNote && g === "Donee documents" && u.aiVerified === false && (
                    <div className="line-clamp-3 text-muted-foreground" title={u.aiNote}>{u.aiNote}</div>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

type ToDelete = { userId: number | null; phone: string | null; name: string };

/** WhatsApp admin → Registrations: donors and donees who signed up on WhatsApp, filtered by type and step. */
export function WhatsAppRegistrationsPanel() {
  const [type, setType] = useState<Who>("ALL");
  const [status, setStatus] = useState("ALL");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WhatsAppRegistrationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ToDelete | null>(null);

  const load = useCallback((quiet?: boolean) => {
    if (!quiet) setLoading(true);
    setError(null);
    waRegistrations(type, status, query, page)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load registrations."))
      .finally(() => setLoading(false));
  }, [type, status, query, page]);

  useEffect(() => load(), [load]);
  useWhatsAppAutoRefresh(() => load(true));

  async function remove({ userId, phone }: ToDelete) {
    if (userId != null) await waRemoveAccount(userId);
    else await waRemoveRegistration(phone!);
    toast.success("Deleted.");
    load();
  }

  const statuses = STATUSES.filter((s) => type === "ALL" || s.type === type);
  const counts = data?.counts ?? {};

  return (
    <div className="space-y-4">
      {toDelete && (
        <WhatsAppConfirmDialog
          title={`Delete ${toDelete.name}?`}
          message={`${toDelete.userId == null ? "Their WhatsApp record" : "Their CauseKind account and WhatsApp record"}${
            toDelete.phone ? ` (${waPhone(toDelete.phone)})` : ""} will be removed, with their chat, progress, items, requests and matches. This cannot be undone.`}
          confirmLabel="Yes, delete" onConfirm={() => remove(toDelete)} onClose={() => setToDelete(null)} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg border p-1">
          {TYPES.map((t) => (
            <Button key={t.value} size="sm" variant={type === t.value ? "default" : "ghost"}
              onClick={() => { setType(t.value); setStatus("ALL"); setPage(0); }}>
              {t.label}
            </Button>
          ))}
        </div>
        <select aria-label="Filter by step" className={`${field} min-w-64`} value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(0); }}>
          <option value="ALL">Any step</option>
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>{s.label} ({counts[s.value] ?? 0})</option>
          ))}
        </select>
        <form className="ml-auto flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQuery(q); setPage(0); }}>
          <input aria-label="Search registrations" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Name, phone, email or city" className={`${field} w-60`} />
          <Button size="sm" variant="outline" type="submit" className="h-9" aria-label="Search"><Search className="size-4" /></Button>
        </form>
      </div>

      {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && data && data.content.length === 0 && <p className="text-sm text-muted-foreground">No registrations here.</p>}

      {!loading && !error && data && data.content.length > 0 && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[860px] table-fixed text-sm">
            <colgroup>
              <col className="w-[34%]" /><col className="w-[9%]" /><col className="w-[19%]" />
              <col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[14%]" />
            </colgroup>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Person</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Registered</th>
                <th className="px-3 py-2 font-medium">Last active</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {data.content.map((r) => {
                const key = `${r.type}-${r.userId ?? r.phone}`;
                const isOpen = open === key;
                return (
                  <Fragment key={key}>
                    <tr className={`cursor-pointer border-t align-top hover:bg-muted/30 ${isOpen ? "bg-muted/30" : ""}`}
                      onClick={() => setOpen(isOpen ? null : key)} title="Click to see photos and documents">
                      <td className="px-3 py-2.5">
                        <div className="truncate font-medium">{r.name ?? "Not given yet"}</div>
                        <div className="truncate text-xs text-muted-foreground">{r.phone ? waPhone(r.phone) : "—"}{r.city ? ` · ${r.city}` : ""}</div>
                        {r.email && <div className="truncate text-xs text-muted-foreground" title={r.email}>{r.email}</div>}
                        {r.userId && <div className="text-xs text-muted-foreground">Account #{r.userId}</div>}
                      </td>
                      <td className="px-3 py-2.5"><Badge variant="outline">{r.type === "DONOR" ? "Donor" : "Donee"}</Badge></td>
                      <td className="px-3 py-2.5">
                        <Badge variant={DONE.has(r.status) ? "default" : "secondary"} className="whitespace-normal text-left">{r.statusLabel}</Badge>
                        {r.currentStep && <div className="mt-1 text-xs text-muted-foreground">Now: {r.currentStep}</div>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">{shortIst(r.registeredAt)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs">{shortIst(r.lastActiveAt)}</td>
                      <td className="space-y-1.5 px-3 py-2.5 text-right">
                        {r.type === "DONEE" && r.userId != null && TO_CHECK.has(r.status) && (
                          <Button size="sm" className="w-full" onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : key); }}>
                            <ShieldCheck className="size-3.5" /> Check &amp; verify
                          </Button>
                        )}
                        <Button size="sm" variant={isOpen ? "default" : "outline"} onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : key); }}>
                          <Images className="size-3.5" /> Uploads {isOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </Button>
                        {(r.userId != null || r.phone) && (
                          <Button size="sm" variant="outline" className="text-red-700"
                            onClick={(e) => { e.stopPropagation(); setToDelete({ userId: r.userId, phone: r.phone, name: r.name ?? "this person" }); }}>
                            Delete
                          </Button>
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="border-t bg-muted/20">
                        <td colSpan={6} className="space-y-4 px-3 py-3">
                          <WhatsAppUploads phone={r.phone} userId={r.userId} />
                          {r.type === "DONEE" && r.userId != null && TO_CHECK.has(r.status) && (
                            <DoneeAccountCheck userId={r.userId} name={r.name} onDone={() => { setOpen(null); load(); }} />
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page + 1} of {data.totalPages} · {data.totalElements} people</span>
          <Button size="sm" variant="outline" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}

const NOTICE: Record<string, string> = {
  SENT: "They were told on WhatsApp.",
  WINDOW_CLOSED: "Saved. Not messaged: their 24-hour WhatsApp window is closed. They will see it when they write next.",
  NO_PHONE: "Saved. Not messaged: no WhatsApp number on the account.",
  FAILED: "Saved, but the WhatsApp message could not be sent.",
};

/** Verify a WhatsApp donee's account after looking at the uploads above (owner, 2026-12-09). */
function DoneeAccountCheck({ userId, name, onDone }: { userId: number; name: string | null; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [again, setAgain] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function decide(verify: boolean) {
    setBusy(true);
    try {
      const r = verify ? await waVerifyDonee(userId) : await waRejectDonee(userId, reason.trim(), again);
      toast.success(`${verify ? "Account verified." : "Marked as not verified."} ${NOTICE[r.notice] ?? ""}`);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-[#d9467a]/30 bg-white p-3">
      <div className="text-sm">
        <p className="font-semibold">Verify {name ?? "this donee"}&apos;s account</p>
        <p className="text-[13px] text-muted-foreground">
          Check the intro video, ID, address proof and selfie above. Once verified, they get a WhatsApp message and can
          request an item or raise a fundraiser.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
        <span className="text-muted-foreground">If not verified, ask them to send again:</span>
        {([["VIDEO", "Video"], ["ID", "PAN / ID"], ["ADDRESS", "Address proof"], ["SELFIE", "Selfie"]] as const).map(([code, label]) => (
          <label key={code} className="flex items-center gap-1.5">
            <input type="checkbox" checked={again.includes(code)}
              onChange={(e) => setAgain((v) => (e.target.checked ? [...v, code] : v.filter((x) => x !== code)))} />
            {label}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy} onClick={() => decide(true)}><ShieldCheck className="size-4" /> Verify account</Button>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason if not verified (sent to them)"
          className="h-9 min-w-[240px] flex-1 rounded-md border px-2 text-sm" />
        <Button variant="destructive" disabled={busy || !reason.trim()} onClick={() => decide(false)}>Not verified</Button>
      </div>
    </div>
  );
}
