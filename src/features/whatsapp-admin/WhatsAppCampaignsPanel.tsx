"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waApproveCampaign, waCampaignAction, waCampaignAudiences, waCampaignCauses, type WhatsAppCause, waCampaignDetail, waCampaignPeople, waCampaigns, waCreateCampaign,
  waDeleteCampaign, waMetaTemplates, waSavedCampaignPeople, waTestCampaign, waUploadCampaignImage,
  type WhatsAppCampaign, type WhatsAppCampaignDetail, type WhatsAppCampaignDraft, type WhatsAppMetaTemplate,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardTitle, GlassCard } from "@/components/staff/primitives";
import { WhatsAppCampaignPeople } from "./WhatsAppCampaignPeople";
import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";
import { whatsAppErrorInWords } from "./whatsAppErrors";
import { WhatsAppPictureInput } from "./WhatsAppPictureInput";
import { waPhone } from "./WhatsAppAdminBits";
import { WhatsAppCampaignValue, whatsAppNameBackup, whatsAppNameValue } from "./WhatsAppCampaignValue";

/** "[video]" → "Video" for labels. */
export const mediaWord = (h: string) => (h === "[video]" ? "Video" : h === "[document]" ? "PDF" : "Picture");

const STATUS: Record<string, [string, "default" | "secondary" | "destructive"]> = {
  DRAFT: ["Draft", "secondary"], SCHEDULED: ["Scheduled", "secondary"], RUNNING: ["Sending", "default"],
  PAUSED: ["Paused", "destructive"], DONE: ["Finished", "default"], CANCELLED: ["Cancelled", "secondary"],
};
const AUDIENCE: Record<string, string> = {
  DONORS: "Donors", DONEES: "Donees", NGOS: "NGO partners", ALL: "Everyone who agreed", CAUSE: "Donors of one cause", CUSTOM: "My own list of numbers",
};
const EMPTY: WhatsAppCampaignDraft = {
  name: "", templateName: "", language: "en", audience: "DONORS", customPhones: "", params: [],
  dailyLimit: 250, gapSeconds: 60, windowStart: "09:00", windowEnd: "20:00", headerImageKey: "",
};

/** The backup word a campaign uses, or null when it uses no names. */
const backupOf = (params: string[]) => params.map(whatsAppNameBackup).find((b) => b !== null) ?? null;

export function blanks(text: string | null) {
  return new Set([...(text ?? "").matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
}
/** One value per blank; a blank right after a greeting starts as the person's name. */
function startValues(body: string) {
  return Array.from({ length: blanks(body) }, (_, i) =>
    new RegExp(`(hi|hello|hey|dear|namaste|नमस्ते|नमस्कार|प्रिय)[\\s,*_]*\\{\\{${i + 1}\\}\\}`, "i").test(body) ? whatsAppNameValue("friend") : "");
}
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");

/** Campaigns: one Meta-approved template to people who agreed. Draft, then a test, then a super admin approves. */
export function WhatsAppCampaignsPanel({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppCampaign[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<WhatsAppCampaignDraft | null>(null);
  const [templates, setTemplates] = useState<WhatsAppMetaTemplate[]>([]);
  const [counts, setCounts] = useState<{ donors: number; donees: number; ngos: number; all: number } | null>(null);
  const [causes, setCauses] = useState<WhatsAppCause[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<WhatsAppCampaignDetail | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [when_, setWhen] = useState("");
  const [dialog, setDialog] = useState<{ title: string; message: string; label: string; run: () => Promise<unknown> } | null>(null);

  const load = useCallback(() => {
    waCampaigns().then((r) => { setRows(r); setError(null); })
      .catch((e) => { setRows([]); setError(e instanceof Error ? e.message : "Could not load campaigns."); });
  }, []);
  useEffect(load, [load]);

  // Keep the numbers fresh while something is sending.
  const live = rows?.some((c) => c.status === "RUNNING" || c.status === "SCHEDULED") ?? false;
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => { load(); if (open) waCampaignDetail(open.campaign.id).then(setOpen).catch(() => {}); }, 15000);
    return () => clearInterval(t);
  }, [live, load, open]);

  async function startNew() {
    setForm({ ...EMPTY });
    try {
      const [t, a, k] = await Promise.all([waMetaTemplates(), waCampaignAudiences(), waCampaignCauses()]);
      setTemplates(t.filter((x) => x.status === "APPROVED"));
      setCounts(a);
      setCauses(k);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load templates from Meta.");
      setForm(null);
    }
  }

  const chosen = templates.find((t) => t.name === form?.templateName && t.language === form?.language);

  function pick(key: string) {
    const t = templates.find((x) => `${x.name}|${x.language}` === key);
    if (!form) return;
    setForm({ ...form, templateName: t?.name ?? "", language: t?.language ?? "en", headerImageKey: "", params: startValues(t?.body ?? "") });
    setPreview(null);
    setFileName(null);
  }

  async function run<T>(fn: () => Promise<T>, ok?: (r: T) => string) {
    setBusy(true);
    try {
      const r = await fn();
      if (ok) toast.success(ok(r));
      load();
      return r;
    } catch (e) {
      toast.error(e instanceof Error && e.message ? whatsAppErrorInWords(e.message) : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!form) return;
    const c = await run(() => waCreateCampaign(form), () => "Saved as a draft. Nothing is sent yet.");
    if (c) { setForm(null); const d = await waCampaignDetail(c.id); setOpen(d); }
  }

  async function refreshOpen(id: number) { setOpen(await waCampaignDetail(id)); }

  const audienceCount = (a: string) => (!counts ? "" : a === "DONORS" ? ` (${counts.donors})` : a === "DONEES" ? ` (${counts.donees})` : a === "NGOS" ? ` (${counts.ngos})` : a === "ALL" ? ` (${counts.all})` : "");
  const c = open?.campaign;

  return (
    <div className="space-y-4">
      {dialog && (
        <WhatsAppConfirmDialog title={dialog.title} message={dialog.message} confirmLabel={dialog.label}
          onConfirm={dialog.run} onClose={() => setDialog(null)} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-[color:var(--st-text-2)]">
          Only people who said yes to WhatsApp messages can receive a campaign, and they can leave any time by replying STOP.
          Messages go out slowly (one a minute by default), only between 9 am and 8 pm India time, and nobody gets two campaigns in 7 days.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setRows(null); load(); }}><RefreshCw className="size-3.5" /> Refresh</Button>
          {isSuperAdmin && <Button size="sm" onClick={startNew}><Plus className="size-3.5" /> New campaign</Button>}
        </div>
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {rows === null && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading…</p>}
      {rows && rows.length === 0 && !error && !form && <p className="text-sm text-muted-foreground">No campaigns yet.</p>}

      {form && (
        <GlassCard solid>
          <CardTitle title="New campaign" description="Saved as a draft first. You send a test, then approve." />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium sm:col-span-2">Name (only for you)
              <Input value={form.name} maxLength={120} placeholder="Winter blanket drive" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="space-y-1 text-sm font-medium">Template (approved ones only)
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={chosen ? `${chosen.name}|${chosen.language}` : ""} onChange={(e) => pick(e.target.value)}>
                <option value="">Choose…</option>
                {templates.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.category === "MARKETING" ? "marketing" : "utility"})</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">Who gets it
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value, customPhones: "" })}>
                {Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{v}{audienceCount(k)}</option>)}
              </select>
            </label>
          </div>
          {chosen && (
            <div className="mt-3 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="whitespace-pre-wrap">{chosen.body}</p>
              {chosen.footer && <p className="mt-1 text-xs text-muted-foreground">{chosen.footer}</p>}
              {chosen.category === "MARKETING" && !`${chosen.footer ?? ""} ${chosen.buttons.join(" ")}`.toLowerCase().includes("stop") && (
                <p className="mt-2 text-xs text-amber-700">Tip: marketing messages should tell people how to leave, for example a footer &quot;Reply STOP to opt out&quot;.</p>
              )}
            </div>
          )}
          {chosen?.header?.startsWith("[") && (
            <div className="mt-3">
              <WhatsAppPictureInput label={`${mediaWord(chosen.header)} on top of the message`}
                hint={chosen.header === "[video]" ? "MP4 video, up to 10 MB. Required for this template." : chosen.header === "[document]" ? "PDF, up to 10 MB. Required for this template." : "JPG or PNG, up to 5 MB. Required for this template."}
                accept={chosen.header === "[video]" ? "video/mp4" : chosen.header === "[document]" ? "application/pdf" : "image/jpeg,image/png"}
                uploaded={!!form.headerImageKey} previewUrl={preview} fileName={fileName} busy={busy}
                onPick={async (f) => {
                  setBusy(true);
                  try {
                    const key = await waUploadCampaignImage(f);
                    setForm((x) => (x ? { ...x, headerImageKey: key } : x));
                    setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
                    setFileName(f.name);
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Could not upload the file.");
                  } finally { setBusy(false); }
                }}
                onClear={() => { setForm((x) => (x ? { ...x, headerImageKey: "" } : x)); setPreview(null); setFileName(null); }} />
            </div>
          )}
          {form.params.length > 0 && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {form.params.map((v, i) => (
                <WhatsAppCampaignValue key={i} number={i + 1} value={v}
                  onChange={(value) => setForm({ ...form, params: form.params.map((x, j) => (j === i ? value : x)) })} />
              ))}
            </div>
          )}
          {form.audience === "CAUSE" && (
            <label className="mt-3 block space-y-1 text-sm font-medium">Which cause?
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.customPhones}
                onChange={(e) => setForm({ ...form, customPhones: e.target.value })}>
                <option value="">Choose a cause</option>
                {causes.map((c) => <option key={c.ref} value={c.ref}>{c.kind}: {c.title} ({c.donations} {c.donations === 1 ? "donation" : "donations"}, {c.status.toLowerCase().replace(/_/g, " ")})</option>)}
              </select>
              <span className="block text-xs font-normal text-muted-foreground">
                Everyone who gave to this cause gets it. They are opted in by donating; anyone who sent STOP is left out.
              </span>
            </label>
          )}
          {form.audience === "CUSTOM" && (
            <label className="mt-3 block space-y-1 text-sm font-medium">Numbers, one per line (only those who agreed will get it)
              <textarea className="w-full rounded-md border bg-background px-3 py-2 text-sm" rows={4} value={form.customPhones}
                onChange={(e) => setForm({ ...form, customPhones: e.target.value })} placeholder={"9876543210\n9876543211"} />
            </label>
          )}
          <WhatsAppCampaignPeople key={`${form.audience}|${form.customPhones}`} backup={backupOf(form.params)} cause={form.audience === "CAUSE"}
            disabled={(form.audience === "CUSTOM" || form.audience === "CAUSE") && !form.customPhones.trim()}
            load={() => waCampaignPeople(form.audience, form.customPhones)} />
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <label className="space-y-1 text-sm font-medium">From
              <Input type="time" value={form.windowStart} onChange={(e) => setForm({ ...form, windowStart: e.target.value })} />
            </label>
            <label className="space-y-1 text-sm font-medium">Until
              <Input type="time" value={form.windowEnd} onChange={(e) => setForm({ ...form, windowEnd: e.target.value })} />
            </label>
            <label className="space-y-1 text-sm font-medium">Seconds between messages
              <Input type="number" min={20} max={900} value={form.gapSeconds} onChange={(e) => setForm({ ...form, gapSeconds: Number(e.target.value) })} />
            </label>
            <label className="space-y-1 text-sm font-medium">Most per day
              <Input type="number" min={1} max={250} value={form.dailyLimit} onChange={(e) => setForm({ ...form, dailyLimit: Number(e.target.value) })} />
            </label>
          </div>
          <div className="mt-4 flex gap-2">
            <Button disabled={busy || !form.name.trim() || !chosen || (!!chosen.header?.startsWith("[") && !form.headerImageKey) || form.params.some((p) => !p.trim() || whatsAppNameBackup(p)?.trim() === "") || ((form.audience === "CUSTOM" || form.audience === "CAUSE") && !form.customPhones.trim())} onClick={save}>
              {busy && <Loader2 className="size-4 animate-spin" />} Save draft
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </GlassCard>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {rows?.map((r) => {
          const [label, tone] = STATUS[r.status] ?? [r.status, "secondary" as const];
          return (
            <GlassCard key={r.id} solid>
              <button type="button" className="w-full text-left" onClick={() => { setWhen(""); setTestPhone(""); refreshOpen(r.id); }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.name}</span>
                  <Badge variant={tone}>{label}</Badge>
                  <span className="font-mono text-xs text-muted-foreground">{r.templateName}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{AUDIENCE[r.audience] ?? r.audience}{r.causeTitle ? `: ${r.causeTitle}` : ""} · {r.total} numbers</p>
                {r.total > 0 && (
                  <p className="mt-2 text-sm">
                    Sent {r.sent} · Delivered {r.delivered} · Read {r.read}
                    {r.failed > 0 && <span className="font-semibold text-red-700"> · Failed {r.failed}</span>}
                    {r.skipped > 0 && <span> · Skipped {r.skipped}</span>}
                    {r.queued > 0 && <span> · Waiting {r.queued}</span>}
                  </p>
                )}
                {r.pauseReason && r.status === "PAUSED" && <p className="mt-1 text-xs text-red-700">{r.pauseReason}</p>}
              </button>
            </GlassCard>
          );
        })}
      </div>

      {c && open && (
        <GlassCard solid>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle title={c.name} description={`${c.templateName} · ${AUDIENCE[c.audience] ?? c.audience}${c.causeTitle ? `: ${c.causeTitle}` : ""} · ${c.windowStart} to ${c.windowEnd} India time · one every ${c.gapSeconds}s · up to ${c.dailyLimit} a day`} />
            <Button size="sm" variant="ghost" onClick={() => setOpen(null)}>Close</Button>
          </div>
          {c.hasImage && <p className="text-sm">Has a picture, video or PDF on top.</p>}
          {c.params.length > 0 && <p className="text-sm">Values: {c.params.map((p) => (whatsAppNameBackup(p) === null ? p : `each person's name (or "${whatsAppNameBackup(p)}")`)).join(" · ")}</p>}
          {open.nameless != null && open.reach != null && (
            <p className="mt-1 text-sm font-medium">
              {open.nameless === 0 ? `We have a name for all ${open.reach} people.`
                : `${open.nameless} of ${open.reach} people have no name we can use, so they get the backup word.`}
            </p>
          )}
          {c.status === "DRAFT" && <WhatsAppCampaignPeople key={c.id} backup={backupOf(c.params)} cause={c.audience === "CAUSE"} load={() => waSavedCampaignPeople(c.id)} />}
          {c.scheduledAt && c.status === "SCHEDULED" && <p className="text-sm">Starts {when(c.scheduledAt)}. It begins within about half an hour of that time.</p>}
          {c.pauseReason && c.status === "PAUSED" && <p className="text-sm font-medium text-red-700">{c.pauseReason}</p>}

          {isSuperAdmin && c.status === "DRAFT" && (
            <div className="mt-3 space-y-3 rounded-md border p-3">
              <p className="text-sm font-medium">1. Send a test to someone who agreed {c.testSentAt && <span className="text-green-700">· test sent {when(c.testSentAt)}</span>}</p>
              <div className="flex flex-wrap gap-2">
                <Input className="w-56" inputMode="tel" placeholder="9876543210" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} />
                <Button size="sm" variant="outline" disabled={busy || testPhone.replace(/\D/g, "").length < 10}
                  onClick={async () => { await run(() => waTestCampaign(c.id, testPhone), () => "Test sent. Check your phone."); refreshOpen(c.id); }}>Send test</Button>
              </div>
              <p className="text-sm font-medium">2. Approve and start</p>
              <div className="flex flex-wrap items-center gap-2">
                <Input className="w-60" type="datetime-local" value={when_} onChange={(e) => setWhen(e.target.value)} />
                <span className="text-xs text-muted-foreground">Leave empty to start now.</span>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy || !c.testSentAt}
                  onClick={() => setDialog({
                    title: "Approve this campaign?",
                    message: `Real people will get "${c.templateName}" on WhatsApp${when_ ? ` from ${new Date(when_).toLocaleString("en-IN")}` : " starting now"}. You can pause or cancel any time.`,
                    label: "Yes, approve and start",
                    run: async () => {
                      const r = await waApproveCampaign(c.id, when_ ? new Date(when_).toISOString() : null);
                      toast.success(`Approved for ${r.queued} numbers${r.excluded ? ` (${r.excluded} left out: sent a campaign in the last 7 days or test list)` : ""}.`);
                      load(); refreshOpen(c.id);
                    },
                  })}>Approve</Button>
                <Button size="sm" variant="outline" className="text-red-700" disabled={busy}
                  onClick={() => setDialog({ title: "Delete this draft?", message: "Nothing was sent. The draft is removed.", label: "Delete",
                    run: async () => { await waDeleteCampaign(c.id); setOpen(null); load(); } })}>Delete draft</Button>
              </div>
            </div>
          )}

          {isSuperAdmin && (c.status === "RUNNING" || c.status === "SCHEDULED") && (
            <Button className="mt-3" size="sm" variant="outline" disabled={busy}
              onClick={async () => { await run(() => waCampaignAction(c.id, "pause"), () => "Paused."); refreshOpen(c.id); }}>Pause</Button>
          )}
          {isSuperAdmin && c.status === "PAUSED" && (
            <Button className="mt-3" size="sm" disabled={busy}
              onClick={async () => { await run(() => waCampaignAction(c.id, "resume"), () => "Resumed."); refreshOpen(c.id); }}>Resume</Button>
          )}
          {isSuperAdmin && ["RUNNING", "SCHEDULED", "PAUSED"].includes(c.status) && (
            <Button className="ml-2 mt-3 text-red-700" size="sm" variant="outline" disabled={busy}
              onClick={() => setDialog({ title: "Cancel this campaign?", message: "Numbers that have not received it yet will be skipped. What was already sent stays sent.", label: "Yes, cancel",
                run: async () => { await waCampaignAction(c.id, "cancel"); load(); refreshOpen(c.id); } })}>Cancel campaign</Button>
          )}

          {open.recipients.length > 0 && (
            <div className="mt-4 max-h-80 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs"><tr><th className="px-3 py-2">Name</th><th className="px-3 py-2">Number</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Note</th></tr></thead>
                <tbody>
                  {open.recipients.map((r, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-1.5">{r.name ?? <span className="text-muted-foreground">No name</span>}</td>
                      <td className="px-3 py-1.5 font-mono text-xs">{waPhone(r.phoneMasked)}</td>
                      <td className="px-3 py-1.5">{r.deliveryStatus === "failed" ? "Failed" : r.deliveryStatus === "read" ? "Read" : r.deliveryStatus === "delivered" ? "Delivered" : r.status === "SENT" ? "Sent" : r.status === "QUEUED" || r.status === "SENDING" ? "Waiting" : r.status === "FAILED" ? "Failed" : "Skipped"}</td>
                      <td className="px-3 py-1.5 text-xs">{when(r.sentAt)}</td>
                      <td className="px-3 py-1.5 text-xs text-muted-foreground">{whatsAppErrorInWords(r.error)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {c.total > open.recipients.length && <p className="px-3 py-2 text-xs text-muted-foreground">Showing the first {open.recipients.length} of {c.total}.</p>}
            </div>
          )}
        </GlassCard>
      )}
    </div>
  );
}
