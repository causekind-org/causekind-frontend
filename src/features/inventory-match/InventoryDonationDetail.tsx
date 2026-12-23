"use client";

import { useState } from "react";
import { Award, Check, CheckCircle2, Copy, ExternalLink, Heart, Loader2, MapPin, PackageCheck, Truck, Users, XCircle } from "lucide-react";
import { answerDonorCourier, type InventoryDonation, type InventoryDonationMatch } from "@/lib/api";
import Link from "@/components/AppLink";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UiText, useUiText } from "@/components/UiText";

const CARD = "rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900";
const PRIMARY = "min-h-11 w-full rounded-xl bg-[var(--ck-role-accent)] px-5 text-sm font-bold text-white hover:bg-[var(--ck-role-accent)] hover:opacity-90 sm:w-auto dark:text-zinc-950";
const SECONDARY = "min-h-11 w-full rounded-xl px-5 text-sm font-bold sm:w-auto";
const HEADING = "flex items-center gap-2 text-base font-bold text-stone-900 dark:text-stone-100";
const BODY = "mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-400";
const ICON = "size-5 shrink-0 text-[var(--ck-role-accent)]";

/** Steps on the line: Send it, At our centre, Matched, Delivered. 4 when all are done. */
export function donationStep(d: InventoryDonation): number {
  if (d.stage === "DELIVERED") return 4;
  if (d.matches.length > 0) return 2;
  return d.stage === "RECEIVED" ? 1 : 0;
}

/** A donor's item given to the CauseKind centre, from "send it" to the family's thank-you. */
export function InventoryDonationDetail({ donation, onChange, onStale }: {
  donation: InventoryDonation;
  onChange: (d: InventoryDonation) => void;
  /** After a refused answer: the item probably moved on somewhere else. */
  onStale: () => void;
}) {
  return (
    <div className="space-y-4 sm:space-y-5">
      <section className={CARD}>
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[var(--ck-role-soft)] text-[var(--ck-role-accent)]">
            <PackageCheck className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="break-words text-xl font-bold leading-tight text-stone-900 sm:text-2xl dark:text-stone-100">
              {donation.quantity} × {donation.itemName}
            </h1>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400"><UiText>Given to the CauseKind centre</UiText></p>
          </div>
        </div>
        {donation.stage !== "CLOSED" && <Progress now={donationStep(donation)} />}
      </section>

      {donation.stage === "SEND" && <SendIt donation={donation} />}
      {donation.stage === "RECEIVED" && donation.matches.length === 0 && (
        <section className={CARD}>
          <h2 className={HEADING}><CheckCircle2 className={ICON} aria-hidden /><UiText>Your item is safely with us</UiText></h2>
          <p className={BODY}><UiText>We are finding a family who needs it. We will tell you here and by email. You don&apos;t need to do anything now.</UiText></p>
        </section>
      )}
      {donation.matches.map((m) => <Family key={m.id} match={m} total={donation.quantity} onChange={onChange} onStale={onStale} />)}
      {donation.stage === "RECEIVED" && donation.matches.length > 0 && donation.available > 0 && (
        <p className="px-1 text-sm text-stone-600 dark:text-stone-400">
          <UiText>Items still at our centre:</UiText> <b className="text-stone-900 dark:text-stone-100">{donation.available}</b>
        </p>
      )}
      {donation.certificateNumber && (
        <section className={CARD}>
          <h2 className={HEADING}><Award className={ICON} aria-hidden /><UiText>Your certificate of kindness</UiText></h2>
          <p className={BODY}><UiText>We sent it to your email. Certificate number:</UiText> <b className="whitespace-nowrap text-stone-900 dark:text-stone-100">{donation.certificateNumber}</b></p>
          <Link href={`/certificate?certNumber=${encodeURIComponent(donation.certificateNumber)}`}
            className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--ck-role-accent)] hover:underline">
            <UiText>Open certificate</UiText><ExternalLink className="size-4" aria-hidden />
          </Link>
        </section>
      )}
      {donation.stage === "CLOSED" && (
        <section className={CARD}>
          <h2 className={HEADING}><XCircle className="size-5 shrink-0 text-stone-500" aria-hidden /><UiText>This donation is closed</UiText></h2>
          <p className={BODY}><UiText>We are not waiting for this item any more. Thank you for offering it.</UiText></p>
        </section>
      )}
    </div>
  );
}

function Progress({ now }: { now: number }) {
  const ui = useUiText();
  const steps = [ui("Send it"), ui("At our centre"), ui("Matched"), ui("Delivered")];
  return (
    <ol aria-label={ui("Progress")} className="mt-6 grid grid-cols-4">
      {steps.map((label, i) => {
        const done = i < now;
        const current = i === now;
        return (
          <li key={label} aria-current={current ? "step" : undefined} className="relative flex flex-col items-center gap-2 text-center">
            {i > 0 && (
              <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${
                done || current ? "bg-[var(--ck-role-accent)]" : "bg-stone-200 dark:bg-zinc-700"}`} />
            )}
            <span className={`relative z-10 flex size-8 items-center justify-center rounded-full text-xs font-bold ${
              done
                ? "bg-[var(--ck-role-accent)] text-white dark:text-zinc-950"
                : current
                  ? "bg-white text-[var(--ck-role-accent)] ring-2 ring-[var(--ck-role-accent)] dark:bg-zinc-900"
                  : "bg-white text-stone-500 ring-2 ring-stone-200 dark:bg-zinc-900 dark:text-stone-400 dark:ring-zinc-700"
            }`}>
              {done ? <Check className="size-4" aria-hidden /> : i + 1}
            </span>
            <span className={`px-0.5 text-xs leading-tight ${done || current ? "font-semibold text-stone-900 dark:text-stone-100" : "text-stone-500 dark:text-stone-400"}`}>
              {label}{done && <span className="sr-only"> ({ui("done")})</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function SendIt({ donation }: { donation: InventoryDonation }) {
  const ui = useUiText();
  const courier = donation.inboundMethod === "COURIER";
  async function copy() {
    try {
      await navigator.clipboard.writeText(donation.centreAddress);
      toast.success(ui("Address copied."));
    } catch {
      toast.error(ui("Could not copy. Please copy it by hand."));
    }
  }
  return (
    <section className={CARD}>
      <h2 className={HEADING}>
        {courier ? <Truck className={ICON} aria-hidden /> : <MapPin className={ICON} aria-hidden />}
        {courier ? ui("Courier your item to our centre") : ui("Bring your item to our centre")}
      </h2>
      <p className={BODY}>
        {courier
          ? ui("You can use any courier. You pay for it, and CauseKind will not ask you for any other money.")
          : ui("Please bring it to this address. We will tell you as soon as we have it.")}
      </p>
      <p className="mt-4 rounded-xl bg-stone-50 p-4 text-sm leading-relaxed text-stone-800 dark:bg-zinc-800/60 dark:text-stone-200">{donation.centreAddress}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Button className={PRIMARY} onClick={copy}><Copy className="size-4" aria-hidden /><UiText>Copy address</UiText></Button>
        <a
          href={donation.centreMapUrl} target="_blank" rel="noreferrer"
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 px-5 text-sm font-bold text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] sm:w-auto dark:border-zinc-700 dark:text-stone-100 dark:hover:bg-zinc-800"
        >
          <ExternalLink className="size-4" aria-hidden /><UiText>Open in Google Maps</UiText>
        </a>
      </div>
    </section>
  );
}

function Family({ match, total, onChange, onStale }: {
  match: InventoryDonationMatch; total: number; onChange: (d: InventoryDonation) => void; onStale: () => void;
}) {
  const ui = useUiText();
  const done = match.status === "DELIVERED";
  return (
    <section className={CARD}>
      <h2 className={HEADING}>
        {done ? <CheckCircle2 className={ICON} aria-hidden /> : match.status === "ON_THE_WAY" ? <Truck className={ICON} aria-hidden /> : <Users className={ICON} aria-hidden />}
        {done ? ui("Your gift has reached them") : match.status === "ON_THE_WAY" ? ui("On the way to the family") : ui("We found a family for your gift")}
      </h2>
      <p className={BODY}>
        <UiText>Family in:</UiText> <b className="text-stone-900 dark:text-stone-100">{match.city}</b>
        {total > 1 && <> · <UiText>Quantity:</UiText> <b className="text-stone-900 dark:text-stone-100">{match.quantity}</b></>}
      </p>
      {match.receivedPhotoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, which the image optimizer can't cache
        <img src={match.receivedPhotoUrl} alt={ui("Your item with the family")} className="mt-4 max-h-80 w-full rounded-xl bg-stone-100 object-contain dark:bg-zinc-800" />
      )}
      {match.message && (
        <figure className="mt-4 rounded-xl bg-[var(--ck-role-soft)] p-4">
          <figcaption className="flex items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-200">
            <Heart className="size-4 text-[var(--ck-role-accent)]" aria-hidden /><UiText>A message from the family</UiText>
          </figcaption>
          <blockquote className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-stone-800 dark:text-stone-100">{match.message}</blockquote>
        </figure>
      )}
      {match.askCourier && <Courier match={match} onChange={onChange} onStale={onStale} />}
    </section>
  );
}

function Courier({ match, onChange, onStale }: {
  match: InventoryDonationMatch; onChange: (d: InventoryDonation) => void; onStale: () => void;
}) {
  const ui = useUiText();
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirmNo, setConfirmNo] = useState(false);

  async function answer(pays: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      onChange(await answerDonorCourier(match.id, pays));
      setChanging(false);
      toast.success(!pays && match.mustPay ? ui("Thank you for telling us. We will look for another family.") : ui("Your answer is saved."));
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : ui("Something went wrong. Please try again."));
      onStale();
    } finally {
      setBusy(false);
    }
  }

  if (match.pays !== null && !changing) {
    const text = match.mustPay
      ? match.pays
        ? ui("Thank you! Our team will contact you about the courier charges.")
        : ui("Okay. Without the courier charges we can't send it to this family, so our team will find another match.")
      : match.pays
        ? ui("Thank you for offering! The family will pay the courier charges, so you don't need to pay anything.")
        : ui("No problem. The family will pay the courier charges. Thank you for your gift.");
    return (
      <div className="mt-5 border-t border-stone-200 pt-5 dark:border-zinc-800">
        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100"><UiText>Courier charges</UiText></h3>
        <p className={BODY}>{text}</p>
        <Button variant="outline" className={`${SECONDARY} mt-4`} onClick={() => setChanging(true)}><UiText>Change my answer</UiText></Button>
      </div>
    );
  }
  return (
    <div className="mt-5 border-t border-stone-200 pt-5 dark:border-zinc-800">
      <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100"><UiText>Can you pay the courier charges to send it to them?</UiText></h3>
      <p className={BODY}>
        {match.mustPay
          ? ui("The family can't pay the courier, so we need your help for it to reach them.")
          : ui("It is fine to say no. We will still send your gift.")}
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <Button className={PRIMARY} disabled={busy} onClick={() => void answer(true)}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}<UiText>Yes, I can pay</UiText>
        </Button>
        <Button variant="outline" className={SECONDARY} disabled={busy} onClick={() => match.mustPay ? setConfirmNo(true) : void answer(false)}><UiText>No, I can&apos;t</UiText></Button>
      </div>
      {/* Nobody else can pay, so this No ends the match. */}
      <AlertDialog open={confirmNo} onOpenChange={setConfirmNo}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle><UiText>Say no to the courier charges?</UiText></AlertDialogTitle>
            <AlertDialogDescription>
              <UiText>The family can&apos;t pay either, so your item will not go to them. It stays safe at our centre, and we will look for another family.</UiText>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-11"><UiText>Go back</UiText></AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => void answer(false)}><UiText>Yes, say no</UiText></AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
