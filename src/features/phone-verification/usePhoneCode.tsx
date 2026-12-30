"use client";

import { useCallback, useState } from "react";
import { toast } from "@/lib/toast";
import { confirmPhoneProof, type NeedsPhoneCode, type NeedsPhoneNumber } from "@/lib/api";
import { AnimatedEmailOtp } from "@/components/auth/AnimatedEmailOtp";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PhoneNumberForm } from "./PhoneNumberForm";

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

function needsPhoneNumber(r: unknown): r is NeedsPhoneNumber {
  return !!r && typeof r === "object" && (r as NeedsPhoneNumber).needsPhoneNumber === true;
}

type Call<T> = (proof?: string, phone?: string) => Promise<T | NeedsPhoneCode | NeedsPhoneNumber>;

/** What the dialog shows. `back` leaves this step. */
type View =
  | { step: "number"; saved: string; send: (phone: string) => Promise<void>; back: () => void }
  | { step: "code"; hint: string; changeNumber: boolean; verify: (code: string) => Promise<unknown>; verified: () => void; resend: () => Promise<void>; back: () => void };

/**
 * Signup and login: the server may answer "needsPhoneNumber" (confirm or correct the saved number, 2026-12-30)
 * or "needsPhoneCode" instead of the result. `run` then asks in a dialog and repeats the call with the number
 * and the proof. Nobody is signed in before that. Resolves to null when the person goes back.
 * Render `phoneCodeDialog` somewhere on the page.
 */
export function usePhoneCode() {
  const [view, setView] = useState<View | null>(null);

  const run = useCallback(async <T,>(call: Call<T>): Promise<T | null> => {
    let answer = await call();
    let question: NeedsPhoneNumber | null = null;
    let phone: string | undefined;
    for (;;) {
      if (!needsPhoneNumber(answer) && !needsPhoneCode(answer)) {
        setView(null);
        return answer;
      }
      // Not signed in yet: no welcome may open over the code box (a stale flag from an earlier try, 28 Dec).
      try { sessionStorage.removeItem("ck_welcome_pending"); } catch {}

      if (needsPhoneNumber(answer)) {
        question = answer;
        const saved = phone ?? answer.phone;
        const sent = await new Promise<{ phone: string; answer: Awaited<ReturnType<Call<T>>> } | null>((resolve) => setView({
          step: "number", saved, back: () => resolve(null),
          send: async (number) => { resolve({ phone: number, answer: await call(undefined, number) }); },
        }));
        if (!sent) { setView(null); return null; }
        ({ phone, answer } = sent);
        continue;
      }

      let requestId = answer.requestId;
      const { phoneHint } = answer;
      const number = phone;
      const next = await new Promise<"verified" | "back">((resolve) => setView({
        step: "code", hint: phoneHint, changeNumber: question !== null,
        verify: (code) => confirmPhoneProof(requestId, code),
        verified: () => resolve("verified"), back: () => resolve("back"),
        resend: async () => {
          try {
            const again = await call(undefined, number);
            if (needsPhoneCode(again)) requestId = again.requestId;
            toast.success("We've sent a new code.");
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Couldn't resend the code");
            throw err; // the code screen keeps its state
          }
        },
      }));
      if (next === "back" && question) { answer = question; continue; }
      setView(null);
      if (next === "back") return null;
      const done = await call(requestId, number);
      if (needsPhoneCode(done) || needsPhoneNumber(done)) throw new Error("Your phone could not be verified. Please try again.");
      return done;
    }
  }, []);

  const phoneCodeDialog = (
    <Dialog open={view !== null} onOpenChange={(open) => { if (!open) view?.back(); }}>
      {view?.step === "number" ? (
        <DialogContent showCloseButton={false} onInteractOutside={(e) => e.preventDefault()} className="max-w-[460px] overflow-y-auto rounded-3xl">
          <PhoneNumberForm saved={view.saved} onSend={view.send} />
          <div className="space-y-2 px-5 pb-6 pt-4 sm:px-8">
            <NoWhatsAppHelp />
            <button type="button" onClick={view.back} className="block min-h-[44px] w-full text-sm font-semibold text-stone-500 underline-offset-2 hover:underline dark:text-stone-400">
              Go back
            </button>
          </div>
        </DialogContent>
      ) : (
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          onInteractOutside={(e) => e.preventDefault()}
          className="max-w-[460px] overflow-y-auto border-0 bg-transparent shadow-none"
        >
          <DialogTitle className="sr-only">Verify your phone</DialogTitle>
          {view && (
            <div className="space-y-3 rounded-3xl bg-white pb-5 dark:bg-zinc-900">
              <AnimatedEmailOtp
                email={view.hint}
                verify={view.verify}
                onVerified={view.verified}
                onResend={view.resend}
                onEditDetails={view.back}
                labels={view.changeNumber ? { ...phoneOtpLabels, editDetails: "Change number" } : phoneOtpLabels}
              />
              <div className="px-5"><NoWhatsAppHelp /></div>
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );

  return { run, phoneCodeDialog };
}
