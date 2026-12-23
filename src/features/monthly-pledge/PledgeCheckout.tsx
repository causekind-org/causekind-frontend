"use client";

import { cloneElement, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, BadgeCheck, CalendarHeart, Heart, HeartHandshake, LoaderCircle, Lock, MailCheck, PauseCircle, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { GlideSelect } from "@/components/ui/glide-select";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, monthlyGifts } from "@/lib/api";
import {
  CAUSES, DEFAULT_AMOUNT, DEFAULT_TIP_PERCENT, EMAIL, TIP_PERCENTS, tipFor, PAN, PHONE, PINCODE, PRESETS, amountProblem, billingAddress, campaignLeft,
  causeBySlug, pledgeTargets, checkoutHref, inr, parseAmount, type CauseSlug,
} from "./causes";
import { CauseIcon } from "./CauseIcon";
import { storyFor } from "./causeStories";
import { ImpactTiles } from "./ImpactStory";
import { StayPrompt } from "./StayPrompt";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import { PledgeReview } from "./PledgeReview";
import s from "./pledge.module.css";
import p from "./pledgeSite.module.css";


type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (r: unknown) => void) => void };
const rzpCtor = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (rzpCtor()) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/** After Razorpay: "confirming" while we ask the server; "active" only when its webhook has marked the gift ACTIVE. */
type Pledged = { slug: CauseSlug; title: string; amount: number; tip: number; giftId: number };
/** `charged`: Razorpay has collected at least one payment. ACTIVE alone can mean the mandate is authorised but not yet charged. */
type Phase = { at: "form" } | { at: "confirming" } | ({ at: "active" | "waiting"; charged: boolean } & Pledged);

export function PledgeCheckout() {
  const params = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const campaigns = useMonthlyCampaigns();

  const cause = causeBySlug(params.get("cause")) ?? CAUSES[0];
  const [text, setText] = useState(String(parseAmount(params.get("amount")) ?? DEFAULT_AMOUNT));
  const amount = parseAmount(text);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [pin, setPin] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [wants80g, setWants80g] = useState(false);
  const [pan, setPan] = useState("");
  const [consent, setConsent] = useState(false);
  // Details first, then one review screen where the donor gives autopay consent and approves on Razorpay.
  const [reviewing, setReviewing] = useState(false);
  // Support CauseKind (owner, 2026-12-14): a share of the gift, or a custom rupee amount, added on top.
  const [tipPick, setTipPick] = useState<string>(String(DEFAULT_TIP_PERCENT));
  // null = not typed yet: follow 5% of the pledge as it changes (owner, 2026-12-14).
  const [customTip, setCustomTip] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ at: "form" });
  const poll = useRef<number | null>(null);
  const reduced = !!useReducedMotion();
  const story = storyFor(cause.slug);
  const causeLabel = useLandingTranslation("Cause");
  const otherLabel = useLandingTranslation("Other amount");
  const tipLabel = useLandingTranslation("Support CauseKind");
  const otherTip = useLandingTranslation("Other amount");
  const tipAmountLabel = useLandingTranslation("Support amount in rupees");

  // A signed-in donor's name and email come from the account (the server uses those anyway).
  useEffect(() => {
    if (!user) return;
    setName((n) => n || user.fullName || "");
    setEmail(user.email);
    setPhone((p) => p || user.phone || "");
  }, [user]);
  useEffect(() => () => { if (poll.current) window.clearTimeout(poll.current); }, []);

  const target = useMemo(
    () => (campaigns.status === "ready" ? pledgeTargets(cause.slug, campaigns.data.campaigns, campaigns.data.categories) : { list: [], fallback: false }),
    [campaigns, cause.slug],
  );
  const open = target.list;
  // One cause, one campaign: the first open one (owner, 2026-12-14: donors pick only the cause).
  // Quietly use an open campaign with room for this amount; donors never see campaigns (owner, 2026-12-14).
  const fits = (c: (typeof open)[number]) => { const l = campaignLeft(c); return l === null || amount === null || amount <= l; };
  const campaign = open.find(fits) ?? open[0] ?? null;
  // The most any open campaign for this cause can take a month; null when none has a limit.

  // Keep the address bar in step so a refresh or a shared link shows the same choice.
  function setCause(slug: CauseSlug) { router.replace(checkoutHref(slug, amount), { scroll: false }); }
  useEffect(() => {
    if (amount !== null && params.get("amount") !== String(amount)) router.replace(checkoutHref(cause.slug, amount), { scroll: false });
  }, [amount]); // eslint-disable-line react-hooks/exhaustive-deps

  const tipText = customTip ?? String(tipFor(amount, 5));
  const typedTip = parseAmount(tipText) ?? 0;
  // Other ₹0 simply means no support; no follow-up prompt (owner, 2026-12-14).
  const tip = tipPick === "other" ? typedTip : tipFor(amount, Number(tipPick));
  const total = (amount ?? 0) + tip;

  const phoneDigits = phone.replace(/[\s-]/g, "");
  const errors: Record<string, string | null> = {
    amount: amountProblem(amount),
    name: name.trim().length < 2 ? "Enter your full name." : null,
    email: EMAIL.test(email.trim()) ? null : "Enter a valid email.",
    phone: PHONE.test(phoneDigits) ? null : "Enter a 10-digit mobile number.",
    address: address.trim().length < 8 ? "Enter your billing address." : null,
    pin: PINCODE.test(pin.trim()) ? null : "Enter a 6-digit pincode.",
    pan: wants80g && !PAN.test(pan.trim().toUpperCase()) ? "Enter a valid PAN, like ABCDE1234F." : null,
    tip: amount !== null && tip > amount ? "Your support can be at most your donation." : null,
    consent: consent ? null : "Please allow the monthly autopay to continue.",
  };
  const firstError = Object.entries(errors).find(([, v]) => v)?.[0] ?? null;
  const show = (k: string) => (tried ? errors[k] : null);

  async function pledge(e: React.FormEvent) {
    e.preventDefault();
    setTried(true); setPayError(null);
    if (!campaign || amount === null) return;
    if (!reviewing) {
      const detailsError = Object.entries(errors).find(([k, v]) => v && k !== "consent")?.[0];
      if (detailsError) { document.getElementById(`pf-${detailsError}`)?.focus(); return; }
      setTried(false); setReviewing(true); window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    if (firstError) { document.getElementById(`pf-${firstError}`)?.focus(); return; }
    setBusy(true);
    try {
      if (!(await loadRazorpay()) || !rzpCtor()) throw new Error("open");
      const id = campaigns.status === "ready" ? campaigns.data.ids[campaign.slug] : undefined;
      if (id === undefined) throw new Error("open");
      const start = await monthlyGifts.start(id, {
        amount, tipAmount: tip, anonymous, mobileNumber: phoneDigits,
        address: billingAddress(address, pin), wants80g,
        ...(wants80g ? { panNumber: pan.trim().toUpperCase() } : {}),
        ...(user ? {} : { fullName: name.trim(), email: email.trim() }),
      });
      const Rzp = rzpCtor()!;
      const rzp = new Rzp({
        key: start.razorpayKeyId, subscription_id: start.subscriptionId,
        name: "CauseKind", description: `Monthly pledge · ${inr(amount)}${tip ? ` + ${inr(tip)} CauseKind support` : ""} · ${cause.title}`.slice(0, 250),
        prefill: { name: name.trim(), email: email.trim(), contact: phoneDigits },
        theme: { color: "#E07032" },
        // The browser callback is not proof of payment; only the server (via Razorpay's webhook) marks the gift ACTIVE.
        handler: () => confirm(start.manageToken, { slug: cause.slug, title: cause.title, amount, tip, giftId: start.giftId }),
        modal: { ondismiss: () => setBusy(false) },
      });
      rzp.on("payment.failed", () => { setPayError("The payment did not go through, and nothing was set up. Please try again."); setBusy(false); });
      rzp.open();
    } catch (err) {
      setPayError(err instanceof ApiError ? err.message : "We could not open the payment window. Please try again.");
      setBusy(false);
    }
  }

  function confirm(token: string, p: Pledged, tries = 0) {
    setPhase({ at: "confirming" });
    const again = () => (tries < 8 ? (poll.current = window.setTimeout(() => confirm(token, p, tries + 1), 2500)) : setPhase({ at: "waiting", charged: false, ...p }));
    monthlyGifts.view(p.giftId, token)
      .then((g) => (g.status === "ACTIVE" ? setPhase({ at: "active", charged: g.chargesCount > 0, ...p }) : again()))
      .catch(again);
  }

  // Leaving the checkout (browser back or "Back to causes") asks every time (owner, 2026-12-15).
  const [leave, setLeave] = useState<null | (() => void)>(null);
  const leaving = useRef(false);
  const guarded = useRef(false);
  const atForm = phase.at === "form";
  useEffect(() => {
    if (!atForm) return;
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    const onPop = () => {
      if (leaving.current) return;
      guarded.current = false;
      setLeave(() => () => { leaving.current = true; history.back(); });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [atForm]);
  const stay = () => {
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    setLeave(null);
  };
  // Any link that leaves the page (navbar, logo, Home, footer, "Back to causes") asks first too.
  useEffect(() => {
    if (!atForm) return;
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.pathname === location.pathname && url.hash) return;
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
  }, [atForm, router]);

  if (phase.at !== "form") return <Outcome phase={phase} signedIn={!!user} />;

  const nextDate = new Date(); nextDate.setMonth(nextDate.getMonth() + 1);
  const monthlyDay = nextDate.toLocaleDateString("en-IN", { day: "numeric", month: "long" });
  const otherCauses = campaigns.status === "ready"
    ? CAUSES.filter((c) => c.slug !== cause.slug && false) : [];

  if (reviewing && campaign) return (
    <>
    <StayPrompt open={leave !== null} amount={amount} causeTitle={cause.title} slug={cause.slug} onStay={stay} onLeave={() => { const go = leave; setLeave(null); go?.(); }} />
    <PledgeReview cause={cause} amount={amount ?? 0} tip={tip} total={total} monthlyDay={monthlyDay} wants80g={wants80g} email={email.trim()}
      consent={consent} setConsent={setConsent} consentError={show("consent")} busy={busy} payError={payError}
      onBack={() => { setReviewing(false); setTried(false); setPayError(null); }} onSubmit={pledge} />
    </>
  );

  return (
    <>
    <StayPrompt open={leave !== null} amount={amount} causeTitle={cause.title} slug={cause.slug} onStay={stay} onLeave={() => { const go = leave; setLeave(null); go?.(); }} />
    <section className={`${p.hero} ${p.mHero} ${s.ckHero}`} aria-labelledby="pf-banner-h">
      {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
      {cause.image && <img key={cause.slug} className={p.heroImg} src={cause.image} alt="" fetchPriority="high" />}
      <div className={p.heroShade} aria-hidden="true" />
      <div className={p.mTop}>
        <Link href={`/monthly-pledge/${cause.slug}`}><ArrowLeft size={18} aria-hidden="true" /><LandingText>Back to</LandingText>&nbsp;<LandingText>{cause.title}</LandingText></Link>
      </div>
      <div className={p.heroIn}>
        <div className={p.heroText}>
          <span className={p.causeName}><LandingText>Your monthly pledge</LandingText> · <LandingText>{cause.title}</LandingText></span>
          <h1 id="pf-banner-h"><LandingText>{story.headline}</LandingText></h1>
          <p><LandingText>{story.checkoutLine}</LandingText></p>
        </div>
      </div>
    </section>
    <form className={`${p.wrap} ${p.body} ${s.ckBody}`} onSubmit={pledge} noValidate>
      <div className={`${p.main} ${s.ckMain}`}>
        <section className={s.box} aria-labelledby="pf-gift-h">
          <h2 id="pf-gift-h"><span className={s.step}>1</span><LandingText>Monthly donation</LandingText></h2>
          <div className={s.fields}>
            <div className={s.full}>
              <span className={s.label}><LandingText>Cause</LandingText></span>
              <GlideSelect className={s.selectRoot} triggerClassName={s.selectTrigger} ariaLabel={causeLabel}
                value={cause.slug} onChange={(v) => setCause(v as CauseSlug)}
                options={CAUSES.map((c) => ({ value: c.slug, label: c.title }))} />
            </div>
            <div className={s.full}>
              <span className={s.label}><LandingText>Amount every month</LandingText></span>
              <div className={s.presets}>
                {PRESETS.map((v) => (
                  <button key={v} type="button" className={s.preset} aria-pressed={amount === v} onClick={() => setText(String(v))}>
                    {amount === v && <motion.span layoutId="checkout-preset" className={s.presetOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                    {v === 3000 && <span className={s.presetTag}><LandingText>Most impactful</LandingText></span>}
                  {inr(v)}<small>/<LandingText>month</LandingText></small>
                  </button>
                ))}
              </div>
              <label className={s.custom}>
                <span aria-hidden="true">₹</span>
                <input id="pf-amount" inputMode="numeric" maxLength={6} placeholder={otherLabel} aria-label={otherLabel}
                  value={text} aria-invalid={!!show("amount")}
                  onChange={(e) => setText(e.target.value.replace(/\D/g, ""))} />
                <span aria-hidden="true">/ <LandingText>month</LandingText></span>
              </label>
              {(show("amount") || (errors.amount && text !== ""))
                ? <p className={s.error} role="alert"><LandingText>{errors.amount!}</LandingText></p>
                : null}
              <ImpactTiles cause={cause} amount={amount} />
              <AnimatePresence mode="wait" initial={false}>
                <motion.p key={cause.slug} className={s.thanks}
                  {...(reduced ? {} : { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: 0.3 } })}>
                  <LandingText>{story.thanks}</LandingText>
                </motion.p>
              </AnimatePresence>
            </div>
            <div className={`${s.full} ${s.tipBox}`}>
              <div className={s.tipRow}>
                <span className={s.tipHead}>
                  <HeartHandshake size={18} aria-hidden="true" />
                  <span><b><LandingText>Support CauseKind</LandingText></b> <small><LandingText>(optional)</LandingText></small></span>
                </span>
                <GlideSelect className={s.tipSelect} triggerClassName={s.tipTrigger} ariaLabel={tipLabel} align="right"
                  value={tipPick} onChange={(v) => { if (v === "other") setCustomTip(null); setTipPick(v); }}
                  options={[
                    ...TIP_PERCENTS.map((p) => ({ value: String(p), label: `${p}% (${inr(tipFor(amount, p))})` })),
                    { value: "other", label: otherTip },
                  ]} />
              </div>
              <p className={s.tipNote}><LandingText>A small extra each month helps us verify NGOs, check every delivery and send you updates, so more causes can be reached. It is added on top of your donation; the cause still gets your full amount.</LandingText></p>
              {tipPick === "other" && (
                <label className={s.custom}>
                  <span aria-hidden="true">₹</span>
                  <input id="pf-tip" inputMode="numeric" maxLength={6} placeholder={tipAmountLabel} aria-label={tipAmountLabel} aria-invalid={!!show("tip")}
                    value={tipText} onChange={(e) => setCustomTip(e.target.value.replace(/\D/g, ""))} />
                  <span aria-hidden="true">/ <LandingText>month</LandingText></span>
                </label>
              )}
              {show("tip") && <p className={s.error} role="alert"><LandingText>{errors.tip!}</LandingText></p>}
            </div>
          </div>
        </section>

        <section className={s.box} aria-labelledby="pf-you-h">
          <h2 id="pf-you-h"><span className={s.step}>2</span><LandingText>Your details</LandingText></h2>
          <div className={s.fields}>
            <Field id="name" label="Full name" err={show("name")} className={s.full}>
              <input id="pf-name" autoComplete="name" maxLength={150} value={name} readOnly={!!user?.fullName} onChange={(e) => setName(e.target.value)} placeholder="e.g. Priya Sharma" />
            </Field>
            <Field id="phone" label="Mobile number" err={show("phone")} hint="Payment updates come to this number.">
              <input id="pf-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={16} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
            </Field>
            <Field id="email" label="Email" err={show("email")} hint={user ? "From your account." : "We email you a private link to pause or stop."}>
              <input id="pf-email" type="email" autoComplete="email" maxLength={254} value={email} readOnly={!!user} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </Field>
            <Field id="address" label="Billing address" err={show("address")} className={s.full}>
              <textarea id="pf-address" autoComplete="street-address" maxLength={280} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, street, area, city" />
            </Field>
            <Field id="pin" label="Pincode" err={show("pin")}>
              <input id="pf-pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="400001" />
            </Field>
          </div>
          <label className={s.check}>
            <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} />
            <span><LandingText>Make my donation anonymous</LandingText> <small className={s.hint} style={{ display: "inline" }}><LandingText>(your name is not shown publicly)</LandingText></small></span>
          </label>
          <label className={s.check}>
            <input type="checkbox" checked={wants80g} onChange={(e) => setWants80g(e.target.checked)} />
            <span><LandingText>I want an 80G tax receipt</LandingText></span>
          </label>
          {wants80g && (
            <div className={s.fields} style={{ marginTop: 12 }}>
              <Field id="pan" label="PAN" err={show("pan")}>
                <input id="pf-pan" autoCapitalize="characters" maxLength={10} value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} placeholder="ABCDE1234F" />
              </Field>
            </div>
          )}
        </section>

      </div>

      <aside className={`${p.card} ${p.aside} ${s.ckCard}`} aria-labelledby="pf-sum-h">
        {campaigns.status === "loading" ? (
          <p className={s.fine}><LoaderCircle size={16} className={s.spin} aria-hidden="true" /><LandingText>Getting things ready…</LandingText></p>
        ) : !campaign ? (
          <div className={s.notice} role="status">
            <b><LandingText>{campaigns.status === "error" ? "We could not load this page." : "Monthly giving is not open right now."}</LandingText></b>
            <p style={{ margin: "6px 0 0" }}>
              {campaigns.status === "error"
                ? <LandingText>Please refresh the page to try again.</LandingText>
                : <LandingText>Nothing would be charged. Please check back soon.</LandingText>}
            </p>
            {otherCauses.length > 0 && (
              <div className={s.options}>
                {otherCauses.map((c) => <a key={c.slug} href={checkoutHref(c.slug, amount)} onClick={(e) => { e.preventDefault(); setCause(c.slug); }}>{c.title}</a>)}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className={s.ticketHead}>
              <span className={s.ticketPhoto}>
                {cause.image
                  // eslint-disable-next-line @next/next/no-img-element -- cause photo
                  ? <img src={cause.image} alt="" />
                  : <CauseIcon slug={cause.slug} size={24} />}
              </span>
              <span>
                <small><LandingText>Monthly pledge to</LandingText></small>
                <h3 id="pf-sum-h"><LandingText>{cause.title}</LandingText></h3>
              </span>
            </div>
            <dl className={s.rows}>
                            <div><dt><LandingText>Monthly donation</LandingText></dt><dd>{amount ? inr(amount) : "—"}</dd></div>
              <div><dt><LandingText>Support to CauseKind</LandingText></dt><dd>{tip ? inr(tip) : <LandingText>None</LandingText>}</dd></div>
              <div><dt><LandingText>First charge</LandingText></dt><dd><LandingText>Today</LandingText></dd></div>
              <div><dt><LandingText>Next charge</LandingText></dt><dd>{monthlyDay}</dd></div>
            </dl>
            <div className={s.ticketTear} aria-hidden="true" />
            <div className={s.total}><span><LandingText>Total monthly pledge</LandingText></span><strong>{amount ? inr(total) : "—"}</strong></div>
            <button type="submit" className={s.solid} disabled={busy}>
              {busy ? <LoaderCircle size={18} className={s.spin} aria-hidden="true" /> : <Heart size={17} fill="currentColor" aria-hidden="true" />}
              <LandingText>Review my pledge</LandingText>{amount ? <> · {inr(total)}</> : null}
            </button>
            {payError && <p className={s.error} role="alert">{payError}</p>}
            {tried && firstError && !payError && <p className={s.error} role="alert"><LandingText>Please fix the highlighted fields.</LandingText></p>}
            <ul className={s.trustRow}>
              <li><ShieldCheck size={18} aria-hidden="true" /><span><LandingText>Secured by Razorpay</LandingText></span></li>
              <li><BadgeCheck size={18} aria-hidden="true" /><span><LandingText>Verified campaigns</LandingText></span></li>
              <li><PauseCircle size={18} aria-hidden="true" /><span><LandingText>Pause or stop any time</LandingText></span></li>
            </ul>
            <p className={s.fine}><Lock size={13} aria-hidden="true" /><LandingText>Card and bank details go only to Razorpay.</LandingText></p>
            <p className={s.whyMini}><CalendarHeart size={15} aria-hidden="true" /><span><LandingText>{story.whyMonthly}</LandingText></span></p>
          </>
        )}
      </aside>
    </form>
    </>
  );
}

function Field({ id, label, err, hint, className, children }: { id: string; label: string; err: string | null; hint?: string; className?: string; children: React.ReactElement<{ "aria-invalid"?: boolean; "aria-describedby"?: string }> }) {
  return (
    <div className={`${s.field} ${className ?? ""}`}>
      <label htmlFor={`pf-${id}`} className={s.label}><LandingText>{label}</LandingText> <span className={s.req} aria-hidden="true">*</span></label>
      {cloneElement(children, { "aria-invalid": !!err, "aria-describedby": `pf-${id}-note` })}
      <span id={`pf-${id}-note`}>
        {err ? <span className={s.error} role="alert" style={{ display: "block", marginTop: 6 }}><LandingText>{err}</LandingText></span>
          : hint ? <span className={s.hint}><LandingText>{hint}</LandingText></span> : null}
      </span>
    </div>
  );
}

function Outcome({ phase, signedIn }: { phase: Exclude<Phase, { at: "form" }>; signedIn: boolean }) {
  if (phase.at === "confirming") {
    return (
      <div className={s.done} role="status">
        <span className={s.doneIcon}><LoaderCircle size={32} className={s.spin} aria-hidden="true" /></span>
        <h1><LandingText>Confirming with your bank…</LandingText></h1>
        <p><LandingText>This takes a few seconds. Please keep this page open.</LandingText></p>
      </div>
    );
  }
  // "active" only after the server, via Razorpay's webhook, has marked the gift ACTIVE. Until then the
  // mandate may be approved but the pledge is not confirmed, and the page says so.
  const active = phase.at === "active";
  const story = storyFor(phase.slug);
  return (
    <div className={s.done} role="status">
      <span className={s.doneIcon}>{active ? <CalendarHeart size={32} aria-hidden="true" /> : <MailCheck size={32} aria-hidden="true" />}</span>
      <h1><LandingText>{active ? "Your kindness is now part of someone's journey." : "Thank you. We're confirming your pledge."}</LandingText></h1>
      <p>
        {active
          ? <><LandingText>Thank you for choosing to support</LandingText> <b><LandingText>{phase.title}</LandingText></b>. <LandingText>Your monthly pledge helps participating NGOs plan and continue their work.</LandingText></>
          : <LandingText>You approved the autopay, but your bank hasn&apos;t confirmed the first payment yet. We&apos;ll email you as soon as it does. Nothing more is needed from you now.</LandingText>}
      </p>
      <dl className={s.doneRows}>
        <div><dt><LandingText>Cause</LandingText></dt><dd><CauseIcon slug={phase.slug} size={16} /><LandingText>{phase.title}</LandingText></dd></div>
        <div><dt><LandingText>Monthly donation</LandingText></dt><dd>{inr(phase.amount)}</dd></div>
        {phase.tip > 0 && <div><dt><LandingText>Support to CauseKind</LandingText></dt><dd>{inr(phase.tip)}</dd></div>}
        <div><dt><LandingText>Status</LandingText></dt><dd className={active ? s.statusOk : s.statusWait}><LandingText>{!active ? "Autopay approved, awaiting confirmation" : phase.charged ? "Active · first payment received" : "Active · autopay set up, first payment being collected"}</LandingText></dd></div>
        <div><dt><LandingText>Reference</LandingText></dt><dd>CK-MG-{phase.giftId}</dd></div>
      </dl>
      {active && !phase.charged && <p className={s.doneNote}><LandingText>Your bank collects each payment on its own schedule. We&apos;ll email a receipt as each one is received.</LandingText></p>}
      {active && <p className={s.doneThanks}><LandingText>{story.thanks}</LandingText></p>}
      <p className={s.doneManage}>
        <LandingText>To pause or stop your pledge, use the private link we&apos;ve emailed you</LandingText>
        {signedIn ? <> <LandingText>or open My monthly giving</LandingText></> : null}. <LandingText>No questions asked.</LandingText>
      </p>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 22, flexWrap: "wrap" }}>
        {signedIn && <Link href="/monthly-giving" className={s.solid} style={{ width: "auto" }}><LandingText>My monthly giving</LandingText></Link>}
        <Link href="/" className={s.back} style={{ minHeight: 56 }}><LandingText>Back to home</LandingText></Link>
      </div>
    </div>
  );
}
