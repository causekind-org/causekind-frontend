"use client";

import type { ReactNode } from "react";

/** A plain, focused frame for candidates: the CauseKind mark, no site navigation, no trackers. */
export function CandidateShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-[100dvh] bg-[#faf7f2] text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className={`mx-auto flex w-full ${wide ? "max-w-6xl" : "max-w-3xl"} items-center gap-2 px-4 py-3 sm:px-6`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- plain logo, no site chrome here */}
          <img src="/logo-filled.webp" alt="" width={28} height={28} className="size-7" />
          <span className="font-serif text-lg font-bold">CauseKind</span>
          <span className="ms-2 rounded-md bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">Website assessment</span>
        </div>
      </header>
      <main className={`mx-auto w-full ${wide ? "max-w-6xl" : "max-w-3xl"} px-4 py-6 sm:px-6 sm:py-8`}>{children}</main>
      <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500">
        CauseKind · <a href="/website-assessment/terms" target="_blank" rel="noopener" className="underline">Participation terms</a> · <a href="/privacy" target="_blank" rel="noopener" className="underline">Privacy</a>
      </footer>
    </div>
  );
}

/** A full-width notice: dead link, closed sign-ups, network trouble. */
export function Notice({ title, children, tone = "neutral" }: { title: string; children?: ReactNode; tone?: "neutral" | "danger" | "success" }) {
  const ring = tone === "danger" ? "border-red-200 bg-red-50" : tone === "success" ? "border-emerald-200 bg-emerald-50" : "border-stone-200 bg-white";
  return (
    <section role={tone === "danger" ? "alert" : "status"} className={`rounded-xl border ${ring} p-5 sm:p-6`}>
      <h1 className="text-lg font-bold text-stone-900">{title}</h1>
      {children && <div className="mt-1.5 space-y-2 text-sm text-stone-700">{children}</div>}
    </section>
  );
}

/**
 * The participation terms a candidate accepts. The version shown and recorded comes from the
 * server (website-assessment.terms-version); change this text only together with that version.
 */
export function ParticipationTerms({ version }: { version: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-stone-700">
      <p className="text-xs text-stone-500">Version {version}</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li><strong>What this is.</strong> This is a testing exercise for the CauseKind website. It is not a job, an offer of employment or a contract for paid work, and taking part is unpaid unless CauseKind has agreed otherwise with you in writing.</li>
        <li><strong>How to test.</strong> Use the website the way a visitor would, through its normal pages. Do not run automated scanners or load tests, try to break into accounts or systems, or access anyone else&apos;s data. If you find a security problem, report it here and do not use it further.</li>
        <li><strong>Real activity.</strong> CauseKind is a live website used by real donors, people in need and NGOs. Do not post real requests, listings, offers or donations, or contact real users, unless your instructions say so.</li>
        <li><strong>What you send us.</strong> Do not put real passwords, one-time codes, card or bank details, or other people&apos;s personal information in your reports or screenshots. Crop or blur them first.</li>
        <li><strong>Confidentiality.</strong> Keep what you find to yourself. Do not publish or share your reports or screenshots outside this assessment.</li>
        <li><strong>Your information.</strong> We keep your name, email address, phone number (if given), your reports and screenshots, the device details listed on the report form, and the time, network address and browser you accepted these terms from. We use them only to run and review this assessment and to fix the website, and we delete them when they are no longer needed for that. To ask for them to be deleted sooner, contact CauseKind through the website&apos;s contact page.</li>
        <li><strong>Your reports.</strong> CauseKind may use your reports and the ideas in them to improve the website without owing you anything for it. Staff decide whether each report is valid; that decision is final.</li>
        <li><strong>Ending.</strong> CauseKind may close or withdraw an assessment at any time. Your link stops working when it expires or is withdrawn.</li>
        <li><strong>Electronic record.</strong> Accepting these terms online is an electronic record under the Information Technology Act, 2000.</li>
      </ol>
    </div>
  );
}
