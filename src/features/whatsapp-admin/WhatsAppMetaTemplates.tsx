"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "@/lib/toast";
import {
  waCreateTemplate, waDeleteTemplate, waMetaTemplates, waUploadCampaignImage, type WhatsAppMetaTemplate, type WhatsAppTemplateDraft,
} from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardTitle, GlassCard } from "@/components/staff/primitives";
import { WhatsAppConfirmDialog } from "./WhatsAppConfirmDialog";

const EMPTY: WhatsAppTemplateDraft = { name: "", category: "MARKETING", language: "en", header: "", body: "", bodyExamples: [], footer: "", headerImageKey: "", buttons: [] };

const STATUS_LABEL: Record<string, [string, "default" | "secondary" | "destructive"]> = {
  APPROVED: ["Approved", "default"], PENDING: ["In review at Meta", "secondary"], REJECTED: ["Rejected", "destructive"],
  PAUSED: ["Paused by Meta", "destructive"], DISABLED: ["Disabled by Meta", "destructive"], IN_APPEAL: ["In appeal", "secondary"],
};

const area = "w-full rounded-md border bg-background px-3 py-2 text-sm";

/** How many {{n}} blanks the text has. */
function blanks(text: string) {
  return new Set([...text.matchAll(/\{\{(\d+)\}\}/g)].map((m) => m[1])).size;
}

/** Templates at Meta, live: see their status, create a new text template, delete one we do not send ourselves. */
export function WhatsAppMetaTemplates({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [rows, setRows] = useState<WhatsAppMetaTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<WhatsAppTemplateDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<WhatsAppMetaTemplate | null>(null);

  const load = useCallback(() => {
    setError(null);
    waMetaTemplates().then(setRows).catch((e) => { setRows([]); setError(e instanceof Error ? e.message : "Could not load templates from Meta."); });
  }, []);
  useEffect(load, [load]);

  const set = (patch: Partial<WhatsAppTemplateDraft>) => setForm((f) => (f ? { ...f, ...patch } : f));

  function onBody(body: string) {
    const n = blanks(body);
    setForm((f) => f && { ...f, body, bodyExamples: Array.from({ length: n }, (_, i) => f.bodyExamples[i] ?? "") });
  }

  async function submit() {
    if (!form) return;
    setBusy(true);
    try {
      const r = await waCreateTemplate(form);
      toast.success(`Sent to Meta (${r.status === "PENDING" ? "now in review, usually minutes to a day" : r.status}).`);
      setForm(null);
      setPreview(null);
      load();
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Could not create the template.");
    } finally {
      setBusy(false);
    }
  }

  const copy = (t: WhatsAppMetaTemplate) => { setPreview(null); setForm({
    ...EMPTY, name: `${t.name}_v2`, category: t.category === "UTILITY" ? "UTILITY" : "MARKETING", language: t.language,
    header: t.header && !t.header.startsWith("[") ? t.header : "", body: t.body ?? "", footer: t.footer ?? "",
    bodyExamples: Array.from({ length: blanks(t.body ?? "") }, () => ""),
  }); };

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
          {isSuperAdmin && <Button size="sm" onClick={() => setForm({ ...EMPTY })}><Plus className="size-3.5" /> New template</Button>}
        </div>
      </div>

      {error && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {rows === null && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Asking Meta…</p>}
      {rows && rows.length === 0 && !error && <p className="text-sm text-muted-foreground">No templates found.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {rows?.map((t) => {
          const [label, tone] = STATUS_LABEL[t.status] ?? [t.status, "secondary" as const];
          return (
            <GlassCard key={`${t.name}-${t.language}`} solid>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold">{t.name}</span>
                <Badge variant={tone}>{label}</Badge>
                <Badge variant="secondary">{t.category === "MARKETING" ? "Marketing" : t.category === "UTILITY" ? "Utility" : t.category}</Badge>
                <span className="text-xs text-muted-foreground">{t.language}</span>
                {t.usedByCode && <Badge variant="secondary">Used by CauseKind</Badge>}
              </div>
              {t.header && <p className="mt-2 text-sm font-semibold">{t.header}</p>}
              <p className="mt-1 whitespace-pre-wrap text-sm">{t.body}</p>
              {t.footer && <p className="mt-1 text-xs text-muted-foreground">{t.footer}</p>}
              {t.buttons.length > 0 && <p className="mt-2 text-xs">Buttons: {t.buttons.join(" · ")}</p>}
              {t.rejectedReason && t.rejectedReason !== "NONE" && t.status === "REJECTED" && (
                <p className="mt-2 text-xs text-red-700">Reason from Meta: {t.rejectedReason.replace(/_/g, " ").toLowerCase()}</p>
              )}
              {isSuperAdmin && (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => copy(t)}>Use as a copy</Button>
                  {!t.usedByCode && <Button size="sm" variant="outline" className="text-red-700" onClick={() => setToDelete(t)}>Delete</Button>}
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>

      {form && (
        <GlassCard solid>
          <CardTitle title="New template" description="Text only for now. Use {{1}}, {{2}} for values like a name." />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm font-medium">Name
              <Input value={form.name} placeholder="thank_you_note" onChange={(e) => set({ name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })} />
            </label>
            <label className="space-y-1 text-sm font-medium">Type
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                <option value="MARKETING">Marketing (offers, appeals, news)</option>
                <option value="UTILITY">Utility (updates about something they did)</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">Language
              <Input value={form.language} onChange={(e) => set({ language: e.target.value })} />
            </label>
          </div>
          <label className="mt-3 block space-y-1 text-sm font-medium">Header text (optional)
            <Input value={form.header} maxLength={60} disabled={!!form.headerImageKey} onChange={(e) => set({ header: e.target.value })} />
          </label>
          <div className="mt-3 space-y-2 text-sm">
            <p className="font-medium">Or a picture on top (JPG or PNG, up to 5 MB). Meta looks at this sample picture when it reviews the template.</p>
            <input type="file" accept="image/jpeg,image/png" disabled={busy || !!form.header} onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setBusy(true);
              try {
                set({ headerImageKey: await waUploadCampaignImage(f) });
                setPreview(URL.createObjectURL(f));
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Could not upload the picture.");
              } finally { setBusy(false); }
            }} />
            {preview && form.headerImageKey && /* eslint-disable-next-line @next/next/no-img-element */ <img src={preview} alt="Sample picture" className="max-h-40 rounded-md border" />}
            {form.headerImageKey && <Button size="sm" variant="ghost" onClick={() => { set({ headerImageKey: "" }); setPreview(null); }}>Remove picture</Button>}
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
                <select className="h-9 rounded-md border bg-background px-2 text-sm" value={b.type}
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
            <Button disabled={busy || !form.name || !form.body.trim() || form.bodyExamples.some((x) => !x.trim())} onClick={submit}>
              {busy && <Loader2 className="size-4 animate-spin" />} Send to Meta for approval
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setForm(null)}>Cancel</Button>
          </div>
        </GlassCard>
      )}
    </div>
  );
}
