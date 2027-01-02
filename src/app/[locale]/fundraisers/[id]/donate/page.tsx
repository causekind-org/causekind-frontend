"use client";
import { WhatsAppUpdatesTick } from "@/components/WhatsAppUpdatesTick";
import { PayButton } from "@/components/ui/PayButton";
import { donorLimits, donorPhone, donorPan, validDonorEmail, validDonorPhone } from "@/lib/donorFields";
import {
  CampaignPicker, fundraiserCard, FUNDRAISER_AMOUNTS,
  GiftBadge, GiftSummary, SummaryButton, paymentAmounts, validGift,
} from "@/features/fundraising/GiftPicker";
import { useFundraiserGifts, useGiftConfirmation, type PaymentRef } from "@/features/fundraising/useFundraiserGifts";
import { isIllustrativePhoto } from "@/features/fundraising/stagingPhotos";
import { loadRazorpayCheckout } from "@/lib/razorpayLoader";
import { captureUtm } from "@/features/scan-donation/tracking";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, HeartHandshake, ShieldCheck, BadgeCheck, UserRound, Mail, ReceiptText, Check, LockKeyhole, MapPin } from "lucide-react";
import { GlideSelect } from "@/components/ui/glide-select";
import k from "@/features/fundraising/donate.module.css";
import { LeavePrompt } from "@/features/fundraising/LeavePrompt";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "@/components/AppLink";
import { useAuth } from "@/hooks/useAuth";
import { FEATURES } from "@/lib/features";
import { loginUrlFor } from "@/lib/safeRedirect";
import { combinedCheckout, fundraisers, sahasCampaigns, ApiError, type DonationOrder, type FundraiserDetail } from "@/lib/api";

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;


import { formatINR, useFundraisingLabels } from "@/features/fundraising/ui";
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
type Guest = { fullName: string; email: string; mobileNumber: string; whatsappUpdates: boolean };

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
  const fmt = useFundraisingLabels();
  const reduceMotion = useReducedMotion();
  const { causes, extras, setExtras, additional } = useFundraiserGifts();
  const { paid, checking, setChecking, delayed, retry, failed, setFailed } = useGiftConfirmation();
  const campaignOrder = useRef<PaymentRef | null>(null);
  /** Donations started for the combined checkout, reused while the basket and details stay the same. */
  const basketRef = useRef<{ key: string; items: { id: number; token?: string; kind: "fundraiser" | "campaign" }[] } | null>(null);
  const router = useRouter();
  const { user, isLoading, isRestoring } = useAuth();
  const [d, setD] = useState<FundraiserDetail | null>(null);
  const [step, setStep] = useState(0);
  const [custom, setCustom] = useState("");
  const [tried, setTried] = useState(false);
  const [capHit, setCapHit] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  /** Guests only; a signed-in donor chose at signup. */
  const [whatsappUpdates, setWhatsappUpdates] = useState(true);
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  useEffect(() => { if (user?.phone) setGuestPhone((p) => p || donorPhone(user.phone!)); }, [user?.phone]);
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
    ? { amount: options[1], label: "Most popular" }
    : { amount: options[0], label: "Be the first" };
  const lines = [{ card: primary, amount: value }, ...additional];
  const multiple = additional.length > 0;
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const tooMuch = remaining != null && value > remaining;
  const invalid = value < 1 || !Number.isFinite(value) || tooMuch || additional.some(line => !validGift(line.card, line.amount));
  const tipMax = subtotal;
  const tipText = customSupport == null ? String(tipFor(subtotal, 5)) : customSupport && Number(customSupport) > tipMax ? String(tipMax) : customSupport;
  const supportValue = tipPick === "other" ? Number(tipText) || 0 : tipFor(subtotal, Number(tipPick));
  const tipTooBig = supportValue > subtotal;
  const bill = <GiftSummary hidePayments review={step === 2} lines={lines} tipValue={supportValue} paidCount={paid.length} />;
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
  const guest: Guest | null = user ? null : { fullName: donorName, email: donorEmail, mobileNumber: guestPhone.trim(), whatsappUpdates };
  const nameInvalid = !user && donorName.length < 2;
  const emailInvalid = !user && !validDonorEmail(donorEmail);
  // ₹2,000 or more: the 80G receipt is automatic, so PAN and address become required.
  const auto80g = lines.some(line => isAuto80g(line.amount));
  const ticked80G = offer80G && (want80G || auto80g);
  const phoneClean = guestPhone.replace(/[\s-]/g, "");
  const taxProblems = [
    ...(!validDonorPhone(phoneClean) ? [ui("Enter a 10-digit mobile number")] : []),
    ...(ticked80G && !PAN_RE.test(panClean) ? [ui("Enter a valid PAN, like ABCDE1234F")] : []),
    ...(ticked80G && address.trim().length < 10 ? [ui("Enter your full address (at least 10 characters)")] : []),
  ];
  const tax: Tax | null = taxProblems.length === 0 && (d.taxReceiptOffered || !current.card.fundraiserId)
    ? { panNumber: ticked80G ? panClean : "", address: ticked80G ? address.trim() : "", mobileNumber: phoneClean, wants80g: ticked80G } : null;

  /**
   * Several causes (owner, 2026-12-19): each donation is started as before, then ONE Razorpay order
   * pays them all (combinedCheckout). The same basket on a retry reuses the donations already started.
   */
  async function payTogether(): Promise<boolean> {
    if (busy || checking || invalid) return false;
    setBusy(true); setError(null); setPrior(null); setFailed(false);
    try {
      const ok = await loadRazorpayCheckout();
      const Rzp = rzpCtor();
      if (!ok || !Rzp) { setError(ERR_OPEN); setBusy(false); return false; }
      const key = JSON.stringify({ lines: lines.map(l => [l.card.slug, l.amount]), supportValue, anonymous, donorEmail, phoneClean, panClean, address, ticked80G, whatsappUpdates });
      let items = basketRef.current?.key === key ? basketRef.current.items : null;
      if (!items) {
        items = [];
        let before = 0;
        for (const line of lines) {
          const share = paymentAmounts(before, line.amount, subtotal, supportValue).support;
          before += line.amount;
          const lineTax: Tax | null = taxProblems.length === 0 && (d!.taxReceiptOffered || !line.card.fundraiserId)
            ? { panNumber: ticked80G ? panClean : "", address: ticked80G ? address.trim() : "", mobileNumber: phoneClean, wants80g: ticked80G } : null;
          if (line.card.fundraiserId) {
            const taxDetails = lineTax ? { panNumber: lineTax.panNumber || undefined, address: lineTax.address || undefined, mobileNumber: lineTax.mobileNumber, wants80g: lineTax.wants80g } : undefined;
            const started = guest
              ? await fundraisers.donateAsGuest(line.card.fundraiserId, line.amount, anonymous, guest, taxDetails, share)
              : await fundraisers.donate(line.card.fundraiserId, line.amount, anonymous, taxDetails, share);
            if (started.guestToken) rememberGuestToken(started.donationId, started.guestToken);
            items.push({ id: started.donationId, token: started.guestToken ?? undefined, kind: "fundraiser" });
          } else {
            const campaign = await sahasCampaigns.detail(line.card.slug);
            const started = await sahasCampaigns.donate(campaign.campaignId, {
              amount: line.amount, tipAmount: share, anonymous, fullName: donorName, email: donorEmail,
              mobileNumber: phoneClean, panNumber: lineTax?.panNumber ?? "", address: lineTax?.address ?? "",
              wants80g: !!lineTax?.wants80g, utm: captureUtm(window.location.search), whatsappUpdates: user ? undefined : whatsappUpdates,
            });
            if (!started.panUploadToken) throw new Error("Missing donation token");
            items.push({ id: started.donationId, token: started.panUploadToken, kind: "campaign" });
          }
        }
        basketRef.current = { key, items };
      }
      const order = await combinedCheckout(items.map(i => ({ donationId: i.id, token: i.token ?? null })));
      if (order.amountInPaise !== Math.round((subtotal + supportValue) * 100) || order.currency !== "INR") {
        setError(ui("The payment amount changed. Please check your donation."));
        setBusy(false);
        return false;
      }
      // Confirmation follows the first donation; the server completes the whole basket at once.
      const group: PaymentRef[] = items.map(i => ({ id: i.id, token: i.kind === "campaign" ? i.token : undefined }));
      const rzp = new Rzp({
        key: order.razorpayKeyId, amount: order.amountInPaise, currency: order.currency,
        name: "CauseKind", description: `${lines.length} ${ui("causes")}`, order_id: order.razorpayOrderId,
        prefill: { email: donorEmail, name: donorName, contact: phoneClean },
        theme: { color: "#e07032" },
        handler: () => { basketRef.current = null; setChecking({ ...group[0], group }); setBusy(false); },
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.open();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ERR_START);
      setBusy(false);
      return false;
    }
  }

  async function pay(fresh = false): Promise<boolean> {
    if (multiple) return payTogether();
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
            wants80g: !!tax?.wants80g, utm: captureUtm(window.location.search), whatsappUpdates: user ? undefined : whatsappUpdates,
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

  // Same layout as the CauseKind campaign donate page (owner, 2026-12-18): the campaign card, three
  // steps with a filling bar, white panels, and on phones a full-width pay bar with no dock or footer.
  const STEPS = [ui("Your donation"), ui("Your details"), ui("Check and pay")];
  const box = "flex flex-col gap-3 rounded-2xl border border-[#EADFD3] bg-white p-3.5 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900";
  const field = "min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-3.5 text-base font-normal scroll-my-32 focus:border-[#e07032] focus:shadow-[0_0_0_4px_rgba(224,112,50,.14)] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950";
  const labelCls = "flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200";
  const tick = "flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#D9C9B8] bg-white px-4 py-3 text-sm font-semibold transition-colors hover:border-[#e8b791] has-[:checked]:border-[#e07032] has-[:checked]:bg-[#f2f8f4] dark:bg-zinc-900";
  const hint = "m-0 text-xs font-normal text-red-700";
  const actionBar = "sticky bottom-[var(--ck-bottom-chrome,0px)] z-10 rounded-2xl border border-[#eadfd3] bg-white p-2 shadow-[0_-6px_18px_-10px_#47271140] dark:border-zinc-700 dark:bg-zinc-900 max-lg:bottom-0 max-sm:-mx-3 sm:max-lg:-mx-6 max-lg:rounded-b-none max-lg:rounded-t-[22px] max-lg:border-x-0 max-lg:border-b-0 max-lg:px-4 max-lg:pt-2.5 max-lg:pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] max-lg:shadow-[0_-10px_30px_-14px_#47271166] max-lg:[&_button.flex-1]:min-h-[54px] max-lg:[&_button.flex-1]:rounded-2xl max-lg:[&_button.flex-1]:uppercase max-lg:[&_button.flex-1]:tracking-wide";
  const secure = <p className="col-span-full m-0 flex w-full items-center justify-center gap-1.5 text-[11.5px] font-medium text-[#6B5A4E] lg:hidden dark:text-stone-400"><LockKeyhole size={12} aria-hidden /><UiText>All payments go through a secure gateway</UiText></p>;
  const nextBtn = "group relative min-h-[52px] flex-1 cursor-pointer overflow-hidden rounded-xl bg-[#e07032] text-[15px] font-bold text-white shadow-[0_0_0_1px_rgba(224,112,50,.10),0_8px_22px_-8px_rgba(224,112,50,.55)] transition-colors hover:bg-[#c95d22] disabled:cursor-not-allowed disabled:bg-[#d9cfc5] disabled:text-[#6B5A4E] disabled:shadow-none";
  const backBtn = "min-h-[52px] rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-5 text-[15px] font-semibold hover:border-[#e07032] hover:text-[#e07032] dark:bg-zinc-900";
  const go = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => {
      const head = document.getElementById("fundraiser-step-head");
      if (head && head.getBoundingClientRect().top < 100) head.scrollIntoView?.({ block: "start" });
    });
  };
  const c = d.card;
  const pctNum = c.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : 0;
  const category = c.category ? fmt.category(c.category) : null;
  const ofTarget = (c.target ?? 0) > 0 ? <> {ui("of")} {formatINR(c.target)}{remaining != null && <> · {formatINR(remaining)} {ui("still needed")}</>}</> : <> {ui("raised")}</>;
  const bar = (h: string) => (
    <div className={`${h} overflow-hidden rounded-full bg-[#EFE7DE] dark:bg-zinc-800`}>
      <motion.div className="h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]" initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${pctNum}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
  // Several causes are one payment now (combined checkout).
  const payLabel = multiple ? `${ui("Pay")} ${formatINR(subtotal + supportValue)}` : `${ui("Pay")} ${formatINR(due)}`;
  return (
    <div data-sahas-checkout data-no-dock className="min-h-[70vh] bg-[#F6F2EA] px-3 pb-10 max-lg:pb-0 pt-3 text-[#1F140D] sm:px-6 sm:pt-6 dark:bg-zinc-950 dark:text-stone-100">
      <LeavePrompt open={leave !== null} amount={subtotal > 0 ? subtotal - previousAmount : null} title={multiple ? ui("your selected causes") : primary.title}
        onStay={stay} onLeave={() => { const go_ = leave; setLeave(null); go_?.(); }} />
      <div className="mx-auto flex max-w-[1100px] flex-col gap-3 sm:gap-5">
        <Link href={`/fundraisers/${id}`} className="group hidden items-center gap-1.5 self-start rounded-full border border-[#E3D6C8] bg-white px-4 py-2 text-sm font-semibold text-[#1F140D] no-underline transition-colors hover:border-[#e07032] hover:text-[#e07032] sm:inline-flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-stone-100">
          <ArrowLeft size={16} aria-hidden className="transition-transform group-hover:-translate-x-0.5" /><UiText>Back to fundraiser</UiText></Link>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
          <aside aria-label={ui("You are donating to")} className="overflow-hidden rounded-3xl border border-[#E3D6C8] bg-white shadow-[0_24px_50px_-34px_rgba(30,40,30,.45)] lg:sticky lg:top-[calc(var(--ck-nav-h,5rem)+16px)] lg:order-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="relative hidden aspect-[16/10] bg-gradient-to-br from-[#e6d5c3] to-[#dcebe2] lg:block dark:from-zinc-800 dark:to-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {c.coverUrl && <img src={c.coverUrl} alt={c.coverAltText ?? ""} className="h-full w-full object-cover" />}
              {c.organiser && <span className="absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md"><BadgeCheck size={13} aria-hidden />{c.organiser}</span>}
            </div>
            {isIllustrativePhoto(c.coverUrl) && <p className="mx-4 mt-2 text-xs font-semibold"><UiText>Illustrative image</UiText></p>}
            {/* Phones and tablets: photo with its category tag beside the title and progress. */}
            <div className="flex gap-3 p-3 lg:hidden">
              {c.coverUrl && (
                <div className="relative h-[92px] w-[118px] shrink-0 overflow-hidden rounded-2xl bg-[#EFE4D8] dark:bg-zinc-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.coverUrl} alt="" className="h-full w-full object-cover" />
                  {category && <span className="absolute bottom-2 start-0 max-w-full truncate rounded-e-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#c95d22] shadow-sm dark:bg-zinc-900 dark:text-orange-300">{category}</span>}
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                <p className="m-0 text-[11px] font-semibold text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;re donating to</UiText></p>
                <b className={`${s.serif} line-clamp-2 text-[15px] leading-snug`}>{c.title}</b>
                {bar("h-1.5")}
                <p className="m-0 text-[11.5px] tabular-nums text-[#6B5A4E] dark:text-stone-400"><b className="text-[#1F140D] dark:text-stone-100">{formatINR(c.raised)}</b>{ofTarget}</p>
              </div>
            </div>
            <div className="flex flex-col gap-2.5 p-5 max-lg:hidden">
              <div className="min-w-0">
                <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;re donating to</UiText></p>
                <b className={`${s.serif} block text-lg leading-snug`}>{c.title}</b>
              </div>
              {c.location && <p className="m-0 flex items-center gap-1 text-xs text-[#6B5A4E] dark:text-stone-400"><MapPin size={13} aria-hidden />{c.location}</p>}
              {bar("h-2")}
              <p className="m-0 text-sm tabular-nums"><b>{formatINR(c.raised)}</b> <span className="text-[#6B5A4E] dark:text-stone-400">{ofTarget}</span></p>
              <div className="flex flex-col gap-1.5 border-t border-[#EFE7DE] pt-3 text-xs text-[#1F140D] dark:border-zinc-800 dark:text-stone-200">
                <span className="inline-flex items-center gap-2"><ShieldCheck size={15} aria-hidden className="text-[#e07032]" /><UiText>Secured by Razorpay</UiText></span>
                <span className="inline-flex items-center gap-2"><BadgeCheck size={15} aria-hidden className="text-[#e07032]" /><UiText>Reviewed by CauseKind</UiText></span>
                <span className="inline-flex items-center gap-2"><Mail size={15} aria-hidden className="text-[#e07032]" />{d.taxReceiptOffered ? ui("80G receipt available") : ui("Donation certificate by email")}</span>
              </div>
            </div>
          </aside>

          <div className="flex min-w-0 flex-col gap-3 sm:gap-5 lg:order-1">
            <h1 className={`${s.serif} m-0 text-2xl leading-tight max-sm:sr-only sm:text-[34px]`}><UiText>Donate money</UiText></h1>
            <div id="fundraiser-step-head" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+12px)] flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5" aria-hidden>
                {STEPS.map((label, i) => (
                  <span key={label} className="h-1.5 overflow-hidden rounded-full bg-[#E9E1D7] dark:bg-zinc-800">
                    <motion.span className="block h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]"
                      initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
                  </span>
                ))}
              </div>
              <p className="m-0 text-xs font-semibold text-[#6B5A4E] dark:text-stone-400">{ui("Step")} {step + 1} {ui("of")} {STEPS.length} · {STEPS[step]}</p>
            </div>
            <motion.div key={step} className="flex flex-col gap-3.5"
              initial={reduceMotion ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>

          {step === 0 && (
            <>
              <section className={box}>
                <fieldset className="m-0 border-0 p-0">
                  <legend className="sr-only"><UiText>Example amounts</UiText></legend>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {options.map((v) => (
                      <button key={v} type="button" aria-pressed={value === v} onClick={() => { setCustom(String(v)); setCapHit(false); }}
                        className={`relative isolate min-h-[48px] cursor-pointer rounded-xl border-[1.5px] font-bold transition-colors ${value === v ? "border-[#e07032] text-white" : "border-[#D9C9B8] bg-white hover:border-[#e8b791] dark:bg-zinc-900"}`}>
                        {value === v && <motion.span layoutId="fundraiser-donate-preset" aria-hidden className="absolute -inset-[1.5px] -z-10 rounded-xl bg-[#e07032] shadow-[0_0_14px_-3px_rgba(224,112,50,.45)]" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                        {formatINR(v)}
                        {badge.amount === v && <GiftBadge label={badge.label} />}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="relative flex flex-col gap-1.5">
                  <label htmlFor="cu" className="text-xs font-semibold text-[#1F140D] max-sm:sr-only sm:text-sm dark:text-stone-200"><UiText>Or enter an amount (₹)</UiText></label>
                  <span className={`flex min-h-12 items-center gap-2 rounded-2xl border-[1.5px] bg-white px-4 focus-within:border-[#e07032] focus-within:shadow-[0_0_0_4px_rgba(224,112,50,.14)] sm:min-h-[56px] dark:bg-zinc-950 ${tried && invalid ? "border-red-600" : "border-[#D9C9B8] dark:border-zinc-700"}`}>
                    <span aria-hidden className="text-xl font-extrabold text-[#6B5A4E]">₹</span>
                    <input id="cu" placeholder={ui("Custom amount")} inputMode="numeric" className="min-w-0 flex-1 border-0 bg-transparent text-xl font-extrabold outline-none" value={custom}
                      aria-invalid={tried && invalid ? true : undefined} aria-describedby={tried && invalid ? "er" : undefined}
                      onChange={(e) => {
                        // Capped as they type (owner, 2026-12-15): never above what the fundraiser still needs.
                        const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "");
                        const capped = remaining != null && Number(digits) > remaining;
                        setCapHit(capped);
                        setCustom(capped ? String(Math.floor(remaining)) : digits);
                      }} />
                    {remaining != null && <span aria-hidden className="whitespace-nowrap text-xs font-medium text-[#6B5A4E] dark:text-stone-400">{ui("Max")} {formatINR(remaining)}</span>}
                  </span>
                </div>
                {tried && invalid && <p id="er" role="alert" className={hint}>{tooMuch
                  ? <>{ui("This fundraiser needs only")} {formatINR(remaining)} {ui("more. You can give up to that amount.")}</>
                  : <UiText>Enter an amount of ₹1 or more.</UiText>}</p>}
                {remaining != null && <p className={`m-0 text-xs text-[#6B5A4E] dark:text-stone-400 ${capHit ? "font-semibold text-[#9a3f11]" : "max-sm:hidden"}`} role={capHit ? "status" : undefined}>{ui("This fundraiser still needs")} {formatINR(remaining)}.</p>}
              </section>

              {causes.length > 0 && <CampaignPicker cards={causes} extras={extras} setExtras={setExtras} />}

              <section className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#e8c4a8] bg-[#fdf8f3] p-4 dark:border-zinc-700 dark:bg-zinc-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 text-[#e07032]"><HeartHandshake size={18} aria-hidden />
                    <b className="text-sm text-[#1F140D] dark:text-stone-100"><UiText>Support CauseKind</UiText></b> <small className="text-xs text-[#6B5A4E]"><UiText>(optional)</UiText></small></span>
                  <GlideSelect className="flex-none" ariaLabel={ui("Support the CauseKind platform")} align="right"
                    triggerClassName="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#e8c4a8] bg-white px-3.5 text-sm font-extrabold text-[#e07032] dark:bg-zinc-950"
                    value={tipPick} onChange={(v) => { if (v === "other") setCustomSupport(null); setTipPick(v); }}
                    options={[
                      ...TIP_PERCENTS.map((p) => ({ value: String(p), label: `${p}% (${formatINR(tipFor(subtotal, p))})` })),
                      { value: "other", label: ui("Other amount") },
                    ]} />
                </div>
                <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>Optional support for the CauseKind platform. It is separate from your donation and not covered by the 80G receipt.</UiText></p>
                {tipPick === "other" && (
                  <span className="flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-3.5 focus-within:border-[#e07032] dark:bg-zinc-950">
                    <span aria-hidden className="font-bold text-[#6B5A4E]">₹</span>
                    <input inputMode="numeric" maxLength={5} aria-label={ui("Support amount (₹)")} aria-invalid={tipTooBig || undefined}
                      className="min-w-0 flex-1 border-0 bg-transparent font-bold outline-none" value={tipText} onChange={(e) => {
                        // Capped at the donation itself, as on the monthly pledge.
                        const digits = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
                        setCustomSupport(Number(digits) > tipMax ? String(tipMax) : digits);
                      }} />
                    <span aria-hidden className="whitespace-nowrap text-xs text-[#6B5A4E]">{ui("Max")} {formatINR(tipMax)}</span>
                  </span>
                )}
                {tipTooBig && <p role="alert" className={hint}><UiText>Your support can be at most your donation.</UiText></p>}
              </section>

              {multiple && <>
                {bill}
                <p className="m-0 text-xs"><UiText>Each donation has its own payment. Your total includes all selected causes and optional support.</UiText></p>
              </>}
              <div data-checkout-actions className={`${actionBar} grid grid-cols-[1.15fr_1fr] items-center gap-2`}>
                {secure}
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 rounded-xl px-1 text-xs font-semibold text-[#1F140D] dark:text-stone-100" aria-live="polite">
                  <span className="text-lg font-extrabold tabular-nums"><span className="text-xs font-semibold"><UiText>You pay</UiText> </span>{invalid ? "₹—" : formatINR(subtotal + supportValue)}</span>
                  {!invalid && <SummaryButton>{bill}</SummaryButton>}
                </div>
                {/* Continue stays off until there is an amount from ₹1 up to what is still needed (owner, 2026-12-15). */}
                <button type="button" className={nextBtn} disabled={invalid || tipTooBig} aria-describedby="cont-why"
                  onClick={() => { if (invalid || tipTooBig) return; setTried(true); go(1); }}>
                  <span className="relative inline-flex items-center gap-2"><UiText>Continue</UiText><ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-1" /></span>
                </button>
                {(invalid || tipTooBig) && <p id="cont-why" className="col-span-full m-0 text-center text-xs text-[#6B5A4E]">{tipTooBig ? ui("Your support can be at most your donation.") : tooMuch ? <>{ui("This fundraiser needs only")} {formatINR(remaining)} {ui("more. You can give up to that amount.")}</> : ui("Enter an amount of ₹1 or more to continue.")}</p>}
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <details className="text-sm">
                <summary className="cursor-pointer font-semibold">{ui("Your donation summary")} · {formatINR(subtotal + supportValue)}</summary>
                {bill}
              </details>

              <section className={box} aria-labelledby="cd">
                <PanelHead id="cd" icon={<UserRound size={20} />} title={ui("Contact details")}
                  note={user ? null : <><UiText>No account needed.</UiText> <Link href={loginUrlFor(`/fundraisers/${id}/donate`)}><UiText>Log in</UiText></Link> <UiText>if you have one.</UiText></>} />
                {user ? <>
                  <label className={labelCls}><span><UiText>Full name</UiText> <small className="font-normal text-[#6B5A4E]"><UiText>From your account</UiText></small></span><input id="n" className={field} value={user.fullName ?? ""} readOnly /></label>
                  <label className={labelCls}><span><UiText>Email</UiText> <small className="font-normal text-[#6B5A4E]"><UiText>From your account</UiText></small></span><input id="e" className={field} value={user.email} readOnly /></label>
                </> : <>
                  <label htmlFor="n" className={labelCls}><UiText>Full name</UiText></label>
                  <input id="n" className={`${field} -mt-2`} value={guestName} maxLength={donorLimits.name} autoComplete="name" aria-invalid={detailsTried && nameInvalid ? true : undefined} onChange={(e) => setGuestName(e.target.value)} />
                  {detailsTried && nameInvalid && <p role="alert" className={hint}><UiText>Enter your full name.</UiText></p>}
                  <label htmlFor="e" className={labelCls}><UiText>Email</UiText></label>
                  <input id="e" className={`${field} -mt-2`} type="email" value={guestEmail} maxLength={donorLimits.email} autoComplete="email" aria-invalid={detailsTried && emailInvalid ? true : undefined} onChange={(e) => setGuestEmail(e.target.value.trim())} />
                  {detailsTried && emailInvalid && <p role="alert" className={hint}><UiText>Enter a valid email address.</UiText></p>}
                </>}
                <label htmlFor="ph" className={labelCls}><UiText>Phone</UiText></label>
                <input id="ph" className={`${field} -mt-2`} type="tel" inputMode="tel" value={guestPhone} maxLength={donorLimits.phone} placeholder="+91 98765 43210" autoComplete="tel" aria-invalid={detailsTried && !validDonorPhone(phoneClean) ? true : undefined} onChange={(e) => setGuestPhone(donorPhone(e.target.value))} />
                {detailsTried && !validDonorPhone(phoneClean) && <p role="alert" className={hint}><UiText>Enter a 10-digit mobile number. Outside India, start with + and your country code.</UiText></p>}
                <p className="m-0 flex items-center gap-1.5 text-xs text-[#6B5A4E] dark:text-stone-400"><Mail size={14} aria-hidden /><UiText>We&apos;ll send your donation certificate here.</UiText></p>
                <label className={tick}>
                  <input type="checkbox" className="h-5 w-5 flex-none accent-[#e07032]" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
                  <span><UiText>Don&apos;t show my name publicly</UiText><small className="block text-xs font-normal text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;ll appear as &ldquo;Anonymous&rdquo; on the fundraiser page and to the organiser. CauseKind staff can still see it, and your payment record is kept.</UiText></small></span>
                </label>
              </section>

              {offer80G && (
                <section id="dd" className={box} aria-labelledby="t80">
                  <PanelHead id="t80" icon={<ReceiptText size={20} />} title={ui("80G receipt (optional)")} note={null} />
                  {/* 80G rules shown where the PAN is given (owner, 2026-10-31). Factual only — no deduction promises. */}
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-[#b04a15]"><UiText>How the 80G receipt works</UiText></summary>
                    <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0 text-[13px] text-[#4A3B30] dark:text-stone-300">
                      <li className="flex gap-2"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#1E5B42]" />{user ? <UiText>The name on your PAN must match the name on your CauseKind account.</UiText> : <UiText>The name on your PAN must match the name you entered above.</UiText>}</li>
                      <li className="flex gap-2"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#1E5B42]" /><UiText>The receipt is issued in the PAN holder&apos;s name, for the amount you donate.</UiText></li>
                      <li className="flex gap-2"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#1E5B42]" /><UiText>Sahas Charitable Trust reports your donation, PAN and address to the Income Tax Department (Form 10BD).</UiText></li>
                      <li className="flex gap-2"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#1E5B42]" /><UiText>After the financial year ends, the Trust sends your Form 10BE certificate, by 31 May.</UiText></li>
                      <li className="flex gap-2"><Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#1E5B42]" /><UiText>You must add your PAN before paying. It can&apos;t be added to a donation later.</UiText></li>
                    </ul>
                  </details>
                  <label className={tick}>
                    <input type="checkbox" className="h-5 w-5 flex-none accent-[#e07032]" checked={want80G || auto80g} disabled={auto80g} onChange={(e) => setWant80G(e.target.checked)} />
                    <span><UiText>I want an 80G receipt</UiText>{auto80g && <small className="block text-xs font-normal text-[#6B5A4E]"><UiText>{AUTO_80G_NOTE}</UiText></small>}</span>
                  </label>
                  {!(want80G || auto80g) && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;ll get a donation certificate. Tick this only if you want an 80G receipt; it needs your PAN and address.</UiText></p>}
                  {(want80G || auto80g) && <>
                    <label htmlFor="pan" className={labelCls}>PAN</label>
                    <input id="pan" className={`${field} -mt-2 uppercase tracking-[.08em]`} value={pan} maxLength={donorLimits.pan} placeholder="ABCDE1234F" autoComplete="off" onChange={(e) => setPan(donorPan(e.target.value))} />
                    <label htmlFor="addr" className={labelCls}><UiText>Your address</UiText></label>
                    <textarea id="addr" className={`${field} -mt-2 resize-y py-2.5`} rows={3} maxLength={donorLimits.address} value={address} onChange={(e) => setAddress(e.target.value)} />
                  </>}
                </section>
              )}
              {/* A blocked Continue must say why next to the button, not only inside the 80G box above (2026-11-02). */}
              {taxTried && taxProblems.length > 0 && (
                <div role="alert" className="rounded-2xl border border-[#F1D9A8] bg-[#FFF6E5] p-3 text-sm text-[#7A4A0B]"><strong><UiText>To continue:</UiText></strong> {taxProblems.join(" · ")}.</div>
              )}
              <div data-checkout-actions className={`${actionBar} flex flex-wrap gap-2`}>
                {secure}
                <button type="button" className={backBtn} onClick={() => go(0)}><UiText>Back</UiText></button>
                <button type="button" className={nextBtn} onClick={() => {
                  setTaxTried(true); setDetailsTried(true);
                  if (nameInvalid || emailInvalid) document.getElementById(nameInvalid ? "n" : "e")?.focus();
                  else if (taxProblems.length === 0) go(2);
                  else document.getElementById(!validDonorPhone(phoneClean) ? "ph" : !PAN_RE.test(panClean) ? "pan" : "addr")?.focus();
                }}><span className="relative inline-flex items-center gap-2"><UiText>Continue</UiText><ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-1" /></span></button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              {bill}
              <section aria-labelledby="pt" className={box}>
                <PanelHead id="pt" icon={<ShieldCheck size={20} />} title={ui("Before you pay")} note={null} />
                <p className="m-0 text-sm leading-relaxed text-[#4A3B30] dark:text-stone-300"><UiText>Your donation is received by</UiText> <strong><UiText>Sahas Charitable Trust</UiText></strong>{current.card.fundraiserId ? <UiText>, which transfers it to the beneficiary.</UiText> : "."}</p>
                {feePercent > 0 && <p className="m-0 text-sm leading-relaxed text-[#6B5A4E] dark:text-stone-300">
                  <UiText>CauseKind deducts a</UiText> <strong>{feePercent}% <UiText>platform fee</UiText></strong> <UiText>from the donation amount. This fee does not increase your total.</UiText>
                </p>}
                <p className="m-0 text-sm"><strong><UiText>Donations are not refundable.</UiText></strong></p>
                {tax?.wants80g
                  ? <p className="m-0 text-sm"><UiText>You&apos;ll get your 80G receipt and donation certificate by email.</UiText></p>
                  : <p className="m-0 text-sm"><UiText>You&apos;ll get a donation certificate by email.</UiText>{!offer80G && <> <UiText>80G receipts aren&apos;t available right now.</UiText></>}</p>}
              </section>
              {!user && <WhatsAppUpdatesTick checked={whatsappUpdates} onChange={(on) => { setWhatsappUpdates(on); campaignOrder.current = null; /* the next try must carry the new choice */ }} className={tick} inputClassName="h-5 w-5 flex-none accent-[#e07032]" />}
              {error && <p role="alert" className="m-0 text-sm text-red-700">{errorText}</p>}
              {prior && (
                <div role="status" className="flex flex-col gap-2.5 rounded-2xl border border-[#F1D9A8] bg-[#FFF6E5] p-4 text-sm text-[#5c3a08]">
                  {prior.kind === "failed" && <p className="m-0"><strong><UiText>Your last payment for this fundraiser didn&apos;t go through.</UiText></strong> <UiText>You weren&apos;t charged for it.</UiText></p>}
                  {prior.kind === "unknown" && <p className="m-0"><strong><UiText>We couldn&apos;t find the status of your earlier payment.</UiText></strong> <UiText>If you were charged, it will still be confirmed — check your donations before paying again.</UiText></p>}
                  {prior.kind === "lookupFailed" && <p className="m-0"><strong><UiText>We couldn&apos;t check your earlier payment just now.</UiText></strong> <UiText>Try again in a moment — please don&apos;t pay twice.</UiText></p>}
                  <div className="flex flex-wrap gap-2.5">
                    {prior.kind === "lookupFailed"
                      ? <button type="button" className={`${nextBtn} flex-none px-5`} onClick={() => void pay()} disabled={busy}><UiText>Try again</UiText></button>
                      : <button type="button" className={`${nextBtn} flex-none px-5`} onClick={() => void pay(true)} disabled={busy}><UiText>Start a new payment</UiText></button>}
                    <Link href={`/fundraisers/donations/${prior.donationId}`} className={`${backBtn} inline-flex items-center no-underline`}><UiText>See the earlier payment</UiText></Link>
                  </div>
                </div>
              )}
              {failed && <p role="alert" className="m-0 rounded-2xl border border-[#F1D9A8] bg-[#FFF6E5] p-3 text-sm text-[#7A4A0B]"><UiText>This payment failed. Try again for this donation.</UiText></p>}
              {checking ? <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#F1D9A8] bg-[#FFF6E5] p-3 text-sm text-[#7A4A0B]">
                <UiText>Waiting for payment confirmation</UiText>
                {delayed && <button type="button" className={backBtn} onClick={retry}><UiText>Check status</UiText></button>}
              </div> : <div data-checkout-actions className={`${actionBar} flex flex-wrap gap-2`}>
                {secure}
                {!paid.length && !busy && <button type="button" className={backBtn} onClick={() => go(1)}><UiText>Back</UiText></button>}
                {/* Several causes: the button shows the whole total (what's left once part is paid); each is still its own payment. */}
                <PayButton label={payLabel} busy={busy} disabled={prior !== null} onPay={() => void pay()} />
              </div>}
              <p className="m-0 text-center text-xs text-[#6B5A4E]"><UiText>No refunds</UiText> · <UiText>Secured by Razorpay</UiText></p>
            </>
          )}
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PanelHead({ id, icon, title, note }: { id?: string; icon: React.ReactNode; title: string; note: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fbefe4] text-[#e07032] dark:bg-[#2e1d14]">{icon}</span>
      <span><b id={id} className="block text-[17px]">{title}</b>{note && <small className="text-[13px] text-[#6B5A4E] dark:text-stone-400">{note}</small>}</span>
    </div>
  );
}
