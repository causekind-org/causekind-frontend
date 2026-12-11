"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { CalendarHeart, Check, ChevronDown, Heart } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { useDynamicTranslations } from "@/hooks/useDynamicTranslation";
import { ApiError, fundraisers, monthlyGifts, sahasCampaigns } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { FEATURES } from "@/lib/features";
import { EASE, RingLink, SectionHead } from "./bits";
import s from "./give.module.css";

/** Something a visitor can give money to right now. `href` is its donate page. */
type Cause = { href: string; title: string; left: number | null; slug?: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void };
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
const MONTHLY_MIN = 10;
const QUICK = [101, 251, 501, 1001];
const leftOf = (target: number | null, raised: number | null) => (target ? Math.max(0, target - (raised ?? 0)) : null);

function HeartShape() {
  return <svg className={s.heart} viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z" /></svg>;
}

/** Quick donate card. It opens the normal donate page with the choices filled in. */
export function HomeChooseAmount() {
  const [causes, setCauses] = useState<Cause[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all([
      FEATURES.fundraising ? fundraisers.live().catch(() => []) : [],
      FEATURES.sahas ? sahasCampaigns.live().catch(() => []) : [],
    ]).then(([fr, ck]) => {
      if (!live) return;
      const all: Cause[] = [
        ...(fr ?? []).map((c) => ({ href: `/fundraisers/${c.id}/donate`, title: c.title ?? "Fundraiser", left: leftOf(c.target, c.raised) })),
        ...(ck ?? []).filter((c) => c.collectsMoney && c.moneyOpen)
          .map((c) => ({ href: `/sahas/${c.slug}/donate`, title: c.title, left: leftOf(c.targetAmount, c.amountRaised), slug: c.slug })),
      ];
      setCauses(all.filter((c) => c.left !== 0));
    });
    return () => { live = false; };
  }, []);
  return causes.length ? <AmountCard causes={causes} /> : null;
}

function AmountCard({ causes }: { causes: Cause[] }) {
  const [href, setHref] = useState(causes[0].href);
  const [text, setText] = useState("501");
  const [hidden, setHidden] = useState(false);
  // Monthly giving (owner, 2026-12-10): Razorpay autopay, Sahas campaigns only. Guests allowed.
  const [monthly, setMonthly] = useState(false);
  const [pledged, setPledged] = useState(false);
  const [details, setDetails] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const { user } = useAuth();
  const locale = useLocale();
  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  const nextDate = nextMonth.toLocaleDateString(locale, { day: "numeric", month: "long" });
  const section = useRef<HTMLElement>(null);
  const reduced = !!useReducedMotion();
  const titles = useDynamicTranslations(causes.map((c) => c.title));
  const amountLabel = useLandingTranslation("Amount in rupees");
  const causeLabel = useLandingTranslation("Who do you want to help?");
  const nameLabel = useLandingTranslation("Your name");
  const emailLabel = useLandingTranslation("Your email");
  const monthlyLabel = useLandingTranslation("Give every month");

  // The hill flattens as it rises; the two hearts drift at different speeds.
  const { scrollYProgress } = useScroll({ target: section, offset: ["start end", "end start"] });
  const hill = useTransform(scrollYProgress, [0, 0.5], reduced ? [0.6, 0.6] : [1, 0.35]);
  const slow = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [110, -110]);
  const fast = useTransform(scrollYProgress, [0, 1], reduced ? [0, 0] : [-70, 90]);

  const monthlyCauses = causes.filter((c) => c.slug);
  const shown = monthly ? monthlyCauses : causes;
  const cause = shown.find((c) => c.href === href) ?? shown[0] ?? causes[0];
  const amount = Number(text);
  const tooMuch = cause.left !== null && amount > cause.left;
  const min = monthly ? MONTHLY_MIN : 1;
  const ok = amount >= min && !tooMuch;
  const guestOk = !!user || (name.trim().length > 1 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()));

  function pickOften(m: boolean) {
    setMonthly(m); setPledged(false); setDetails(false); setPayError(null);
  }

  async function startMonthly() {
    setBusy(true); setPayError(null);
    try {
      const loaded = await loadRazorpay();
      const Rzp = rzpCtor();
      if (!loaded || !Rzp) throw new Error("open");
      const { campaignId } = await sahasCampaigns.detail(cause.slug!);
      const start = await monthlyGifts.start(campaignId, {
        amount, anonymous: hidden, ...(user ? {} : { fullName: name.trim(), email: email.trim() }),
      });
      new Rzp({
        key: start.razorpayKeyId, subscription_id: start.subscriptionId,
        name: "CauseKind", description: `Monthly gift · ₹${amount.toLocaleString("en-IN")}`,
        prefill: user ? { email: user.email, name: user.fullName } : { email: email.trim(), name: name.trim() },
        theme: { color: "#b04a15" },
        // The browser callback is not proof of payment; the webhook marks the gift active.
        handler: () => { setDetails(false); setPledged(true); setBusy(false); },
        modal: { ondismiss: () => setBusy(false) },
      }).open();
    } catch (e) {
      setPayError(e instanceof ApiError ? e.message : "We could not open the payment window. Please try again.");
      setBusy(false);
    }
  }

  return (
    <section ref={section} className={`${s.root} ${s.amount}`} aria-labelledby="home-amount-h">
      <motion.div className={s.hill} style={{ scaleY: hill, originY: 1 }} aria-hidden="true" />
      <div className={s.amountBody}>
        <motion.div className={s.heartA} style={{ y: slow }} aria-hidden="true"><HeartShape /></motion.div>
        <motion.div className={s.heartB} style={{ y: fast }} aria-hidden="true"><HeartShape /></motion.div>
        <SectionHead id="home-amount-h" chip="Donate">
          <LandingText>Even a small amount</LandingText><br /><LandingText>can change a day</LandingText>
        </SectionHead>

        <motion.div className={`${s.amountCard} ${monthly ? s.amountMonthly : ""}`} initial={{ opacity: 0, y: 70 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.9, ease: EASE }}>
          <h3><LandingText>Choose amount</LandingText></h3>

          {/* One-time | switch | Monthly (owner, 2026-12-11). The words are buttons too. */}
          {monthlyCauses.length > 0 && <div className={s.often}>
            <button type="button" className={monthly ? "" : s.oftenPicked} onClick={() => pickOften(false)}><LandingText>One-time donation</LandingText></button>
            <button type="button" role="switch" aria-checked={monthly} aria-label={monthlyLabel} className={`${s.oftenSwitch} ${monthly ? s.oftenSwitchOn : ""}`} onClick={() => pickOften(!monthly)}>
              <motion.span layout transition={{ type: "spring", stiffness: 520, damping: 34 }} />
            </button>
            <button type="button" className={monthly ? s.oftenPicked : ""} onClick={() => pickOften(true)}><LandingText>Monthly support</LandingText> <Heart size={13} fill="currentColor" className={s.oftenHeart} aria-hidden="true" /></button>
          </div>}

          <div className={s.causePick}>
            <select value={cause.href} onChange={(e) => setHref(e.target.value)} disabled={shown.length < 2} aria-label={causeLabel}>
              {shown.map((c) => <option key={c.href} value={c.href}>{titles[causes.indexOf(c)] ?? c.title}</option>)}
            </select>
            {shown.length > 1 && <ChevronDown size={18} aria-hidden="true" />}
          </div>

          <label className={s.amountInput}>
            <span aria-hidden="true">₹</span>
            <input inputMode="numeric" maxLength={7} value={text} aria-label={amountLabel} aria-invalid={text !== "" && !ok} aria-describedby="home-amount-error"
              onChange={(e) => setText(e.target.value.replace(/\D/g, ""))} />
            <span className={s.currency} aria-hidden="true">INR</span>
          </label>
          <div className={s.quick}>
            {QUICK.filter((v) => cause.left === null || v <= cause.left).map((v) => (
              <button key={v} type="button" aria-pressed={amount === v} onClick={() => setText(String(v))}>
                {amount === v && <motion.span layoutId="home-amount-pill" className={s.quickOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                <span><i>₹</i>{v.toLocaleString("en-IN")}</span>
              </button>
            ))}
          </div>
          <p id="home-amount-error" className={s.amountError} role="status">
            {tooMuch ? <><LandingText>This cause needs only</LandingText> ₹{cause.left!.toLocaleString("en-IN")}.</> : text !== "" && amount < min ? (monthly ? <LandingText>Monthly gifts start at ₹10.</LandingText> : <LandingText>Enter ₹1 or more.</LandingText>) : null}
          </p>

          <label className={s.tick}>
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            <span aria-hidden="true"><Check size={15} strokeWidth={3} /></span>
            <LandingText>Hide my name</LandingText>
          </label>

          <AnimatePresence mode="wait" initial={false}>
          {monthly ? (
            pledged ? (
              <motion.div key="thanks" className={s.pledged} role="status"
                initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
                <motion.span className={s.beat} aria-hidden="true"
                  initial={{ scale: 0.4 }} animate={reduced ? { scale: 1 } : { scale: [0.4, 1.25, 0.95, 1.12, 1] }} transition={{ duration: 0.9, ease: "easeOut" }}>
                  <Heart size={30} fill="currentColor" />
                  {!reduced && [0, 1, 2, 3, 4, 5].map((i) => (
                    <motion.i key={i} initial={{ opacity: 1, x: 0, y: 0, scale: 0.6 }}
                      animate={{ opacity: 0, x: Math.cos(i * 1.05) * 58, y: Math.sin(i * 1.05) * 58, scale: 1 }} transition={{ duration: 0.9, delay: 0.15, ease: EASE }}>
                      <Heart size={12} fill="currentColor" />
                    </motion.i>
                  ))}
                </motion.span>
                <motion.span className={s.calendar} initial={{ rotateX: reduced ? 0 : -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.6, delay: reduced ? 0 : 0.55, ease: EASE }}>
                  <CalendarHeart size={18} aria-hidden="true" />
                  <span><LandingText>Next gift</LandingText>: <b>{nextDate}</b> · ₹{amount.toLocaleString("en-IN")}</span>
                </motion.span>
                <strong><LandingText>Thank you for giving every month!</LandingText></strong>
                <small><LandingText>We have emailed you a private link to pause or stop it any time.</LandingText>{user && <> <Link href="/monthly-giving" className={s.textBtn}><LandingText>My monthly giving</LandingText></Link></>}</small>
              </motion.div>
            ) : details && !user ? (
              <motion.div key="details" className={s.monthlyDetails}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
                <input placeholder={nameLabel} aria-label={nameLabel} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} />
                <input placeholder={emailLabel} aria-label={emailLabel} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
                <button type="button" className={`${s.solid} ${s.glow} ${guestOk && !busy ? "" : s.off}`} disabled={!guestOk || busy} onClick={startMonthly}>
                  <Heart size={16} fill="currentColor" aria-hidden="true" /> <LandingText>Set up autopay</LandingText> ₹{amount.toLocaleString("en-IN")}
                </button>
                <button type="button" className={s.textBtn} onClick={() => setDetails(false)}><LandingText>Back</LandingText></button>
              </motion.div>
            ) : (
              <motion.button key="monthly" type="button" className={`${s.solid} ${s.glow} ${ok && !busy ? "" : s.off}`} disabled={!ok || busy}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.3, ease: EASE }}
                onClick={() => (user ? startMonthly() : setDetails(true))}>
                <Heart size={16} fill="currentColor" aria-hidden="true" /> <LandingText>Give every month</LandingText> ₹{amount.toLocaleString("en-IN")}
              </motion.button>
            )
          ) : (
          <motion.div key="once" className={s.onceWrap} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
          {ok
            ? <Link href={`${cause.href}?amount=${amount}${hidden ? "&hide=1" : ""}`} className={s.solid}><LandingText>Donate</LandingText> ₹{amount.toLocaleString("en-IN")}</Link>
            : <span className={`${s.solid} ${s.off}`} role="link" aria-disabled="true"><LandingText>Donate</LandingText></span>}
          </motion.div>
          )}
          </AnimatePresence>
          {monthly && !pledged && <p className={s.amountError} role="alert">{payError}</p>}
          {monthly && !pledged && <p className={s.monthlyNote}><LandingText>Your first gift is taken today, then once a month. Pause or stop any time.</LandingText></p>}
        </motion.div>
        <div className={s.trouble}><RingLink href="/contact">Trouble with payment?</RingLink></div>
      </div>
    </section>
  );
}
