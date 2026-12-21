"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { confirmPhoneCode, getSession, sendPhoneCode } from "@/lib/api";
import { toast } from "@/lib/toast";
import { AnimatedEmailOtp } from "@/components/auth/AnimatedEmailOtp";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { NoWhatsAppHelp, phoneOtpLabels } from "./usePhoneCode";

/** The last 10 digits of an Indian mobile, or what was typed. */
function national(phone: string | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Signed-in people with an unproven Indian number must verify it before using the site (owner, 2026-12-19).
 * The server decides who (`phoneVerificationRequired`); on any doubt or network trouble nothing is blocked.
 */
export function PhoneVerificationGate() {
  const { user, logout, updateUser } = useAuth();
  const email = user?.email;
  const [required, setRequired] = useState(false);
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"number" | "code">("number");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!email) return;
    let live = true;
    getSession()
      .then((s) => {
        if (!live) return;
        setRequired(s.authenticated && s.phoneVerificationRequired === true);
        setPhone(national(s.phone));
        setStep("number");
      })
      .catch(() => {});
    return () => { live = false; };
  }, [email]);

  if (!email || !required) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError("Enter a 10-digit Indian mobile number.");
      return;
    }
    setError("");
    setSending(true);
    try {
      const r = await sendPhoneCode(`+91${phone}`);
      if (r.code === "ALREADY_VERIFIED") setRequired(false);
      else setStep("code");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send the code. Please try again.");
    } finally {
      setSending(false);
    }
  }

  async function resend() {
    try {
      await sendPhoneCode(`+91${phone}`);
      toast.success("We've sent a new code.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't resend the code");
      throw err;
    }
  }

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-[460px] overflow-y-auto rounded-3xl"
      >
        {step === "code" ? (
          <>
            <DialogTitle className="sr-only">Verify your phone</DialogTitle>
            <DialogDescription className="sr-only">Enter the code we sent on WhatsApp.</DialogDescription>
            <AnimatedEmailOtp
              email={`+91 ${phone}`}
              verify={(code) => confirmPhoneCode(code)}
              onVerified={() => {
                updateUser?.({ phone: `+91${phone}` });
                setRequired(false);
                toast.success("Your phone number is verified.");
              }}
              onResend={resend}
              onEditDetails={() => setStep("number")}
              labels={{ ...phoneOtpLabels, editDetails: "Change number" }}
            />
          </>
        ) : (
          <form onSubmit={send} noValidate className="space-y-4 px-5 pt-6 sm:px-8 sm:pt-8">
            <div className="space-y-1.5">
              <DialogTitle className="text-2xl font-extrabold tracking-tight">Verify your phone number</DialogTitle>
              <DialogDescription className="text-sm text-stone-500 dark:text-stone-400">
                To keep your account safe, please verify your number once. We&apos;ll send a 6-digit code on WhatsApp.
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
        )}
        <div className="space-y-2 px-5 pb-6 pt-4 sm:px-8">
          <NoWhatsAppHelp />
          <button type="button" onClick={logout} className="block min-h-[44px] w-full text-sm font-semibold text-stone-500 underline-offset-2 hover:underline dark:text-stone-400">
            Log out
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
