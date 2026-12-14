"use client";

import { useState } from "react";
import { CalendarHeart, Heart } from "lucide-react";
import { ApiError, monthlyGifts, type MonthlyGiftView } from "@/lib/api";
import { UiText } from "@/components/UiText";

const inr = (n: number) => `₹${Number(n).toLocaleString("en-IN")}`;
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "—");

const LABEL: Record<MonthlyGiftView["status"], string> = {
  CREATED: "Waiting for autopay approval",
  ACTIVE: "Active",
  PAUSED: "Paused",
  CANCELLED: "Stopped",
  COMPLETED: "Finished",
};

/** One monthly gift with Pause / Resume / Stop. `token` is the guest's private link code. */
export function MonthlyGiftCard({ gift, token, onChange }: { gift: MonthlyGiftView; token?: string | null; onChange: (g: MonthlyGiftView) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);

  async function act(a: "pause" | "resume" | "cancel") {
    setBusy(true); setError(null);
    try { onChange(await monthlyGifts.act(gift.id, a, token)); setConfirmStop(false); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  const live = gift.status === "CREATED" || gift.status === "ACTIVE" || gift.status === "PAUSED";
  const btn = "min-h-11 rounded-full px-5 text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-50";
  return (
    <article className="rounded-3xl border border-[color:var(--ck-border,#e7ddd3)] bg-[color:var(--ck-surface,#fff)] p-6 shadow-[0_20px_50px_-30px_rgba(60,30,10,0.35)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[color:var(--ck-muted,#6b5d52)]"><UiText>Monthly gift to</UiText></p>
          <h2 className="text-xl font-bold">{gift.campaignTitle}</h2>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${gift.status === "ACTIVE" ? "bg-emerald-100 text-emerald-800" : gift.status === "PAUSED" ? "bg-amber-100 text-amber-800" : "bg-stone-100 text-stone-700"}`}>
          <UiText>{LABEL[gift.status]}</UiText>
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div><dt className="text-xs text-[color:var(--ck-muted,#6b5d52)]"><UiText>Every month</UiText></dt><dd className="text-lg font-bold">{inr(gift.amount)}</dd></div>
        <div><dt className="text-xs text-[color:var(--ck-muted,#6b5d52)]"><UiText>Times given</UiText></dt><dd className="text-lg font-bold">{gift.chargesCount}</dd></div>
        <div><dt className="text-xs text-[color:var(--ck-muted,#6b5d52)]"><UiText>Given in all</UiText></dt><dd className="text-lg font-bold">{inr(gift.totalGiven)}</dd></div>
        <div><dt className="text-xs text-[color:var(--ck-muted,#6b5d52)]"><UiText>Started</UiText></dt><dd className="text-lg font-bold">{day(gift.createdAt)}</dd></div>
      </dl>

      {gift.status === "ACTIVE" && gift.nextChargeAt && (
        <p className="mt-4 flex items-center gap-2 text-sm"><CalendarHeart size={16} aria-hidden="true" /><UiText>Next gift</UiText>: <b>{day(gift.nextChargeAt)}</b></p>
      )}
      {!live && gift.endReason && <p className="mt-4 text-sm text-[color:var(--ck-muted,#6b5d52)]"><UiText>{gift.endReason}</UiText> · {day(gift.endedAt)}</p>}

      {live && (
        <div className="mt-6 flex flex-wrap gap-3">
          {gift.status === "ACTIVE" && <button type="button" className={`${btn} border border-current`} disabled={busy} onClick={() => act("pause")}><UiText>Pause</UiText></button>}
          {gift.status === "PAUSED" && <button type="button" className={`${btn} bg-[color:var(--ck-role-accent,#b04a15)] text-white`} disabled={busy} onClick={() => act("resume")}><Heart size={14} className="mr-1 inline" fill="currentColor" aria-hidden="true" /><UiText>Start again</UiText></button>}
          {confirmStop ? (
            <>
              <button type="button" className={`${btn} bg-red-700 text-white`} disabled={busy} onClick={() => act("cancel")}><UiText>Yes, stop it</UiText></button>
              <button type="button" className={`${btn} border border-current`} disabled={busy} onClick={() => setConfirmStop(false)}><UiText>Keep giving</UiText></button>
            </>
          ) : (
            <button type="button" className={`${btn} text-red-700 underline-offset-4 hover:underline`} disabled={busy} onClick={() => setConfirmStop(true)}><UiText>Stop monthly gift</UiText></button>
          )}
        </div>
      )}
      {confirmStop && <p className="mt-3 text-sm"><UiText>Nothing more will be charged. Money already given stays with the cause.</UiText></p>}
      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
    </article>
  );
}
