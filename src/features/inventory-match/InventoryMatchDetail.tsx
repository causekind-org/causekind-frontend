"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, CheckCircle2, Copy, HandCoins, Heart, Loader2, MapPin, PackageCheck, Pencil, Truck, XCircle } from "lucide-react";
import {
  answerInventoryMatch, confirmInventoryReceived, saveInventoryAddress, sendInventoryMessage, type InventoryMatch,
} from "@/lib/api";
import { toast } from "@/lib/toast";
import { compressImageIfNeeded } from "@/lib/imageCompression";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import { UiText, useUiText } from "@/components/UiText";
import {
  addressErrors, currentStep, fromSavedAddress, isClosed, toAddressBody, type AddressErrors, type AddressForm,
} from "./inventoryMatch";

const CARD = "rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 dark:border-zinc-800 dark:bg-zinc-900";
const PRIMARY = "min-h-11 w-full rounded-xl bg-[#1e3a60] px-5 text-sm font-bold text-white hover:bg-[#162d4a] disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 sm:w-auto dark:bg-blue-300 dark:text-slate-900 dark:hover:bg-blue-200";
const SECONDARY = "min-h-11 w-full rounded-xl px-5 text-sm font-bold sm:w-auto";
const INPUT = `${controlClass} min-h-11`;
const HEADING = "text-base font-bold text-stone-900 dark:text-stone-100";
const BODY = "mt-1 text-sm leading-relaxed text-stone-600 dark:text-stone-400";

type Props = {
  match: InventoryMatch;
  /** Used to fill the address form the first time. */
  contact: { name: string; phone: string; city: string };
  onChange: (m: InventoryMatch) => void;
  /** After a refused action: the match probably moved on somewhere else. */
  onStale: () => void;
};

/** A donee's item from the CauseKind centre, from "do you want it?" to the thank-you. */
export function InventoryMatchDetail({ match, contact, onChange, onStale }: Props) {
  const ui = useUiText();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<InventoryMatch>, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      onChange(await action());
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : ui("Something went wrong. Please try again."));
      onStale();
      return false;
    } finally {
      setBusy(false);
    }
  }

  const step = { match, busy, run };
  return (
    <div className="space-y-4 sm:space-y-5">
      <section className={CARD}>
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#eef4fc] text-[#1e3a60] dark:bg-slate-800 dark:text-blue-200">
            <PackageCheck className="size-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="break-words text-xl font-bold leading-tight text-stone-900 sm:text-2xl dark:text-stone-100">
              {match.quantity} × {match.itemName}
            </h1>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400"><UiText>From the CauseKind centre</UiText></p>
            {match.requestTitle && (
              <p className="mt-0.5 break-words text-sm text-stone-500 dark:text-stone-400">
                <UiText>For your request:</UiText> {match.requestTitle}
              </p>
            )}
          </div>
        </div>
        {!isClosed(match) && <Progress match={match} />}
      </section>

      {match.status === "ASSIGNED" && <Answer {...step} />}
      {match.status === "AWAITING_ADDRESS" && <Address {...step} contact={contact} />}
      {match.status === "READY_TO_SHIP" && <Packing {...step} contact={contact} />}
      {(match.status === "SHIPPED" || match.status === "AWAITING_PHOTO") && <OnTheWay {...step} />}
      {match.status === "DELIVERED" && <Received {...step} />}
      {isClosed(match) && <Closed match={match} />}

      {!isClosed(match) && match.status !== "DELIVERED" && <CourierPayer match={match} />}
    </div>
  );
}

type StepProps = {
  match: InventoryMatch;
  busy: boolean;
  run: (action: () => Promise<InventoryMatch>, done: string) => Promise<boolean>;
};

function Progress({ match }: { match: InventoryMatch }) {
  const ui = useUiText();
  const now = currentStep(match);
  const steps = [ui("Found"), ui("Address"), ui("On the way"), ui("Received")];
  return (
    <ol aria-label={ui("Progress")} className="mt-6 grid grid-cols-4">
      {steps.map((label, i) => {
        const done = i < now;
        const current = i === now;
        return (
          <li key={label} aria-current={current ? "step" : undefined} className="relative flex flex-col items-center gap-2 text-center">
            {i > 0 && (
              <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 ${
                done || current ? "bg-[#1e3a60] dark:bg-blue-300" : "bg-stone-200 dark:bg-zinc-700"}`} />
            )}
            <span className={`relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold ${
              done
                ? "border-[#1e3a60] bg-[#1e3a60] text-white dark:border-blue-300 dark:bg-blue-300 dark:text-slate-900"
                : current
                  ? "border-transparent bg-white text-[#1e3a60] ring-2 ring-[#1e3a60] dark:bg-zinc-900 dark:text-blue-200 dark:ring-blue-300"
                  : "border-stone-200 bg-white text-stone-400 dark:border-zinc-700 dark:bg-zinc-900"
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

function CourierPayer({ match }: { match: InventoryMatch }) {
  const ui = useUiText();
  const text = match.courierPayer === "DONOR"
    ? ui("The donor pays the courier. It is free for you.")
    : match.courierPayer === "TO_CONFIRM"
      ? ui("You told us you can't pay the courier. We are asking the donor if they can pay.")
      : ui("You pay the courier when the item is delivered.");
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
      <HandCoins className="mt-0.5 size-5 shrink-0 text-[#1e3a60] dark:text-blue-200" aria-hidden />
      <div>
        <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100"><UiText>Courier charges</UiText></h2>
        <p className="mt-0.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">{text}</p>
      </div>
    </div>
  );
}

function Answer({ match, busy, run }: StepProps) {
  const ui = useUiText();
  const [confirmNo, setConfirmNo] = useState(false);
  return (
    <section className={CARD}>
      <h2 className={HEADING}><UiText>Do you want this item?</UiText></h2>
      <p className={BODY}><UiText>We have it at our centre and will send it to you by courier. If you say yes, we will ask for your address next.</UiText></p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row">
        <Button className={PRIMARY} disabled={busy} onClick={() => run(() => answerInventoryMatch(match.id, true), ui("Great! Now add your address."))}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
          <UiText>Yes, I want it</UiText>
        </Button>
        <Button variant="outline" className={SECONDARY} disabled={busy} onClick={() => setConfirmNo(true)}>
          <UiText>No, thank you</UiText>
        </Button>
      </div>

      <AlertDialog open={confirmNo} onOpenChange={setConfirmNo}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle><UiText>Say no to this item?</UiText></AlertDialogTitle>
            <AlertDialogDescription>
              <UiText>The item will go to someone else. Your request stays open, and we will keep looking for you.</UiText>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-11"><UiText>Go back</UiText></AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-white hover:bg-destructive/90"
              onClick={() => void run(() => answerInventoryMatch(match.id, false), ui("Thank you for telling us."))}>
              <UiText>Yes, say no</UiText>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function Address({ match, busy, run, contact, onClose }: StepProps & { contact: Props["contact"]; onClose?: () => void }) {
  const ui = useUiText();
  const [form, setForm] = useState<AddressForm>(() => fromSavedAddress(match.deliveryAddress)
    ?? { name: contact.name, phone: contact.phone, street: "", city: contact.city, pincode: "" });
  const [errors, setErrors] = useState<AddressErrors>({});
  const formRef = useRef<HTMLFormElement>(null);

  const set = (key: keyof AddressForm) => (e: { target: { value: string } }) => {
    const { value } = e.target;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = addressErrors(form);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    if (await run(() => saveInventoryAddress(match.id, toAddressBody(form)), ui("Address saved."))) onClose?.();
  }

  return (
    <section className={CARD}>
      <h2 className={HEADING}><UiText>Where should we send it?</UiText></h2>
      <p className={BODY}><UiText>Please check it carefully. The courier will use this address and phone number.</UiText></p>
      <form ref={formRef} onSubmit={submit} noValidate className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <WizardField label={ui("Full name")} required error={errors.name && ui("Enter the name of the person who will receive it")}>
            {(f) => <input id={f.id} name="name" aria-describedby={f.describedBy} aria-invalid={f.invalid} autoComplete="name" maxLength={120}
              value={form.name} onChange={set("name")} className={INPUT} />}
          </WizardField>
          <WizardField label={ui("Phone number")} required error={errors.phone && ui("Enter a 10-digit phone number the courier can call")}>
            {(f) => <input id={f.id} name="phone" type="tel" inputMode="tel" aria-describedby={f.describedBy} aria-invalid={f.invalid} autoComplete="tel"
              maxLength={16} value={form.phone} onChange={set("phone")} className={INPUT} />}
          </WizardField>
        </div>
        <WizardField label={ui("House number, street and area")} required error={errors.street && ui("Enter your house number, street and area")}>
          {(f) => <textarea id={f.id} name="street" rows={3} aria-describedby={f.describedBy} aria-invalid={f.invalid} autoComplete="street-address"
            maxLength={600} value={form.street} onChange={set("street")} className={INPUT} />}
        </WizardField>
        <div className="grid gap-4 sm:grid-cols-2">
          <WizardField label={ui("City and state")} required error={errors.city && ui("Enter your city")}>
            {(f) => <input id={f.id} name="city" aria-describedby={f.describedBy} aria-invalid={f.invalid} maxLength={100}
              value={form.city} onChange={set("city")} className={INPUT} />}
          </WizardField>
          <WizardField label={ui("Pincode")} required error={errors.pincode && ui("Enter the 6-digit pincode")}>
            {(f) => <input id={f.id} name="pincode" inputMode="numeric" autoComplete="postal-code" aria-describedby={f.describedBy} aria-invalid={f.invalid}
              maxLength={6} value={form.pincode} onChange={set("pincode")} className={INPUT} />}
          </WizardField>
        </div>
        <div className="flex flex-col gap-3 pt-1 sm:flex-row">
          <Button type="submit" className={PRIMARY} disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}<UiText>Save address</UiText>
          </Button>
          {onClose && <Button type="button" variant="outline" className={SECONDARY} disabled={busy} onClick={onClose}><UiText>Go back</UiText></Button>}
        </div>
      </form>
    </section>
  );
}

function SavedAddress({ text }: { text: string }) {
  return (
    <div className="mt-4 flex items-start gap-3 rounded-xl bg-stone-50 p-4 dark:bg-zinc-800/60">
      <MapPin className="mt-0.5 size-4 shrink-0 text-[#1e3a60] dark:text-blue-200" aria-hidden />
      <p className="min-w-0 whitespace-pre-line break-words text-sm leading-relaxed text-stone-800 dark:text-stone-200">{text}</p>
    </div>
  );
}

function Packing({ match, busy, run, contact }: StepProps & { contact: Props["contact"] }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <Address match={match} busy={busy} run={run} contact={contact} onClose={() => setEditing(false)} />;
  return (
    <section className={CARD}>
      <h2 className={HEADING}><UiText>We are packing your item</UiText></h2>
      <p className={BODY}><UiText>You will get the courier name and tracking number here, and by email, as soon as it is sent.</UiText></p>
      {match.deliveryAddress && <SavedAddress text={match.deliveryAddress} />}
      <Button variant="outline" className={`${SECONDARY} mt-4`} onClick={() => setEditing(true)}>
        <Pencil className="size-4" aria-hidden /><UiText>Change address</UiText>
      </Button>
    </section>
  );
}

function OnTheWay({ match, busy, run }: StepProps) {
  const ui = useUiText();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  // Frees the last preview when a new one is picked and when the step ends.
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) { toast.error(ui("Please choose a photo.")); return; }
    setPhoto({ file, url: URL.createObjectURL(file) });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(match.trackingNumber ?? "");
      toast.success(ui("Tracking number copied."));
    } catch {
      toast.error(ui("Could not copy. Please copy it by hand."));
    }
  }

  return (
    <>
      <section className={CARD}>
        <h2 className={`${HEADING} flex items-center gap-2`}><Truck className="size-5 text-[#1e3a60] dark:text-blue-200" aria-hidden /><UiText>Your item is on the way</UiText></h2>
        <dl className="mt-4 grid gap-4 rounded-xl bg-stone-50 p-4 sm:grid-cols-2 dark:bg-zinc-800/60">
          <div className="min-w-0">
            <dt className="text-xs text-stone-500 dark:text-stone-400"><UiText>Courier</UiText></dt>
            <dd className="mt-0.5 break-words text-sm font-semibold text-stone-900 dark:text-stone-100">{match.courierName}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-stone-500 dark:text-stone-400"><UiText>Tracking number</UiText></dt>
            <dd className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <span className="min-w-0 break-all">{match.trackingNumber}</span>
              <button type="button" onClick={copy} aria-label={ui("Copy tracking number")}
                className="-my-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-200 focus-visible:outline-2 focus-visible:outline-[#2d5a96] dark:text-stone-300 dark:hover:bg-zinc-700">
                <Copy className="size-4" aria-hidden />
              </button>
            </dd>
          </div>
        </dl>
        {match.deliveryAddress && <SavedAddress text={match.deliveryAddress} />}
      </section>

      <section className={CARD}>
        <h2 className={HEADING}><UiText>Did you receive it?</UiText></h2>
        <p className={BODY}><UiText>Add one clear photo of the item. The donor will see it, so please keep faces out of the photo.</UiText></p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={ui("Photo of the item")}
          onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
        {photo ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a served image */}
            <img src={photo.url} alt={ui("The photo you chose")} className="mt-4 max-h-80 w-full rounded-xl bg-stone-100 object-contain dark:bg-zinc-800" />
            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <Button className={PRIMARY} disabled={busy} onClick={() => run(
                async () => confirmInventoryReceived(match.id, await compressImageIfNeeded(photo.file)), ui("Thank you! The donor has been told."))}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                {busy ? ui("Sending...") : ui("I received it, send photo")}
              </Button>
              <Button variant="outline" className={SECONDARY} disabled={busy} onClick={() => input.current?.click()}><UiText>Choose another photo</UiText></Button>
            </div>
          </>
        ) : (
          <button type="button" onClick={() => input.current?.click()}
            className="mt-4 flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-300 p-5 text-sm font-semibold text-[#1e3a60] transition-colors hover:border-[#1e3a60] hover:bg-[#eef4fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2d5a96] dark:border-zinc-600 dark:text-blue-200 dark:hover:bg-slate-800">
            <Camera className="size-6" aria-hidden /><UiText>Add a photo of the item</UiText>
          </button>
        )}
      </section>
    </>
  );
}

function Received({ match, busy, run }: StepProps) {
  const ui = useUiText();
  const [words, setWords] = useState("");
  return (
    <>
      <section className={CARD}>
        <h2 className={`${HEADING} flex items-center gap-2`}><CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" aria-hidden /><UiText>You received your item</UiText></h2>
        <p className={BODY}><UiText>Thank you for telling us. We have let the donor know.</UiText></p>
        {match.receivedPhotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, which the image optimizer can't cache
          <img src={match.receivedPhotoUrl} alt={ui("The item you received")} className="mt-4 max-h-80 w-full rounded-xl bg-stone-100 object-contain dark:bg-zinc-800" />
        )}
      </section>
      {match.canMessageDonor && (
        <section className={CARD}>
          <h2 className={`${HEADING} flex items-center gap-2`}><Heart className="size-5 text-rose-600 dark:text-rose-400" aria-hidden /><UiText>Say thank you to the donor</UiText></h2>
          <form className="mt-4 space-y-4" onSubmit={(e) => {
            e.preventDefault();
            if (words.trim()) void run(() => sendInventoryMessage(match.id, words.trim()), ui("Thank you. Your message was saved for the donor."));
          }}>
            <WizardField label={ui("Your message (optional)")} hint={ui("You can send this within 1 hour. Please don't share your phone number or address.")}>
              {(f) => <textarea id={f.id} aria-describedby={f.describedBy} rows={3} maxLength={600} value={words} onChange={(e) => setWords(e.target.value)} className={INPUT} />}
            </WizardField>
            <Button type="submit" className={PRIMARY} disabled={busy || !words.trim()}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}<UiText>Send to donor</UiText>
            </Button>
          </form>
        </section>
      )}
    </>
  );
}

function Closed({ match }: { match: InventoryMatch }) {
  const ui = useUiText();
  const declined = match.status === "DECLINED";
  return (
    <section className={CARD}>
      <h2 className={`${HEADING} flex items-center gap-2`}>
        <XCircle className="size-5 text-stone-500" aria-hidden />{declined ? ui("You said no to this item") : ui("This match was cancelled")}
      </h2>
      {!declined && match.cancelReason && <p className={BODY}><UiText>Reason:</UiText> {match.cancelReason}</p>}
      <p className={BODY}><UiText>You can see your request and any new match on your dashboard.</UiText></p>
    </section>
  );
}
