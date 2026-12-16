"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, FileWarning, Loader2, Mail } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { candidateApi, CandidateApiError } from "../api";
import { btnPrimary, btnSecondary, field, fmtDate } from "../format";
import type { PublicCampaign } from "../types";
import { Field } from "../admin/controls";
import { CandidateShell, Notice, ParticipationTerms } from "./CandidateShell";

type Step = "email" | "code" | "details";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+\d][\d\s-]{6,19}$/;

/** The public page behind a sign-up link: what the assessment is, and a sign-in with an emailed code. */
export function JoinPage({ code }: { code: string }) {
  const router = useRouter();
  // The token travels in the fragment, which is never sent to a server or in a Referer.
  const goToWorkspace = (token: string) => router.push(`/website-assessment#${token}`);
  const [c, setC] = useState<PublicCampaign | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [ticket, setTicket] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The wait time is shown only on a "too soon" or "too many" error, not on every message.
  const [errorWaits, setErrorWaits] = useState(false);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [cooldown, setCooldown] = useState(0);
  const [showTerms, setShowTerms] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    candidateApi.join(code).then(setC).catch(e => {
      if (e instanceof CandidateApiError && e.status === 404) setMissing(true);
      else setLoadError(e instanceof Error ? e.message : "We couldn't load this page.");
    });
  }, [code]);
  useEffect(load, [load]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(n => n - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const fail = (e: unknown, fallback: string) => {
    if (e instanceof CandidateApiError) {
      if (e.retryAfter) setCooldown(e.retryAfter);
      if (e.code === "ASSESSMENT_SIGNUP_EXPIRED") { setStep("email"); setTicket(null); setOtp(""); }
      // A wrong code stays valid on the server, so clear the boxes for the next try.
      if (e.code === "ASSESSMENT_CODE_INCORRECT") setOtp("");
      setFieldError(e.fields);
      setErrorWaits(e.status === 429);
      setError(e.status === 429 && !e.message ? "Too many attempts. Please wait a while and try again." : e.message);
      return;
    }
    setErrorWaits(false);
    setError(e instanceof Error ? e.message : fallback);
  };

  const sendCode = async (ev?: FormEvent) => {
    ev?.preventDefault();
    setError(null);
    setFieldError({});
    if (!EMAIL_RE.test(email.trim())) { setFieldError({ email: "Enter a valid email address." }); return; }
    setBusy(true);
    try {
      await candidateApi.sendCode(code, email.trim());
      setStep("code");
      setOtp("");
      setCooldown(60);
    } catch (e) { fail(e, "We couldn't send the code."); }
    finally { setBusy(false); }
  };

  const verify = async (ev?: FormEvent) => {
    ev?.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otp)) { setFieldError({ code: "Enter the 6-digit code from the email." }); return; }
    setBusy(true);
    try {
      const res = await candidateApi.verify(code, email.trim(), otp);
      if (res.token) { goToWorkspace(res.token); return; }
      setTicket(res.ticket);
      setStep("details");
    } catch (e) { fail(e, "We couldn't check the code."); }
    finally { setBusy(false); }
  };

  const register = async (ev: FormEvent) => {
    ev.preventDefault();
    setError(null);
    const fe: Record<string, string> = {};
    if (name.trim().length < 2) fe.name = "Enter your full name.";
    if (phone.trim() && !PHONE_RE.test(phone.trim())) fe.phone = "Enter a valid phone number.";
    if (!agree) fe.terms = "Please accept the participation terms to continue.";
    setFieldError(fe);
    if (Object.keys(fe).length || !ticket || !c) return;
    setBusy(true);
    try {
      const res = await candidateApi.register(code, { email: email.trim(), ticket, name: name.trim(), phone: phone.trim() || undefined, termsVersion: c.termsVersion });
      goToWorkspace(res.token);
    } catch (e) { fail(e, "We couldn't create your assessment."); }
    finally { setBusy(false); }
  };

  if (missing) return <CandidateShell><Notice title="This sign-up link doesn't exist" tone="danger"><p>Check that you copied the whole link, or ask the person who shared it for a new one.</p></Notice></CandidateShell>;
  if (loadError) return <CandidateShell><Notice title="Something went wrong" tone="danger"><p>{loadError}</p><button type="button" className={btnSecondary} onClick={load}>Try again</button></Notice></CandidateShell>;
  if (!c) return <CandidateShell><p className="flex items-center gap-2 text-sm text-stone-600"><Loader2 className="size-4 animate-spin" aria-hidden />Loading…</p></CandidateShell>;

  const word = c.mode === "QA" ? "bug" : "issue";
  const closed = !c.open || c.full;
  const stepNo = step === "email" ? 1 : step === "code" ? 2 : 3;

  return (
    <CandidateShell wide>
      {/* Phones: intro, then the sign-in card, then the details. Wide screens: the card sits in its own column. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <div className="space-y-6 lg:col-start-1 lg:row-start-1">
          <header>
            <p className="inline-block rounded-md bg-[#fbeee6] px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-[#8f3a10]">{c.modeLabel}</p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.02em] sm:text-4xl">{c.title}</h1>
            <p className="mt-2 max-w-prose text-stone-700">
              Help us find {word}s on the CauseKind website. Sign in with your email, test the site, and file one report for each {word} you find.
            </p>
          </header>
          <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
            <div className="rounded-xl border border-stone-200 bg-white p-4"><dt className="text-xs text-stone-500">Time to complete</dt><dd className="text-2xl font-bold">{c.daysPerCandidate} {c.daysPerCandidate === 1 ? "day" : "days"}</dd></div>
            <div className="rounded-xl border border-stone-200 bg-white p-4"><dt className="text-xs text-stone-500">Reports</dt><dd className="text-2xl font-bold">Up to {c.maxReports}</dd></div>
          </dl>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-600">
            <span>Site under test: <a href={c.targetUrl} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-[#b04a15] underline">{c.targetUrl}</a></span>
            <span className="inline-flex items-center gap-1"><CalendarClock className="size-4" aria-hidden />{c.open ? `Sign-ups close ${fmtDate(c.closesAt)}` : "Sign-ups closed"}</span>
          </p>
        </div>

        <div className="space-y-6 lg:col-start-1 lg:row-start-2">
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="flex items-center gap-1.5 font-semibold"><FileWarning className="size-4" aria-hidden />Please note</p>
            <p className="mt-1">This is a testing exercise only. It is not a job or an offer of work, and it is unpaid. CauseKind is a live website: do not post real requests, offers or donations unless your instructions say so.</p>
          </section>

          <section>
            <h2 className="text-lg font-bold">How it works</h2>
            <ol className="mt-3 grid gap-3 sm:grid-cols-2">
              {[["Sign in", "Enter your email and the code we send you."], ["Test the site", "Use it the way a real visitor would."],
                [`Report each ${word}`, "With a screenshot, the page address and what went wrong."], ["Submit", "When you are done, submit your assessment."]].map(([t, d], i) => (
                <li key={t} className="flex gap-3 rounded-xl border border-stone-200 bg-white p-4">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#17141f] text-xs font-bold text-white">{i + 1}</span>
                  <span><span className="block font-semibold">{t}</span><span className="text-sm text-stone-600">{d}</span></span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className="text-lg font-bold">What each report includes</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-700">
              <li>A short title and the {c.mode === "QA" ? "bug type" : "category"}</li>
              <li>How serious it is, and how urgent</li>
              <li>The exact page address</li>
              {c.mode === "QA"
                ? <><li>What happened, the steps to reproduce it, and what you expected</li></>
                : <><li>The problem for the user, the current and expected experience</li><li>Your suggested improvement</li></>}
              <li>A screenshot (PNG, JPG or WEBP)</li>
            </ul>
          </section>
        </div>

        <section className="row-start-2 rounded-xl border border-stone-200 bg-white p-5 shadow-sm lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-labelledby="wa-signin">
          <div className="mb-4 flex gap-1" aria-hidden>{[1, 2, 3].map(n => <span key={n} className={`h-1 flex-1 rounded-full ${n <= stepNo ? "bg-[#c45520]" : "bg-stone-200"}`} />)}</div>
          <h2 id="wa-signin" className="text-lg font-bold">{step === "details" ? "A few details" : step === "code" ? "Check your email" : closed ? "Sign in to your assessment" : "Sign in to start"}</h2>
          {step === "email" && closed && (
            <p className="mt-1 text-sm text-stone-600">{!c.open ? "New sign-ups are closed." : "All places are taken."} Candidates who already joined can still sign in.</p>
          )}
          {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}{errorWaits && cooldown > 0 ? ` (${cooldown}s)` : ""}</p>}

          {step === "email" && (
            <form onSubmit={sendCode} noValidate className="mt-4 space-y-3">
              <Field label="Email" required error={fieldError.email}>{p => <input {...p} type="email" autoComplete="email" inputMode="email" value={email} maxLength={254} onChange={e => setEmail(e.target.value)} className={field} />}</Field>
              <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || cooldown > 0}>{busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Mail className="size-4" aria-hidden />}Email me a code</button>
            </form>
          )}

          {step === "code" && (
            <form onSubmit={verify} noValidate className="mt-2 space-y-3">
              <p className="text-sm text-stone-600">We sent a 6-digit code to <strong className="break-all">{email}</strong>. It works for 10 minutes.</p>
              <div>
                <InputOTP maxLength={6} value={otp} onChange={setOtp} disabled={busy} aria-label="Six digit sign-in code" autoFocus>
                  <InputOTPGroup>{[0, 1, 2, 3, 4, 5].map(i => <InputOTPSlot key={i} index={i} />)}</InputOTPGroup>
                </InputOTP>
                {fieldError.code && <p className="mt-1 text-xs font-medium text-red-700">{fieldError.code}</p>}
              </div>
              <button type="submit" className={`${btnPrimary} w-full`} disabled={busy || otp.length !== 6}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Verify &amp; continue</button>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <button type="button" className="font-semibold text-stone-700 underline" onClick={() => { setStep("email"); setError(null); }}>Change email</button>
                <button type="button" className="font-semibold text-[#b04a15] underline disabled:text-stone-400 disabled:no-underline" disabled={busy || cooldown > 0} onClick={() => void sendCode()}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
              </div>
            </form>
          )}

          {step === "details" && (
            <form onSubmit={register} noValidate className="mt-2 space-y-3">
              <p className="text-sm text-stone-600">Welcome! Signing in as <strong className="break-all">{email}</strong>.</p>
              <Field label="Full name" required error={fieldError.name}>{p => <input {...p} autoComplete="name" value={name} maxLength={120} onChange={e => setName(e.target.value)} className={field} />}</Field>
              <Field label="Phone number" error={fieldError.phone} hint="Optional.">{p => <input {...p} type="tel" autoComplete="tel" value={phone} maxLength={20} onChange={e => setPhone(e.target.value)} className={field} />}</Field>
              <div>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-[#c45520]" aria-invalid={fieldError.terms ? true : undefined} />
                  <span>I agree to the <button type="button" className="font-semibold text-[#b04a15] underline" onClick={() => setShowTerms(v => !v)} aria-expanded={showTerms}>participation terms</button>.</span>
                </label>
                {fieldError.terms && <p className="mt-1 text-xs font-medium text-red-700">{fieldError.terms}</p>}
                {showTerms && <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-stone-200 p-3"><ParticipationTerms version={c.termsVersion} /></div>}
              </div>
              <button type="submit" className={`${btnPrimary} w-full`} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Start my assessment</button>
              <button type="button" className="w-full text-sm font-semibold text-stone-700 underline" onClick={() => { setStep("email"); setTicket(null); setError(null); }}>Use a different email</button>
            </form>
          )}
        </section>
      </div>
    </CandidateShell>
  );
}
