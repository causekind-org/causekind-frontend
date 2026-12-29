"use client";

import { useCallback, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { confirmPhoneProof, type NeedsPhoneCode } from "@/lib/api";
import { AnimatedEmailOtp } from "@/components/auth/AnimatedEmailOtp";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export const SUPPORT_EMAIL = "support@causekind.com";

export const phoneOtpLabels = {
  eyebrow: "WhatsApp code",
  title: "Verify your phone",
  subtitle: "Enter the 6-digit code we sent on WhatsApp to",
  spamFolderHint: "Open WhatsApp on this number and look for a message from CauseKind. The code works for 10 minutes.",
  verify: "Verify",
  verifying: "Verifying...",
  verified: "Phone verified",
  resend: "Resend code",
  resending: "Sending...",
  editDetails: "Go back",
};

export function NoWhatsAppHelp() {
  return (
    <p className="text-center text-xs text-stone-500 dark:text-stone-400">
      No WhatsApp on this number?{" "}
      <a href={`mailto:${SUPPORT_EMAIL}?subject=Phone%20verification`} className="font-semibold underline underline-offset-2">
        Email {SUPPORT_EMAIL}
      </a>{" "}
      and our team will verify it for you.
    </p>
  );
}

export function needsPhoneCode(r: unknown): r is NeedsPhoneCode {
  return !!r && typeof r === "object" && (r as NeedsPhoneCode).needsPhoneCode === true;
}

/**
 * Signup and first login of an account made on WhatsApp: the server may answer "needsPhoneCode" instead
 * of the result. `run` then asks for the code in a dialog and repeats the call with the proof.
 * Resolves to null when the person goes back. Render `phoneCodeDialog` somewhere on the page.
 */
export function usePhoneCode() {
  const [asked, setAsked] = useState<NeedsPhoneCode | null>(null);
  const requestId = useRef("");
  const resend = useRef<() => Promise<void>>(async () => {});
  const finish = useRef<(proof: string | null) => void>(() => {});

  const run = useCallback(async <T,>(call: (proof?: string) => Promise<T | NeedsPhoneCode>): Promise<T | null> => {
    const first = await call();
    if (!needsPhoneCode(first)) return first;
    // Not signed in yet: no welcome may open over the code box (a stale flag from an earlier try, 28 Dec).
    try { sessionStorage.removeItem("ck_welcome_pending"); } catch {}
    requestId.current = first.requestId;
    resend.current = async () => {
      try {
        const again = await call();
        if (needsPhoneCode(again)) requestId.current = again.requestId;
        toast.success("We've sent a new code.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't resend the code");
        throw err; // the code screen keeps its state
      }
    };
    const proof = await new Promise<string | null>((resolve) => {
      finish.current = resolve;
      setAsked(first);
    });
    setAsked(null);
    if (!proof) return null;
    const second = await call(proof);
    if (needsPhoneCode(second)) throw new Error("Your phone could not be verified. Please try again.");
    return second;
  }, []);

  const phoneCodeDialog = (
    <Dialog open={asked !== null} onOpenChange={(open) => { if (!open) finish.current(null); }}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-[460px] overflow-y-auto border-0 bg-transparent shadow-none"
      >
        <DialogTitle className="sr-only">Verify your phone</DialogTitle>
        {asked && (
          <div className="space-y-3 rounded-3xl bg-white pb-5 dark:bg-zinc-900">
            <AnimatedEmailOtp
              email={asked.phoneHint}
              verify={(code) => confirmPhoneProof(requestId.current, code)}
              onVerified={() => finish.current(requestId.current)}
              onResend={() => resend.current()}
              onEditDetails={() => finish.current(null)}
              labels={phoneOtpLabels}
            />
            <div className="px-5"><NoWhatsAppHelp /></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );

  return { run, phoneCodeDialog };
}
