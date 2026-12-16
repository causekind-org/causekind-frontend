"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { candidateApi, CandidateApiError } from "../api";
import { btnPrimary, btnSecondary, field } from "../format";
import type { MyReport, NewReport, Options, Session } from "../types";
import { Field } from "../admin/controls";

type Errors = Record<string, string>;

/** Browser, OS, device and sizes, read once: shown to the candidate, editable, and sent with the report. */
export function detectDevice() {
  if (typeof window === "undefined") return { browser: "", os: "", deviceType: "DESKTOP", screen: "", viewport: "", clientInfo: "" };
  const ua = navigator.userAgent;
  const browser = /Edg\/(\d+)/.exec(ua)?.[1] ? `Edge ${/Edg\/(\d+)/.exec(ua)![1]}`
    : /OPR\/(\d+)/.exec(ua) ? `Opera ${/OPR\/(\d+)/.exec(ua)![1]}`
    : /SamsungBrowser\/(\d+)/.exec(ua) ? `Samsung Internet ${/SamsungBrowser\/(\d+)/.exec(ua)![1]}`
    : /Firefox\/(\d+)/.exec(ua) ? `Firefox ${/Firefox\/(\d+)/.exec(ua)![1]}`
    : /CriOS\/(\d+)/.exec(ua) ? `Chrome ${/CriOS\/(\d+)/.exec(ua)![1]}`
    : /Chrome\/(\d+)/.exec(ua) ? `Chrome ${/Chrome\/(\d+)/.exec(ua)![1]}`
    : /Version\/(\d+).*Safari/.exec(ua) ? `Safari ${/Version\/(\d+)/.exec(ua)![1]}`
    : "Other browser";
  const os = /Windows NT 10/.test(ua) ? "Windows 10/11" : /Windows/.test(ua) ? "Windows"
    : /Android (\d+)/.exec(ua) ? `Android ${/Android (\d+)/.exec(ua)![1]}`
    : /(iPhone|iPad).*OS (\d+)/.exec(ua) ? `iOS ${/OS (\d+)/.exec(ua)![1]}`
    : /Mac OS X/.test(ua) ? "macOS" : /CrOS/.test(ua) ? "ChromeOS" : /Linux/.test(ua) ? "Linux" : "Other";
  const w = window.innerWidth;
  const touch = navigator.maxTouchPoints > 0;
  const deviceType = /iPad|Tablet/.test(ua) || (touch && w >= 700 && w < 1100) ? "TABLET" : /Mobi|iPhone|Android/.test(ua) ? "MOBILE" : "DESKTOP";
  const info = {
    language: navigator.language,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    pixelRatio: window.devicePixelRatio,
    touch,
    colorScheme: window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  };
  return {
    browser, os, deviceType,
    screen: `${window.screen.width}×${window.screen.height}`,
    viewport: `${w}×${window.innerHeight}`,
    clientInfo: Object.entries(info).map(([k, v]) => `${k}: ${v}`).join("\n"),
  };
}

const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

/** One report: the fields of its mode, a required screenshot, and the device it was found on. */
export function ReportForm({ token, session, options, onFiled, onCancel }: {
  token: string; session: Session; options: Options; onFiled: (r: MyReport) => void; onCancel: () => void;
}) {
  const uiux = session.mode === "UIUX";
  const device = useMemo(() => detectDevice(), []);
  const [v, setV] = useState({
    title: "", category: "", severity: "", priority: "P3", pageUrl: session.targetUrl, description: "", steps: "",
    expectedResult: "", actualResult: "", recommendation: "", heuristic: "", deviceType: device.deviceType,
    environment: [device.browser, device.os, device.viewport].filter(Boolean).join(" · "),
  });
  const [shot, setShot] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const L = options.limits;
  const mb = Math.round(L.screenshotMaxBytes / (1024 * 1024));

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV(prev => ({ ...prev, [k]: e.target.value }));
  const category = options.categories.find(c => c.value === v.category);
  const severity = options.severities.find(s => s.value === v.severity);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!L.screenshotTypes.includes(file.type)) { setErrors(e => ({ ...e, screenshot: "Upload a PNG, JPG or WEBP image." })); return; }
    if (file.size === 0) { setErrors(e => ({ ...e, screenshot: "The selected file is empty." })); return; }
    if (file.size > L.screenshotMaxBytes) { setErrors(e => ({ ...e, screenshot: `The screenshot must be ${mb} MB or smaller.` })); return; }
    setErrors(e => { const next = { ...e }; delete next.screenshot; return next; });
    if (preview) URL.revokeObjectURL(preview);
    setShot(file);
    setPreview(URL.createObjectURL(file));
  };

  const validate = (): Errors => {
    const e: Errors = {};
    if (v.title.trim().length < 5) e.title = "Give the report a short title of at least 5 characters.";
    if (!v.category) e.category = uiux ? "Choose a category." : "Choose a bug type.";
    if (!v.severity) e.severity = "Choose how serious it is.";
    if (!URL_RE.test(v.pageUrl.trim())) e.pageUrl = "Paste the full page address, starting with https://";
    if (v.description.trim().length < 10) e.description = uiux ? "Describe the problem for the user (at least 10 characters)." : "Describe what you found (at least 10 characters).";
    if (!v.expectedResult.trim()) e.expectedResult = uiux ? "Say what you expected to experience." : "Say what you expected.";
    if (!v.actualResult.trim()) e.actualResult = uiux ? "Say what actually happens now." : "Say what actually happened.";
    if (!shot) e.screenshot = "A screenshot is required.";
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setFormError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError(`Please complete: ${Object.keys(e).length} ${Object.keys(e).length === 1 ? "field" : "fields"} marked below.`);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    const report: NewReport = {
      title: v.title.trim(), pageUrl: v.pageUrl.trim(), category: v.category, severity: v.severity, priority: v.priority,
      description: v.description.trim(), steps: v.steps.trim() || undefined, expectedResult: v.expectedResult.trim(),
      actualResult: v.actualResult.trim(), recommendation: uiux ? v.recommendation.trim() || undefined : undefined,
      heuristic: uiux ? v.heuristic || undefined : undefined, deviceType: v.deviceType, environment: v.environment.trim() || undefined,
      browser: device.browser, os: device.os, screen: device.screen, viewport: device.viewport, clientInfo: device.clientInfo,
    };
    setBusy(true);
    try {
      onFiled(await candidateApi.file(token, report, shot!));
    } catch (err) {
      if (err instanceof CandidateApiError && Object.keys(err.fields).length) setErrors(err.fields);
      setFormError(err instanceof Error ? err.message : "We couldn't send the report. Please try again.");
    } finally { setBusy(false); }
  };

  const ta = (k: keyof typeof v, rows: number, max: number) =>
    function TextArea(p: Parameters<Parameters<typeof Field>[0]["children"]>[0]) {
      return <textarea {...p} rows={rows} maxLength={max} value={v[k]} onChange={set(k)} className={field} />;
    };

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border border-stone-200 bg-white p-4 sm:p-6" aria-labelledby="wa-new-report">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="wa-new-report" className="text-lg font-bold">New {uiux ? "issue" : "bug"} report</h2>
          <p className="text-sm text-stone-600">One report per {uiux ? "issue" : "bug"}. Fields marked * are required.</p>
        </div>
        <button type="button" onClick={onCancel} className="rounded-md p-2 text-stone-500 hover:bg-stone-100" aria-label="Close the form"><X className="size-4" aria-hidden /></button>
      </div>
      {formError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError}</p>}

      <Field label="Title" required error={errors.title} hint="A short summary, like a headline.">{p => <input {...p} value={v.title} maxLength={200} onChange={set("title")} className={field} />}</Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={uiux ? "Category" : "Bug type"} required error={errors.category} hint={category?.description ?? undefined}>
          {p => <select {...p} value={v.category} onChange={set("category")} className={field}><option value="">Choose…</option>{options.categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select>}
        </Field>
        <Field label={uiux ? "Impact" : "Critical level"} required error={errors.severity} hint={severity?.description ?? undefined}>
          {p => <select {...p} value={v.severity} onChange={set("severity")} className={field}><option value="">Choose…</option>{options.severities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>}
        </Field>
        <Field label="Priority" required error={errors.priority} hint="P1 is most urgent, P4 can wait.">
          {p => <select {...p} value={v.priority} onChange={set("priority")} className={field}>{options.priorities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>}
        </Field>
        <Field label="Device type" error={errors.deviceType} hint="The device you saw this on.">
          {p => <select {...p} value={v.deviceType} onChange={set("deviceType")} className={field}>{options.devices.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select>}
        </Field>
      </div>

      <Field label={uiux ? "Screen address" : "Page address"} required error={errors.pageUrl} hint="Copy it from the address bar of the page where you saw this.">
        {p => <input {...p} type="url" inputMode="url" value={v.pageUrl} maxLength={1000} onChange={set("pageUrl")} className={field} />}
      </Field>
      <Field label={uiux ? "Problem for the user" : "Description"} required error={errors.description}
        hint={uiux ? "Who is affected, and what does it stop or slow down?" : "What is the problem, and what impact does it have?"}>{ta("description", 4, 5000)}</Field>
      <Field label={uiux ? "How to reach this screen" : "Steps to reproduce"} error={errors.steps}
        hint={uiux ? "Only if the screen is hard to find." : "Numbered steps someone else can follow to see the bug."}>{ta("steps", 4, 5000)}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={uiux ? "Expected experience" : "Expected result"} required error={errors.expectedResult}>{ta("expectedResult", 3, 3000)}</Field>
        <Field label={uiux ? "Current experience" : "Actual result"} required error={errors.actualResult}>{ta("actualResult", 3, 3000)}</Field>
      </div>
      {uiux && (
        <>
          <Field label="Suggested improvement" error={errors.recommendation} hint="Your concrete fix: a layout, wording, flow or component change.">{ta("recommendation", 3, 3000)}</Field>
          <Field label="Usability principle" error={errors.heuristic} hint="Which principle does this break? Optional.">
            {p => <select {...p} value={v.heuristic} onChange={set("heuristic")} className={field}><option value="">Not sure</option>{options.heuristics.map(h => <option key={h.value} value={h.value}>{h.label}</option>)}</select>}
          </Field>
        </>
      )}

      <div>
        <span className="mb-1 block text-xs font-semibold text-stone-700">Screenshot<span className="text-red-700" aria-hidden> *</span></span>
        <input ref={fileRef} type="file" accept={L.screenshotTypes.join(",")} className="sr-only" id="wa-shot" aria-describedby="wa-shot-hint"
          aria-invalid={errors.screenshot ? true : undefined} onChange={e => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        {preview ? (
          <div className="space-y-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
            <img src={preview} alt="Chosen screenshot" className="max-h-64 rounded-lg border border-stone-200 object-contain" />
            <div className="flex gap-2">
              <button type="button" className={btnSecondary} onClick={() => fileRef.current?.click()}>Choose another</button>
              <button type="button" className={btnSecondary} onClick={() => { setShot(null); if (preview) URL.revokeObjectURL(preview); setPreview(null); }}>Remove</button>
            </div>
          </div>
        ) : (
          <label htmlFor="wa-shot" className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-8 text-center text-sm hover:bg-stone-50 ${errors.screenshot ? "border-red-300" : "border-stone-300"}`}>
            <ImagePlus className="size-6 text-stone-400" aria-hidden />
            <span className="font-semibold text-stone-800">Choose a screenshot</span>
          </label>
        )}
        <p id="wa-shot-hint" className="mt-1 text-xs text-stone-500">PNG, JPG or WEBP, up to {mb} MB. Crop out passwords, codes, card numbers and other people&apos;s details.</p>
        {errors.screenshot && <p className="mt-1 text-xs font-medium text-red-700">{errors.screenshot}</p>}
      </div>

      <Field label="Environment" error={errors.environment} hint="Detected from your device. Correct it if it is wrong.">
        {p => <input {...p} value={v.environment} maxLength={300} onChange={set("environment")} className={field} />}
      </Field>
      <p className="text-xs text-stone-500">With each report we record your browser, operating system, device type, screen and window size, language and time zone.</p>

      <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
        <button type="button" className={btnSecondary} onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{busy ? "Sending…" : "Send report"}</button>
      </div>
    </form>
  );
}
