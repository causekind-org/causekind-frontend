"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Lock, TriangleAlert } from "lucide-react";
import { getWhatsAppBank, saveWhatsAppBank, type WhatsAppBankView } from "@/lib/api";
import { Button } from "@/components/ui/button";

const input = "h-11 w-full rounded-lg border bg-white px-3 text-base outline-none focus:ring-2 focus:ring-primary/40";

/**
 * Bank details for a fundraiser started on WhatsApp (owner, 2026-12-09): never typed in the chat.
 * The token sits in the URL #fragment, so it is not sent to any server log or as a referrer.
 */
export function WhatsAppFundraiserBankPage() {
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<WhatsAppBankView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ reference: string; submitted: boolean } | null>(null);
  const [f, setF] = useState({ holderName: "", accountNumber: "", confirmAccountNumber: "", ifsc: "", upi: "" });

  useEffect(() => {
    const t = window.location.hash.replace(/^#/, "");
    if (!t) {
      setError("This link is not complete. Please tap the button on WhatsApp again.");
      return;
    }
    setToken(t);
    getWhatsAppBank(t)
      .then((v) => { setView(v); setF((x) => ({ ...x, holderName: v.holderName ?? v.applicantName ?? "", ifsc: v.ifsc ?? "" })); })
      .catch((e) => setError(e instanceof Error ? e.message : "This link has expired."));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setFormError(null);
    const acct = f.accountNumber.replace(/\s/g, "");
    if (!/^\d{9,18}$/.test(acct)) return setFormError("The account number should be 9 to 18 digits.");
    if (acct !== f.confirmAccountNumber.replace(/\s/g, "")) return setFormError("The two account numbers do not match.");
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.ifsc.trim().toUpperCase())) return setFormError("Please check the IFSC code (11 characters, like SBIN0001234).");
    setBusy(true);
    try {
      setDone(await saveWhatsAppBank(token, { ...f, ifsc: f.ifsc.trim().toUpperCase() }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto min-h-[80vh] w-full max-w-md px-4 py-10">
      <div className="mb-6 flex items-center gap-2 text-sm text-emerald-700"><Lock className="size-4" /> Secure CauseKind page</div>

      {error && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold"><TriangleAlert className="size-4" /> Link not working</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {!error && !view && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Opening…</p>}

      {done && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 text-lg font-semibold"><CheckCircle2 className="size-5 text-emerald-600" /> Bank details saved</p>
          <p className="mt-2 text-sm">
            {done.submitted
              ? <>Your fundraiser <b>{done.reference}</b> is sent for review. We have messaged you on WhatsApp.</>
              : <>Saved for <b>{done.reference}</b>. A few things are still missing. Go back to WhatsApp to finish them.</>}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">You can close this page now.</p>
        </div>
      )}

      {view && !done && (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h1 className="text-2xl font-semibold">Bank details</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              For fundraiser <b>{view.reference}</b>{view.amount ? <> · ₹{Number(view.amount).toLocaleString("en-IN")}</> : null}.
              Money raised is paid to this account after our checks.
            </p>
            {view.accountLast4 && <p className="mt-2 text-sm">Saved account ends in <b>{view.accountLast4}</b>. Fill the form again to change it.</p>}
          </div>

          <label className="block text-sm font-medium">Account holder name
            <input className={`${input} mt-1`} value={f.holderName} autoComplete="off" maxLength={120} required
              onChange={(e) => setF({ ...f, holderName: e.target.value })} />
            <span className="text-xs font-normal text-muted-foreground">Exactly as in the bank passbook</span>
          </label>
          <label className="block text-sm font-medium">Account number
            <input className={`${input} mt-1`} value={f.accountNumber} inputMode="numeric" autoComplete="off" maxLength={24} required
              onChange={(e) => setF({ ...f, accountNumber: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">Type the account number again
            <input className={`${input} mt-1`} value={f.confirmAccountNumber} inputMode="numeric" autoComplete="off" maxLength={24} required
              onPaste={(e) => e.preventDefault()} onChange={(e) => setF({ ...f, confirmAccountNumber: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">IFSC code
            <input className={`${input} mt-1 uppercase`} value={f.ifsc} autoComplete="off" maxLength={11} required placeholder="SBIN0001234"
              onChange={(e) => setF({ ...f, ifsc: e.target.value })} />
            <span className="text-xs font-normal text-muted-foreground">11 characters, printed on your passbook or cheque</span>
          </label>
          <label className="block text-sm font-medium">UPI ID <span className="font-normal text-muted-foreground">(optional)</span>
            <input className={`${input} mt-1`} value={f.upi} autoComplete="off" maxLength={100} placeholder="name@okbank"
              onChange={(e) => setF({ ...f, upi: e.target.value })} />
          </label>

          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <Button type="submit" className="h-11 w-full" disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : null} Save and send for review
          </Button>
          <p className="text-xs text-muted-foreground">
            Your account number is stored encrypted. CauseKind staff see only the last 4 digits. We will never ask for your OTP, PIN or password.
          </p>
        </form>
      )}
    </main>
  );
}
