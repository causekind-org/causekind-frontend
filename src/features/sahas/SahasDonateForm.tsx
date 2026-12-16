"use client";

import { SlideCommit, type SlideCommitProps } from "@/components/ui/slide-commit";
import { useEffect, useRef, useState } from "react";
import { captureUtm, trackDonationSuccess, trackInitiateCheckout, trackSahasDonateStep } from "@/features/scan-donation/tracking";
import { useLocale } from "next-intl";
import Link from "@/components/AppLink";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, sahasCampaigns, type SahasCampaignDetail } from "@/lib/api";
import { UiText, useUiText } from "@/components/UiText";
import { PageSkeleton } from "@/components/skeletons";
import { SAHAS_NAME, formatDate, serif } from "@/features/sahas/sahasUi";
import { isSecretSanta } from "@/features/sahas/secretSanta";
import { santaShopGifts, type SantaShopGift } from "@/features/sahas/secretSantaLetters";
import { toys } from "@/features/sahas/santaToys";
import "@/features/sahas/santaDonate.css";
import { SahasThankYou, type SahasDocs } from "@/features/sahas/SahasThankYou";
import { loadRazorpayCheckout } from "@/lib/razorpayLoader";
import { AUTO_80G_NOTE, isAuto80g } from "@/lib/auto80g";

const MIN = 1;
/**
 * A campaign that sells in units (one ration kit, one blanket) sets "amount per unit" in the admin.
 * Then a donation must be a whole multiple of it: ₹800 or ₹1,600, never ₹1,000. The server enforces it too.
 */
export const unitOf = (card: { donationUnitAmount?: number | null } | undefined): number | null =>
  card?.donationUnitAmount && card.donationUnitAmount > 0 ? card.donationUnitAmount : null;
/** The smallest gift this campaign accepts: its own setting, else ₹1. */
export const minOf = (card: { minDonationAmount?: number | null } | undefined): number =>
  card?.minDonationAmount && card.minDonationAmount > 0 ? card.minDonationAmount : MIN;
const fitsUnit = (amount: number, unit: number | null) => unit === null || (amount >= unit && amount % unit === 0);
/** Buttons offered when a unit is set and the page has no amounts list of its own. */
const UNIT_STEPS = [1, 2, 3, 5, 10];
const PRESETS = [101, 251, 501, 1001, 2001, 5001];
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
const TIPS = [0, 30, 50, 100];
const FEE_PERCENT = 5;
const field = "min-h-[42px] w-full rounded-lg border border-[#D9C9B8] bg-white px-3 text-[15px] font-normal focus:border-[#b04a15] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950";

const loadCheckout = loadRazorpayCheckout;

type Result = "pending" | "success" | "failed";

/**
 * Donating to a Sahas campaign; guests allowed (design board HF · Donate money). Used in the
 * popup on campaign cards and on /sahas/[slug]/donate for direct links. With `onClose` it is
 * in the popup: no page chrome, and leaving closes the popup.
 */
export function SahasDonateForm({ slug, onClose }: { slug: string; onClose?: () => void }) {
  const ui = useUiText();
  const locale = useLocale();
  const { user } = useAuth();
  const [about, setAbout] = useState(false);
  const [data, setData] = useState<SahasCampaignDetail | null | undefined>(undefined);
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState("101");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [tip, setTip] = useState(30);
  const [customTip, setCustomTip] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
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
  useEffect(() => {
    sahasCampaigns.detail(slug).then((d) => {
      setData(d);
      // The first bundle that still fits is picked for the donor; they can change it.
      const left = Math.max(0, (d.card.targetAmount ?? 0) - (d.card.amountRaised ?? 0));
      const first = bundlesOf(d).find((b) => b.value <= left);
      const gift = giftAmountsOf(d).find((n) => n >= minOf(d.card) && n <= left && fitsUnit(n, unitOf(d.card)));
      const unit = unitOf(d.card);
      // A link such as ?amount=700 (a gift on the Secret Santa page) comes first; the donor can still change it.
      const asked = popup ? 0 : Number(new URLSearchParams(window.location.search).get("amount"));
      if (Number.isSafeInteger(asked) && asked >= minOf(d.card) && asked <= left && fitsUnit(asked, unit)) setAmount(String(asked));
      else if (first) setAmount(String(first.value));
      else if (gift) setAmount(String(gift));
      else if (unit !== null && unit <= left) setAmount(String(unit));
      // The home page's amount card links here with ?amount=501&hide=1.
      const q = new URLSearchParams(window.location.search);
      const a = q.get("amount") ?? "";
      if (/^[1-9]\d{0,6}$/.test(a)) setAmount(a);
      if (q.get("hide") === "1") setAnonymous(true);
    }).catch(() => setData(null));
  }, [slug, popup]);
  const tracked = useRef(false);
  useEffect(() => () => { if (poll.current) clearTimeout(poll.current); }, []);

  if (data === undefined) return onClose ? <p className="m-0 p-6 text-sm"><UiText>Loading…</UiText></p> : <PageSkeleton><div className="h-96" /></PageSkeleton>;
  const leave = onClose
    ? <button type="button" onClick={() => { onClose(); if (result === "success") window.location.reload(); }} className="self-start font-semibold text-[#b04a15]"><UiText>Close</UiText></button>
    : <Link href={`/sahas/${slug}`} className="font-semibold text-[#b04a15]"><UiText>Back to the campaign</UiText></Link>;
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
  const auto80g = isAuto80g(value);
  const wants80g = auto80g || wants80gTick;
  const fee = Math.round(value * FEE_PERCENT) / 100;
  const unit = unitOf(c);
  const min = minOf(c);
  const valid = Number.isFinite(value) && value >= min && fitsUnit(value, unit) && value <= remaining;
  const nameOk = name.trim().length >= 2;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const cleanPhone = phone.replace(/[\s-]/g, "");
  const phoneOk = /^\+?[0-9]{7,15}$/.test(cleanPhone);
  const tipValue = customTip === null ? tip : Number(customTip) || 0;
  const total = value + tipValue;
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
  const quick = (bundles.length ? smallOnes : gifts.length ? gifts : unit !== null ? UNIT_STEPS.map((n) => n * unit) : PRESETS)
    .filter((p) => p >= min && fitsUnit(p, unit) && p <= remaining);
  // The smallest gift is only mentioned to someone who goes below it.
  const amountError = amount === "" ? null : value < min ? (min > MIN ? `${ui("Please give")} ₹${min.toLocaleString("en-IN")} ${ui("or more.")}` : ui("Enter an amount of ₹1 or more."))
    : unit !== null && !fitsUnit(value, unit) ? `${ui("Give in multiples of")} ₹${unit.toLocaleString("en-IN")} (₹${unit.toLocaleString("en-IN")}, ₹${(unit * 2).toLocaleString("en-IN")} ${ui("and so on")}).`
    : value > remaining ? `${ui("This campaign needs only")} ₹${remaining.toLocaleString("en-IN")}.` : null;
  // Says what's left to do, so a disabled button is never a mystery.
  const todo = !valid ? ui("Enter an amount") : !user && !nameOk ? ui("Add your full name") : !user && !emailOk ? ui("Add a valid email")
    : !phoneOk ? ui("Check your phone number") : wants80g && !panOk ? ui("Check your PAN") : wants80g && address.trim().length < 10 ? ui("Add your full address")
      : null;
  const hint = "m-0 text-xs font-normal text-red-700";

  const watch = (id: number, token: string, tries = 0) => {
    sahasCampaigns.donationStatus(id, token).then((s) => {
      if (s.status === "FAILED") { setResult("failed"); return; }
      if (s.status === "COMPLETED") {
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

  const pay = async (): Promise<boolean> => {
    setBusy(true); setError(null);
    try {
      if (!(await loadCheckout())) { setError(ui("Couldn't load the payment window. Check your connection.")); setBusy(false); return false; }
      const start = await sahasCampaigns.donate(data.campaignId, {
        amount: value, fullName: name.trim(), email: email.trim(), mobileNumber: cleanPhone, tipAmount: tipValue, anonymous,
        panNumber: wants80g ? pan.trim() : "", address: wants80g ? address.trim() : "", wants80g, utm: captureUtm(window.location.search),
      });
      const token = start.panUploadToken ?? "";
      setPaid({ id: start.donationId, token });
      const order = await sahasCampaigns.donationCheckout(start.donationId, token);
      trackInitiateCheckout(value);
      new window.Razorpay({
        key: order.razorpayKeyId, amount: order.amountInPaise, currency: order.currency,
        name: "Sahas Charitable Trust", description: c.title, order_id: order.razorpayOrderId,
        prefill: { email: user?.email ?? email.trim(), contact: cleanPhone }, theme: { color: "#b04a15" },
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

  const box = onClose ? "flex flex-col gap-3" : "flex flex-col gap-3 rounded-2xl border border-[#EADFD3] bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900";
  const short = !!onClose && wants80g;
  // One small question at a time: amount and support, who you are, then the optional 80G receipt and pay.
  const STEPS = [ui("Your donation"), ui("Your details"), ui("80G receipt (optional)")];
  const stepOk = [valid, detailsOk, taxOk][step];
  const stepHead = <p className="m-0 text-xs font-semibold text-[#6B5A4E] dark:text-stone-400">{ui("Step")} {step + 1} {ui("of")} {STEPS.length} · {STEPS[step]}</p>;
  // Secret Santa's own page: the step sits beside the heading and Pay stays on screen, to save scrolling.
  const santaPage = isSecretSanta(slug) && !onClose;
  const fields = <>
    {!santaPage && stepHead}
    {step === 0 && <>
    <section className={box}>
      {quick.length > 0 && <div className={`grid gap-2 ${bundles.length ? "grid-cols-4" : gifts.length ? "grid-cols-3" : "grid-cols-3"}`}>
        {quick.map((p) => (
          <button key={p} type="button" aria-pressed={value === p} onClick={() => setAmount(String(p))}
            className={`min-h-[44px] rounded-[10px] border font-semibold ${giftNames.has(p) ? "cksd-gift" : ""} ${value === p ? "border-[#1F140D] bg-[#1F140D] text-white dark:border-stone-100 dark:bg-stone-100 dark:text-zinc-950" : "border-[#CDBBA8] bg-white dark:bg-zinc-900"}`}>
            {giftKinds.get(p)?.length ? <span className="cksd-toys" aria-hidden>
              {giftKinds.get(p)!.map((k) => <svg key={k} viewBox="0 0 200 220" dangerouslySetInnerHTML={{ __html: toys[k] ?? "" }} />)}
            </span> : null}
            <span className="cksd-price">₹{p.toLocaleString("en-IN")}</span>
            {giftNames.get(p)?.length ? <small className="ck-user-text">{giftNames.get(p)!.join(" or ")}</small> : null}
          </button>
        ))}
      </div>}
      {bundles.length > 0 && <div className="grid grid-cols-2 gap-2">
        {bundles.map((b) => (
          <button key={b.value} type="button" aria-pressed={value === b.value} onClick={() => setAmount(String(b.value))}
            className={`flex min-h-[64px] flex-col items-start justify-center gap-0.5 rounded-[10px] border px-3 py-2 text-start ${value === b.value ? "border-[#1F140D] bg-[#1F140D] text-white dark:border-stone-100 dark:bg-stone-100 dark:text-zinc-950" : "border-[#CDBBA8] bg-white dark:bg-zinc-900"}`}>
            <b className="text-base">₹{b.value.toLocaleString("en-IN")}</b>
            {b.text && <span className={`text-xs leading-snug ${value === b.value ? "" : "text-[#6B5A4E] dark:text-stone-400"}`}>{b.text}</span>}
          </button>
        ))}
      </div>}
      <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200">{bundles.length ? <UiText>Enter your amount (₹)</UiText> : <UiText>Amount (₹)</UiText>}
        <input inputMode="numeric" className={field} value={amount} maxLength={9} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+/, ""))} />
      </label>
      {amountError && <p role="alert" className={hint}>{amountError}</p>}
      <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400">{ui("This campaign still needs")} ₹{remaining.toLocaleString("en-IN")}.</p>
    </section>
    <section className={box}>
      <div className="flex flex-col gap-0.5">
        <b className="text-sm"><UiText>Support CauseKind</UiText></b>
        <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>Optional support for the CauseKind platform. It is separate from your donation and not covered by the 80G receipt.</UiText></p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {TIPS.map((t) => (
          <button key={t} type="button" aria-pressed={customTip === null && tip === t} onClick={() => { setTip(t); setCustomTip(null); }}
            className={`min-h-[44px] rounded-[10px] border text-sm font-semibold ${customTip === null && tip === t ? "border-[#1F140D] bg-[#1F140D] text-white dark:border-stone-100 dark:bg-stone-100 dark:text-zinc-950" : "border-[#CDBBA8] bg-white dark:bg-zinc-900"}`}>{t === 0 ? ui("No thanks") : `₹${t}`}</button>
        ))}
        <button type="button" aria-pressed={customTip !== null} onClick={() => setCustomTip((c) => c ?? (tip ? String(tip) : ""))}
          className={`col-span-2 min-h-[44px] rounded-[10px] border text-sm font-semibold sm:col-span-1 ${customTip !== null ? "border-[#1F140D] bg-[#1F140D] text-white dark:border-stone-100 dark:bg-stone-100 dark:text-zinc-950" : "border-[#CDBBA8] bg-white dark:bg-zinc-900"}`}><UiText>Other</UiText></button>
      </div>
      {customTip !== null && <label className="flex flex-col gap-1.5 text-sm font-semibold"><UiText>Support amount (₹)</UiText><input inputMode="numeric" className={field} value={customTip} maxLength={5} onChange={(e) => setCustomTip(e.target.value.replace(/\D/g, ""))} /></label>}
    </section>
    </>}
    {step === 1 && <section className={box}>
      {!user && <>
        <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Full name</UiText><input className={field} value={name} maxLength={150} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
        <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Email</UiText><input type="email" className={field} value={email} maxLength={254} onChange={(e) => setEmail(e.target.value.trim())} autoComplete="email" /></label>
        {email !== "" && !emailOk && <p className={hint}><UiText>Enter a valid email, like name@example.com.</UiText></p>}
      </>}
      <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Phone</UiText><input type="tel" inputMode="tel" className={field} value={phone} maxLength={20} placeholder="+91 98765 43210" onChange={(e) => setPhone(e.target.value.replace(/[^0-9+\s-]/g, ""))} autoComplete="tel" /></label>
      {!phoneOk && phone.length > 0 && <p className={hint}><UiText>Enter a valid phone number.</UiText></p>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} /> <UiText>Don&apos;t show my name publicly</UiText></label>
    </section>}
    {step === 2 && <section className={box}>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={wants80g} disabled={auto80g} onChange={(e) => setWants80g(e.target.checked)} /> <UiText>I want an 80G receipt</UiText></label>
      {auto80g && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>{AUTO_80G_NOTE}</UiText></p>}
      {!wants80g && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400"><UiText>You&apos;ll get a donation certificate. Tick this only if you want an 80G receipt; it needs your PAN and address.</UiText></p>}
      {wants80g && <div className={`flex flex-col gap-3 ${onClose ? "rounded-xl bg-[#FBF7F2] p-3.5 dark:bg-zinc-900" : ""}`}>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">PAN<input className={`${field} uppercase`} value={pan} maxLength={10} placeholder="ABCDE1234F" onChange={(e) => setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} /></label>
      {pan.length === 10 && !panOk && <p className={hint}><UiText>That PAN doesn&apos;t look right. It should be like ABCDE1234F.</UiText></p>}
      <label className="flex flex-col gap-1 text-xs sm:text-sm font-semibold text-[#3a0716] dark:text-stone-200"><UiText>Address</UiText><input className={field} value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" /></label>
      </div>}
    </section>}
  </>;
  const back = step > 0 && <button type="button" onClick={() => { setError(null); setStep(step - 1); }} className="min-h-[48px] rounded-xl border border-[#CDBBA8] px-5 text-[15px] font-semibold"><UiText>Back</UiText></button>;
  const footer = step < 2 ? <>
    {step === 0 && <div className="flex justify-between font-semibold"><span><UiText>You pay</UiText></span><span>₹{valid ? total.toLocaleString("en-IN") : "—"}</span></div>}
    <div className="flex gap-2">
      {back}
      <button type="button" disabled={!stepOk} onClick={() => { trackSahasDonateStep(slug, step + 1, value); setStep(step + 1); }}
        className="min-h-[48px] flex-1 rounded-xl bg-gradient-to-r from-[#8e123c] via-[#a31a44] to-[#720d2d] text-[15px] font-bold text-white disabled:opacity-50 cursor-pointer">
        {stepOk ? <UiText>Continue</UiText> : todo}
      </button>
    </div>
  </> : <>
    <section className={onClose ? "flex flex-col gap-2 text-xs leading-relaxed" : "flex flex-col gap-2 rounded-2xl bg-[#F7F1EA] p-5 text-sm leading-relaxed dark:bg-zinc-900"}>
      <div className={`flex justify-between font-semibold ${onClose ? "text-base font-bold" : ""}`}><span><UiText>You pay</UiText></span><span>₹{valid ? total.toLocaleString("en-IN") : "—"}</span></div>
      {valid && tipValue > 0 && <p className="m-0 text-xs text-[#6B5A4E] dark:text-stone-400">₹{value.toLocaleString("en-IN")} <UiText>donation</UiText> + ₹{tipValue.toLocaleString("en-IN")} <UiText>support to CauseKind</UiText></p>}
    </section>

    {error && <p role="alert" className="m-0 text-sm text-red-700">{error}</p>}
    <div className="flex gap-2">
    {back}
    <FitSlide
      label={todo ?? `${ui("Slide to pay")} ₹${total.toLocaleString("en-IN")}`}
      doneLabel={ui("Opening payment…")}
      errorLabel={ui("Payment did not start")}
      disabled={!valid || !detailsOk || !taxOk}
      onConfirm={() => pay().then((ok) => { if (!ok) throw new Error("not started"); })}
    />
    </div>
    <p className="m-0 text-center text-xs text-[#6B5A4E]">{ui("5% platform fee")}{valid ? ` (₹${fee.toLocaleString("en-IN")})` : ""} · <UiText>No refunds</UiText> · <UiText>Secured by Razorpay</UiText></p>
  </>;

  if (!onClose) {
    return shell(<>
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
  // on phones a short campaign summary sits above the form.
  const pct = `${Math.min(100, ((c.amountRaised ?? 0) / (c.targetAmount || 1)) * 100)}%`;
  const bar = <div className="h-1 bg-[#E3D6C8] dark:bg-zinc-800"><div className="h-1 bg-[#b04a15]" style={{ width: pct }} /></div>;
  const ends = formatDate(c.endDate, locale);
  const facts = [[c.city, c.state].filter(Boolean).join(", "), ends && `${ui("Ends")} ${ends}`].filter(Boolean).join(" · ");
  const story = data.description || c.summary;
  const left = `₹${remaining.toLocaleString("en-IN")}`;
  const raised = `₹${(c.amountRaised ?? 0).toLocaleString("en-IN")} ${ui("of")} ₹${(c.targetAmount ?? 0).toLocaleString("en-IN")}`;
  const cover = c.imageUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={c.imageUrl} alt={c.coverAltText ?? ""} className="h-full w-full object-cover" />
    : null;
  return (
    <div className="grid text-[#1F140D] lg:h-full lg:grid-cols-[minmax(0,1fr)_480px] dark:text-stone-100">
      <article className="hidden min-h-0 flex-col overflow-y-auto bg-[#FBF7F2] lg:flex dark:bg-zinc-950">
        <div className="h-[270px] shrink-0 bg-[#E6D5C3] dark:bg-zinc-800">{cover}</div>
        <div className="flex flex-col gap-3 px-9 py-6">
          <p className="m-0 text-[13px] text-[#5c4a3d] dark:text-stone-400"><UiText>Organised by</UiText> {SAHAS_NAME}</p>
          <h2 className={`${serif} m-0 text-[38px] leading-[1.1]`}>{c.title}</h2>
          {facts && <p className="m-0 text-sm text-[#5c4a3d] dark:text-stone-400">{facts}</p>}
          <div className="flex items-baseline gap-2.5 pt-1.5">
            <b className={`${serif} text-3xl`}>{left}</b>
            <span className="text-sm text-[#4A3B30] dark:text-stone-300"><UiText>still needed</UiText></span>
            <span className="ms-auto text-sm text-[#4A3B30] dark:text-stone-300">{raised}</span>
          </div>
          {bar}
          {story && <p className="m-0 mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-[#2E2219] dark:text-stone-200 ck-user-text">{story}</p>}
          <Link href={`/sahas/${slug}`} className="text-sm font-semibold text-[#8f3a0e] underline dark:text-[#e07b3a]"><UiText>Open the full campaign page</UiText></Link>
        </div>
      </article>

      <div className="flex min-h-0 flex-col border-[#E3D6C8] bg-white lg:border-s dark:border-zinc-800 dark:bg-zinc-950">
        <section className="flex flex-col gap-2.5 bg-[#FBF7F2] px-4 pb-3 pt-4 lg:hidden dark:bg-zinc-900">
          <span className="pe-10 text-[13px] text-[#5c4a3d] dark:text-stone-400">{SAHAS_NAME}</span>
          <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3">
            <div className="h-[88px] bg-[#E6D5C3] dark:bg-zinc-800">{cover}</div>
            <div>
              <h2 className={`${serif} m-0 mb-1 text-[22px] leading-tight`}>{c.title}</h2>
              <p className="m-0 text-sm"><b>{left}</b> <UiText>still needed</UiText></p>
            </div>
          </div>
          {bar}
          {story && <button type="button" aria-expanded={about} onClick={() => setAbout((v) => !v)} className="min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-start text-sm font-semibold text-[#8f3a0e] underline dark:text-[#e07b3a]"><UiText>Read about this campaign</UiText></button>}
          {about && story && <p className="m-0 whitespace-pre-line text-sm leading-relaxed ck-user-text">{story}</p>}
        </section>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 px-4 pb-3 pt-4 lg:overflow-y-auto lg:px-8 lg:pt-6">
          <h1 id="sahas-donate-title" className={`${serif} m-0 text-[26px]`}>{short ? `${ui("Donate")} ₹${value.toLocaleString("en-IN")}` : <UiText>Donate</UiText>}</h1>
          {fields}
        </div>
        <div className="flex flex-col gap-2 border-t border-[#E3D6C8] px-4 pb-5 pt-3 lg:px-8 dark:border-zinc-800">{footer}</div>
      </div>
    </div>
  );
}

/** Slide-to-pay that fills the space beside Back (owner, 2026-12-08). SlideCommit needs a pixel width, so measure it. */
function FitSlide(props: Omit<SlideCommitProps, "width">) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="min-w-0 flex-1">
      {w > 0 && (
        <SlideCommit {...props} width={w} height={48} radius={12} holdMs={0}
          trackColor="#f6e3ea" handleColor="#8e123c" successColor="#1E6B4F" />
      )}
    </div>
  );
}
