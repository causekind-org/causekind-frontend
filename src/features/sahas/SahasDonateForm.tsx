"use client";

import { WhatsAppUpdatesTick } from "@/components/WhatsAppUpdatesTick";
import { PayButton } from "@/components/ui/PayButton";
import { donorLimits, donorPhone, donorPan, validDonorEmail, validDonorPhone } from "@/lib/donorFields";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, HeartHandshake, LockKeyhole, Mail, MapPin, ReceiptText, ShieldCheck, UserRound } from "lucide-react";
import { GlideSelect } from "@/components/ui/glide-select";
import { useRouter } from "next/navigation";
import { LeavePrompt } from "@/features/fundraising/LeavePrompt";
import { captureUtm, trackDonationSuccess, trackInitiateCheckout, trackSahasDonateStep } from "@/features/scan-donation/tracking";
import { useLocale } from "next-intl";
import Link from "@/components/AppLink";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, combinedCheckout, sahasCampaigns, type SahasCampaignCard, type SahasCampaignDetail } from "@/lib/api";
import { UiText, useUiText } from "@/components/UiText";
import { usePreviewEdit } from "@/features/sahas/previewEdit";
import { PageSkeleton } from "@/components/skeletons";
import { SAHAS_NAME, formatDate, serif } from "@/features/sahas/sahasUi";
import { isSecretSanta } from "@/features/sahas/secretSanta";
import { santaShopGifts, type SantaShopGift } from "@/features/sahas/secretSantaLetters";
import { toys } from "@/features/sahas/santaToys";
import "@/features/sahas/santaDonate.css";
import { SahasThankYou, type SahasDocs } from "@/features/sahas/SahasThankYou";
import { loadRazorpayCheckout } from "@/lib/razorpayLoader";
import { AUTO_80G_NOTE, isAuto80g } from "@/lib/auto80g";

import {
  acceptsGift, CampaignPicker, donationBadge, fitsUnit, GiftBadge, GiftSummary, SummaryButton,
  MIN, minOf, PRESETS, paymentAmounts, UNIT_STEPS, unitOf, validGift,
} from "@/features/fundraising/GiftPicker";

export { minOf, unitOf };

/** Small amounts shown above the bundles, so anyone can give something. */
const SMALL = [10, 20, 50, 100];
/**
 * Campaigns that show the small amounts and the clickable bundles (owner, 2026-11-13). Every other
 * campaign keeps the PRESETS buttons, even when its page has an amounts list. Add a page address here
 * to switch a campaign over.
 */
const BUNDLE_CAMPAIGNS = new Set(["feed-stray-animals"]);
export type SahasBundle = { value: number; text: string };

/** Clickable amounts from the admin's "How your contribution helps" list; rows without a rupee number are skipped. */
export function bundlesOf(d: SahasCampaignDetail | null | undefined): SahasBundle[] {
  const unit = unitOf(d?.card);
  const hasMin = (d?.card.minDonationAmount ?? 0) > 0;
  // Secret Santa shows its gift amounts as plain buttons, without the gifts' names.
  if (d && isSecretSanta(d.card.slug)) return [];
  if (!d || (!BUNDLE_CAMPAIGNS.has(d.card.slug) && unit === null && !hasMin)) return [];
  const min = minOf(d.card);
  return (d.page?.tiers ?? [])
    .map((t) => ({ value: Number((t.amount ?? "").replace(/\D/g, "")), text: (t.text ?? "").trim() }))
    .filter((b) => Number.isSafeInteger(b.value) && b.value >= min && fitsUnit(b.value, unit));
}
/** The Secret Santa gift prices, as amount buttons. */
export function giftAmountsOf(d: SahasCampaignDetail | null | undefined): number[] {
  return giftsOf(d).map((g) => g.value);
}
/** Each Secret Santa gift price with the gifts it buys, e.g. ₹700: a bat and ball, a pair of shoes. */
export function giftsOf(d: SahasCampaignDetail | null | undefined): { value: number; names: string[]; kinds: SantaShopGift["gift"][] }[] {
  if (!d || !isSecretSanta(d.card.slug)) return [];
  const byValue = new Map<number, { names: string[]; kinds: SantaShopGift["gift"][] }>();
  for (const g of santaShopGifts(d.page)) {
    const value = Number(g.amount.replace(/\D/g, ""));
    if (!Number.isSafeInteger(value) || value <= 0) continue;
    const entry = byValue.get(value) ?? { names: [], kinds: [] };
    if (g.label && !entry.names.includes(g.label)) entry.names.push(g.label);
    if (!entry.kinds.includes(g.gift)) entry.kinds.push(g.gift);
    byValue.set(value, entry);
  }
  return [...byValue].map(([value, e]) => ({ value, ...e })).sort((a, b) => a.value - b.value);
}
/** Support to CauseKind as a share of the donation, as on the monthly pledge and fundraisers (5% by default). */
const TIP_PERCENTS = [5, 10, 15];
const tipFor = (amount: number, percent: number) => (Number.isFinite(amount) && amount > 0 ? Math.round((amount * percent) / 100) : 0);
/**
 * CauseKind theme colours on every campaign's payment steps (owner, 2026-12-15: green is kept for the
 * monthly pledge only). Secret Santa keeps its own festive colours.
 */
const THEME = { on: "border-[#e07032] bg-[#e07032] text-white shadow-[0_0_14px_-3px_rgba(224,112,50,.45)]", btn: "bg-[#e07032] hover:bg-[#c95d22] shadow-[0_0_0_1px_rgba(224,112,50,.10),0_8px_22px_-8px_rgba(224,112,50,.55)] hover:shadow-[0_0_0_1px_rgba(224,112,50,.14),0_10px_28px_-8px_rgba(224,112,50,.7)]", track: "#f3e7dc", handle: "#e07032", rzp: "#e07032" };
const SANTA = { on: "border-[#1F140D] bg-[#1F140D] text-white dark:border-stone-100 dark:bg-stone-100 dark:text-zinc-950", btn: "bg-gradient-to-r from-[#8e123c] via-[#a31a44] to-[#720d2d]", track: "#f6e3ea", handle: "#8e123c", rzp: "#b04a15" };
const FEE_PERCENT = 5;
const field = "min-h-[46px] w-full rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-3.5 text-base font-normal scroll-my-32 focus:border-[#e07032] focus:shadow-[0_0_0_4px_rgba(224,112,50,.14)] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950";

const loadCheckout = loadRazorpayCheckout;

type Result = "pending" | "success" | "failed";

/**
 * Donating to a Sahas campaign; guests allowed (design board HF · Donate money). Used in the
 * popup on campaign cards and on /sahas/[slug]/donate for direct links. With `onClose` it is
 * in the popup: no page chrome, and leaving closes the popup.
 */
/** What the popup needs to ask before closing: is a donation in progress, for how much, to what. */
export type SahasDonateState = { active: boolean; amount: number | null; title: string };

/** The admin's amount cards that this campaign can take, in their order. */
export function pageAmountsOf(d: SahasCampaignDetail | null | undefined): number[] {
  if (!d) return [];
  const unit = unitOf(d.card);
  // No repeats: two cards with one amount (say while one is being typed) would share a React key
  // and leave a stale card behind in the preview.
  return [...new Set((d.page?.amounts ?? []).filter((n) => Number.isSafeInteger(n) && n >= minOf(d.card) && fitsUnit(n, unit)))];
}

export function SahasDonateForm({ slug, onClose, onState, preview }: {
  slug: string; onClose?: () => void; onState?: (s: SahasDonateState) => void;
  /** The admin form's phone preview: show this campaign as given, fetch nothing, and never take a payment. */
  preview?: SahasCampaignDetail;
}) {
  const ui = useUiText();
  const editPreview = usePreviewEdit();
  const locale = useLocale();
  const { user } = useAuth();
  const [about, setAbout] = useState(false);
  const [data, setData] = useState<SahasCampaignDetail | null | undefined>(undefined);
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState("101");
  const [others, setOthers] = useState<SahasCampaignCard[]>([]);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [paymentIndex, setPaymentIndex] = useState(0);
  useEffect(() => {
    let active = true;
    sahasCampaigns.live().then(cards => {
      if (active) setOthers(cards.filter(card => card.slug !== slug && acceptsGift(card)));
    }).catch(() => {});
    return () => { active = false; };
  }, [slug]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  // Support CauseKind: 5% by default; "Other" starts at 5% and follows the amount until typed. ₹0 means none.
  const [tipPick, setTipPick] = useState("5");
  const [now] = useState(() => Date.now());
  const [customTip, setCustomTip] = useState<string | null>(null);
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [anonymous, setAnonymous] = useState(false);
  /** Guests only; a signed-in donor chose at signup. */
  const [whatsappUpdates, setWhatsappUpdates] = useState(true);
  const [wants80gTick, setWants80g] = useState(false);
  const [pan, setPan] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const poll = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [docs, setDocs] = useState<SahasDocs | null>(null);
  const [paid, setPaid] = useState<{ id: number; token: string } | null>(null);

  const popup = !!onClose;
  // The preview's amount cards: pick the first again only when the cards themselves change.
  const previewCards = preview ? JSON.stringify([bundlesOf(preview), pageAmountsOf(preview)]) : null;
  const latestPreview = useRef(preview);
  useEffect(() => { latestPreview.current = preview; if (preview) setData(preview); }, [preview]);
  useEffect(() => {
    const d = latestPreview.current;
    if (previewCards === null || !d) return;
    const left = Math.max(0, (d.card.targetAmount ?? 0) - (d.card.amountRaised ?? 0)) || Infinity;
    const first = bundlesOf(d).find((b) => b.value <= left)?.value ?? pageAmountsOf(d).find((n) => n <= left)
      ?? PRESETS.find((n) => n >= minOf(d.card) && n <= left);
    if (first) setAmount(String(first));
  }, [previewCards]);
  useEffect(() => {
    if (preview) return;
    sahasCampaigns.detail(slug).then((d) => {
      setData(d);
      // The first bundle that still fits is picked for the donor; they can change it.
      const left = Math.max(0, (d.card.targetAmount ?? 0) - (d.card.amountRaised ?? 0));
      const first = bundlesOf(d).find((b) => b.value <= left);
      const gift = [...giftAmountsOf(d), ...pageAmountsOf(d)].find((n) => n >= minOf(d.card) && n <= left && fitsUnit(n, unitOf(d.card)));
      const unit = unitOf(d.card);
      // A link such as ?amount=700 (a gift on the Secret Santa page) comes first; the donor can still change it.
      const asked = popup ? 0 : Number(new URLSearchParams(window.location.search).get("amount"));
      if (Number.isSafeInteger(asked) && asked >= minOf(d.card) && asked <= left && fitsUnit(asked, unit)) setAmount(String(asked));
      else if (first) setAmount(String(first.value));
      else if (gift) setAmount(String(gift));
      else if (unit !== null && unit <= left) setAmount(String(Math.ceil(minOf(d.card) / unit) * unit));
      else setAmount(String(PRESETS.find(n => n >= minOf(d.card) && n <= left) ?? Math.min(left, minOf(d.card))));
      // The home page's amount card links here with ?amount=501&hide=1.
      const q = new URLSearchParams(window.location.search);
      const a = q.get("amount") ?? "";
      // Never above what the campaign still needs (owner, 2026-12-15).
      if (/^[1-9]\d{0,6}$/.test(a)) setAmount(String(Math.min(Number(a), unit !== null ? Math.floor(left / unit) * unit : left) || a));
      if (q.get("hide") === "1") setAnonymous(true);
    }).catch(() => setData(null));
  }, [slug, popup, preview]);
  const tracked = useRef(false);
  /** Donations started for a combined checkout, reused while the basket and details stay the same. */
  const basket = useRef<{ key: string; items: { id: number; token: string }[] } | null>(null);
  useEffect(() => () => { if (poll.current) clearTimeout(poll.current); }, []);
  // Tells the popup whether closing should ask first: only while a donation is being filled in,
  // never once the payment has started or finished.
  useEffect(() => {
    const open = !!data && data.moneyOpen && data.card.phase !== "PAUSED";
    const n = Number(amount);
    onState?.({ active: open && result === null && !busy, amount: n > 0 ? n : null, title: data?.card.title ?? "" });
  }, [data, amount, result, busy, onState]);

  // On the donate page (not the popup), leaving mid-donation asks first, every time: browser back or
  // any link off the page (owner, 2026-12-15), as on fundraisers and the monthly pledge.
  const [leaveTo, setLeaveTo] = useState<null | (() => void)>(null);
  const leaving = useRef(false);
  const guarded = useRef(false);
  const guardOn = !popup && !preview && !!data && data.moneyOpen && data.card.phase !== "PAUSED" && result === null;
  useEffect(() => {
    if (!guardOn) return;
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    const onPop = () => {
      if (leaving.current) return;
      guarded.current = false;
      setLeaveTo(() => () => { leaving.current = true; history.back(); });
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
      setLeaveTo(() => () => {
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
    setLeaveTo(null);
  };

  if (data === undefined) return onClose ? <p className="m-0 p-6 text-sm"><UiText>Loading…</UiText></p> : <PageSkeleton><div className="h-96" /></PageSkeleton>;
  const leave = onClose
    ? <button type="button" onClick={() => { onClose(); if (result === "success") window.location.reload(); }} className="self-start font-semibold text-[#e07032]"><UiText>Close</UiText></button>
    : <Link href={`/sahas/${slug}`} className="font-semibold text-[#e07032]"><UiText>Back to the campaign</UiText></Link>;
  const shell = (body: React.ReactNode) => (
    onClose
      ? <div className="flex h-full flex-col gap-4 overflow-y-auto p-6 pe-14 text-[#1F140D] dark:text-stone-100">{body}</div>
      : <div className={`min-h-[70vh] bg-[#FBF7F2] px-4 py-10${isSecretSanta(slug) ? " cksd-page" : ""} text-[#1F140D] dark:bg-zinc-950 dark:text-stone-100`}>
          <div className="mx-auto flex max-w-xl flex-col gap-5">{body}</div>
        </div>
  );
  if (!data || !data.moneyOpen || data.card.phase === "PAUSED") {
    return shell(<>
      <h1 className={`${serif} m-0 text-2xl`}><UiText>This campaign isn&apos;t taking donations right now</UiText></h1>
      {leave}
    </>);
  }

  const c = data.card;
  const remaining = Math.max(0, (c.targetAmount ?? 0) - (c.amountRaised ?? 0));
  const value = Number(amount);
  // ₹2,000 or more: the 80G receipt is automatic, so PAN and address are needed.
  const selected = others.filter(card => extras[card.slug] !== undefined);
  const lines = [{card: c, amount: value}, ...selected.map(card => ({card, amount: Number(extras[card.slug])}))];
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const multiple = lines.length > 1;
  const auto80g = lines.some(line => isAuto80g(line.amount));
  const wants80g = auto80g || wants80gTick;
  const unit = unitOf(c);
  const min = minOf(c);
  const invalidLine = lines.find(line => !validGift(line.card, line.amount));
  const valid = !invalidLine;
  const nameOk = name.trim().length >= 2;
  const emailOk = validDonorEmail(email.trim());
  const cleanPhone = phone.replace(/[\s-]/g, "");
  const phoneOk = validDonorPhone(cleanPhone);
  const palette = isSecretSanta(slug) ? SANTA : THEME;
  // A typed support never stays above the donation, even if the donation is lowered later.
  const tipMax = Number.isFinite(subtotal) ? subtotal : 0;
  const tipText = customTip == null ? String(tipFor(subtotal, 5)) : customTip && Number(customTip) > tipMax ? String(tipMax) : customTip;
  const tipValue = tipPick === "other" ? Number(tipText) || 0 : tipFor(subtotal, Number(tipPick));
  const total = subtotal + tipValue;
  const current = lines[paymentIndex];
  const prior = lines.slice(0, paymentIndex).reduce((sum, line) => sum + line.amount, 0);
  const payment = paymentAmounts(prior, current.amount, subtotal, tipValue);
  const currentTip = payment.support;

  const panOk = /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan);
  const detailsOk = (user ? true : nameOk && emailOk) && phoneOk;
  // Only a donor who wants the 80G receipt gives PAN and address (owner, 2026-11-27).
  const taxOk = !wants80g || (panOk && address.trim().length >= 10);
  const bundles = bundlesOf(data).filter((b) => b.value <= remaining);
  // Quick amounts: small ones above the page's amounts list, the multiples of one unit, or the usual presets.
  // The small amounts belong to the campaigns listed in BUNDLE_CAMPAIGNS only.
  const smallOnes = BUNDLE_CAMPAIGNS.has(c.slug) ? SMALL : [];
  const giftList = giftsOf(data);
  const gifts = giftList.map((g) => g.value);
  const giftNames = new Map(giftList.map((g) => [g.value, g.names]));
  const giftKinds = new Map(giftList.map((g) => [g.value, g.kinds.filter((k) => toys[k])]));
  // The admin's amount cards (owner, 2026-12-19) replace the usual amounts, never Secret Santa's gifts.
  const own = pageAmountsOf(data);
  const quick = (bundles.length ? smallOnes : gifts.length ? gifts : own.length ? own : unit !== null ? UNIT_STEPS.map((n) => n * unit) : PRESETS)
    .filter((p) => p >= min && fitsUnit(p, unit) && p <= remaining);
  const badge = donationBadge(c.amountRaised, [...quick, ...bundles.map(bundle => bundle.value)]);
  // The smallest gift is only mentioned to someone who goes below it.
  const amountError = amount === "" ? null : value < min ? (min > MIN ? `${ui("Please give")} ₹${min.toLocaleString("en-IN")} ${ui("or more.")}` : ui("Enter an amount of ₹1 or more."))
    : unit !== null && !fitsUnit(value, unit) ? `${ui("Give in multiples of")} ₹${unit.toLocaleString("en-IN")} (₹${unit.toLocaleString("en-IN")}, ₹${(unit * 2).toLocaleString("en-IN")} ${ui("and so on")}).`
    : value > remaining ? `${ui("This campaign needs only")} ₹${remaining.toLocaleString("en-IN")}.` : null;
  // Says what's left to do, so a disabled button is never a mystery.
  const todo = invalidLine ? ui("Enter an amount") : !user && !nameOk ? ui("Add your full name") : !user && !emailOk ? ui("Add a valid email")
    : !phoneOk ? ui("Check your phone number") : wants80g && !panOk ? ui("Check your PAN") : wants80g && address.trim().length < 10 ? ui("Add your full address")
      : null;
  const hint = "m-0 text-xs font-normal text-red-700";

  const watch = (id: number, token: string, tries = 0) => {
    sahasCampaigns.donationStatus(id, token).then((s) => {
      if (s.status === "FAILED") { setResult("failed"); return; }
      if (s.status === "COMPLETED") {
        if (multiple) {
          // Combined checkout: the server completed every campaign in the basket with this payment.
          if (!tracked.current) { tracked.current = true; trackDonationSuccess(total); }
          setBusy(false);
          setResult("success");
          return;
        }
        setResult("success");
        if (!tracked.current) { tracked.current = true; trackDonationSuccess(value); }
        setDocs({
          certificate: s.certificateReady && s.certificateLinkToken ? sahasCampaigns.donationFileUrl(id, "certificate", s.certificateLinkToken) : null,
          receipt: s.receiptReady && s.receiptLinkToken ? sahasCampaigns.donationFileUrl(id, "receipt", s.receiptLinkToken) : null,
          receiptOwed: s.receiptOwed,
        });
        if (s.certificateReady && (s.receiptReady || !s.receiptOwed)) return;
      }
      if (tries < 40) poll.current = setTimeout(() => watch(id, token, tries + 1), 3000);
    }).catch(() => { if (tries < 20) poll.current = setTimeout(() => watch(id, token, tries + 1), 3000); });
  };

  /**
   * Several campaigns (owner, 2026-12-19): each donation is started as before, then ONE Razorpay
   * order pays them all (combinedCheckout). The same basket on a retry reuses the donations started.
   */
  const payTogether = async (): Promise<boolean> => {
    setBusy(true); setError(null);
    try {
      if (!(await loadCheckout())) { setError(ui("Couldn't load the payment window. Check your connection.")); setBusy(false); return false; }
      const key = JSON.stringify({ lines: lines.map(l => [l.card.slug, l.amount]), tipValue, anonymous, name, email, cleanPhone, pan, address, wants80g, whatsappUpdates });
      let items = basket.current?.key === key ? basket.current.items : null;
      if (!items) {
        items = [];
        let before = 0;
        for (const line of lines) {
          const share = paymentAmounts(before, line.amount, subtotal, tipValue).support;
          before += line.amount;
          const campaignId = line.card.slug === c.slug ? data.campaignId : (await sahasCampaigns.detail(line.card.slug)).campaignId;
          const start = await sahasCampaigns.donate(campaignId, {
            amount: line.amount, fullName: name.trim(), email: email.trim(), mobileNumber: cleanPhone, tipAmount: share, anonymous,
            panNumber: wants80g ? pan.trim() : "", address: wants80g ? address.trim() : "", wants80g, utm: captureUtm(window.location.search), whatsappUpdates: user ? undefined : whatsappUpdates,
          });
          items.push({ id: start.donationId, token: start.panUploadToken ?? "" });
        }
        basket.current = { key, items };
      }
      const order = await combinedCheckout(items.map(i => ({ donationId: i.id, token: i.token })));
      if (order.amountInPaise !== total * 100 || order.currency !== "INR") {
        setError(ui("The payment amount changed. Please review your donation and try again."));
        setBusy(false);
        return false;
      }
      const first = items[0];
      setPaid({ id: first.id, token: first.token });
      trackInitiateCheckout(total);
      new window.Razorpay({
        key: order.razorpayKeyId, amount: order.amountInPaise, currency: order.currency,
        name: "Sahas Charitable Trust", description: `${lines.length} ${ui("campaigns")}`, order_id: order.razorpayOrderId,
        prefill: { email: user?.email ?? email.trim(), contact: cleanPhone }, theme: { color: palette.rzp },
        // The server completes the whole basket at once, so the first donation's status speaks for all.
        handler: () => { basket.current = null; setResult("pending"); watch(first.id, first.token); },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ui("Something went wrong. Nothing was charged."));
      setBusy(false);
      return false;
    }
  };

  const pay = async (): Promise<boolean> => {
    if (preview) { setError(ui("Payments are off in the preview.")); return false; }
    if (multiple) return payTogether();
    setBusy(true); setError(null);
    try {
      if (!(await loadCheckout())) { setError(ui("Couldn't load the payment window. Check your connection.")); setBusy(false); return false; }
      const campaignId = paymentIndex === 0 ? data.campaignId : (await sahasCampaigns.detail(current.card.slug)).campaignId;
      const start = await sahasCampaigns.donate(campaignId, {
        amount: current.amount, fullName: name.trim(), email: email.trim(), mobileNumber: cleanPhone, tipAmount: currentTip, anonymous,
        panNumber: wants80g ? pan.trim() : "", address: wants80g ? address.trim() : "", wants80g, utm: captureUtm(window.location.search), whatsappUpdates: user ? undefined : whatsappUpdates,
      });
      const token = start.panUploadToken ?? "";
      setPaid({ id: start.donationId, token });
      const order = await sahasCampaigns.donationCheckout(start.donationId, token);
      if (order.amountInPaise !== payment.due * 100 || order.currency !== "INR") {
        setError(ui("The payment amount changed. Please review your donation and try again."));
        setBusy(false);
        return false;
      }
      trackInitiateCheckout(current.amount);
      new window.Razorpay({
        key: order.razorpayKeyId, amount: order.amountInPaise, currency: order.currency,
        name: "Sahas Charitable Trust", description: current.card.title, order_id: order.razorpayOrderId,
        prefill: { email: user?.email ?? email.trim(), contact: cleanPhone }, theme: { color: palette.rzp },
        handler: () => { setResult("pending"); watch(start.donationId, token); },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ui("Something went wrong. Nothing was charged."));
      setBusy(false);
      return false;
    }
  };

  const bill = <GiftSummary hidePayments review={step === 2} lines={lines} tipValue={tipValue} paidCount={result === "success" ? lines.length : paymentIndex} />;
  if (multiple && result === "success") return shell(<><h1 className={`${serif} text-3xl`}><UiText>Thank you for your donations</UiText></h1>{bill}{leave}</>);
  if (result === "success") {
    return <SahasThankYou donorName={user?.fullName ?? name} amount={value} tip={tipValue} title={c.title}
      imageUrl={c.imageUrl} imageAlt={c.coverAltText ?? ""} shareUrl={`${window.location.origin}/sahas/${slug}`}
      docs={docs} popup={!!onClose} leave={leave}
      onMessage={paid && isSecretSanta(slug) ? (text) => sahasCampaigns.donationMessage(paid.id, paid.token, text) : undefined} />;
  }

  if (result) {
    return shell(
      <div role="status" className={`flex flex-col gap-2 rounded-2xl border p-6 ${result === "failed" ? "border-[#F0CFC8] bg-[#FDF1EF]" : "border-[#F1DDB8] bg-[#FFF8EC]"} dark:bg-zinc-900`}>
        <h1 className={`${serif} m-0 text-2xl`}>
          {result === "failed" ? <UiText>Payment didn&apos;t go through</UiText> : <UiText>Waiting for confirmation</UiText>}
        </h1>
        <p className="m-0 text-sm">
          {result === "failed" ? <UiText>No money was taken. You can try again.</UiText>
            : <UiText>We&apos;re confirming your payment. You can leave this page; we&apos;ll email you.</UiText>}
        </p>
        {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
        {leave}
      </div>,
    );
  }

  const box = onClose ? "flex flex-col gap-3" : "flex flex-col gap-3 rounded-2xl border border-[#EADFD3] bg-white p-3.5 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900";
  const short = !!onClose && wants80g;
  // One small question at a time: amount and support, who you are, then the optional 80G receipt and pay.
  const STEPS = [ui("Your donation"), ui("Your details"), ui("80G receipt (optional)")];
  const stepOk = [valid, detailsOk, taxOk][step];
  const stepText = <p className="m-0 text-xs font-semibold text-[#6B5A4E] dark:text-stone-400">{ui("Step")} {step + 1} {ui("of")} {STEPS.length} · {STEPS[step]}</p>;
  // Three segments that fill as the donor moves on (2026-12-15); Secret Santa keeps the plain line.
  const stepHead = isSecretSanta(slug) ? stepText : (
    <div id="sahas-step-head" className="flex scroll-mt-[calc(var(--ck-nav-h,5rem)+12px)] flex-col gap-2">
      <div className="grid grid-cols-3 gap-1.5" aria-hidden>
        {STEPS.map((s, i) => (
          <span key={s} className="h-1.5 overflow-hidden rounded-full bg-[#E9E1D7] dark:bg-zinc-800">
            <motion.span className="block h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]"
              initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} />
          </span>
        ))}
      </div>
      {stepText}
    </div>
  );
  // Secret Santa's own page: the step sits beside the heading and Pay stays on screen, to save scrolling.
  const santaPage = isSecretSanta(slug) && !onClose;
  const reduceMotion = reducedMotion;
  const fields = <>
    {!santaPage && stepHead}
    <motion.div key={step} className="flex flex-col gap-3.5"
      initial={reduceMotion ? false : { opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}>
    {step === 0 && <>
    <section className={box}>
      {editPreview && !gifts.length && (bundles.length
        ? <PreviewBundleCards tiers={data.page?.tiers ?? []} edit={editPreview} />
        : <PreviewAmountCards amounts={quick} onChange={(list) => editPreview("amounts", list.join(","))} />)}
      {quick.length > 0 && <div className={`mt-2 grid gap-2 ${bundles.length ? "grid-cols-4" : gifts.length ? "grid-cols-3" : "grid-cols-3"}`}>
        {quick.map((p, i) => (
          <button key={`${i}-${p}`} type="button" aria-pressed={value === p} onClick={() => setAmount(String(p))}
            className={`relative isolate min-h-[48px] rounded-xl border-[1.5px] font-bold transition-colors ${giftNames.has(p) ? "cksd-gift" : ""} ${value === p ? palette.on : "border-[#D9C9B8] bg-white hover:border-[#e8b791] dark:bg-zinc-900"}`}>
            {value === p && !santaPage && !giftNames.has(p) && <motion.span layoutId={`sahas-amount-${slug}`} aria-hidden className="absolute -inset-[1.5px] -z-10 rounded-xl bg-[#e07032] shadow-[0_0_14px_-3px_rgba(224,112,50,.45)]" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            {giftKinds.get(p)?.length ? <span className="cksd-toys" aria-hidden>
              {giftKinds.get(p)!.map((k) => <svg key={k} viewBox="0 0 200 220" dangerouslySetInnerHTML={{ __html: toys[k] ?? "" }} />)}
            </span> : null}
            <span className="cksd-price">₹{p.toLocaleString("en-IN")}</span>
            {badge.amount === p && <GiftBadge label={badge.label} />}
            {giftNames.get(p)?.length ? <small className="ck-user-text">{giftNames.get(p)!.join(" or ")}</small> : null}
          </button>
        ))}
      </div>}
      {bundles.length > 0 && <div className="grid grid-cols-2 gap-2">
        {bundles.map((b, i) => (
          <button key={`${i}-${b.value}`} type="button" aria-pressed={value === b.value} onClick={() => setAmount(String(b.value))}
            className={`relative flex min-h-[64px] flex-col items-start justify-center gap-0.5 rounded-xl border-[1.5px] px-3 py-2 text-start transition-colors ${value === b.value ? palette.on : "border-[#D9C9B8] bg-white hover:border-[#e8b791] dark:bg-zinc-900"}`}>
            <b className="text-base">₹{b.value.toLocaleString("en-IN")}</b>
            {badge.amount === b.value && !quick.includes(b.value) && <GiftBadge label={badge.label} />}
            {b.text && <span className={`text-xs leading-snug ${value === b.value ? "" : "text-[#6B5A4E] dark:text-stone-400"}`}>{b.text}</span>}
          </button>
        ))}
      </div>}
      <div className="relative flex flex-col gap-1.5">
        <label htmlFor="sahas-amount" className="max-sm:sr-only text-xs sm:text-sm font-semibold text-[#1F140D] dark:text-stone-200">{bundles.length ? <UiText>Enter your amount (₹)</UiText> : <UiText>Amount (₹)</UiText>}</label>
        <span className={`flex min-h-12 sm:min-h-[56px] items-center gap-2 rounded-2xl border-[1.5px] bg-white px-4 focus-within:border-[#e07032] focus-within:shadow-[0_0_0_4px_rgba(224,112,50,.14)] dark:bg-zinc-950 ${amountError ? "border-red-600" : "border-[#D9C9B8] dark:border-zinc-700"}`}>
          <span aria-hidden className="text-xl font-extrabold text-[#6B5A4E]">₹</span>
          {/* Capped as they type (owner, 2026-12-15): never above what the campaign still needs. */}
          <input id="sahas-amount" inputMode="numeric" className="min-w-0 flex-1 border-0 bg-transparent text-xl font-extrabold outline-none" value={amount} maxLength={9}
            onChange={(e) => { const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, ""); setAmount(digits !== "" && Number(digits) > remaining ? String(remaining) : digits); }} />
          <span aria-hidden className="whitespace-nowrap text-xs font-medium text-[#6B5A4E] dark:text-stone-400">{ui("Max")} ₹{remaining.toLocaleString("en-IN")}</span>
        </span>
      </div>
      {amountError && <p role="alert" className={hint}>{amountError}</p>}
      <p className="m-0 hidden text-xs text-[#6B5A4E] sm:block dark:text-stone-400">{ui("This campaign still needs")} ₹{remaining.toLocaleString("en-IN")}.</p>
    </section>
    {others.length > 0 && <CampaignPicker cards={others} extras={extras} setExtras={setExtras} />}
    <section className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-[#e8c4a8] bg-[#fdf8f3] p-4 dark:border-zinc-700 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-[#e07032]"><HeartHandshake size={18} aria-hidden />
          <b className="text-sm text-[#1F140D] dark:text-stone-100"><UiText>Support CauseKind</UiText></b> <small className="text-xs text-[#6B5A4E]"><UiText>(optional)</UiText></small></span>
        <GlideSelect className="flex-none" ariaLabel={ui("Support CauseKind")} align="right"
          triggerClassName="inline-flex min-h-[42px] items-center gap-2 rounded-xl border-[1.5px] border-[#e8c4a8] bg-white px-3.5 text-sm font-extrabold text-[#e07032] cursor-pointer dark:bg-zinc-950"
          value={tipPick} onChange={(v) => { if (v === "other") setCustomTip(null); setTipPick(v); }}
          options={[
            ...TIP_PERCENTS.map((p) => ({ value: String(p), label: `${p}% (₹${tipFor(subtotal, p).toLocaleString("en-IN")})` })),
            { value: "other", label: ui("Other amount") },
          ]} />
      </div>
      <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>Optional support for the CauseKind platform. It is separate from your donation and not covered by the 80G receipt.</UiText></p>
      {tipPick === "other" && (
        <span className="flex min-h-[48px] items-center gap-2 rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-3.5 focus-within:border-[#e07032] dark:bg-zinc-950">
          <span aria-hidden className="font-bold text-[#6B5A4E]">₹</span>
          {/* Capped at the donation itself, as on the monthly pledge. */}
          <input inputMode="numeric" aria-label={ui("Support amount (₹)")} className="min-w-0 flex-1 border-0 bg-transparent font-bold outline-none" value={tipText} maxLength={6}
            onChange={(e) => { const d = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""); setCustomTip(Number(d) > tipMax ? String(tipMax) : d); }} />
          <span aria-hidden className="whitespace-nowrap text-xs text-[#6B5A4E]">{ui("Max")} ₹{tipMax.toLocaleString("en-IN")}</span>
        </span>
      )}
    </section>
    </>}
    {step === 1 ? <details className="text-sm">
      <summary className="cursor-pointer font-semibold">{ui("Your donation summary")} · ₹{total.toLocaleString("en-IN")}</summary>
      {bill}
    </details> : step === 0 && multiple && bill}
    {multiple && <p className="m-0 text-xs"><UiText>Each campaign is paid separately. The total includes all selected campaigns and optional support.</UiText></p>}
    {step === 1 && <section className={box}>
      {!isSecretSanta(slug) && <PanelHead icon={<UserRound size={20} />} title={ui("Contact details")} note={user ? null : ui("No account needed.")} />}
      {!user && <>
        <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Full name</UiText><input className={field} value={name} maxLength={donorLimits.name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Email</UiText><input type="email" className={field} value={email} maxLength={donorLimits.email} onChange={(e) => setEmail(e.target.value.trim())} autoComplete="email" /></label>
        {email !== "" && !emailOk && <p className={hint}><UiText>Enter a valid email, like name@example.com.</UiText></p>}
      </>}
      <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Phone</UiText><input type="tel" inputMode="tel" className={field} value={phone} maxLength={donorLimits.phone} placeholder="+91 98765 43210" onChange={(e) => setPhone(donorPhone(e.target.value))} autoComplete="tel" /></label>
      {!phoneOk && phone.length > 0 && <p className={hint}><UiText>Enter a 10-digit mobile number. Outside India, start with + and your country code.</UiText></p>}
      <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#D9C9B8] bg-white px-4 py-3 text-sm font-semibold transition-colors hover:border-[#e8b791] has-[:checked]:border-[#e07032] has-[:checked]:bg-[#f2f8f4] dark:bg-zinc-900"><input type="checkbox" className="h-5 w-5 flex-none accent-[#e07032]" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> <UiText>Don&apos;t show my name publicly</UiText></label>
    </section>}
    {step === 2 && <section className={box}>
      {!isSecretSanta(slug) && <PanelHead icon={<ReceiptText size={20} />} title={ui("80G receipt (optional)")} note={null} />}
      <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#D9C9B8] bg-white px-4 py-3 text-sm font-semibold transition-colors hover:border-[#e8b791] has-[:checked]:border-[#e07032] has-[:checked]:bg-[#f2f8f4] dark:bg-zinc-900"><input type="checkbox" className="h-5 w-5 flex-none accent-[#e07032]" checked={wants80g} disabled={auto80g} onChange={(e) => setWants80g(e.target.checked)} /> <UiText>I want an 80G receipt</UiText></label>
      {auto80g && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>{AUTO_80G_NOTE}</UiText></p>}
      {!wants80g && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;ll get a donation certificate. Tick this only if you want an 80G receipt; it needs your PAN and address.</UiText></p>}
      {wants80g && <div className={`flex flex-col gap-3 ${onClose ? "rounded-xl bg-[#FBF7F2] p-3.5 dark:bg-zinc-900" : ""}`}>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">PAN<input className={`${field} uppercase`} value={pan} maxLength={donorLimits.pan} placeholder="ABCDE1234F" onChange={(e) => setPan(donorPan(e.target.value))} /></label>
      {pan.length === 10 && !panOk && <p className={hint}><UiText>That PAN doesn&apos;t look right. It should be like ABCDE1234F.</UiText></p>}
      <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Address</UiText><input className={field} value={address} maxLength={donorLimits.address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" /></label>
      </div>}
    </section>}
    {step === 2 && <>
      {bill}
      <p className="m-0 text-sm leading-relaxed text-[#6B5A4E] dark:text-stone-300">
        <UiText>CauseKind deducts a</UiText> <strong>{FEE_PERCENT}% <UiText>platform fee</UiText></strong> <UiText>from the donation amount. This fee does not increase your total.</UiText>
      </p>
      {!user && <WhatsAppUpdatesTick checked={whatsappUpdates} onChange={setWhatsappUpdates} inputClassName="h-5 w-5 flex-none accent-[#e07032]"
        className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] border-[#D9C9B8] bg-white px-4 py-3 text-sm font-semibold transition-colors hover:border-[#e8b791] has-[:checked]:border-[#e07032] has-[:checked]:bg-[#f2f8f4] dark:bg-zinc-900" />}
    </>}
    </motion.div>
  </>;
  function changeStep(next: number) {
    setStep(next);
    requestAnimationFrame(() => {
      const head = document.getElementById("sahas-step-head");
      if (head && head.getBoundingClientRect().top < 100) head.scrollIntoView?.({ block: "start" });
    });
  }
  // Phones: a full-width bar fixed to the bottom edge (the dock is hidden on this page), with the
  // secure-payment line above a large pay button (owner, 2026-12-18, from a reference).
  const actionBar = santaPage || onClose ? "" : "sticky bottom-[var(--ck-bottom-chrome,0px)] z-10 rounded-2xl border border-[#eadfd3] bg-white p-2 shadow-[0_-6px_18px_-10px_#47271140] dark:border-zinc-700 dark:bg-zinc-900 max-lg:bottom-0 max-sm:-mx-3 sm:max-lg:-mx-6 max-lg:rounded-b-none max-lg:rounded-t-[22px] max-lg:border-x-0 max-lg:border-b-0 max-lg:px-4 max-lg:pt-2.5 max-lg:pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)] max-lg:shadow-[0_-10px_30px_-14px_#47271166] max-lg:[&_button.flex-1]:min-h-[54px] max-lg:[&_button.flex-1]:rounded-2xl max-lg:[&_button.flex-1]:uppercase max-lg:[&_button.flex-1]:tracking-wide";
  const secure = actionBar && <p className="col-span-full m-0 flex w-full items-center justify-center gap-1.5 text-[11.5px] font-medium text-[#6B5A4E] lg:hidden dark:text-stone-400"><LockKeyhole size={12} aria-hidden /><UiText>All payments go through a secure gateway</UiText></p>;
  const back = step > 0 && paymentIndex === 0 && !busy && <button type="button" onClick={() => { setError(null); changeStep(step - 1); }} className="min-h-[52px] rounded-xl border-[1.5px] border-[#D9C9B8] bg-white px-5 text-[15px] font-semibold hover:border-[#e07032] hover:text-[#e07032] dark:bg-zinc-900"><UiText>Back</UiText></button>;
  const footer = step < 2 ? <div data-checkout-actions={actionBar ? true : undefined} className={`${actionBar} grid items-center gap-2 ${step === 0 && !santaPage ? "grid-cols-[1.15fr_1fr]" : ""}`}>
    {secure}
    {step === 0 && <div className="flex min-w-0 flex-wrap items-center gap-x-2 rounded-xl px-1 text-xs font-semibold text-[#1F140D] dark:bg-[#2e1d14] dark:text-stone-100">
      <span className="text-lg font-extrabold tabular-nums"><span className="text-xs font-semibold"><UiText>You pay</UiText> </span>{valid ? <RollingRupees value={total} /> : "₹—"}</span>
      {valid && <SummaryButton>{bill}</SummaryButton>}</div>}
    <div className="flex gap-2">
      {back}
      <button type="button" disabled={!stepOk} onClick={() => { trackSahasDonateStep(slug, step + 1, value); changeStep(step + 1); }}
        className={`group relative min-h-[52px] flex-1 overflow-hidden rounded-xl ${palette.btn} text-[15px] font-bold text-white transition-colors disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#d9cfc5] disabled:text-[#6B5A4E] disabled:shadow-none cursor-pointer`}>
        {stepOk ? <span className="relative inline-flex items-center gap-2"><UiText>Continue</UiText><ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-1" /></span> : todo}
        {stepOk && !reduceMotion && <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-white/20 opacity-0 transition-all duration-700 group-hover:left-[110%] group-hover:opacity-100" />}
      </button>
    </div>
  </div> : <>
    {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
    <div data-checkout-actions={actionBar ? true : undefined} className={`flex flex-wrap gap-2 ${actionBar}`}>
    {secure}
    {back}
    {/* Several campaigns: one combined payment for the whole total (owner, 2026-12-19). */}
    <PayButton label={todo ?? (multiple ? `${ui("Pay")} ₹${total.toLocaleString("en-IN")}` : `${ui("Pay")} ₹${payment.due.toLocaleString("en-IN")}`)}
      busy={busy} disabled={!valid || !detailsOk || !taxOk} onPay={() => void pay()} />
    </div>
    <p className="m-0 text-center text-xs text-[#6B5A4E]"><UiText>No refunds</UiText> · <UiText>Secured by Razorpay</UiText></p>
  </>;

  if (!onClose && !santaPage) {
    const pctNum = Math.min(100, Math.round(((c.amountRaised ?? 0) / (c.targetAmount || 1)) * 100));
    const ends = formatDate(c.endDate, locale);
    const place = [c.city, c.state].filter(Boolean).join(", ");
    return (
      <div data-sahas-checkout data-no-dock className="min-h-[70vh] bg-[#F6F2EA] px-3 pb-10 max-lg:pb-0 pt-3 sm:pt-6 text-[#1F140D] sm:px-6 dark:bg-zinc-950 dark:text-stone-100">
        <LeavePrompt open={leaveTo !== null} amount={valid ? value : null} title={c.title}
          onStay={stay} onLeave={() => { const go = leaveTo; setLeaveTo(null); go?.(); }} />
        <div className="mx-auto flex max-w-[1100px] flex-col gap-3 sm:gap-5">
          <Link href={`/sahas/${slug}`} className="group hidden sm:inline-flex items-center gap-1.5 self-start rounded-full border border-[#E3D6C8] bg-white px-4 py-2 text-sm font-semibold text-[#1F140D] no-underline transition-colors hover:border-[#e07032] hover:text-[#e07032] dark:border-zinc-800 dark:bg-zinc-900 dark:text-stone-100">
            <ArrowLeft size={16} aria-hidden className="transition-transform group-hover:-translate-x-0.5" /><UiText>Back to the campaign</UiText></Link>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
            <aside aria-label={ui("You are donating to")} className="overflow-hidden rounded-3xl border border-[#E3D6C8] bg-white shadow-[0_24px_50px_-34px_rgba(30,40,30,.45)] lg:sticky lg:top-[calc(var(--ck-nav-h,5rem)+16px)] lg:order-2 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="relative hidden aspect-[16/10] bg-gradient-to-br from-[#e6d5c3] to-[#dcebe2] lg:block dark:from-zinc-800 dark:to-zinc-900">
                {c.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt={c.coverAltText ?? ""} className="h-full w-full object-cover" />
                )}
                <span className="absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md"><BadgeCheck size={13} aria-hidden />{SAHAS_NAME}</span>
              </div>
              {/* Phones and tablets: photo with its category tag beside the title and progress
                  (owner, 2026-12-18, from a reference); no back arrow. */}
              <div className="flex gap-3 p-3 lg:hidden">
                {c.imageUrl && (
                  <div className="relative h-[92px] w-[118px] shrink-0 overflow-hidden rounded-2xl bg-[#EFE4D8] dark:bg-zinc-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.imageUrl} alt="" className="h-full w-full object-cover" />
                    {data.category && <span className="absolute bottom-2 start-0 max-w-full truncate rounded-e-md bg-white px-2 py-0.5 text-[11px] font-bold text-[#c95d22] shadow-sm dark:bg-zinc-900 dark:text-orange-300">{data.category}</span>}
                  </div>
                )}
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                  <p className="m-0 text-[11px] font-semibold text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;re donating to</UiText></p>
                  <b className={`${serif} line-clamp-2 text-[15px] leading-snug`}>{c.title}</b>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#EFE7DE] dark:bg-zinc-800">
                    <motion.div className="h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]" initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${pctNum}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
                  </div>
                  <p className="m-0 text-[11.5px] tabular-nums text-[#6B5A4E] dark:text-stone-400"><b className="text-[#1F140D] dark:text-stone-100">₹{(c.amountRaised ?? 0).toLocaleString("en-IN")}</b> {ui("of")} ₹{(c.targetAmount ?? 0).toLocaleString("en-IN")} · ₹{remaining.toLocaleString("en-IN")} {ui("still needed")}</p>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 p-5 max-lg:hidden">
                <div>
                  <div className="min-w-0">
                    <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;re donating to</UiText></p>
                    <b className={`${serif} block text-sm leading-snug lg:text-lg`}>{c.title}</b>
                  </div>
                </div>
                {(place || ends) && <p className="m-0 hidden sm:flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#6B5A4E] dark:text-stone-400">
                  {place && <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden />{place}</span>}
                  {ends && <span className="inline-flex items-center gap-1"><CalendarDays size={13} aria-hidden />{ui("Ends")} {ends}</span>}
                </p>}
                <div className="h-2 overflow-hidden rounded-full bg-[#EFE7DE] dark:bg-zinc-800">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]" initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${pctNum}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
                </div>
                <p className="m-0 text-xs sm:text-sm tabular-nums"><b>₹{(c.amountRaised ?? 0).toLocaleString("en-IN")}</b> <span className="text-[#6B5A4E] dark:text-stone-400">{ui("of")} ₹{(c.targetAmount ?? 0).toLocaleString("en-IN")} · ₹{remaining.toLocaleString("en-IN")} {ui("still needed")}</span></p>
                <div className="hidden flex-col gap-1.5 border-t border-[#EFE7DE] pt-3 text-xs text-[#1F140D] lg:flex dark:border-zinc-800 dark:text-stone-200">
                  <span className="inline-flex items-center gap-2"><ShieldCheck size={15} aria-hidden className="text-[#e07032]" /><UiText>Secured by Razorpay</UiText></span>
                  <span className="inline-flex items-center gap-2"><ReceiptText size={15} aria-hidden className="text-[#e07032]" /><UiText>80G receipt available</UiText></span>
                  <span className="inline-flex items-center gap-2"><Mail size={15} aria-hidden className="text-[#e07032]" /><UiText>Donation certificate by email</UiText></span>
                </div>
              </div>
            </aside>
            <div className="flex min-w-0 flex-col gap-3 sm:gap-5 lg:order-1">
              <h1 id="sahas-donate-title" className={`${serif} m-0 scroll-mt-[calc(var(--ck-nav-h,5rem)+12px)] max-sm:sr-only text-2xl leading-tight sm:text-[34px]`}><UiText>Donate money</UiText></h1>
              {fields}
              {footer}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!onClose) {
    return shell(<>
      <LeavePrompt open={leaveTo !== null} amount={valid ? value : null} title={c.title}
        onStay={stay} onLeave={() => { const go = leaveTo; setLeaveTo(null); go?.(); }} />
      <Link href={`/sahas/${slug}`} className="text-sm text-[#6B5A4E]">← {c.title}</Link>
      {santaPage ? <div className="flex items-end justify-between gap-3">
        <h1 id="sahas-donate-title" className={`${serif} m-0 text-3xl`}><UiText>Donate money</UiText></h1>
        <div className="cksd-step">{stepHead}</div>
      </div> : <h1 id="sahas-donate-title" className={`${serif} m-0 text-3xl`}><UiText>Donate money</UiText></h1>}
      {fields}
      {santaPage ? <div className="cksd-footer flex flex-col gap-3">{footer}</div> : footer}
    </>);
  }

  // The popup (design: Sahas Donate Window): campaign on the left, donating on the right;
  // on phones a short campaign summary sits above the form. Restyled 2026-12-15: poster cover,
  // a counting "still needed", a filling progress bar and stat tiles; everything still with reduced motion.
  const pctNum = Math.min(100, Math.round(((c.amountRaised ?? 0) / (c.targetAmount || 1)) * 100));
  const pct = `${pctNum}%`;
  const fill = (h: string) => (
    <div className={`relative ${h} overflow-hidden rounded-full bg-[#E9E1D7] dark:bg-zinc-800`}>
      <motion.div className="h-full rounded-full bg-gradient-to-r from-[#e07032] to-[#f0954f]"
        initial={reduceMotion ? false : { width: 0 }} animate={{ width: pct }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }} />
    </div>
  );
  const ends = formatDate(c.endDate, locale);
  const daysLeft = c.endDate ? Math.max(0, Math.ceil((new Date(c.endDate).getTime() - now) / 86_400_000)) : null;
  const place = [c.city, c.state].filter(Boolean).join(", ");
  const story = data.description || c.summary;
  const cover = c.imageUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={c.imageUrl} alt={c.coverAltText ?? ""} className="h-full w-full object-cover" />
    : null;
  const rise = (i: number) => (reduceMotion ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay: 0.08 * i, ease: [0.22, 1, 0.36, 1] as const } });
  return (
    <div className="grid min-w-0 grid-cols-1 text-[#1F140D] lg:h-full lg:grid-cols-[minmax(0,1fr)_480px] dark:text-stone-100">
      <article className="hidden min-h-0 flex-col overflow-y-auto bg-[#FBF7F2] lg:flex dark:bg-zinc-950">
        {/* Poster cover: the photo with the campaign's facts laid over it. */}
        <div className="relative isolate h-[300px] shrink-0 overflow-hidden bg-gradient-to-br from-[#e6d5c3] to-[#dcebe2] dark:from-zinc-800 dark:to-zinc-900">
          <motion.div className="absolute inset-0 -z-10" initial={reduceMotion ? false : { scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}>{cover}</motion.div>
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <span className="absolute start-5 top-5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            <BadgeCheck size={14} aria-hidden /><UiText>Organised by</UiText> {SAHAS_NAME}</span>
          <div className="absolute inset-x-5 bottom-5 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f6d3b8] px-3 py-1 text-xs font-bold text-[#5a2508]">
              <span className="relative flex h-2 w-2"><span className={`absolute inline-flex h-full w-full rounded-full bg-[#e07032] opacity-60 ${reduceMotion ? "" : "animate-ping"}`} /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#e07032]" /></span>
              <UiText context="campaign status">Live</UiText></span>
            {place && <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#2a1d14]"><MapPin size={13} aria-hidden />{place}</span>}
            {ends && <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#2a1d14]"><CalendarDays size={13} aria-hidden />{ui("Ends")} {ends}</span>}
          </div>
        </div>
        <div className="flex flex-col gap-4 px-9 py-7">
          <motion.h2 {...rise(0)} className={`${serif} m-0 text-[36px] leading-[1.08]`}>{c.title}</motion.h2>
          {/* Still needed, counted up on open, then the bar fills with a moving % bubble. */}
          <motion.div {...rise(1)} className="flex flex-col gap-3 rounded-3xl border border-[#E3D6C8] bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="m-0 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#6B5A4E]"><UiText>still needed</UiText></p>
                <b className={`${serif} block text-[34px] leading-none tabular-nums`}><RollingRupees value={remaining} from={reduceMotion ? remaining : 0} /></b>
              </div>
              <span className="text-sm text-[#4A3B30] tabular-nums dark:text-stone-300">₹{(c.amountRaised ?? 0).toLocaleString("en-IN")} {ui("of")} ₹{(c.targetAmount ?? 0).toLocaleString("en-IN")}</span>
            </div>
            <div className="relative pt-7">
              <motion.span className="absolute top-0 -translate-x-1/2 rounded-full bg-[#5c3420] px-2 py-0.5 text-[11px] font-extrabold text-white tabular-nums"
                initial={reduceMotion ? false : { left: "0%" }} animate={{ left: `${Math.min(94, Math.max(6, pctNum))}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}>{pct}</motion.span>
              {fill("h-3")}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[[`₹${(c.amountRaised ?? 0).toLocaleString("en-IN")}`, ui("raised")], [`₹${(c.targetAmount ?? 0).toLocaleString("en-IN")}`, ui("target")], [daysLeft ?? "—", ui("days left")]].map(([v, l]) => (
                <div key={String(l)} className="rounded-2xl bg-[#FBF7F2] px-2 py-2.5 dark:bg-zinc-950"><b className="block text-[15px] tabular-nums">{v}</b><span className="text-xs text-[#6B5A4E] dark:text-stone-400">{l}</span></div>
              ))}
            </div>
          </motion.div>
          {story && <motion.p {...rise(2)} className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-[#2E2219] dark:text-stone-200 ck-user-text">{story}</motion.p>}
          <motion.div {...rise(3)} className="flex flex-wrap items-center gap-3">
            <Link href={`/sahas/${slug}`} className="group inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-[#D9C9B8] bg-white px-4 py-2 text-sm font-semibold text-[#1F140D] no-underline transition-colors hover:border-[#e07032] hover:text-[#e07032] dark:bg-zinc-900 dark:text-stone-100">
              <UiText>Open the full campaign page</UiText><ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></Link>
            <span className="inline-flex items-center gap-1.5 text-xs text-[#6B5A4E]"><ShieldCheck size={15} aria-hidden className="text-[#e07032]" /><UiText>Secured by Razorpay</UiText></span>
          </motion.div>
        </div>
      </article>

      <div className="flex min-h-0 min-w-0 flex-col border-[#E3D6C8] bg-white lg:border-s dark:border-zinc-800 dark:bg-zinc-950">
        <section className="flex flex-col gap-3 bg-[#FBF7F2] px-4 pb-4 pt-0 lg:hidden dark:bg-zinc-900">
          {/* Phones: the campaign's photos as on its own page, then the title with a link to the
              full page right under it (owner, 2026-12-18). */}
          <PopupPhotos photos={[...new Set([...(c.imageUrl ? [c.imageUrl] : []), ...(data.page?.gallery ?? []).map(g => g.url).filter((u): u is string => !!u)])]}
            alt={c.coverAltText ?? c.title} badge={data.page?.heroBadge ?? null} category={data.category ?? null} />
          <span className="inline-flex items-center gap-1.5 text-[13px] text-[#5c4a3d] dark:text-stone-400"><BadgeCheck size={14} aria-hidden className="text-[#e07032]" />{SAHAS_NAME}</span>
          <h2 className={`${serif} m-0 text-[22px] leading-tight`}>{c.title}</h2>
          <Link href={`/sahas/${slug}`} className="group inline-flex min-h-10 items-center gap-1.5 self-start rounded-full border border-[#d99770] bg-[#fff8f2] px-4 text-sm font-bold text-[#963b10] no-underline transition-colors hover:border-[#ad4614] hover:bg-[#ffeddd] dark:border-orange-800 dark:bg-orange-950 dark:text-orange-100">
            <UiText>View full campaign</UiText><ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></Link>
          <p className="m-0 text-sm"><b className="tabular-nums"><RollingRupees value={remaining} from={reduceMotion ? remaining : 0} /></b> <UiText>still needed</UiText>{daysLeft != null && <span className="text-[#6B5A4E]"> · {daysLeft} {ui("days left")}</span>}</p>
          {fill("h-2")}
          {story && <button type="button" aria-expanded={about} onClick={() => setAbout((v) => !v)} className="min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 text-start text-sm font-semibold text-[#e07032] underline"><UiText>Read about this campaign</UiText></button>}
          {about && story && <motion.p initial={reduceMotion ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="m-0 overflow-hidden whitespace-pre-line text-sm leading-relaxed ck-user-text">{story}</motion.p>}
        </section>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3.5 px-4 pb-3 pt-4 lg:overflow-y-auto lg:px-8 lg:pt-0 lg:scroll-pt-16">
          <h1 id="sahas-donate-title" className={`${serif} m-0 text-[28px] lg:sticky lg:top-0 lg:z-10 lg:bg-white lg:py-3 lg:pe-10 lg:dark:bg-zinc-950`}>{short ? `${ui("Donate")} ₹${value.toLocaleString("en-IN")}` : <UiText>Donate</UiText>}</h1>
          {fields}
        </div>
        <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-[#E3D6C8] bg-white/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2 backdrop-blur lg:px-8 dark:border-zinc-800 dark:bg-zinc-950/90">{footer}</div>
      </div>
    </div>
  );
}


/**
 * The campaign photos at the top of the phone donate popup, styled like the campaign page's
 * banner: swipe or tap the dots, the badge top-left (the close button is top-right) and the
 * category pill bottom-left.
 */
function PopupPhotos({ photos, alt, badge, category }: { photos: string[]; alt: string; badge: string | null; category: string | null }) {
  const ui = useUiText();
  const [shown, setShown] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  if (!photos.length) return null;
  const step = (delta: number) => setShown((i) => (i + delta + photos.length) % photos.length);
  return (
    <div className="relative -mx-4 h-[min(32dvh,260px)] touch-pan-y overflow-hidden bg-[#efe3d7] dark:bg-zinc-800"
      onTouchStart={(e) => { const t = e.touches[0]; touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
      onTouchEnd={(e) => {
        const from = touch.current; touch.current = null;
        const t = e.changedTouches[0];
        if (!from || photos.length < 2) return;
        const dx = t.clientX - from.x;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(t.clientY - from.y)) step(dx < 0 ? 1 : -1);
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={photos[shown]} src={photos[shown]} alt={shown === 0 ? alt : ""} className="h-full w-full object-cover object-[center_35%]" />
      {badge && <span className="pointer-events-none absolute start-3.5 top-3.5 max-w-[60%] rounded-full bg-[#e07032] px-3 py-1.5 text-xs font-bold leading-snug text-white shadow-[0_2px_8px_#44210c20]">{badge}</span>}
      {category && <span className="pointer-events-none absolute bottom-11 start-3.5 flex max-w-[78%] items-center gap-1.5 rounded-full bg-[#fffaf3f2] px-3 py-1.5 text-xs font-bold leading-snug text-[#71320e] shadow-[0_2px_8px_#44210c20,inset_0_0_0_1px_#fff8] backdrop-blur-md">
        <span aria-hidden className="size-[.46rem] shrink-0 rounded-full bg-[#e07032] shadow-[0_0_0_3px_#ffab6040]" />{category}</span>}
      {photos.length > 1 && <div className="absolute inset-x-0 bottom-1 flex justify-center" dir="ltr">
        {photos.map((u, i) => (
          <button key={u} type="button" onClick={() => setShown(i)} aria-pressed={i === shown} aria-label={`${ui("Show photo")} ${i + 1}`}
            className={`grid h-9 cursor-pointer place-items-center border-0 bg-transparent p-0 ${i === shown ? "w-8" : "w-6"}`}>
            <span className={`block h-[.48rem] rounded-full ${i === shown ? "w-[1.35rem] bg-[#e07032] shadow-[0_0_0_1px_#fff9ee,0_1px_6px_#73381366]" : "w-[.48rem] bg-white shadow-[0_0_0_1px_#23160888,0_1px_5px_#23160880]"}`} />
          </button>
        ))}
      </div>}
    </div>
  );
}

/**
 * A rupee amount that rolls to its new value (e.g. the "You pay" total when the amount or support
 * changes). Writes the text directly, so it doesn't re-render the form each frame. Instant with
 * reduced motion.
 */
function RollingRupees({ value, from }: { value: number; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<number>(from ?? value);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const show = (n: number) => { el.textContent = `₹${Math.round(n).toLocaleString("en-IN")}`; };
    if (reduced) { show(value); last.current = value; return; }
    const controls = animate(last.current, value, { duration: 0.6, ease: [0.22, 1, 0.36, 1], onUpdate: show });
    last.current = value;
    return () => controls.stop();
  }, [value, reduced]);
  return <span ref={ref}>₹{value.toLocaleString("en-IN")}</span>;
}

/** A section heading with an icon, as on the fundraiser donate steps. */
function PanelHead({ icon, title, note }: { icon: React.ReactNode; title: string; note: string | null }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fbefe4] text-[#e07032] dark:bg-[#2e1d14]">{icon}</span>
      <span><b className="block text-[17px]">{title}</b>{note && <small className="text-[13px] text-[#6B5A4E] dark:text-stone-400">{note}</small>}</span>
    </div>
  );
}

/**
 * The amount cards as the admin edits them in the phone preview (owner, 2026-12-19): each box is one
 * card, in order, up to 6. Every change goes back to the admin form, which saves it with the page.
 */
function PreviewAmountCards({ amounts, onChange }: { amounts: number[]; onChange: (amounts: number[]) => void }) {
  const [rows, setRows] = useState(() => amounts.map(String));
  const [typing, setTyping] = useState(false);
  const shown = amounts.join(",");
  // Each change goes to the form and comes back a moment later; while a box is in use those late
  // copies would overwrite what is being typed, so the boxes catch up only once it is left.
  useEffect(() => {
    if (typing) return;
    setRows((current) => (current.map(Number).filter((n) => n > 0).join(",") === shown ? current : shown ? shown.split(",") : []));
  }, [shown, typing]);
  const send = (next: string[]) => {
    setRows(next);
    onChange(next.map((r) => Number(r)).filter((n) => Number.isSafeInteger(n) && n > 0));
  };
  return (
    <div className="mb-2 flex flex-col gap-2 rounded-xl border-2 border-dashed border-[#E07032]/50 p-2.5"
      onFocus={(e) => setTyping(e.target instanceof HTMLInputElement)} onBlur={() => setTyping(false)}>
      <p className="m-0 text-xs font-bold text-[#90360f]">Amount cards (edit here, up to 6)</p>
      <div className="flex flex-wrap gap-1.5">
        {rows.map((row, i) => (
          <span key={i} className="inline-flex items-center rounded-lg border border-[#D9C9B8] bg-white ps-2 dark:bg-zinc-900">
            ₹<input aria-label={`Amount card ${i + 1}`} value={row} inputMode="numeric" maxLength={8}
              onChange={(e) => send(rows.map((r, n) => (n === i ? e.target.value.replace(/\D/g, "") : r)))}
              className="w-16 bg-transparent px-1 py-1.5 text-sm font-bold outline-none" />
            <button type="button" aria-label={`Remove amount card ${i + 1}`} onClick={() => send(rows.filter((_, n) => n !== i))}
              className="px-2 py-1.5 text-stone-500 hover:text-red-700">×</button>
          </span>
        ))}
        {rows.length < 6 && <button type="button" onClick={() => send([...rows, ""])}
          className="rounded-lg border border-dashed border-[#E07032] px-3 py-1.5 text-sm font-bold text-[#90360f]">+ Add</button>}
      </div>
    </div>
  );
}

/**
 * For a campaign whose payment page shows the "How your contribution helps" cards: each card's
 * amount and text, edited in the phone preview and sent to the Page content form.
 */
function PreviewBundleCards({ tiers, edit }: {
  tiers: { amount: string | null; text: string | null }[];
  edit: (field: `tier:${number}:${"amount" | "text" | "remove"}` | "tier:add", value: string) => void;
}) {
  // A local copy, for the same reason as PreviewAmountCards: late echoes must not undo typing.
  const [rows, setRows] = useState(tiers);
  const [typing, setTyping] = useState(false);
  const shown = JSON.stringify(tiers);
  useEffect(() => { if (!typing) setRows(JSON.parse(shown)); }, [shown, typing]);
  const change = (i: number, key: "amount" | "text", value: string) => {
    setRows((r) => r.map((t, n) => (n === i ? { ...t, [key]: value } : t)));
    edit(`tier:${i}:${key}`, value);
  };
  return (
    <div className="mb-2 flex flex-col gap-2 rounded-xl border-2 border-dashed border-[#E07032]/50 p-2.5"
      onFocus={(e) => setTyping(e.target instanceof HTMLInputElement)} onBlur={() => setTyping(false)}>
      <p className="m-0 text-xs font-bold text-[#90360f]">Amount cards (edit here, up to 6)</p>
      {rows.map((t, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input aria-label={`Amount card ${i + 1}`} value={t.amount ?? ""} maxLength={40} placeholder="₹500"
            onChange={(e) => change(i, "amount", e.target.value)}
            className="w-20 rounded-lg border border-[#D9C9B8] bg-white px-2 py-1.5 text-sm font-bold dark:bg-zinc-900" />
          <input aria-label={`What amount card ${i + 1} does`} value={t.text ?? ""} maxLength={200} placeholder="What it does"
            onChange={(e) => change(i, "text", e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-[#D9C9B8] bg-white px-2 py-1.5 text-sm dark:bg-zinc-900" />
          <button type="button" aria-label={`Remove amount card ${i + 1}`} onClick={() => edit(`tier:${i}:remove`, "")}
            className="px-1.5 py-1.5 text-stone-500 hover:text-red-700">×</button>
        </div>
      ))}
      {rows.length < 6 && <button type="button" onClick={() => edit("tier:add", "")}
        className="self-start rounded-lg border border-dashed border-[#E07032] px-3 py-1.5 text-sm font-bold text-[#90360f]">+ Add</button>}
    </div>
  );
}
