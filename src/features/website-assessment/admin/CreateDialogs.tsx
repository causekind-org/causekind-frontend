"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/lib/toast";
import { ApiError } from "@/lib/api";
import { adminApi } from "../api";
import { btnPrimary, btnSecondary, errorMessage, field } from "../format";
import type { CampaignRow, Mode, Options } from "../types";
import { CopyButton, Field, StaffSelect } from "./controls";

type Errors = Record<string, string>;

function fieldErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return {};
  const list = (e.data as { fieldErrors?: { field?: string; message?: string }[] } | undefined)?.fieldErrors ?? [];
  return Object.fromEntries(list.filter(f => f.field && f.message).map(f => [f.field as string, f.message as string]));
}

const isUrl = (v: string) => /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(v.trim());
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
const clampInt = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)));

/** "New assessment": one candidate, one private link. */
export function NewAssessmentDialog({ open, mode, options, defaultUrl, onClose, onCreated }: {
  open: boolean; mode: Mode; options: Options; defaultUrl: string; onClose: () => void; onCreated: (id: number) => void;
}) {
  const m = options.modes.find(x => x.value === mode)!;
  const L = options.limits;
  const [title, setTitle] = useState(m.defaultTitle);
  const [url, setUrl] = useState(defaultUrl);
  const [staff, setStaff] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [reviewer, setReviewer] = useState<number | null>(null);
  const [days, setDays] = useState(String(L.defaultDays));
  const [maxReports, setMaxReports] = useState(String(L.defaultReports));
  const [instructions, setInstructions] = useState(m.defaultInstructions);
  const [sendEmail, setSendEmail] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ id: number; link: string; emailed: boolean } | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(m.defaultTitle); setUrl(defaultUrl); setStaff(null); setName(""); setEmail(""); setPhone(""); setReviewer(null);
    setDays(String(L.defaultDays)); setMaxReports(String(L.defaultReports)); setInstructions(m.defaultInstructions);
    setSendEmail(false); setErrors({}); setCreated(null);
  }, [open, m, defaultUrl, L.defaultDays, L.defaultReports]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (!title.trim()) errs.title = "Give the assessment a title.";
    if (!isUrl(url)) errs.targetUrl = "Enter the full address, starting with https://";
    if (name.trim().length < 2) errs.candidateName = "Enter the candidate's name.";
    if (email.trim() && !isEmail(email)) errs.candidateEmail = "Enter a valid email address.";
    if (sendEmail && !email.trim()) errs.candidateEmail = "Add an email address to send the link.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = await adminApi.invite({
        mode, title: title.trim(), targetUrl: url.trim(), candidateName: name.trim(), candidateEmail: email.trim() || undefined,
        candidatePhone: phone.trim() || undefined, staffUserId: staff, reviewerUserId: reviewer, instructions: instructions.trim(),
        days: clampInt(days, 1, L.maxDays), maxReports: clampInt(maxReports, 1, L.maxReports), sendEmail,
      });
      setCreated({ id: res.detail.row.id, link: res.link.link, emailed: res.link.emailed });
      onCreated(res.detail.row.id);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(err, "We couldn't create the assessment."));
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New {m.label} assessment</DialogTitle>
          <DialogDescription>Creates one candidate&apos;s private link. You can copy it now or later from their details.</DialogDescription>
        </DialogHeader>
        {created ? (
          <>
            <DialogBody className="space-y-3">
              <p className="text-sm text-stone-700">The assessment is ready.{created.emailed ? " The link was emailed to the candidate." : sendEmail ? " The email could not be sent; share the link yourself." : ""}</p>
              <div className="break-all rounded-lg border border-stone-200 bg-stone-50 p-3 font-mono text-xs text-stone-800">{created.link}</div>
              <p className="text-xs text-stone-500">Anyone with this link can file reports as this candidate. Share it only with them.</p>
            </DialogBody>
            <DialogFooter>
              <button type="button" className={btnSecondary} onClick={onClose}>Done</button>
              <CopyButton text={created.link} label="Copy link" className={btnPrimary} />
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
            <DialogBody className="grid gap-3 sm:grid-cols-2">
              <Field label="Assessment title" required error={errors.title} className="sm:col-span-2">{p => <input {...p} value={title} maxLength={150} onChange={e => setTitle(e.target.value)} className={field} />}</Field>
              <Field label="Site under test" required error={errors.targetUrl} hint="Report page addresses should be on this site." className="sm:col-span-2">{p => <input {...p} type="url" value={url} maxLength={500} onChange={e => setUrl(e.target.value)} className={field} />}</Field>
              <Field label="Taken by (staff)" hint="Leave as external for someone outside CauseKind." className="sm:col-span-2">{p => <StaffSelect {...p} staff={options.staff} value={staff} onChange={setStaff} empty="External candidate (not staff)" />}</Field>
              <Field label="Candidate name" required error={errors.candidateName}>{p => <input {...p} value={name} maxLength={120} autoComplete="off" onChange={e => setName(e.target.value)} className={field} />}</Field>
              <Field label="Candidate email" error={errors.candidateEmail}>{p => <input {...p} type="email" value={email} maxLength={254} autoComplete="off" onChange={e => setEmail(e.target.value)} className={field} />}</Field>
              <Field label="Phone" error={errors.candidatePhone}>{p => <input {...p} type="tel" value={phone} maxLength={20} autoComplete="off" onChange={e => setPhone(e.target.value)} className={field} />}</Field>
              <Field label="Reviewer (staff)">{p => <StaffSelect {...p} staff={options.staff} value={reviewer} onChange={setReviewer} empty="No reviewer yet" />}</Field>
              <Field label="Link valid (days)" error={errors.days} hint={`1 to ${L.maxDays}`}>{p => <input {...p} type="number" min={1} max={L.maxDays} value={days} onChange={e => setDays(e.target.value)} className={field} />}</Field>
              <Field label="Max reports" error={errors.maxReports} hint={`1 to ${L.maxReports}`}>{p => <input {...p} type="number" min={1} max={L.maxReports} value={maxReports} onChange={e => setMaxReports(e.target.value)} className={field} />}</Field>
              <Field label="Instructions for the candidate" error={errors.instructions} className="sm:col-span-2">{p => <textarea {...p} rows={4} maxLength={10000} value={instructions} onChange={e => setInstructions(e.target.value)} className={field} />}</Field>
              <label className="flex items-start gap-2 text-sm text-stone-700 sm:col-span-2">
                <input type="checkbox" checked={sendEmail} onChange={e => setSendEmail(e.target.checked)} className="mt-0.5 size-4 accent-[#c45520]" disabled={!options.emailEnabled} />
                <span>Email the link to the candidate{!options.emailEnabled && <span className="block text-xs text-stone-500">Assessment emails are switched off on this server. Copy the link instead.</span>}</span>
              </label>
            </DialogBody>
            <DialogFooter>
              <button type="button" className={btnSecondary} onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Create &amp; get link</button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** "New sign-up link": one public link; each candidate signs in with an emailed code. */
export function NewCampaignDialog({ open, mode, options, defaultUrl, onClose, onCreated }: {
  open: boolean; mode: Mode; options: Options; defaultUrl: string; onClose: () => void; onCreated: (c: CampaignRow) => void;
}) {
  const m = options.modes.find(x => x.value === mode)!;
  const L = options.limits;
  const [title, setTitle] = useState(m.defaultTitle);
  const [url, setUrl] = useState(defaultUrl);
  const [days, setDays] = useState(String(L.defaultDays));
  const [maxReports, setMaxReports] = useState(String(L.defaultReports));
  const [closesIn, setClosesIn] = useState(String(L.defaultSignupDays));
  const [maxCandidates, setMaxCandidates] = useState("");
  const [reviewer, setReviewer] = useState<number | null>(null);
  const [instructions, setInstructions] = useState(m.defaultInstructions);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(m.defaultTitle); setUrl(defaultUrl); setDays(String(L.defaultDays)); setMaxReports(String(L.defaultReports));
    setClosesIn(String(L.defaultSignupDays)); setMaxCandidates(""); setReviewer(null); setInstructions(m.defaultInstructions); setErrors({});
  }, [open, m, defaultUrl, L.defaultDays, L.defaultReports, L.defaultSignupDays]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (!title.trim()) errs.title = "Give the link a title.";
    if (!isUrl(url)) errs.targetUrl = "Enter the full address, starting with https://";
    if (maxCandidates.trim() && !(Number(maxCandidates) >= 1)) errs.maxCandidates = "Leave empty for no limit, or enter 1 or more.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const row = await adminApi.createCampaign({
        mode, title: title.trim(), targetUrl: url.trim(), instructions: instructions.trim(),
        daysPerCandidate: clampInt(days, 1, L.maxDays), maxReports: clampInt(maxReports, 1, L.maxReports),
        closesInDays: clampInt(closesIn, 1, L.maxSignupDays), maxCandidates: maxCandidates.trim() ? clampInt(maxCandidates, 1, 100000) : null,
        reviewerUserId: reviewer,
      });
      toast.success("Sign-up link created.");
      onCreated(row);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(err, "We couldn't create the link."));
    } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New {m.label} sign-up link</DialogTitle>
          <DialogDescription>
            One link you can share with everyone. Each candidate signs in with an emailed code and gets their own assessment.
            A candidate whose email matches a staff account is linked to that staff member.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <DialogBody className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" required error={errors.title} hint="Shown as the landing page headline." className="sm:col-span-2">{p => <input {...p} value={title} maxLength={150} onChange={e => setTitle(e.target.value)} className={field} />}</Field>
            <Field label="Site under test" required error={errors.targetUrl} className="sm:col-span-2">{p => <input {...p} type="url" value={url} maxLength={500} onChange={e => setUrl(e.target.value)} className={field} />}</Field>
            <Field label="Days per candidate" error={errors.daysPerCandidate} hint={`1 to ${L.maxDays}`}>{p => <input {...p} type="number" min={1} max={L.maxDays} value={days} onChange={e => setDays(e.target.value)} className={field} />}</Field>
            <Field label="Max reports each" error={errors.maxReports} hint={`1 to ${L.maxReports}`}>{p => <input {...p} type="number" min={1} max={L.maxReports} value={maxReports} onChange={e => setMaxReports(e.target.value)} className={field} />}</Field>
            <Field label="Sign-ups close in (days)" error={errors.closesInDays} hint={`1 to ${L.maxSignupDays}`}>{p => <input {...p} type="number" min={1} max={L.maxSignupDays} value={closesIn} onChange={e => setClosesIn(e.target.value)} className={field} />}</Field>
            <Field label="Max candidates" error={errors.maxCandidates} hint="Leave empty for no limit.">{p => <input {...p} type="number" min={1} value={maxCandidates} onChange={e => setMaxCandidates(e.target.value)} className={field} />}</Field>
            <Field label="Reviewer (staff)" className="sm:col-span-2">{p => <StaffSelect {...p} staff={options.staff} value={reviewer} onChange={setReviewer} empty="No reviewer yet" />}</Field>
            <Field label="Instructions" error={errors.instructions} className="sm:col-span-2">{p => <textarea {...p} rows={4} maxLength={10000} value={instructions} onChange={e => setInstructions(e.target.value)} className={field} />}</Field>
          </DialogBody>
          <DialogFooter>
            <button type="button" className={btnSecondary} onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className={btnPrimary} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Create link</button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
