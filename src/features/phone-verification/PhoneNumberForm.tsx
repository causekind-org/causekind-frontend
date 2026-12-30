"use client";

import { useState } from "react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** The last 10 digits of an Indian mobile, or what was typed. */
export function national(phone: string | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * "Is this your WhatsApp number?": confirm or correct it, then get a code. Inside a Dialog. `onSend` gets
 * +91XXXXXXXXXX; what it throws is shown under the field.
 */
export function PhoneNumberForm({ saved, onSend }: { saved: string | undefined; onSend: (phone: string) => Promise<void> }) {
  const [phone, setPhone] = useState(() => national(saved));
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    // Inside the login form's React tree: its own submit must not run too.
    e.stopPropagation();
    if (sending) return;
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a 10-digit Indian mobile number.");
      return;
    }
    setError("");
    setSending(true);
    try {
      await onSend(`+91${phone}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the code. Please try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={send} noValidate className="space-y-4 px-5 pt-6 sm:px-8 sm:pt-8">
      <div className="space-y-1.5">
        <DialogTitle className="text-2xl font-extrabold tracking-tight">Verify your phone number</DialogTitle>
        <DialogDescription className="text-sm text-stone-500 dark:text-stone-400">
          Is this your WhatsApp number? If it is wrong or old, change it here. We&apos;ll send a 6-digit code to it.
        </DialogDescription>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="verify-phone" className="block text-sm font-semibold">WhatsApp number</label>
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold text-stone-500">+91</span>
          <input
            id="verify-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            value={phone}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? "verify-phone-error" : undefined}
            onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); setError(""); }}
            className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-base focus:border-[#E07032] focus:outline-none focus:ring-2 focus:ring-[#E07032]/25 dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
        {error && <p id="verify-phone-error" role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      </div>
      <button
        type="submit"
        disabled={sending}
        className="w-full rounded-xl bg-[#E07032] py-3.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E07032] focus-visible:ring-offset-2 disabled:opacity-60"
      >
        {sending ? "Sending..." : "Send code on WhatsApp"}
      </button>
    </form>
  );
}
