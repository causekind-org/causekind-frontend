"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarPlus, CircleCheck, Clock, MessageCircle, TriangleAlert } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { deliveryAddressPending, nextStepCopy, type HandoverViewModel } from "./model";
import { DeliveryAddressStep, type DeliveryAddressActions } from "./HandoverDeliveryAddress";
import { handoverPrimary, handoverSecondary } from "./handoverStyles";
import { ConfirmNoIssueButton } from "./HandoverSafetyActions";
import { HandoverConfirmationPanel, type DonorConfirmPayload, type DoneeConfirmPayload } from "./HandoverConfirmationPanel";
import { ReceiptPrinter } from "@/components/receipt/ReceiptPrinter";
import { itemHandoverReceipt } from "@/components/receipt/donationReceipts";

/**
 * "Your next step" — the one panel the main column always opens with.
 *
 * <p>The old hubs made the user assemble this themselves from a vertical timeline
 * of every stage at equal weight. Here exactly one thing is prominent, it is
 * role-specific, and it changes as the state advances — with a short transform
 * transition so the change is noticed without being animated at.
 */
export function HandoverNextAction({
  vm, otp, onSchedule, onGenerateOtp, onDonorConfirm, onDoneeConfirm, onVerifyOtp, proof, onOpenChat, onChanged, deliveryActions, confirmPanel, schedulePanel,
}: {
  vm: HandoverViewModel;
  otp: string | null;
  onSchedule: () => void;
  onGenerateOtp: () => Promise<void>;
  onDonorConfirm: (p: DonorConfirmPayload) => Promise<void>;
  onDoneeConfirm: (p: DoneeConfirmPayload) => Promise<void>;
  onVerifyOtp?: (otp: string) => Promise<void>;
  proof?: import("./HandoverProofSection").HandoverProofControls;
  onOpenChat?: () => void;
  onChanged: () => void;
  /** Absent on a flow that can't take a delivery address. */
  deliveryActions?: DeliveryAddressActions;
  /** Replaces the confirmation panel (NGO drives only); absent elsewhere. */
  confirmPanel?: React.ReactNode;
  /** Shown in place of the donor's "Schedule handover" button when set (NGO drives only). */
  schedulePanel?: React.ReactNode;
}) {
  const copy = nextStepCopy(vm);
  const donor = vm.role === "DONOR";
  // A courier delivery can't be sent without the address — while it's missing,
  // getting it is the action, in place of confirming the handover.
  const addressFirst = deliveryActions != null && deliveryAddressPending(vm);

  return (
    <motion.section
      key={vm.state}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      aria-labelledby="next-step-heading"
      className="rounded-lg border border-[var(--handover-accent)]/25 bg-[var(--handover-soft)] p-3.5 sm:p-5"
    >
      <p className="text-2xs font-bold uppercase tracking-wider text-[var(--handover-accent)]">
        Your next step
      </p>
      <h1 id="next-step-heading" className="mt-1 text-base font-bold text-stone-900 dark:text-stone-100 sm:text-2xl">
        {copy.title}
      </h1>
      <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-stone-600 dark:text-stone-300">
        {copy.body}
      </p>

      <div className="mt-4">
        {/* Deliberately not a switch over every state — several states have no
            action at all, and inventing a button for them would be noise. */}
        {vm.state === "awaiting_schedule" && (
          donor ? (schedulePanel ?? (
            <Button onClick={onSchedule} className={`${handoverPrimary} w-full sm:w-auto`}>
              <CalendarPlus aria-hidden /> Schedule handover
            </Button>
          )) : (
            <WaitingRow onOpenChat={onOpenChat} label="Message the donor" />
          )
        )}

        {addressFirst && <DeliveryAddressStep vm={vm} actions={deliveryActions!} />}

        {/* The donor's way out of a half-settled schedule. Without it this state
            rendered no control at all, so a match left on a status the server
            won't confirm from had nothing on the page that could move it. */}
        {vm.state === "scheduled" && donor && !addressFirst && (
          <Button onClick={onSchedule} variant="outline" className={handoverSecondary}>
            <CalendarPlus aria-hidden /> Check the schedule
          </Button>
        )}

        {vm.state === "scheduled" && !donor && !addressFirst && (
          <WaitingRow onOpenChat={onOpenChat} label="Ask for another time" />
        )}

        {!addressFirst && (vm.state === "ready_to_handover" || vm.state === "partially_confirmed") && (
          <NeedsConfirmation confirmPanel={confirmPanel}
            vm={vm} otp={otp}
            onGenerateOtp={onGenerateOtp}
            onDonorConfirm={onDonorConfirm}
            onDoneeConfirm={onDoneeConfirm}
              onVerifyOtp={onVerifyOtp}
              proof={proof}
            onOpenChat={onOpenChat}
          />
        )}

        {/* NGO drive offers: the photo step (the drive's panel) completes the handover. */}
        {vm.state === "photo_pending" && confirmPanel && <div className="-mx-1" data-testid="handover-photo-step">{confirmPanel}</div>}
        {vm.state === "at_risk" && (
          <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            Our team has been notified. Keep talking in the chat if you can still make it work.
          </p>
        )}

        {vm.state === "issue_window" && (
          donor ? (
            <p className="flex items-start gap-2 text-sm text-stone-600 dark:text-stone-400">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" aria-hidden />
              Nothing to do — this closes on its own shortly.
            </p>
          ) : vm.flow === "NGO_OFFER" ? (
            // The "Everything's fine" action is lower on the page; this card only points the way.
            <p className="text-sm text-stone-600 dark:text-stone-400" data-testid="drive-issue-window-hint">
              If something is wrong with the items, use “Report a problem” below.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <ConfirmNoIssueButton offerId={vm.id} onDone={onChanged} />
              <p className="w-full text-xs text-stone-500 dark:text-stone-400">
                If something is wrong, use “Report a problem” below instead.
              </p>
            </div>
          )
        )}

        {vm.state === "completed" && <Completion vm={vm} />}
      </div>
    </motion.section>
  );
}

function NeedsConfirmation({ vm, otp, onGenerateOtp, onDonorConfirm, onDoneeConfirm, onVerifyOtp, proof, onOpenChat, confirmPanel }: {
  confirmPanel?: React.ReactNode;
  vm: HandoverViewModel;
  otp: string | null;
  onGenerateOtp: () => Promise<void>;
  onDonorConfirm: (p: DonorConfirmPayload) => Promise<void>;
  onDoneeConfirm: (p: DoneeConfirmPayload) => Promise<void>;
  onVerifyOtp?: (otp: string) => Promise<void>;
  proof?: import("./HandoverProofSection").HandoverProofControls;
  onOpenChat?: () => void;
}) {
  const donor = vm.role === "DONOR";
  const youConfirmed = donor ? vm.confirmation.donorConfirmedAt : vm.confirmation.doneeConfirmedAt;

  // Already done your part: there is genuinely nothing to submit, so offer the
  // only useful thing left — a nudge.
  if (youConfirmed) {
    const showConfirmationPanel = donor && vm.confirmation.doneeConfirmedAt == null;
    return (
      <div className="space-y-4">
        {showConfirmationPanel && (
          <div className="-mx-1">
            {confirmPanel ?? (
            <HandoverConfirmationPanel
              vm={vm}
              otp={otp}
              onGenerateOtp={onGenerateOtp}
              onDonorConfirm={onDonorConfirm}
              onDoneeConfirm={onDoneeConfirm}
              onVerifyOtp={onVerifyOtp}
              proof={proof}
            />
            )}
          </div>
        )}
        <WaitingRow onOpenChat={onOpenChat} label="Send them a nudge" />
      </div>
    );
  }

  return (
    <div className="-mx-1">
      {confirmPanel ?? (
      <HandoverConfirmationPanel
        vm={vm}
        otp={otp}
        onGenerateOtp={onGenerateOtp}
        onDonorConfirm={onDonorConfirm}
        onDoneeConfirm={onDoneeConfirm}
              onVerifyOtp={onVerifyOtp}
              proof={proof}
      />
      )}
    </div>
  );
}

function WaitingRow({ onOpenChat, label }: { onOpenChat?: () => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="flex items-center gap-1.5 text-sm text-stone-500 dark:text-stone-400">
        <Clock className="h-4 w-4" aria-hidden /> Nothing needed from you right now
      </span>
      {onOpenChat && (
        <Button variant="outline" onClick={onOpenChat} className={handoverSecondary}>
          <MessageCircle aria-hidden /> {label}
        </Button>
      )}
    </div>
  );
}

/**
 * Completion, role-specific.
 *
 * <p>A donor gave something and may be thanked for it. A recipient received help,
 * and telling them they "performed an act of kindness" would be both untrue and
 * patronising — so the donee sees a plain receipt.
 */
function Completion({ vm }: { vm: HandoverViewModel }) {
  const qty = vm.confirmation.doneeConfirmedQty ?? vm.confirmation.donorConfirmedQty;
  const offered = vm.offeredQuantity;
  const [drive, setDrive] = React.useState<any>(null);
  const [proof, setProof] = React.useState<any>(null);

  React.useEffect(() => {
    if (vm.flow === "NGO_OFFER" && vm.parentId) {
      import("@/lib/api").then(({ getNgoDrive, getNgoDriveProof }) => {
        getNgoDrive(vm.parentId!).then(setDrive).catch(() => {});
        getNgoDriveProof(vm.parentId!).then(setProof).catch(() => {});
      });
    }
  }, [vm.flow, vm.parentId]);

  if (vm.flow === "NGO_OFFER") {
    const isFulfilled = vm.rawStatus === "FULFILLED";
    const isPartial = vm.rawStatus === "RECEIVED_PARTIAL";
    const itemStr = drive?.itemName || "items";

    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-800 dark:bg-green-950/30 dark:text-green-300">
          <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {vm.role === "DONOR" ? (
              isPartial
                ? `The NGO received ${qty} of your ${offered} ${itemStr}. The rest went back to the drive's needed amount.`
                : `Received by ${vm.counterpart.name}: ${qty} ${itemStr}.`
            ) : (
              "Item received and confirmed."
            )}
          </span>
        </div>

        {isFulfilled && drive && proof && vm.role === "DONOR" && (
          <div className="mt-4 p-4 border border-green-200 bg-white rounded-lg shadow-sm">
            <h3 className="font-bold text-green-900 mb-2">Drive Complete!</h3>
            <p className="text-sm text-green-800 mb-3">
              Your {qty} {itemStr} reached {drive.beneficiaryCount} {drive.beneficiaryGroup}.
            </p>
            {proof.media && proof.media.length > 0 && (
              <div className="flex gap-2 overflow-x-auto mb-3 pb-2">
                {proof.media.slice(0, 3).map((m: any, i: number) => (
                  <img key={i} src={m.mediaUrl} alt="Distribution proof" className="h-24 w-24 object-cover rounded shadow-sm border border-stone-200 shrink-0" />
                ))}
              </div>
            )}
            <Button asChild variant="outline" size="sm" className={handoverSecondary}>
              <Link href={`/drives/${drive.id}/proof`}>View impact report</Link>
            </Button>
          </div>
        )}

        {vm.certificateHref ? (
          <Button asChild className={handoverPrimary}>
             <Link href={vm.certificateHref}>View certificate</Link>
          </Button>
        ) : (
          <p className="text-xs text-stone-500 dark:text-stone-400">
            {vm.role === "DONOR" && !isFulfilled ? "Your certificate will be available once the NGO completes the drive and uploads proof of distribution." : ""}
          </p>
        )}
        
        <div className="pt-2">
          <Button asChild variant="outline" className={handoverSecondary}>
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-800 dark:bg-green-950/30 dark:text-green-300">
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          {qty != null && <><strong>{qty}</strong> item{qty === 1 ? "" : "s"} — </>}
          {vm.role === "DONOR" ? "handed over and confirmed by both sides." : "received and confirmed by both sides."}
        </span>
      </div>

      {/* The donor's receipt prints out of a small thermal printer; tearing it
          off opens the certificate when there is one. Donor side only. */}
      {vm.role === "DONOR" && (() => {
        const r = itemHandoverReceipt({
          item: vm.title,
          quantity: qty ?? offered,
          receiverName: vm.counterpart.name,
          transactionCode: vm.transactionCode,
          certificateCode: vm.certificateCode,
          completedAt: vm.completedAt,
        });
        return (
          <div className="py-2">
            <ReceiptPrinter
              title="CauseKind"
              subtitle="Thank you for giving"
              blocks={r.blocks}
              barcode={r.barcode}
              footer="You made someone's day easier."
              width={290}
              onTear={() => { if (vm.certificateHref) setTimeout(() => { window.location.href = vm.certificateHref!; }, 700); }}
            />
          </div>
        );
      })()}

      {/* MATCH mints a certificate code at dual confirmation; OFFER issues a
          downloadable certificate after the issue window. Different artefacts,
          shown as what each actually is. */}
      {vm.certificateCode && (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Delivery record:{" "}
          <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-xs dark:bg-zinc-800">
            {vm.certificateCode}
          </span>
        </p>
      )}
      {vm.certificateHref && (
        <Button onClick={() => { window.location.href = vm.certificateHref!; }} className={handoverPrimary}>
          View your certificate
        </Button>
      )}
      {vm.role === "DONEE" && vm.flow === "OFFER" && (
        <p className="text-xs text-stone-500 dark:text-stone-400">
          If a problem surfaces within 48 hours of handover, you can still report it below.
        </p>
      )}
      
      <div className="pt-2">
        <Button asChild variant="outline" className={handoverSecondary}>
          <Link href="/dashboard">
            Back to dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
