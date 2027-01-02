'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { WhatsAppUpdatesTick } from "@/components/WhatsAppUpdatesTick";
import { useRouter } from '@/hooks/useAppRouter';
import { toast } from "@/lib/toast";
import { trackDonate } from '@/lib/metaEvents';
import {
  trackDonationStarted,
  trackDonationPaymentSubmitted,
  trackDonationCompleted,
} from '@/lib/clarityEvents';
import { Lock, ShieldCheck, Check, Receipt, ArrowRight, HeartHandshake } from 'lucide-react';
import { GlideSelect } from '@/components/ui/glide-select';
import { initiateTrustDonation } from '@/lib/api';

import { SearchableSelect, type SelectOption } from '@/components/profile/SearchableSelect';
import { getDialCodes } from '@/app/[locale]/actions/locations';
import { PHONE_LENGTHS, getDialCode } from '@/lib/phone';
import { useAuth } from '@/hooks/useAuth';
import styles from './MoneyDonationForm.module.css';
import { loadRazorpayCheckout } from '@/lib/razorpayLoader';
import { AUTO_80G_NOTE, isAuto80g } from "@/lib/auto80g";
import { LeavePrompt } from "@/features/fundraising/LeavePrompt";
import { UiText, useUiText } from "@/components/UiText";

/**
 * Loads Razorpay's checkout script on demand.
 */
const loadRazorpayScript = loadRazorpayCheckout;

const PRESET_AMOUNTS = [500, 1000, 2500, 5000];
const MAX_DONATION = 9999999;

/**
 * Support for CauseKind as a share of the donation (owner decision, 2026-12-15): 5% by
 * default, or 10%, 15%, or any amount. It replaced the old ₹0/50/100/200/500 ladder (default
 * ₹50) to match the monthly pledge, fundraisers and CauseKind Campaigns. "Other" starts at 5%
 * and follows the amount until the donor types; it can never be more than the donation, and
 * ₹0 means no support. It is always added on top: the donation reaches Sahas in full.
 */
const TIP_PERCENTS = [5, 10, 15];
const tipFor = (amount: number, percent: number) => (amount > 0 ? Math.round((amount * percent) / 100) : 0);

const money = (n: number) => (n || 0).toLocaleString('en-IN');

/** One numbered step heading. */
function StepLabel({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border border-amber-300/70 bg-amber-100 text-[0.6875rem] font-black text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/70 dark:text-amber-300">
        {n}
      </span>
      <span className="text-sm font-bold text-foreground">{title}</span>
      {hint && <span className="text-xs font-semibold text-stone-400 dark:text-stone-500">{hint}</span>}
    </div>
  );
}

export function MoneyDonationForm() {
  const router = useRouter();
  // A signed-in donor is never asked for their email, because the backend
  // ignores anything typed: initiateTrustDonation overwrites donorEmail with the
  // account's, so that a signed-in user cannot file a donation — and an 80G
  // receipt — under someone else's identity. Asking for a value and then
  // discarding it is worse than not asking.
  //
  // Guests keep the field. They have no account, so the address they type is the
  // only way their receipt can reach them.
  const { user } = useAuth();
  const donorEmail = user?.email ?? '';

  const [submitting, setSubmitting] = useState(false);
  const [wants80gTick, setWants80g] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  // Guests only; a signed-in donor chose at signup.
  const [whatsappUpdates, setWhatsappUpdates] = useState(true);
  const [amount, setAmount] = useState<number | ''>(1000);
  const [customAmount, setCustomAmount] = useState<string>('');
  const [isCustom, setIsCustom] = useState(false);
  const [tipPick, setTipPick] = useState('5');
  const [customTip, setCustomTip] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    panNumber: '',
    address: '',
  });

  // Dial code, same plumbing the registration form uses: the option list comes
  // from the `getDialCodes` server action (country-state-city data, no network)
  // and the per-country digit count from PHONE_LENGTHS, so a number entered here
  // is bounded exactly as it is at sign-up rather than by a second set of rules.
  const [dialCodes, setDialCodes] = useState<(SelectOption & { phonecode?: string })[]>([]);
  const [dialCountry, setDialCountry] = useState('IN');

  useEffect(() => {
    let alive = true;
    getDialCodes()
      .then((codes) => { if (alive) setDialCodes(codes); })
      // A failure here must not block a donation: the field still accepts a
      // number, it just loses the country prefix.
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const maxPhoneLength = PHONE_LENGTHS[dialCountry] ?? 15;

  // What actually reaches Sahas. The tip is deliberately NOT part of this —
  // see the payload comment in api.ts and Donation.platformTip on the backend:
  // the 80G receipt is issued against this number alone.
  const donation = isCustom ? (parseInt(customAmount, 10) || 0) : (amount || 0);
  // ₹2,000 or more: the 80G receipt is automatic, so the tick is shown on and locked.
  const auto80g = isAuto80g(donation);
  const wants80g = auto80g || wants80gTick;
  // A typed support never stays above the donation, even if the donation is lowered later.
  const tipText = customTip == null ? String(tipFor(donation, 5)) : (Number(customTip) > donation ? String(donation) : customTip);
  const tip = tipPick === 'other' ? (parseInt(tipText, 10) || 0) : tipFor(donation, Number(tipPick));
  const onTipPick = (v: string) => { if (v === 'other') setCustomTip(null); setTipPick(v); };
  const onTipType = (raw: string) => { const d = raw.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''); setCustomTip(Number(d) > donation ? String(donation) : d); };
  const tipOptions = [
    ...TIP_PERCENTS.map((p) => ({ value: String(p), label: `${p}% (₹${money(tipFor(donation, p))})` })),
    { value: 'other', label: 'Other amount' },
  ];
  const total = donation + tip;

  // Leaving the donate page asks first, every time (owner, 2026-12-15), as on the pledge,
  // fundraiser and campaign donate pages: browser back or any link off the page. Links within
  // /donate/money (the hero's Donate Now) and the payment's own redirect are never stopped.
  const ui = useUiText();
  const [leave, setLeave] = useState<null | (() => void)>(null);
  const leaving = useRef(false);
  const guarded = useRef(false);
  useEffect(() => {
    if (!guarded.current) { history.pushState(history.state, ''); guarded.current = true; }
    const onPop = () => {
      if (leaving.current) return;
      guarded.current = false;
      setLeave(() => () => { leaving.current = true; history.back(); });
    };
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && url.pathname === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave(() => () => {
        leaving.current = true;
        if (url.origin === location.origin) router.push(url.pathname + url.search + url.hash);
        else location.href = url.href;
      });
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('click', onClick, true);
    return () => { window.removeEventListener('popstate', onPop); document.removeEventListener('click', onClick, true); };
  }, [router]);
  const stay = () => {
    if (!guarded.current) { history.pushState(history.state, ''); guarded.current = true; }
    setLeave(null);
  };

  const handleAmountClick = (value: number) => {
    setAmount(value);
    setIsCustom(false);
    setCustomAmount('');
  };

  const handleCustomAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // Seven digits caps the amount at MAX_DONATION (₹99,99,999); slicing also
    // catches pasted values that would slip past maxLength.
    const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 7);
    setCustomAmount(val);
    setIsCustom(true);
    setAmount('');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!donation || donation < 1) {
      toast.error('Please select or enter a valid donation amount.');
      return;
    }
    if (donation > MAX_DONATION) {
      toast.error(`Donation amount cannot exceed ₹${money(MAX_DONATION)}.`);
      return;
    }
    if (!formData.fullName || formData.fullName.trim().length < 2) {
      toast.error('Please enter your full name.');
      return;
    }
    const invalidMatches = formData.fullName.match(/[^A-Z\s.'-]/gi);
    if (invalidMatches && invalidMatches.length > 0) {
      toast.error('Full name cannot contain numbers or special characters.');
      return;
    }
    if (!user) {
      if (!formData.email || !formData.email.trim()) {
        toast.error('Please enter your email address.');
        return;
      }
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(formData.email.trim())) {
        toast.error('Please enter a valid email address (e.g., name@example.com).');
        return;
      }
    }
    if (!formData.mobileNumber || formData.mobileNumber.length !== maxPhoneLength) {
      toast.error(`Please enter a valid ${maxPhoneLength}-digit mobile number.`);
      return;
    }
    if (dialCountry === 'IN' && !/^[6-9]/.test(formData.mobileNumber)) {
      toast.error('Please enter a mobile number that starts with 6, 7, 8 or 9.');
      return;
    }
    // PAN and address are taken from everyone; the tick alone decides the 80G receipt.
    if (!formData.panNumber) {
      toast.error('Please enter your PAN.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(formData.panNumber)) {
      toast.error('PAN must be five letters, four digits and one letter, e.g. ABCDE1234F.');
      return;
    }
    if (!formData.address.trim()) {
      toast.error('Please enter your address.');
      return;
    }

    trackDonationStarted();
    setSubmitting(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        toast.error('Could not load Razorpay. Check your connection and try again.');
        return;
      }

      // The dial code lives outside the text field, so recombine it here — the
      // backend stores one `donorPhone` string and the receipt needs the country.
      // "+1-809 and 1-829" (two codes for one country): send the first.
      const dial = getDialCode(dialCountry, dialCodes).split(' and ')[0];
      const fullPhone = formData.mobileNumber
        ? `${dial}${formData.mobileNumber}`
        : '';

      const order = await initiateTrustDonation({
        amount: donation,
        tipAmount: tip,
        fullName: formData.fullName,
        // The DTO requires a non-blank, well-formed address, so a signed-in
        // donor sends their account's rather than an empty string. The backend
        // overwrites it with the same value, making this consistent rather than
        // load-bearing — but omitting it would fail validation before it got there.
        email: donorEmail || formData.email,
        mobileNumber: fullPhone || undefined,
        panNumber: formData.panNumber,
        address: formData.address.trim(),
        wants80g,
        anonymous,
        whatsappUpdates: user ? undefined : whatsappUpdates,
      });

      const rzp = new window.Razorpay({
        key: order.razorpayKeyId,
        // The gateway charges donation + tip; the backend computed this and is
        // the authority on it. Never recompute the paise here.
        amount: order.amountInPaise,
        currency: order.currency,
        name: 'CauseKind',
        description: tip > 0
          ? 'Donation to Sahas Charitable Trust + CauseKind support'
          : 'Donation to Sahas Charitable Trust',
        order_id: order.razorpayOrderId,
        prefill: {
          name: formData.fullName,
          email: donorEmail || formData.email,
          // Razorpay wants the dialled form too, not the bare national number.
          contact: fullPhone || undefined,
        },
        theme: { color: '#ea580c' },
        handler: () => {
          leaving.current = true;
          // The donation, not the total: this is what the thank-you page and the
          // 80G receipt are about.
          // First name only. The thank-you page greets the donor by it, and a
          // full name in a URL lingers in browser history and referrer headers
          // for no gain. The email is never put in the URL at all.
          const firstName = formData.fullName.trim().split(/\s+/)[0] ?? '';
          trackDonate({ value: Number(donation), currency: order.currency });
          trackDonationCompleted();
          router.push(
            `/thank-you?campaign=${encodeURIComponent('Sahas Charitable Trust')}` +
              `&amount=${encodeURIComponent(String(donation))}` +
              (firstName ? `&name=${encodeURIComponent(firstName)}` : '')
          );
        },
        modal: { ondismiss: () => toast.info('Payment cancelled. Nothing was charged.') },
      });
      trackDonationPaymentSubmitted();
      rzp.open();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputClasses =
    'w-full px-3.5 py-2 rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-[#fffdfa] dark:bg-[#221008] text-foreground placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/30 outline-none transition-colors text-sm shadow-xs';

  const chipClasses = (selected: boolean) =>
    `py-3 px-3 rounded-xl text-sm font-bold tabular-nums transition-all border cursor-pointer ${
      selected
        ? 'border-amber-500 bg-gradient-to-r from-[#ea580c] via-[#d97706] to-[#ea580c] text-white shadow-[0_0_20px_rgba(234,88,12,0.35)] ring-2 ring-amber-400/40'
        : 'border-amber-200/80 dark:border-amber-800/60 text-stone-800 dark:text-amber-100 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-950/40 bg-[#fffefb] dark:bg-[#25130b]'
    }`;

  const trustPill =
    'flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#fffdfa] dark:bg-[#23120a] border border-amber-200/80 dark:border-amber-800/50 shadow-[0_2px_10px_rgba(217,119,6,0.06)]';

  return (
    <section
      id="donate-form"
      // Sized to sit inside one browser window rather than overflow it: the
      // sticky nav takes ~113px, so the section has to come in around 690px on a
      // 800px viewport. Every padding, gap and type size below is set with that
      // budget in mind — see the two structural savings in step 1 and step 2.
      // scroll-mt is the landing offset for "Donate Now" and for a #donate-form
      // deep link. It was scroll-mt-24 (96px) against a header that measures
      // 113px, so the heading came to rest underneath the navbar. --ck-nav-h is
      // the real height, published by Navbar from a ResizeObserver; the 7rem
      // fallback covers the frame before it is first written.
      className="scroll-mt-[calc(var(--ck-nav-h,7rem)+1rem)] py-6 focus:outline-none"
    >
      <LeavePrompt open={leave !== null} amount={donation > 0 ? donation : null} title="Sahas Charitable Trust"
        heading={<UiText>Your gift is almost on its way</UiText>}
        body={<>{donation > 0 ? <><strong>₹{donation.toLocaleString('en-IN')}</strong> {ui('to')} </> : <>{ui('Your gift to')} </>}<strong>Sahas Charitable Trust</strong> {ui('helps pay for school, health and help for families in need.')} <UiText>It only takes a minute to finish, and you can come back to it any time.</UiText></>}
        onStay={stay} onLeave={() => { const go = leave; setLeave(null); go?.(); }} />
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-10">
        <div className="mx-auto flex max-w-[78rem] flex-col gap-3">

          {/* ── Header row ───────────────────────────────────────────────────
              The two trust claims used to sit in a tall box in a left-hand
              column, far from the button they were meant to reassure. They are
              compact pills up here now, and the one that matters most is
              restated inside the receipt, next to the CTA. */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between"
          >
            <div className="flex max-w-3xl flex-col gap-2">
              <div className="inline-flex w-max items-center gap-2.5 rounded-full border border-amber-300/60 bg-amber-100/90 py-1 pl-2.5 pr-3.5 text-[0.6875rem] font-bold uppercase tracking-wider text-amber-900 shadow-[0_0_12px_rgba(217,119,6,0.15)] dark:border-amber-700/50 dark:bg-amber-950/60 dark:text-amber-200">
                <Image
                  src="/images/money-donation/sahas-logo-transparent.webp"
                  alt=""
                  width={20}
                  height={20}
                  className="object-contain"
                />
                Make a Contribution
              </div>
              {/* clamp() rather than a 28px → 34px step: a px size ignores the
                  reader's browser font-size setting entirely, and the rem term
                  here means the heading grows with it as well as with the
                  viewport. Same endpoints as before (1.5rem = 28px-ish floor,
                  2.125rem = 34px ceiling). */}
              <h2 className="text-[clamp(1.5rem,1.15rem+1.5vw,2.125rem)] font-extrabold leading-[1.1] tracking-tight text-foreground text-pretty">
                Help Sahas help others.
              </h2>
              <p className="max-w-xl text-sm leading-relaxed text-stone-600 dark:text-stone-300">
                Your money goes to school, health and family support run by Sahas
                Charitable Trust.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 lg:pb-1">
              <div className={trustPill}>
                <ShieldCheck className="size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <span className="text-[0.8125rem] font-bold text-foreground">
                  Registered charity &middot; 80G tax saving
                </span>
              </div>
            </div>
          </motion.div>

          {/* ── The contribution console ─────────────────────────────────────
              One card: the three choices on the left, a live receipt on the
              right. The <form> is the grid itself, because the fields and the
              submit button live in different columns. */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, type: 'spring', bounce: 0.28 }}
          >
            <form
              onSubmit={handleSubmit}
              // No `overflow-hidden` here, deliberately: it would clip the
              // rounded corners neatly but it also breaks `position: sticky` on
              // everything inside, and the receipt needs to stick. The corners
              // are rounded on the panels themselves instead.
              className="grid grid-cols-1 rounded-3xl border border-amber-200/80 bg-[#fffdfa] shadow-[0_8px_35px_rgba(217,119,6,0.12)] dark:border-amber-800/50 dark:bg-[#23120a] lg:grid-cols-[1.5fr_1fr]"
            >
              {/* LEFT — the choices */}
              <div className="flex flex-col gap-4 p-5 sm:p-6">

                <div className={styles.mobileChoices}>
                  <div className={styles.amountSection}>
                    <p className={styles.eyebrow}>Your gift to</p>
                    <h3 className={styles.recipient}>Sahas Charitable Trust</h3>
                    <label htmlFor="mobileDonationAmount" className={styles.amountLabel}>Your donation</label>
                    <div className={styles.amountEntry}>
                      <span aria-hidden="true">₹</span>
                      <input
                        id="mobileDonationAmount"
                        type="text"
                        inputMode="numeric"
                        aria-label="Donation amount in rupees"
                        aria-describedby="mobileDonationHint"
                        value={isCustom ? customAmount : amount}
                        onChange={handleCustomAmountChange}
                        maxLength={7}
                      />
                    </div>
                    <p id="mobileDonationHint" className={styles.hint}>Tap the amount to enter your own</p>
                    <div className={styles.presets} role="group" aria-label="Donation amounts">
                      {PRESET_AMOUNTS.map((value) => (
                        <button key={value} type="button" aria-pressed={donation === value} onClick={() => handleAmountClick(value)}>
                          ₹{money(value)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5 rounded-2xl border-[1.5px] border-dashed border-amber-300/80 bg-amber-50/60 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/30">
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-foreground"><HeartHandshake className="size-[18px] text-amber-600" aria-hidden="true" />Support CauseKind <small className="font-medium text-stone-500">(optional)</small></span>
                      <GlideSelect className="flex-none" ariaLabel="Support CauseKind" align="right" value={tipPick} onChange={onTipPick} options={tipOptions}
                        triggerClassName="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-[1.5px] border-amber-300 bg-white px-3 text-sm font-extrabold text-amber-700 cursor-pointer dark:bg-[#221008]" />
                    </div>
                    <p className="m-0 text-xs text-stone-600 dark:text-stone-300">We take nothing from your donation. You choose if you want to support CauseKind.</p>
                    {tipPick === 'other' && (
                      <div className="flex min-h-[46px] items-center gap-2 rounded-xl border-[1.5px] border-amber-300 bg-white px-3 focus-within:border-amber-600 dark:bg-[#221008]">
                        <span aria-hidden="true" className="font-bold text-stone-500">₹</span>
                        <input id="mobileSupportAmount" type="text" inputMode="numeric" aria-label="Support for CauseKind, in rupees" value={tipText} onChange={(e) => onTipType(e.target.value)}
                          className="min-w-0 flex-1 border-0 bg-transparent font-bold outline-none" />
                        <span aria-hidden="true" className="text-xs text-stone-500">Max ₹{money(donation)}</span>
                      </div>
                    )}
                  </div>
                  <div className={styles.mobileTotal} aria-live="polite" aria-atomic="true">
                    <div><strong>Total amount</strong><small>{tip > 0 ? `₹${money(donation)} donation + ₹${money(tip)} support` : 'No platform support added'}</small></div>
                    <output>₹{money(total)}</output>
                  </div>
                </div>

                <div className="hidden flex-col gap-4 md:flex">

                {/* Step 1 — amount.
                    The Custom control shares the preset row as a fifth cell and
                    SWAPS IN PLACE into an input when chosen, rather than sitting
                    on a second row with a permanently-visible field. That is one
                    whole 44px row plus its gap saved, and the block never changes
                    height when the donor switches to a custom amount. */}
                <div className="flex flex-col gap-3">
                  <StepLabel n={1} title="Choose your donation" hint="to Sahas Charitable Trust" />

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {PRESET_AMOUNTS.map((amt) => (
                      <motion.button
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        key={amt}
                        type="button"
                        aria-pressed={!isCustom && amount === amt}
                        onClick={() => handleAmountClick(amt)}
                        className={chipClasses(!isCustom && amount === amt)}
                      >
                        ₹{money(amt)}
                      </motion.button>
                    ))}

                    {isCustom ? (
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-amber-700 dark:text-amber-300">
                          ₹
                        </span>
                        <label htmlFor="customAmount" className="sr-only">
                          Custom donation amount in rupees
                        </label>
                        <input
                          id="customAmount"
                          type="text"
                          inputMode="numeric"
                          value={customAmount}
                          onChange={handleCustomAmountChange}
                          maxLength={7}
                          placeholder="Amount"
                          className="h-11 w-full rounded-xl border border-amber-500 bg-[#fffdfa] pl-6 pr-2 text-sm font-bold tabular-nums text-foreground shadow-xs outline-none ring-2 ring-amber-400/40 placeholder:font-semibold placeholder:text-stone-400 dark:bg-[#221008] dark:placeholder:text-stone-500"
                        />
                      </div>
                    ) : (
                      <motion.button
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        type="button"
                        aria-pressed={false}
                        onClick={() => {
                          setIsCustom(true);
                          setAmount('');
                        }}
                        className={chipClasses(false)}
                      >
                        Custom
                      </motion.button>
                    )}
                  </div>
                </div>

                <hr className="border-amber-200/60 dark:border-amber-900/40" />

                {/* Step 2 — the tip.
                    Placed here, between the amount and the details, rather than
                    beside the total. A charge that appears at the end of a form
                    reads as a surprise fee however it is worded. */}
                <div className="flex flex-col gap-3">
                  <StepLabel n={2} title="Support the platform" hint="optional" />
                  {/* One line, not a paragraph. The reason to tip still has to be
                      stated — it is the whole ask — but at three lines it cost
                      more vertical space than the chips it was introducing. */}
                  <p className="text-xs leading-relaxed text-stone-600 dark:text-stone-300">
                    We take nothing from your donation. This small extra keeps CauseKind running.
                  </p>
                  {/* Same shape as step 1: the custom control is the last cell
                      of the SAME row and swaps in place, so adding it costs no
                      height and the block does not jump when it is chosen. */}
                  <div className="flex flex-wrap items-center gap-3">
                    <GlideSelect className="flex-none" ariaLabel="Support CauseKind" value={tipPick} onChange={onTipPick} options={tipOptions}
                      triggerClassName="inline-flex h-11 min-w-[11rem] items-center justify-between gap-2 rounded-xl border-[1.5px] border-amber-300 bg-white px-4 text-sm font-extrabold text-amber-700 cursor-pointer shadow-xs dark:bg-[#221008]" />
                    {tipPick === 'other' && (
                      <div className="flex h-11 min-w-[12rem] flex-1 items-center gap-2 rounded-xl border-[1.5px] border-amber-400 bg-white px-3 ring-2 ring-amber-400/30 dark:bg-[#221008]">
                        <span aria-hidden="true" className="text-sm font-bold text-amber-700 dark:text-amber-300">₹</span>
                        <label htmlFor="customTip" className="sr-only">Support for CauseKind, in rupees</label>
                        <input id="customTip" type="text" inputMode="numeric" value={tipText} onChange={(e) => onTipType(e.target.value)}
                          className="min-w-0 flex-1 border-0 bg-transparent text-sm font-bold tabular-nums outline-none" />
                        <span aria-hidden="true" className="whitespace-nowrap text-xs text-stone-500">Max ₹{money(donation)}</span>
                      </div>
                    )}
                  </div>
                </div>

                <hr className="border-amber-200/60 dark:border-amber-900/40" />

                </div>

                {/* Step 3 — details */}
                <div className="flex flex-col gap-3">
                  <StepLabel n={3} title="Your details" />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="fullName" className="text-[0.6875rem] font-bold text-stone-600 dark:text-stone-300">
                        Full name
                      </label>
                      <input
                        type="text"
                        id="fullName"
                        name="fullName"
                        required
                        value={formData.fullName}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          const invalidMatches = val.match(/[^A-Z\s.'-]/g);
                          if (invalidMatches && invalidMatches.length > 0) {
                            const uniqueInvalid = Array.from(new Set(invalidMatches)).join(' ');
                            toast.error(`Special characters or numbers are not allowed: ${uniqueInvalid}`, { id: 'name-char-error' });
                          }
                          setFormData({ ...formData, fullName: val.replace(/[^A-Z\s.'-]/g, '') });
                        }}
                        className={inputClasses}
                        placeholder="Enter your full name"
                      />
                    </div>
                    {/* Guests only — see the useAuth comment at the top of the
                        component for why a signed-in donor is never asked. */}
                    {!user && (
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="email" className="text-[0.6875rem] font-bold text-stone-600 dark:text-stone-300">
                          Email address
                        </label>
                        <input
                          type="email"
                          id="email"
                          name="email"
                          required
                          value={formData.email}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              email: e.target.value.toLowerCase().replace(/\s/g, ''),
                            })
                          }
                          className={inputClasses}
                          placeholder="Enter your email address"
                        />
                      </div>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="mobileNumber" className="text-[0.6875rem] font-bold text-stone-600 dark:text-stone-300">
                        Mobile number
                      </label>
                      {/* `min-w-0` on the input is load-bearing, same reason the
                          registration form carries it: a flex item defaults to
                          min-width:auto and an <input> has an implicit size=20,
                          so flex-1 can grow it but never shrink it, and the row
                          overflows its column. */}
                      <div className="flex gap-2">
                        <div className="ck-dial w-[84px] shrink-0">
                          <SearchableSelect
                            options={dialCodes}
                            value={dialCountry}
                            onChange={setDialCountry}
                            placeholder="+–"
                            searchPlaceholder="Search country"
                            renderSelectedLabel={(opt) => getDialCode(opt.value, dialCodes)}
                          />
                        </div>
                        <input
                          type="tel"
                          inputMode="numeric"
                          id="mobileNumber"
                          name="mobileNumber"
                          required
                          value={formData.mobileNumber}
                          maxLength={maxPhoneLength}
                          autoComplete="tel"
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              // Digits only, bounded by the selected country's
                              // national-number length — the dial code is held
                              // separately and prepended at submit.
                              mobileNumber: e.target.value.replace(/\D/g, '').slice(0, maxPhoneLength),
                            })
                          }
                          className={`${inputClasses} flex-1 min-w-0`}
                          placeholder="Enter your mobile number"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="panNumber" className="text-[0.6875rem] font-bold text-stone-600 dark:text-stone-300">
                        PAN
                      </label>
                      <input
                        type="text"
                        id="panNumber"
                        name="panNumber"
                        required
                        value={formData.panNumber}
                        onChange={(e) =>
                          setFormData({ ...formData, panNumber: e.target.value.toUpperCase() })
                        }
                        className={inputClasses}
                        placeholder="Enter your 10-character PAN"
                        maxLength={10}
                      />
                    </div>
                    {/* Spans both columns so it costs exactly one grid row. */}
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                      <label htmlFor="address" className="text-[0.6875rem] font-bold text-stone-600 dark:text-stone-300">
                        Address
                      </label>
                      <input
                        type="text"
                        id="address"
                        name="address"
                        required
                        value={formData.address}
                        onChange={handleChange}
                        className={inputClasses}
                        placeholder="Enter your address — flat, street, city, PIN"
                        maxLength={300}
                        autoComplete="street-address"
                      />
                    </div>
                    <label htmlFor="anonymous" className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground sm:col-span-2">
                      <input id="anonymous" type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} className="size-5 shrink-0 accent-amber-700" />
                      Don&apos;t display my name publicly
                    </label>
                    <label htmlFor="wants80g" className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground sm:col-span-2">
                      <input id="wants80g" type="checkbox" checked={wants80g} disabled={auto80g} onChange={(e) => setWants80g(e.target.checked)} className="size-5 shrink-0 accent-amber-700" />
                      I want an 80G tax receipt
                    </label>
                    <p className="m-0 text-xs text-stone-500 sm:col-span-2 dark:text-stone-400">
                      {auto80g ? AUTO_80G_NOTE : "Everyone gets a thank-you certificate by email. The 80G tax receipt is sent only if you tick this."}
                    </p>
                  </div>
                </div>
              </div>

              {/* RIGHT — the receipt.
                  Donation and tip stay on separate lines so "all of it reaches
                  Sahas" is literally true and visible at the moment of paying.
                  The dashed edge is the tear line of a paper receipt. */}
              <div className="rounded-b-3xl border-t-2 border-dashed border-amber-600/30 bg-amber-50/90 p-5 dark:border-amber-700/40 dark:bg-amber-950/40 sm:p-6 lg:rounded-bl-none lg:rounded-r-3xl lg:border-l-2 lg:border-t-0">
                {/* Sticky so the running total stays in view while the donor
                    works down the form — which is also why the CTA no longer
                    needs a spacer pinning it to the bottom of a much taller
                    column, where it left an obvious dead gap. */}
                <div className="flex flex-col gap-4 lg:sticky lg:top-24">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[0.6875rem] font-black uppercase tracking-[0.1em] text-amber-800 dark:text-amber-300">
                    Your contribution
                  </span>
                  <Receipt className="size-[18px] text-amber-600 dark:text-amber-400" aria-hidden="true" />
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[0.8125rem] font-semibold text-stone-600 dark:text-stone-300">
                      Donation to Sahas
                    </span>
                    <span className="text-[0.9375rem] font-bold tabular-nums text-foreground">
                      ₹{money(donation)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[0.8125rem] font-semibold text-stone-600 dark:text-stone-300">
                      Support for CauseKind
                    </span>
                    <span className="text-[0.9375rem] font-bold tabular-nums text-foreground">
                      ₹{money(tip)}
                    </span>
                  </div>
                </div>

                <hr className="border-amber-600/25 dark:border-amber-700/40" />

                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-black text-amber-950 dark:text-amber-100">
                    Total today
                  </span>
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums text-amber-700 dark:text-amber-300">
                    ₹{money(total)}
                  </span>
                </div>

                <div className="flex gap-2.5 rounded-xl border border-amber-300/55 bg-[#fffdfa]/90 p-3.5 dark:border-amber-700/50 dark:bg-[#23120a]/80">
                  <Check className="mt-px size-4 shrink-0 text-green-700 dark:text-green-500" aria-hidden="true" />
                  <p className="text-xs leading-relaxed text-stone-700 dark:text-stone-300">
                    All <span className="font-bold tabular-nums text-foreground">₹{money(donation)}</span>{' '}
                    goes to Sahas. CauseKind keeps nothing from it, only the extra you choose to add.
                  </p>
                </div>

                {!user && <WhatsAppUpdatesTick checked={whatsappUpdates} onChange={setWhatsappUpdates}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground" inputClassName="size-5 shrink-0 accent-amber-700" />}
                <motion.div whileHover={{ scale: 1.015, y: -2 }} whileTap={{ scale: 0.98 }}>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#ea580c] via-[#d97706] to-[#ea580c] px-8 py-3.5 text-[0.9375rem] font-extrabold text-white shadow-[0_0_25px_rgba(234,88,12,0.35)] transition-all duration-200 ease-out hover:from-[#c2410c] hover:to-[#b45309] hover:shadow-[0_0_35px_rgba(217,119,6,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? (
                      'Opening secure checkout…'
                    ) : (
                      <>
                        Proceed to donate
                        <ArrowRight className="size-[17px]" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </motion.div>

                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-stone-500 dark:text-stone-400">
                    <Lock className="size-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>Secure payment · UPI · Cards · Net Banking</span>
                  </div>
                  <p className="text-center text-[0.6875rem] leading-snug text-stone-400 dark:text-stone-500">
                    No money is taken on this page. Next, you will go to a safe payment page.
                  </p>
                </div>
                </div>
              </div>
            </form>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
