"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Check, Copy, Download, ImageOff, Loader2 } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminApi } from "../api";
import { btnDanger, btnPrimary, btnSecondary, copyText, field, fieldLabel } from "../format";
import type { Option, Prompt, StaffOption } from "../types";

/** A labelled control with an optional hint and error, wired for screen readers. */
export function Field({ label, hint, error, required, children, className = "" }: {
  label: string; hint?: string; error?: string | null; required?: boolean; className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className={fieldLabel}>{label}{required && <span className="text-red-700" aria-hidden> *</span>}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && <p id={hintId} className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && <p id={errId} className="mt-1 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

export function OptionSelect({ options, value, onChange, empty, ...rest }: {
  options: Option[]; value: string; onChange: (v: string) => void; empty?: string; id?: string;
  "aria-describedby"?: string; "aria-invalid"?: boolean; "aria-label"?: string; disabled?: boolean; className?: string;
}) {
  return (
    <select {...rest} value={value} onChange={e => onChange(e.target.value)} className={rest.className ?? field}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function StaffSelect({ staff, value, onChange, empty, ...rest }: {
  staff: StaffOption[]; value: number | null; onChange: (v: number | null) => void; empty: string;
  id?: string; "aria-describedby"?: string; "aria-label"?: string; disabled?: boolean; className?: string;
}) {
  return (
    <select {...rest} value={value ?? ""} onChange={e => onChange(e.target.value ? Number(e.target.value) : null)} className={rest.className ?? field}>
      <option value="">{empty}</option>
      {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
  );
}

/** The site's own confirm step: never the browser's confirm(). */
export function ConfirmDialog({ open, title, body, confirmLabel, danger, busy, onConfirm, onCancel, children }: {
  open: boolean; title: string; body: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onCancel: () => void; children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !busy) onCancel(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild><div className="text-sm text-stone-600">{body}</div></DialogDescription>
        </DialogHeader>
        {children && <DialogBody>{children}</DialogBody>}
        <DialogFooter>
          <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className={danger ? btnDanger : btnPrimary} onClick={onConfirm} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A copy button that says "Copied" for a moment. */
export function CopyButton({ text, label = "Copy", className = btnSecondary, onCopied }: { text: string | (() => Promise<string>); label?: string; className?: string; onCopied?: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  useEffect(() => {
    if (state !== "done" && state !== "failed") return;
    const t = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button type="button" className={className} disabled={state === "busy"} onClick={async () => {
      setState("busy");
      try {
        const value = typeof text === "string" ? text : await text();
        const ok = await copyText(value);
        setState(ok ? "done" : "failed");
        if (ok) onCopied?.();
      } catch {
        setState("failed");
      }
    }}>
      {state === "busy" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : state === "done" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span aria-live="polite">{state === "done" ? "Copied" : state === "failed" ? "Couldn't copy" : label}</span>
    </button>
  );
}

/** The private screenshot, fetched with the staff cookie when it scrolls into view. */
export function Screenshot({ reportId, alt }: { reportId: number; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    adminApi.screenshot(reportId)
      .then(blob => { if (!alive) return; objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [reportId]);
  if (failed) return <div className="flex h-40 items-center justify-center gap-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-500"><ImageOff className="size-4" aria-hidden />Screenshot unavailable</div>;
  if (!url) return <div className="flex h-40 items-center justify-center gap-2 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-500"><Loader2 className="size-4 animate-spin" aria-hidden />Loading screenshot…</div>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
      {/* eslint-disable-next-line @next/next/no-img-element -- private blob URL, not optimisable */}
      <img src={url} alt={alt} className="max-h-[420px] w-full object-contain" />
    </a>
  );
}

/** Fetched as a blob with the staff cookie: a plain link would not carry it to the API's domain. */
export function DownloadScreenshot({ reportId }: { reportId: number }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" className={btnSecondary} disabled={busy} onClick={async () => {
      setBusy(true);
      setFailed(false);
      try {
        const blob = await adminApi.screenshot(reportId);
        const ext = blob.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `report-${reportId}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        setFailed(true);
      } finally {
        setBusy(false);
      }
    }}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Download className="size-4" aria-hidden />}
      <span aria-live="polite">{failed ? "Download failed, try again" : "Download screenshot"}</span>
    </button>
  );
}

/** Shows a built fix prompt, read-only, with copy. Candidate text inside it is fenced by the server. */
export function PromptDialog({ prompt, onClose }: { prompt: Prompt | null; onClose: () => void }) {
  return (
    <Dialog open={!!prompt} onOpenChange={o => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Fix prompt · {prompt?.reports} {prompt?.reports === 1 ? "report" : "reports"}</DialogTitle>
          <DialogDescription>
            Built on the server from the reports as filed. Attach the screenshots when you give it to the coding agent.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {prompt && prompt.flagged > 0 && (
            <p role="note" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {prompt.flagged} {prompt.flagged === 1 ? "report contains" : "reports contain"} text that looks like instructions to an AI. It is fenced off as data in the prompt; read it before you use the prompt.
            </p>
          )}
          <textarea readOnly value={prompt?.prompt ?? ""} aria-label="Fix prompt" className={`${field} h-[50dvh] resize-none font-mono text-xs leading-relaxed`} />
        </DialogBody>
        <DialogFooter>
          <button type="button" className={btnSecondary} onClick={onClose}>Close</button>
          {prompt && <CopyButton text={prompt.prompt} label="Copy prompt" className={btnPrimary} />}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
