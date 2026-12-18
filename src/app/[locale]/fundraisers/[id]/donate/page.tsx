"use client";
import { PayButton } from "@/components/ui/PayButton";
import { donorLimits, donorPhone, donorPan, validDonorEmail, validDonorPhone } from "@/lib/donorFields";
import {
  CampaignPicker, fundraiserCard, FUNDRAISER_AMOUNTS,
  GiftBadge, GiftSummary, SummaryButton, paymentAmounts, validGift,
} from "@/features/fundraising/GiftPicker";
import { useFundraiserGifts, useGiftConfirmation, type PaymentRef } from "@/features/fundraising/useFundraiserGifts";
import { loadRazorpayCheckout } from "@/lib/razorpayLoader";
import { captureUtm } from "@/features/scan-donation/tracking";
import { useTranslations } from "next-intl";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, HeartHandshake, ShieldCheck, BadgeCheck, UserRound, Mail, ReceiptText, Check, EyeOff } from "lucide-react";
import { GlideSelect } from "@/components/ui/glide-select";
import k from "@/features/fundraising/donate.module.css";
import { LeavePrompt } from "@/features/fundraising/LeavePrompt";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/AppLink";
import { useAuth } from "@/hooks/useAuth";
import { FEATURES } from "@/lib/features";
import { loginUrlFor } from "@/lib/safeRedirect";
import { fundraisers, sahasCampaigns, ApiError, type DonationOrder, type FundraiserDetail } from "@/lib/api";

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;


import { Icon, formatINR } from "@/features/fundraising/ui";
import { guestTokenFor, rememberGuestToken } from "@/features/fundraising/guestDonation";
import s from "@/features/fundraising/fundraising.module.css";

import { UiText, useUiText } from "@/components/UiText";
import { AUTO_80G_NOTE, isAuto80g } from "@/lib/auto80g";
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void };
const rzpCtor = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;


/** Support to CauseKind as a share of the donation, as on the monthly pledge (5% by default). */
const TIP_PERCENTS = [5, 10, 15];
const tipFor = (amount: number, percent: number) => (Number.isFinite(amount) && amount > 0 ? Math.round((amount * percent) / 100) : 0);

/** F23–F25 — donation amount, details and review, then provider checkout (D4). */
const ERR_UNAVAILABLE = "\u0000unavailable";
const ERR_OPEN = "\u0000open";
const ERR_START = "\u0000start";

const pendingKey = (campaignId: number) => `ck:fundraiser-pending:${campaignId}`;

/** What happened to a donation this browser started earlier, when it can't be checked out again. */
type Prior =
  | { kind: "failed"; donationId: number }      // explicit "Start a new payment"
  | { kind: "unknown"; donationId: number }     // status couldn't be recovered — explicit new payment only
  | { kind: "lookupFailed"; donationId: number }; // keep it, offer retry

type CheckoutResult =
  | { order: Awaited<ReturnType<typeof fundraisers.checkout>> }
  | { redirect: number }
  | { prior: Prior };

/**
 * Starts or resumes the donation, then asks the server for the payment details (server checkout is idempotent:
 * same order every time). A retry with the same amount and name choice reuses the donation already started.
 * If the server won't check that donation out again, its status decides — never an automatic second donation:
 * paid or still confirming → its result page; failed → an explicit "Start a new payment"; status unknown or
 * unreadable → explained, and a new payment needs an explicit click. {@code fresh} is that explicit click.
 */
/** Phone from every donor; PAN and address only with the 80G receipt, automatic from ₹2,000 (owner, 2026-12-08). */
type Tax = { panNumber: string; address: string; mobileNumber: string; wants80g: boolean };
/** Someone donating without an account (2026-11-04); null for a signed-in donor. */
type Guest = { fullName: string; email: string; mobileNumber: string };

async function checkoutReusingDonation(campaignId: number, amount: number, support: number, anonymous: boolean, fresh: boolean,
                                       tax: Tax | null, guest: Guest | null): Promise<CheckoutResult> {
  const key = pendingKey(campaignId);
  // The details are frozen on the donation, so different ones (or a different kind of donor) need a new donation.
  const who = guest ? JSON.stringify(guest) : null;
  type Saved = { donationId: number; amount: number; support?: number; anonymous: boolean; pan: string | null; address?: string | null; phone?: string | null; wants?: boolean; who?: string | null };
  let saved: Saved | null = null;
  try { saved = JSON.parse(sessionStorage.getItem(key) ?? "null"); } catch { /* storage unavailable */ }
  const remember = (s: Saved) => { try { sessionStorage.setItem(key, JSON.stringify(s)); } catch { /* fine */ } };
  if (!fresh && saved && saved.amount === amount && (saved.support ?? 0) === support && saved.anonymous === anonymous && saved.pan === (tax?.panNumber ?? null) && (saved.address ?? null) === (tax?.address ?? null) && (saved.phone ?? null) === (tax?.mobileNumber ?? null) && !!saved.wants === !!tax?.wants80g && (saved.who ?? null) === who) {
    try { return { order: await fundraisers.checkout(saved.donationId, guestTokenFor(saved.donationId)) }; }
    catch (e) {
      if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 409)) throw e;
      if (e.status === 404) return { prior: { kind: "unknown", donationId: saved.donationId } };
      try {
        const status = (await fundraisers.checkDonation(saved.donationId, guestTokenFor(saved.donationId))).status;
        if (status === "COMPLETED" || status === "INITIATED") return { redirect: saved.donationId };
        if (status === "FAILED") return { prior: { kind: "failed", donationId: saved.donationId } };
        return { prior: { kind: "unknown", donationId: saved.donationId } };
      } catch (inner) {
        if (inner instanceof ApiError && inner.status === 404) return { prior: { kind: "unknown", donationId: saved.donationId } };
        return { prior: { kind: "lookupFailed", donationId: saved.donationId } };
      }
    }
  }
  const taxDetails = tax ? { panNumber: tax.panNumber || undefined, address: tax.address || undefined, mobileNumber: tax.mobileNumber, wants80g: tax.wants80g } : undefined;
  const started = guest
    ? await fundraisers.donateAsGuest(campaignId, amount, anonymous, guest, taxDetails, support)
    : await fundraisers.donate(campaignId, amount, anonymous, taxDetails, support);
  if (started.guestToken) rememberGuestToken(started.donationId, started.guestToken);
  const fresh_: Saved = { donationId: started.donationId, amount, support, anonymous, pan: tax?.panNumber ?? null, address: tax?.address ?? null, phone: tax?.mobileNumber ?? null, wants: !!tax?.wants80g, who };
  remember(fresh_);
  return { order: await fundraisers.checkout(started.donationId, started.guestToken) };
}

export default function DonatePage() {
  const { id } = useParams<{ id: string }>();
  return <FundraiserCheckout key={id} id={id} />;
}

function FundraiserCheckout({ id }: { id: string }) {
  const ui = useUiText();
  const t = useTranslations("fundraiserFlow");
  const { causes, extras, setExtras, additional } = useFundraiserGifts();
  const { paid, checking, setChecking, delayed, retry, failed, setFailed } = useGiftConfirmation();
  const campaignOrder = useRef<PaymentRef | null>(null);
  const router = useRouter();
  const { user, isLoading, isRestoring } = useAuth();
  const [d, setD] = useState<FundraiserDetail | null>(null);
  const [step, setStep] = useState(0);
  const [custom, setCustom] = useState("");
  const [tried, setTried] = useState(false);
  const [capHit, setCapHit] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  useEffect(() => { if (user?.phone) setGuestPhone((p) => p || user.phone!); }, [user?.phone]);
  const [detailsTried, setDetailsTried] = useState(false);
  // The home page's amount card and the fundraiser page's amount buttons link here with
  // ?amount=501&hide=1. Read again whenever the link changes (the page is reused across
  // client navigations), and never above what the fundraiser still needs.
  const query = useSearchParams();
  const linkAmount = query.get("amount") ?? "";
  const linkHide = query.get("hide") === "1";
  const linkRemaining = d?.remaining;
  useEffect(() => {
    if (/^[1-9]\d{0,6}$/.test(linkAmount)) {
      const capped = linkRemaining != null && Number(linkAmount) > linkRemaining;
      setCustom(capped ? String(Math.floor(linkRemaining)) : linkAmount); setCapHit(capped);
    }
    else if (d) setCustom(String(Math.min(FUNDRAISER_AMOUNTS[0], Math.floor(linkRemaining ?? Infinity))));
    if (linkHide) setAnonymous(true);
  }, [linkAmount, linkHide, linkRemaining, d]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prior, setPrior] = useState<Prior | null>(null);
  // Optional support to CauseKind, as on the monthly pledge: 5% by default; "Other" starts at
  // 5% and follows the amount until the donor types. ₹0 means none. Never part of the donation.
  const [tipPick, setTipPick] = useState("5");
  const [customSupport, setCustomSupport] = useState<string | null>(null);
  // 80G (CA approved, 2026-10-30): only when the server offers it.
  const [want80G, setWant80G] = useState(false);
  const [pan, setPan] = useState("");
  const [address, setAddress] = useState("");
  const [taxTried, setTaxTried] = useState(false);
  // Fallback errors are stored as markers and translated here, at render; server messages show as sent.
  const errorText = error === ERR_UNAVAILABLE ? ui("This fundraiser isn't available.")
    : error === ERR_OPEN ? ui("We couldn't open payment right now. Nothing was charged. Try again in a moment.")
    : error === ERR_START ? ui("We couldn't start the payment. Nothing was charged.") : error;

  useEffect(() => { if (FEATURES.fundraising) fundraisers.detail(Number(id)).then(setD).catch(() => setError(ERR_UNAVAILABLE)); }, [id]);

  // Leaving mid-donation (browser back, or any link off the page) asks first, every time,
  // as on the monthly-pledge checkout (owner, 2026-12-15). Payment redirects use
  // router.push, not a link, so they are never stopped.
  const [leave, setLeave] = useState<null | (() => void)>(null);
  const leaving = useRef(false);
  const guarded = useRef(false);
  const guardOn = !!d?.acceptingDonations && paid.length < additional.length + 1;
  useEffect(() => {
    if (!guardOn) return;
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    const onPop = () => {
      if (leaving.current) return;
      guarded.current = false;
      setLeave(() => () => { leaving.current = true; history.back(); });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [guardOn]);
  useEffect(() => {
    if (!guardOn) return;
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.pathname === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave(() => () => {
        leaving.current = true;
        if (url.origin === location.origin) router.push(url.pathname + url.search + url.hash);
        else location.href = url.href;
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [guardOn, router]);
  const stay = () => {
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    setLeave(null);
  };

  if (!FEATURES.fundraising) return null;
  if (!d || isLoading || isRestoring) return <div className={`${s.root} ${s.publicTheme}`} aria-busy="true">{error && <p role="alert" className={s.errText} style={{ padding: 32 }}>{errorText}</p>}</div>;
  if (!d.acceptingDonations) {
    return <div className={`${s.root} ${s.publicTheme}`}><div className={s.wrap} style={{ paddingTop: 48 }}><p><strong><UiText>This fundraiser isn&apos;t accepting donations right now.</UiText></strong> <UiText>Nothing was charged.</UiText></p><Link href={`/fundraisers/${id}`}><UiText>Back to fundraiser</UiText></Link></div></div>;
  }

  const value = Number(custom);
  const remaining = d.remaining ?? null;
  const primary = fundraiserCard(d);
  const options = FUNDRAISER_AMOUNTS.filter(n => remaining == null || n <= remaining);
  if (!options.length && remaining != null && remaining >= 1) options.push(Math.floor(remaining));
  const badge = d.card.raised > 0
    ? { amount: options[1], label: "Most donated" }
    : { amount: options[0], label: "Be the first one" };
  const lines = [{ card: primary, amount: value }, ...additional];
  const multiple = additional.length > 0;
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const tooMuch = remaining != null && value > remaining;
  const invalid = value < 1 || !Number.isFinite(value) || tooMuch || additional.some(line => !validGift(line.card, line.amount));
  const tipMax = subtotal;
  const tipText = customSupport == null ? String(tipFor(subtotal, 5)) : customSupport && Number(customSupport) > tipMax ? String(tipMax) : customSupport;
  const supportValue = tipPick === "other" ? Number(tipText) || 0 : tipFor(subtotal, Number(tipPick));
  const tipTooBig = supportValue > subtotal;
  const bill = <GiftSummary review={step === 2} lines={lines} tipValue={supportValue} paidCount={paid.length} />;
  if (paid.length === lines.length) {
    return <div className={`${s.root} ${s.publicTheme} ${k.page}`}>
      <div className="mx-auto flex max-w-xl flex-col gap-5 px-4 py-12">
        <h1 className={s.serif}><UiText>Thank you for your donations</UiText></h1>
        {bill}
        <p><UiText>Your donation documents will arrive by email.</UiText></p>
        {paid.map((payment, index) => !payment.token && <Link key={payment.id} href={`/fundraisers/donations/${payment.id}`}>{ui("View payment")} ? {lines[index].card.title}</Link>)}
        <Link href="/fundraisers" className={k.back}><UiText>Back to fundraisers</UiText></Link>
      </div>
    </div>;
  }
  const current = lines[paid.length];
  const previousAmount = lines.slice(0, paid.length).reduce((sum, line) => sum + line.amount, 0);
  const payment = paymentAmounts(previousAmount, current.amount, subtotal, supportValue);
  const { due, support } = payment;
  const feePercent = current.card.fundraiserId ? d.platformFeePercent : 5;
  const offer80G = !!d.taxReceiptOffered || lines.some(line => !line.card.fundraiserId);
  const panClean = pan.replace(/\s/g, "").toUpperCase();
  const donorName = user ? user.fullName ?? "" : guestName.trim();
  const donorEmail = user ? user.email : guestEmail.trim();
  const guest: Guest | null = user ? null : { fullName: donorName, email: donorEmail, mobileNumber: guestPhone.trim() };
  const nameInvalid = !user && donorName.length < 2;
  const emailInvalid = !user && !validDonorEmail(donorEmail);
  // ₹2,000 or more: the 80G receipt is automatic, so PAN and address become required.
  const auto80g = lines.some(line => isAuto80g(line.amount));
  const ticked80G = offer80G && (want80G || auto80g);
  const phoneClean = guestPhone.replace(/[\s-]/g, "");
  const taxProblems = [
    ...(!validDonorPhone(phoneClean) ? [ui("Enter your phone number")] : []),
    ...(ticked80G && !PAN_RE.test(panClean) ? [ui("Enter a valid PAN, like ABCDE1234F")] : []),
    ...(ticked80G && address.trim().length < 10 ? [ui("Enter your full address (at least 10 characters)")] : []),
  ];
  const tax: Tax | null = taxProblems.length === 0 && (d.taxReceiptOffered || !current.card.fundraiserId)
    ? { panNumber: ticked80G ? panClean : "", address: ticked80G ? address.trim() : "", mobileNumber: phoneClean, wants80g: ticked80G } : null;

  async function pay(fresh = false): Promise<boolean> {
    if (busy || checking || invalid) return false;
    setBusy(true); setError(null); setPrior(null); setFailed(false);
    try {
      const ok = await loadRazorpayCheckout();
      const Rzp = rzpCtor();
      if (!ok || !Rzp) { setError(ERR_OPEN); setBusy(false); return false; }
      let order: DonationOrder;
      let payment: PaymentRef;
      if (current.card.fundraiserId) {
        const result = await checkoutReusingDonation(current.card.fundraiserId, current.amount, support, anonymous, fresh || failed, tax, guest);
        if ("redirect" in result) {
          if (!multiple) router.push(`/fundraisers/donations/${result.redirect}`);
          else {
            setChecking({ id: result.redirect });
            setBusy(false);
          }
          return true;
        }
        if ("prior" in result) { setPrior(result.prior); setBusy(false); return false; }
        order = result.order;
        payment = { id: order.donationId };
      } else {
        if (!campaignOrder.current || failed) {
          const campaign = await sahasCampaigns.detail(current.card.slug);
          const started = await sahasCampaigns.donate(campaign.campaignId, {
            amount: current.amount, tipAmount: support, anonymous, fullName: donorName, email: donorEmail,
            mobileNumber: phoneClean, panNumber: tax?.panNumber ?? "", address: tax?.address ?? "",
            wants80g: !!tax?.wants80g, utm: captureUtm(window.location.search),
          });
          if (!started.panUploadToken) throw new Error("Missing donation token");
          campaignOrder.current = { id: started.donationId, token: started.panUploadToken };
        }
        payment = campaignOrder.current;
        order = await sahasCampaigns.donationCheckout(payment.id, payment.token!);
      }
      if (order.amountInPaise !== due * 100 || order.currency !== "INR") {
        setError(ui("The payment amount changed. Please check your donation."));
        setBusy(false);
        return false;
      }
      const rzp = new Rzp({
        key: order.razorpayKeyId, amount: order.amountInPaise, currency: order.currency,
        name: current.card.fundraiserId ? "CauseKind" : "Sahas Charitable Trust",
        description: current.card.title, order_id: order.razorpayOrderId,
        prefill: { email: donorEmail, name: donorName, contact: phoneClean },
        theme: { color: "#e07032" },
        handler: () => {
          if (!multiple) return router.push(`/fundraisers/donations/${order.donationId}`);
          campaignOrder.current = null;
          setChecking(payment);
          setBusy(false);
        },
        modal: { ondismiss: () => {
          if (!multiple) return router.push(`/fundraisers/donations/${order.donationId}?left=1`);
          setBusy(false);
        } },
      });
      rzp.open();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ERR_START);
      setBusy(false);
      return false;
    }
  }

  const steps = [ui("Amount", "donate step"), ui("Your details", "donate step"), ui("Review", "donate step")];
  return (
    <div className={`${s.root} ${s.publicTheme} ${k.page}`}>
      <LeavePrompt open={leave !== null} amount={subtotal > 0 ? subtotal - previousAmount : null} title={multiple ? ui("your selected causes") : primary.title}
        onStay={stay} onLeave={() => { const go = leave; setLeave(null); go?.(); }} />
      <div className={s.wrap} style={{ maxWidth: 1080, paddingTop: 24 }}>
        <Link href={`/fundraisers/${id}`} className={k.back}><ArrowLeft size={16} aria-hidden="true" /><UiText>Back to fundraiser</UiText></Link>
      </div>
      <div className={`${s.wrap} ${s.donateLayout}`} style={{ paddingTop: 20, paddingBottom: 64, alignItems: "start", maxWidth: 1080 }}>
        <div className={k.column}>
          <ol aria-label={ui("Donation steps")} className={k.steps}>
            {steps.map((label, i) => <li key={label} aria-current={i === step ? "step" : undefined} className={`${k.step} ${i === step ? k.stepOn : ""} ${i < step ? k.stepDone : ""}`}><i>{i < step ? <Check size={14} aria-hidden /> : i + 1}</i>{label}</li>)}
          </ol>

          {step === 0 && (
            <>
              <h1 className={s.serif} style={{ fontSize: 34 }}><UiText>Choose your amount</UiText></h1>
              <div className={k.panel}>
                <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
                  <legend className="sr-only"><UiText>Example amounts</UiText></legend>
                  <div className={k.presets}>
                    {options.map((v) => (
                      <button key={v} type="button" className={k.preset} aria-pressed={value === v} onClick={() => { setCustom(String(v)); setCapHit(false); }}>
                        {value === v && <motion.span layoutId="fundraiser-donate-preset" className={k.presetOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                        {formatINR(v)}
                        {badge.amount === v && <GiftBadge label={badge.label} />}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <label htmlFor="cu" className={`${k.label} max-sm:sr-only`}><UiText>Or enter an amount (₹)</UiText></label>
                  <div className={k.amountBox} data-invalid={tried && invalid ? "true" : undefined}>
                    <span aria-hidden="true">₹</span>
                    <input id="cu" placeholder={ui("Custom amount")} inputMode="numeric" value={custom} aria-invalid={tried && invalid ? true : undefined} aria-describedby={tried && invalid ? "er" : undefined}
                      onChange={(e) => {
                        // Capped as they type (owner, 2026-12-15): never above what the fundraiser still needs.
                        const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "");
                        const capped = remaining != null && Number(digits) > remaining;
                        setCapHit(capped);
                        setCustom(capped ? String(Math.floor(remaining)) : digits);
                      }} />
                    {remaining != null && <small className={s.tabular}>{ui("Max")} {formatINR(remaining)}</small>}
                  </div>
                  {tried && invalid && <p id="er" role="alert" className={s.errText}><Icon name="alert" />{tooMuch
                    ? <>{ui("This fundraiser needs only")} {formatINR(remaining)} {ui("more. You can give up to that amount.")}</>
                    : <UiText>Enter an amount of ₹1 or more.</UiText>}</p>}
                  {remaining != null && <p className={`${k.hint} ${capHit ? "" : "max-sm:hidden"}`} role={capHit ? "status" : undefined} style={capHit ? { color: "#9a3f11" } : undefined}><strong>{formatINR(remaining)}</strong> {ui("still needed to reach the target.")}</p>}

                </div>

                {causes.length > 0 && (
                  <CampaignPicker cards={causes} extras={extras} setExtras={setExtras} />
                )}
                <div className={k.tipBox}>
                  <div className={k.tipRow}>
                    <span className={k.tipHead}>
                      <HeartHandshake size={18} aria-hidden="true" />
                      <span><b><UiText>Support CauseKind</UiText></b> <small><UiText>(optional)</UiText></small></span>
                    </span>
                    <GlideSelect className={k.tipSelect} triggerClassName={k.tipTrigger} ariaLabel={ui("Support the CauseKind platform")} align="right"
                      value={tipPick} onChange={(v) => { if (v === "other") setCustomSupport(null); setTipPick(v); }}
                      options={[
                        ...TIP_PERCENTS.map((p) => ({ value: String(p), label: `${p}% (${formatINR(tipFor(subtotal, p))})` })),
                        { value: "other", label: ui("Other amount") },
                      ]} />
                  </div>
                  <p className={k.tipNote}><UiText>This helps us keep CauseKind running. It is separate from your donation, does not go to the fundraiser, and is not covered by the 80G receipt.</UiText></p>
                  {tipPick === "other" && (
                    <label className={k.amountBox}>
                      <span aria-hidden="true">₹</span>
                      <input inputMode="numeric" maxLength={5} aria-label={ui("Support amount (₹)")} aria-invalid={tipTooBig || undefined}
                        value={tipText} onChange={(e) => {
                          // Capped at the donation itself, as on the monthly pledge.
                          const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                          const max = tipMax;
                          setCustomSupport(Number(digits) > max ? String(max) : digits);
                        }} />
                      <small className={s.tabular}>{ui("Max")} {formatINR(tipMax)}</small>
                    </label>
                  )}
                  {tipTooBig && <p role="alert" className={s.errText}><Icon name="alert" /><UiText>Your support can be at most your donation.</UiText></p>}
                </div>

                {multiple && <>
                  {bill}
                  <p className={k.hint}><UiText>Each donation has its own payment. Your total includes all selected causes and optional support.</UiText></p>
                </>}
                <div className={k.dock} data-checkout-actions>
                  {!invalid && <div className={k.balance} aria-live="polite">
                    <span><UiText>You pay</UiText> <b>{formatINR(subtotal + supportValue)}</b></span>
                    <SummaryButton>{bill}</SummaryButton>
                  </div>}
                  {/* Continue stays off until there is an amount from ₹1 up to what is still needed (owner, 2026-12-15). */}
                  <button type="button" className={k.next} disabled={invalid || tipTooBig} aria-describedby="cont-why"
                    onClick={() => { if (invalid || tipTooBig) return; setTried(true); setStep(1); window.scrollTo({ top: 0 }); }}><UiText>Continue</UiText><ArrowRight size={18} aria-hidden="true" /></button>
                  {(invalid || tipTooBig) && <p id="cont-why" className={k.hint}>{tipTooBig ? ui("Your support can be at most your donation.") : tooMuch ? <>{ui("This fundraiser needs only")} {formatINR(remaining)} {ui("more. You can give up to that amount.")}</> : ui("Enter an amount of ₹1 or more to continue.")}</p>}
                </div>
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h1 className={s.serif} style={{ fontSize: 34 }}><UiText>Your details</UiText></h1>
              <details>
                <summary>{ui("Your donation summary")} · {formatINR(subtotal + supportValue)}</summary>
                {bill}
              </details>

              <section className={k.panel} aria-labelledby="cd">
                <div className={k.panelHead}>
                  <span className={k.panelIcon} aria-hidden="true"><UserRound size={20} /></span>
                  <h2 id="cd">{ui("Contact details")}{!user && <small><UiText>No account needed.</UiText> <Link href={loginUrlFor(`/fundraisers/${id}/donate`)}><UiText>Log in</UiText></Link> <UiText>if you have one.</UiText></small>}</h2>
                </div>
                {user ? (
                  <div className={k.fields}>
                    <div className={k.field}><label htmlFor="n"><UiText>Full name</UiText> <span className={k.badge}><UiText>From your account</UiText></span></label><input id="n" className={k.input} value={user.fullName ?? ""} readOnly /></div>
                    <div className={k.field}><label htmlFor="e"><UiText>Email</UiText> <span className={k.badge}><UiText>From your account</UiText></span></label><input id="e" className={k.input} value={user.email} readOnly /></div>
                    <div className={k.field}><label htmlFor="ph"><UiText>Phone</UiText></label><input id="ph" className={k.input} type="tel" value={guestPhone} maxLength={donorLimits.phone} placeholder="+91 98765 43210" autoComplete="tel" onChange={(e) => setGuestPhone(donorPhone(e.target.value))} /></div>
                  </div>
                ) : (
                  <div className={k.fields}>
                    <div className={k.field}><label htmlFor="n"><UiText>Full name</UiText></label><input id="n" className={k.input} value={guestName} maxLength={donorLimits.name} autoComplete="name" aria-invalid={detailsTried && nameInvalid ? true : undefined} onChange={(e) => setGuestName(e.target.value)} />
                      {detailsTried && nameInvalid && <p role="alert" className={s.errText}><Icon name="alert" /><UiText>Enter your full name.</UiText></p>}</div>
                    <div className={k.field}><label htmlFor="e"><UiText>Email</UiText></label><input id="e" className={k.input} type="email" value={guestEmail} maxLength={donorLimits.email} autoComplete="email" aria-invalid={detailsTried && emailInvalid ? true : undefined} onChange={(e) => setGuestEmail(e.target.value.trim())} />
                      {detailsTried && emailInvalid && <p role="alert" className={s.errText}><Icon name="alert" /><UiText>Enter a valid email address.</UiText></p>}</div>
                    <div className={k.field}><label htmlFor="ph"><UiText>Phone</UiText></label><input id="ph" className={k.input} type="tel" value={guestPhone} maxLength={donorLimits.phone} placeholder="+91 98765 43210" autoComplete="tel" onChange={(e) => setGuestPhone(donorPhone(e.target.value))} /></div>
                  </div>
                )}
                <p className={k.note}><Mail size={15} aria-hidden="true" /><UiText>We&apos;ll send your donation certificate here.</UiText></p>
              </section>

              {offer80G && (
                <section id="dd" className={k.panel} aria-labelledby="t80">
                  <div className={k.panelHead}>
                    <span className={`${k.panelIcon} ${k.panelIconOk}`} aria-hidden="true"><ReceiptText size={20} /></span>
                    <h2 id="t80"><UiText>80G tax receipt</UiText> <span style={{ fontWeight: 500, color: "var(--muted)", fontSize: 14 }}><UiText>(optional)</UiText></span>
                      <small><strong><UiText>Tick the box below to get an 80G tax receipt, then enter your PAN and address.</UiText></strong> <UiText>Without it, you still get a donation certificate.</UiText></small></h2>
                  </div>
                  {/* 80G rules shown where the PAN is given (owner, 2026-10-31). Factual only — no deduction promises. */}
                  <details>
                    <summary className={k.rulesTitle}><UiText>How the 80G receipt works</UiText></summary>
                    <ul className={k.rules}>
                    <li><Check size={15} aria-hidden="true" />{user ? <UiText>The name on your PAN must match the name on your CauseKind account.</UiText> : <UiText>The name on your PAN must match the name you entered above.</UiText>}</li>
                    <li><Check size={15} aria-hidden="true" /><UiText>The receipt is issued in the PAN holder&apos;s name, for the amount you donate.</UiText></li>
                    <li><Check size={15} aria-hidden="true" /><UiText>Sahas Charitable Trust reports your donation, PAN and address to the Income Tax Department (Form 10BD).</UiText></li>
                    <li><Check size={15} aria-hidden="true" /><UiText>After the financial year ends, the Trust sends your Form 10BE certificate, by 31 May.</UiText></li>
                    <li><Check size={15} aria-hidden="true" /><UiText>You must add your PAN before paying. It can&apos;t be added to a donation later.</UiText></li>
                    </ul>
                  </details>
                  <label className={k.check}>
                    <input type="checkbox" checked={want80G || auto80g} disabled={auto80g} onChange={(e) => setWant80G(e.target.checked)} />
                    <span><strong><UiText>I want an 80G tax receipt</UiText></strong>{auto80g && <small><UiText>{AUTO_80G_NOTE}</UiText></small>}</span>
                  </label>
                  {(want80G || auto80g) && (
                    <div className={k.fields}>
                      <div className={k.field}><label htmlFor="pan"><UiText>PAN</UiText></label>
                        <input id="pan" className={k.input} value={pan} maxLength={donorLimits.pan} placeholder="ABCDE1234F" autoComplete="off" onChange={(e) => setPan(donorPan(e.target.value))} style={{ textTransform: "uppercase", letterSpacing: ".08em" }} /></div>
                      <div className={k.field} style={{ gridColumn: "1 / -1" }}><label htmlFor="addr"><UiText>Your address</UiText></label>
                        <textarea id="addr" className={k.input} rows={3} maxLength={donorLimits.address} value={address} onChange={(e) => setAddress(e.target.value)} style={{ resize: "vertical" }} /></div>
                      {taxTried && taxProblems.length > 0 && (
                        <ul role="alert" className={s.errText} style={{ margin: 0, paddingLeft: 18, gridColumn: "1 / -1" }}>{taxProblems.map((p) => <li key={p}>{p}</li>)}</ul>
                      )}
                    </div>
                  )}
                </section>
              )}

              <label className={k.check}>
                <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
                <span><strong><EyeOff size={15} aria-hidden="true" /><UiText>Hide my name</UiText></strong><small><UiText>You&apos;ll appear as &ldquo;Anonymous&rdquo; on the fundraiser page and to the organiser. CauseKind staff can still see it, and your payment record is kept.</UiText></small></span>
              </label>
              {/* A blocked Continue must say why next to the button, not only inside the 80G box above (2026-11-02). */}
              {taxTried && taxProblems.length > 0 && (
                <div role="alert" className={k.warn}><strong><UiText>To continue:</UiText></strong> {taxProblems.join(" · ")}.</div>
              )}
              <div className={k.actions} data-checkout-actions>
                <button type="button" className={k.ghost} onClick={() => { setStep(0); window.scrollTo({ top: 0 }); }}><ArrowLeft size={17} aria-hidden="true" /><UiText>Back</UiText></button>
                <button type="button" className={k.next} onClick={() => {
                  setTaxTried(true); setDetailsTried(true);
                  if (nameInvalid || emailInvalid) document.getElementById(nameInvalid ? "n" : "e")?.focus();
                  else if (taxProblems.length === 0) { setStep(2); window.scrollTo({ top: 0 }); }
                  else document.getElementById(!validDonorPhone(phoneClean) ? "ph" : !PAN_RE.test(panClean) ? "pan" : "addr")?.focus();
                }}><UiText>Continue</UiText><ArrowRight size={18} aria-hidden="true" /></button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className={s.serif} style={{ fontSize: 34 }}><UiText>Check and pay</UiText></h1>
              {bill}
              <section className={k.before} aria-labelledby="pt">
                <ShieldCheck size={22} aria-hidden="true" />
                <div>
                  <h2 id="pt"><UiText>Before you pay</UiText></h2>
                  <p><UiText>Your donation is received by</UiText> <strong><UiText>Sahas Charitable Trust</UiText></strong>{current.card.fundraiserId ? <UiText>, which transfers it to the beneficiary.</UiText> : "."}</p>
                  {feePercent > 0 && <p>
                    <UiText>CauseKind deducts a</UiText> <strong>{feePercent}% <UiText>platform fee</UiText></strong> <UiText>from the donation amount. This fee does not increase your total.</UiText>
                  </p>}
                  <p><strong><UiText>Donations are not refundable.</UiText></strong></p>
                  {tax?.wants80g
                    ? <p><UiText>You&apos;ll get your 80G receipt and donation certificate by email.</UiText></p>
                    : <p><UiText>You&apos;ll get a donation certificate by email.</UiText>{!offer80G && <> <UiText>80G receipts aren&apos;t available right now.</UiText></>}</p>}
                </div>
              </section>
              {error && <p role="alert" className={s.errText}><Icon name="alert" />{errorText}</p>}
              {prior && (
                <div role="status" className={k.warn} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {prior.kind === "failed" && <p><strong><UiText>Your last payment for this fundraiser didn&apos;t go through.</UiText></strong> <UiText>You weren&apos;t charged for it.</UiText></p>}
                  {prior.kind === "unknown" && <p><strong><UiText>We couldn&apos;t find the status of your earlier payment.</UiText></strong> <UiText>If you were charged, it will still be confirmed — check your donations before paying again.</UiText></p>}
                  {prior.kind === "lookupFailed" && <p><strong><UiText>We couldn&apos;t check your earlier payment just now.</UiText></strong> <UiText>Try again in a moment — please don&apos;t pay twice.</UiText></p>}
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    {prior.kind === "lookupFailed"
                      ? <button type="button" className={`${s.btn} ${s.bp}`} onClick={() => void pay()} disabled={busy}><UiText>Try again</UiText></button>
                      : <button type="button" className={`${s.btn} ${s.bp}`} onClick={() => void pay(true)} disabled={busy}><UiText>Start a new payment</UiText></button>}
                    <Link href={`/fundraisers/donations/${prior.donationId}`} className={`${s.btn} ${s.bs}`}><UiText>See the earlier payment</UiText></Link>
                  </div>
                </div>
              )}
              {failed && <p role="alert" className={k.warn}><UiText>This payment failed. Try again for this donation.</UiText></p>}
              {checking ? <div role="status" className={k.warn}>
                <UiText>Waiting for payment confirmation</UiText>
                {delayed && <button type="button" className={k.ghost} onClick={retry}><UiText>Check status</UiText></button>}
              </div> : <div className={k.actions} data-checkout-actions>
                {!paid.length && !busy && <button type="button" className={k.ghost} onClick={() => { setStep(1); window.scrollTo({ top: 0 }); }}><ArrowLeft size={17} aria-hidden="true" /><UiText>Back</UiText></button>}
                <PayButton label={`${ui("Pay")} ${formatINR(due)}`}
                  busy={busy} disabled={prior !== null} onPay={() => void pay()} />
              </div>}
              <div className={k.trust}>
                <span><ShieldCheck size={16} aria-hidden="true" /><UiText>Secured by Razorpay</UiText></span>
                <span><BadgeCheck size={16} aria-hidden="true" /><UiText>Reviewed by CauseKind</UiText></span>
              </div>
            </>
          )}
        </div>

        <aside className={k.side} aria-label={ui("You are donating to")}>
          {d.card.coverUrl
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={d.card.coverUrl} alt="" />
            : <div style={{ aspectRatio: "16 / 10", background: "#e4dbd0" }} />}
          <div className={k.sideBody}>
            <p className={`${s.small} ${s.muted}`}><UiText>You&apos;re donating to</UiText></p>
            <strong style={{ fontSize: 17, lineHeight: 1.3 }}>{d.card.title}</strong>
            {d.card.organiser && <p className={`${s.small} ${s.muted}`}>{t("organisedBy", { organiser: d.card.organiser })}{d.card.location ? ` · ${d.card.location}` : ""}</p>}
            {(d.card.target ?? 0) > 0 && (
              <>
                <div className={k.sideProg} aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((d.card.raised / (d.card.target ?? 1)) * 100))}%` }} /></div>
                <p className={`${s.small} ${s.tabular}`}><strong>{formatINR(d.card.raised)}</strong> <span className={s.muted}>{t("confirmedOfTarget", { target: formatINR(d.card.target) })}</span></p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
