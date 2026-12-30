"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, Loader2, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waCreateTemplate, waDeleteTemplate, waEditTemplate, waMetaTemplates, waUploadCampaignImage, type WhatsAppMetaTemplate, type WhatsAppTemplateDraft,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardTitle, GlassCard } from "@/components/staff/primitives";
import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";
import { WhatsAppPictureInput } from "./WhatsAppPictureInput";
import { WhatsAppTemplatePreview, type WhatsAppPreviewMedia } from "./WhatsAppTemplatePreview";

const EMPTY: WhatsAppTemplateDraft = { name: "", category: "MARKETING", language: "en", header: "", body: "", bodyExamples: [], footer: "", headerImageKey: "", buttons: [] };

const STATUS_LABEL: Record<string, [string, "default" | "secondary" | "destructive"]> = {
  APPROVED: ["Approved", "default"], PENDING: ["In review", "secondary"], REJECTED: ["Rejected", "destructive"],
  PAUSED: ["Paused by Meta", "destructive"], DISABLED: ["Disabled by Meta", "destructive"], IN_APPEAL: ["In appeal", "secondary"],
};

const area = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const select = "h-9 rounded-md border bg-background px-2 text-sm";
const PAGE = 10;

/** How many {{n}} blanks the text has. */
function blanks(text: string) {
  return new Set([...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
}

/** What kind of file is on top, from its name (chosen here) or Meta's "[image]" (already there). */
function mediaKind(name: string | null | undefined): WhatsAppPreviewMedia["kind"] {
  return /\.mp4$|\[video\]/i.test(name ?? "") ? "video" : /\.pdf$|\[document\]/i.test(name ?? "") ? "document" : "image";
}

/** Templates at Meta, live: filter them, open one to read it, create a new one (form on top), delete one we do not send ourselves. */
export function WhatsAppMetaTemplates({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppMetaTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<WhatsAppTemplateDraft | null>(null);
  /** Set while an existing template is being changed. */
  const [editing, setEditing] = useState<{ id: string; name: string; hadImage: boolean; ours: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toDelete, setToDelete] = useState<WhatsAppMetaTemplate | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [kind, setKind] = useState("ALL");
  const [whose, setWhose] = useState("ALL");
  const sig = [q, status, kind, whose].join("|");
  const [paging, setPaging] = useState({ sig: "", n: PAGE });
  const shown = paging.sig === sig ? paging.n : PAGE; // a new filter starts again from the first 10
  const [openKey, setOpenKey] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    waMetaTemplates().then(setRows).catch((e) => { setRows([]); setError(e instanceof Error ? e.message : "Could not load templates from Meta."); });
  }, []);
  useEffect(load, [load]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter((t) =>
      (status === "ALL" || t.status === status) &&
      (kind === "ALL" || t.category === kind) &&
      (whose === "ALL" || (whose === "OURS" ? t.usedByCode : !t.usedByCode)) &&
      (!needle || t.name.toLowerCase().includes(needle) || (t.body ?? "").toLowerCase().includes(needle)));
  }, [rows, q, status, kind, whose]);

  const set = (patch: Partial<WhatsAppTemplateDraft>) => setForm((f) => (f ? { ...f, ...patch } : f));

  function closeForm() { setForm(null); setEditing(null); setPreview(null); setFileName(null); }

  function onBody(body: string) {
    const n = blanks(body);
    setForm((f) => f && { ...f, body, bodyExamples: Array.from({ length: n }, (_, i) => f.bodyExamples[i] ?? "") });
  }

  async function pickPicture(file: File) {
    setUploading(true);
    try {
      const key = await waUploadCampaignImage(file);
      set({ headerImageKey: key });
      setPreview(file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
      setFileName(file.name);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not upload the file.");
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!form) return;
    setBusy(true);
    try {
      const r = editing ? await waEditTemplate(editing.id, form) : await waCreateTemplate(form);
      toast.success(`Sent to Meta (${r.status === "PENDING" ? "now in review, usually minutes to a day" : r.status}).`);
      closeForm();
      load();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Could not create the template.");
    } finally {
      setBusy(false);
    }
  }

  const edit = (t: WhatsAppMetaTemplate) => {
    if (!t.id) { toast.error("Meta did not give this template an id. Refresh and try again."); return; }
    setPreview(null);
    setFileName(null);
    setEditing({ id: t.id, name: t.name, hadImage: !!t.header?.startsWith("["), ours: t.usedByCode });
    setForm({
      ...EMPTY, name: t.name, category: t.category, language: t.language,
      header: t.header && !t.header.startsWith("[") ? t.header : "", body: t.body ?? "", footer: t.footer ?? "",
      bodyExamples: Array.from({ length: blanks(t.body ?? "") }, (_, i) => t.bodyExamples[i] ?? ""),
      buttons: t.buttonDetails.map((b) => ({ type: b.type, text: b.text, url: b.url ?? undefined, phone: b.phone ?? undefined })),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copy = (t: WhatsAppMetaTemplate) => {
    setEditing(null);
    setPreview(null);
    setFileName(null);
    setForm({
      ...EMPTY, name: `${t.name}_v2`, category: t.category === "UTILITY" ? "UTILITY" : "MARKETING", language: t.language,
      header: t.header && !t.header.startsWith("[") ? t.header : "", body: t.body ?? "", footer: t.footer ?? "",
      bodyExamples: Array.from({ length: blanks(t.body ?? "") }, () => ""),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const visible = filtered.slice(0, shown);

  return (
    <div className="space-y-4">
      {toDelete && (
        <WhatsAppConfirmDialog title={`Delete ${toDelete.name}?`}
          message="It is removed at Meta for every language and cannot be sent again. Campaigns that use it will stop working."
          confirmLabel="Yes, delete" onConfirm={async () => { await waDeleteTemplate(toDelete.name); toast.success("Deleted at Meta."); load(); }}
          onClose={() => setToDelete(null)} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Templates at Meta</h2>
          <p className="text-sm text-[color:var(--st-text-2)]">Live from our WhatsApp Business Account. Meta decides if a new template is approved.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => { setRows(null); load(); }}><RefreshCw className="size-3.5" /> Refresh</Button>
          {isSuperAdmin && !form && <Button size="sm" onClick={() => { setEditing(null); setForm({ ...EMPTY }); }}><Plus className="size-3.5" /> New template</Button>}
        </div>
      </div>

      {form && (
        <GlassCard solid>
          <CardTitle title={editing ? `Edit ${editing.name}` : "New template"}
            description={editing ? "Change the text and send it back to Meta. It goes into review again. Name, language and type cannot change." : "Use {{1}}, {{2}} for values like a name. Meta reviews it before it can be used."} />
          {editing?.ours && <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">CauseKind&apos;s bot sends this template. Keep the same number of {"{{values}}"}, or it cannot be saved. While Meta reviews it, check in WhatsApp Manager whether the old text keeps sending.</p>}
          {editing?.hadImage && !form.headerImageKey && <p className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">This template has a picture, video or PDF on top. Choose the file again so Meta can review it.</p>}
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="min-w-0">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1 text-sm font-medium">Name
                  <Input value={form.name} disabled={!!editing} placeholder="thank_you_note" onChange={(e) => set({ name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} />
                </label>
                <label className="space-y-1 text-sm font-medium">Type
                  <select className={`${select} w-full`} value={form.category} disabled={!!editing} onChange={(e) => set({ category: e.target.value })}>
                    <option value="MARKETING">Marketing (offers, appeals, news)</option>
                    <option value="UTILITY">Utility (updates about something they did)</option>
                  </select>
                </label>
                <label className="space-y-1 text-sm font-medium">Language
                  <Input value={form.language} disabled={!!editing} onChange={(e) => set({ language: e.target.value })} />
                </label>
              </div>
              <div className="mt-3 grid gap-3 lg:grid-cols-2 xl:grid-cols-1">
                <label className="block space-y-1 text-sm font-medium">Header text (optional)
                  <Input value={form.header} maxLength={60} disabled={!!form.headerImageKey} placeholder="A short title on top"
                    onChange={(e) => set({ header: e.target.value })} />
                </label>
                <WhatsAppPictureInput label="Or a picture, video or PDF on top (optional)" hint="JPG or PNG up to 5 MB, MP4 video or PDF up to 10 MB. Meta reviews this as the sample."
                  uploaded={!!form.headerImageKey} previewUrl={preview} fileName={fileName} busy={uploading} disabled={!!form.header.trim()}
                  onPick={pickPicture} onClear={() => { set({ headerImageKey: "" }); setPreview(null); setFileName(null); }} />
              </div>
              <label className="mt-3 block space-y-1 text-sm font-medium">Message
                <textarea className={area} rows={5} maxLength={1024} value={form.body} onChange={(e) => onBody(e.target.value)}
                  placeholder="Hi {{1}}, thank you for helping with {{2}}. Together we are changing lives." />
              </label>
              {form.bodyExamples.length > 0 && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {form.bodyExamples.map((v, i) => (
                    <label key={i} className="space-y-1 text-sm font-medium">Example for {`{{${i + 1}}}`}
                      <Input value={v} onChange={(e) => set({ bodyExamples: form.bodyExamples.map((x, j) => (j === i ? e.target.value : x)) })} />
                    </label>
                  ))}
                </div>
              )}
              <label className="mt-3 block space-y-1 text-sm font-medium">Small footer (optional)
                <Input value={form.footer} maxLength={60} placeholder="Reply STOP to opt out" onChange={(e) => set({ footer: e.target.value })} />
              </label>

              <div className="mt-3 space-y-2">
                <p className="text-sm font-medium">Buttons (optional, up to 3; do not mix quick replies with link or call buttons)</p>
                {form.buttons.map((b, i) => (
                  <div key={i} className="flex flex-wrap gap-2">
                    <select className={select} value={b.type}
                      onChange={(e) => set({ buttons: form.buttons.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)) })}>
                      <option value="QUICK_REPLY">Quick reply</option><option value="URL">Link</option><option value="PHONE_NUMBER">Call</option>
                    </select>
                    <Input className="w-44" maxLength={25} placeholder="Label" value={b.text}
                      onChange={(e) => set({ buttons: form.buttons.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
                    {b.type === "URL" && <Input className="min-w-[14rem] flex-1" placeholder="https://www.causekind.com/…" value={b.url ?? ""}
                      onChange={(e) => set({ buttons: form.buttons.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />}
                    {b.type === "PHONE_NUMBER" && <Input className="w-48" placeholder="+919876543210" value={b.phone ?? ""}
                      onChange={(e) => set({ buttons: form.buttons.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)) })} />}
                    <Button size="sm" variant="ghost" onClick={() => set({ buttons: form.buttons.filter((_, j) => j !== i) })}>Remove</Button>
                  </div>
                ))}
                {form.buttons.length < 3 && (
                  <Button size="sm" variant="outline" onClick={() => set({ buttons: [...form.buttons, { type: "QUICK_REPLY", text: "" }] })}>Add a button</Button>
                )}
              </div>

              <div className="mt-4 flex gap-2">
                <Button disabled={busy || uploading || !form.name || !form.body.trim() || form.bodyExamples.some((x) => !x.trim()) || (!!editing?.hadImage && !form.headerImageKey)} onClick={submit}>
                  {busy && <Loader2 className="size-4 animate-spin" />} {editing ? "Send changes for approval" : "Send to Meta for approval"}
                </Button>
                <Button variant="outline" disabled={busy} onClick={closeForm}>Cancel</Button>
              </div>
            </div>
            <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
              <WhatsAppTemplatePreview header={form.header} body={form.body} examples={form.bodyExamples} footer={form.footer} buttons={form.buttons}
                media={form.headerImageKey ? { kind: mediaKind(fileName), url: preview, name: fileName } : null} />
            </div>
          </div>
        </GlassCard>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search by name or words in the message" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={select} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ALL">Any status</option><option value="APPROVED">Approved</option><option value="PENDING">In review</option>
          <option value="REJECTED">Rejected</option><option value="PAUSED">Paused</option>
        </select>
        <select className={select} aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="ALL">Any type</option><option value="MARKETING">Marketing</option><option value="UTILITY">Utility</option>
        </select>
        <select className={select} aria-label="Whose" value={whose} onChange={(e) => setWhose(e.target.value)}>
          <option value="ALL">All templates</option><option value="OURS">Used by CauseKind</option><option value="OTHER">Others (campaigns)</option>
        </select>
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {rows === null && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Asking Meta…</p>}
      {rows && rows.length > 0 && <p className="text-xs text-muted-foreground">Showing {visible.length} of {filtered.length}{filtered.length !== rows.length ? ` (${rows.length} in total)` : ""}. Click a row to read it.</p>}
      {rows && filtered.length === 0 && !error && <p className="text-sm text-muted-foreground">{rows.length === 0 ? "No templates found." : "No template matches these filters."}</p>}

      {visible.length > 0 && (
        <div className="divide-y overflow-hidden rounded-xl border bg-background">
          {visible.map((t) => {
            const key = `${t.name}-${t.language}`;
            const [label, tone] = STATUS_LABEL[t.status] ?? [t.status, "secondary" as const];
            const open = openKey === key;
            return (
              <div key={key}>
                <button type="button" aria-expanded={open} onClick={() => setOpenKey(open ? null : key)}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-muted/40">
                  <span className="min-w-0 flex-1 truncate font-mono text-xs font-semibold">{t.name}</span>
                  <Badge variant={tone}>{label}</Badge>
                  <span className="w-20 text-xs text-muted-foreground">{t.category === "MARKETING" ? "Marketing" : t.category === "UTILITY" ? "Utility" : t.category}</span>
                  <span className="w-8 text-xs text-muted-foreground">{t.language}</span>
                  {t.usedByCode && <Badge variant="secondary">Ours</Badge>}
                  <ChevronDown className={`size-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
                {open && (
                  <div className="space-y-1 bg-muted/20 px-3 pb-3 pt-1">
                    <div className="max-w-sm py-1">
                      <WhatsAppTemplatePreview header={t.header?.startsWith("[") ? null : t.header} body={t.body ?? ""} examples={t.bodyExamples}
                        footer={t.footer} buttons={t.buttonDetails} media={t.header?.startsWith("[") ? { kind: mediaKind(t.header) } : null} />
                    </div>
                    {t.status === "REJECTED" && t.rejectedReason && t.rejectedReason !== "NONE" && (
                      <p className="text-xs text-red-700">Reason from Meta: {t.rejectedReason.replace(/_/g, " ").toLowerCase()}</p>
                    )}
                    {isSuperAdmin && (
                      <div className="flex gap-2 pt-2">
                        {["APPROVED", "REJECTED", "PAUSED"].includes(t.status) && <Button size="sm" onClick={() => edit(t)}>Edit</Button>}
                        <Button size="sm" variant="outline" onClick={() => copy(t)}>Use as a copy</Button>
                        {!t.usedByCode && <Button size="sm" variant="outline" className="text-red-700" onClick={() => setToDelete(t)}>Delete</Button>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {filtered.length > shown && (
        <Button variant="outline" size="sm" onClick={() => setPaging({ sig, n: shown + PAGE })}>Show 10 more</Button>
      )}
    </div>
  );
}
