"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { PHONE_NOT_VERIFIED_EVENT, confirmPhoneCode, getSession, sendPhoneCode } from "@/lib/api";
import { toast } from "@/lib/toast";
import { AnimatedEmailOtp } from "@/components/auth/AnimatedEmailOtp";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { PhoneNumberForm, national } from "./PhoneNumberForm";
import { NoWhatsAppHelp, phoneOtpLabels } from "./usePhoneCode";

/**
 * Signed-in people with an unproven Indian number must verify it before using the site (owner, 2026-12-19).
 * A wrong saved number is corrected here: the verified one replaces it (owner, 2026-12-30).
 * The server decides who (`phoneVerificationRequired`); on any doubt or network trouble nothing is blocked.
 */
export function PhoneVerificationGate() {
  const { user, logout, updateUser } = useAuth();
  const email = user?.email;
  const [required, setRequired] = useState(false);
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"number" | "code">("number");
  const [checks, setChecks] = useState(0);

  // The server refused a change because the phone is not verified: look again and open the popup.
  useEffect(() => {
    const again = () => setChecks((n) => n + 1);
    window.addEventListener(PHONE_NOT_VERIFIED_EVENT, again);
    return () => window.removeEventListener(PHONE_NOT_VERIFIED_EVENT, again);
  }, []);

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
  }, [email, checks]);

  if (!email || !required) return null;

  async function send(number: string) {
    const r = await sendPhoneCode(number);
    setPhone(national(number));
    if (r.code === "ALREADY_VERIFIED") setRequired(false);
    else setStep("code");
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
        // Above every other popup (the welcome is z-[9999]): while this is open nothing else on the page can be pressed.
        overlayClassName="z-[10000]"
        className="z-[10000] max-w-[460px] overflow-y-auto rounded-3xl"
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
          <PhoneNumberForm saved={phone} onSend={send} />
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
