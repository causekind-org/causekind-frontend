"use client";

import { useState } from "react";
import { forgotPassword } from "@/lib/api";
import { UiText } from "@/components/UiText";

/**
 * Sign-up with the email of an account our WhatsApp chat made (owner, 2026-12-30). That account has no
 * password yet, so the form offers to set one instead of only saying "already exists": a link by email,
 * then a code on WhatsApp at the first login.
 */
export function WhatsAppAccountFound({ email, onOther }: { email: string; onOther: () => void }) {
  const [state, setState] = useState<"ask" | "sending" | "sent">("ask");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setState("sending");
    setError(null);
    try {
      await forgotPassword(email);
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setState("ask");
    }
  }

  return (
    <div role="status" className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm leading-relaxed text-stone-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-stone-200">
      {state === "sent" ? (
        <>
          <p className="font-bold text-stone-900 dark:text-stone-50"><UiText>Check your email</UiText></p>
          <p className="break-words"><UiText>We sent a link to set your password to</UiText> <b>{email}</b></p>
          <p><UiText>The link works for 1 hour. When you log in the first time, we also send a code to your WhatsApp.</UiText></p>
        </>
      ) : (
        <>
          <p className="font-bold text-stone-900 dark:text-stone-50"><UiText>You already have an account from WhatsApp</UiText></p>
          <p><UiText>You used this email in our WhatsApp chat. Set a password to use the same account here. Your donations and details are already in it.</UiText></p>
          {error && <p role="alert" className="font-semibold text-red-700 dark:text-red-400">{error}</p>}
          <button type="button" onClick={send} disabled={state === "sending"}
            className="min-h-11 w-full rounded-full bg-[var(--accent)] px-4 font-bold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-60">
            {state === "sending" ? <UiText>Sending…</UiText> : <UiText>Set a password</UiText>}
          </button>
        </>
      )}
      <button type="button" onClick={onOther} className="min-h-11 w-full font-semibold text-[var(--accent)] hover:underline dark:text-[var(--accent-secondary)]">
        <UiText>Use another email</UiText>
      </button>
    </div>
  );
}
