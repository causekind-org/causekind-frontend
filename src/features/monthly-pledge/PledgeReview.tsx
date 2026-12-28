"use client";

import { ArrowLeft, Lock, LoaderCircle, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { WhatsAppUpdatesTick } from "@/components/WhatsAppUpdatesTick";
import { LandingText } from "@/components/LandingTranslation";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { inr } from "./causes";
import type { Mission } from "./missionData";
import { GoesTo } from "./MissionProof";
import m from "./mp.module.css";

/** The checkout's last step: one ticket with the real totals, the autopay consent, and the Razorpay approval. */
export function PledgeReview({ mission, amount, tip, total, monthlyDay, wants80g, email, consent, setConsent, consentError, busy, payError, whatsappUpdates, setWhatsappUpdates, onBack, onSubmit }: {
  mission: Mission; amount: number; tip: number; total: number; monthlyDay: string; wants80g: boolean; email: string;
  consent: boolean; setConsent: (v: boolean) => void; consentError: string | null; busy: boolean; payError: string | null;
  /** Null for a signed-in donor, who is not asked again. */
  whatsappUpdates: boolean | null; setWhatsappUpdates: (v: boolean) => void;
  onBack: () => void; onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <div className={m.root}>
      <form className={m.wrap} style={{ padding: "32px 20px 64px", display: "flex", flexDirection: "column", gap: 24 }} onSubmit={onSubmit} noValidate>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <button type="button" className={m.ghost} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /><LandingText>Edit details</LandingText></button>
          <span style={{ display: "inline-flex", gap: 10, alignItems: "center", fontSize: 14, fontWeight: 700 }}>
            <span className={m.progress} aria-hidden="true"><span /><span /></span><LandingText>Step 2 of 2 · Review</LandingText>
          </span>
        </div>

        <section className={m.ticket} aria-labelledby="pr-h">
          <div className={m.ticketPic}>
            {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
            {mission.image && <img src={resolveMediaUrl(mission.image) ?? undefined} alt="" />}
            <div className={m.scrimUp} aria-hidden="true" />
            <div className={m.ticketCap}>
              <span><LandingText>Your monthly pledge to</LandingText></span>
              <b><LandingText>{mission.title}</LandingText></b>
              <span><LandingText>Collected by Sahas Charitable Trust through CauseKind</LandingText></span>
            </div>
          </div>
          <div className={m.ticketBody}>
            <h1 id="pr-h" className={m.h2} style={{ margin: 0 }}><LandingText>Check, then approve.</LandingText></h1>
            <div className={m.big}><b>{inr(total)}</b><span><LandingText>every month</LandingText></span></div>
            <GoesTo title={mission.title} />
            <dl className={m.facts}>
              <div><dt><LandingText>Donation</LandingText></dt><dd>{inr(amount)}</dd></div>
              <div><dt><LandingText>Support to CauseKind</LandingText></dt><dd>{tip ? inr(tip) : <LandingText>None</LandingText>}</dd></div>
              <div><dt><LandingText>First payment</LandingText></dt><dd><LandingText>Today</LandingText></dd></div>
              <div><dt><LandingText>Then monthly from</LandingText></dt><dd>{monthlyDay}</dd></div>
              <div><dt><LandingText>Receipts</LandingText></dt><dd style={{ overflowWrap: "anywhere" }}>{email}</dd></div>
              <div><dt><LandingText>80G receipt</LandingText></dt><dd><LandingText>{wants80g ? "Yes" : "Not asked"}</LandingText></dd></div>
            </dl>
            <label className={m.consent}>
              <input id="pf-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} aria-invalid={!!consentError} aria-describedby={consentError ? "pr-consent-err" : undefined} />
              <span>
                <LandingText>I authorise CauseKind to charge</LandingText> <b>{inr(total)}</b>{tip > 0 ? <> ({inr(amount)} <LandingText>donation</LandingText> + {inr(tip)} <LandingText>support to CauseKind</LandingText>)</> : null} <LandingText>every month through Razorpay autopay, starting today, until I pause or stop it. I can do that any time from the link in my email.</LandingText>
              </span>
            </label>
            {consentError && <p id="pr-consent-err" className={m.err} role="alert"><LandingText>{consentError}</LandingText></p>}
            {whatsappUpdates !== null && <WhatsAppUpdatesTick checked={whatsappUpdates} onChange={setWhatsappUpdates} className={m.consent} inputClassName="" />}
            <button type="submit" className={m.cta} disabled={busy}>
              {busy ? <LoaderCircle size={18} className={m.pulse} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}
              <LandingText>Approve on Razorpay</LandingText>
            </button>
            {payError && <p className={m.err} role="alert">{payError}</p>}
            <p className={m.fine} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              <Lock size={13} aria-hidden="true" /><LandingText>Your bank or UPI app asks you to approve the mandate. Donations are not refundable once given; see our</LandingText>
              <Link href="/refund"><LandingText>refund policy</LandingText></Link>.
            </p>
          </div>
        </section>
      </form>
    </div>
  );
}
