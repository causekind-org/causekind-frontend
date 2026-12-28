"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BadgeCheck, BellRing, HeartHandshake, Lock } from "lucide-react";
import { GlideSelect } from "@/components/ui/glide-select";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";
import { PRESETS, amountProblem, checkoutHref, inr, parseAmount } from "./causes";
import { firstAmount, liveOnly } from "./missionData";
import { useMonthlyMissions } from "./useMonthlyMissions";
import s from "./pledge.module.css";
import { StayPrompt } from "./StayPrompt";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Section 1: the photo and the two-field pledge form. Personal details are asked on the next step. */
export function PledgeHero() {
  const router = useRouter();
  const reduced = !!useReducedMotion();
  const { status, missions: all } = useMonthlyMissions();
  // Only what an admin has made live (owner, 2026-12-24). Undefined while loading, and when nothing is live.
  const missions = liveOnly(all);
  // Until the visitor picks: the first mission and its own suggested amount.
  const [picked, setCause] = useState<string | null>(null);
  const [typed, setText] = useState<string | null>(null);
  const mission = missions.find((x) => x.slug === picked) ?? missions.at(0);
  const amounts = mission?.amounts ?? PRESETS;
  const text = typed ?? String(firstAmount([...amounts]));
  const [tried, setTried] = useState(false);
  const causeLabel = useLandingTranslation("Select a cause");
  const otherLabel = useLandingTranslation("Other amount");

  const amount = parseAmount(text);
  const problem = amountProblem(amount);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (problem || !mission) return;
    router.push(checkoutHref(mission.slug, amount));
  }

  const rise = (i: number) => (reduced ? {} : { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.7, delay: 0.1 + i * 0.08, ease: EASE } });

  // Leaving the pledge page asks first, every time (owner, 2026-12-15), as on the checkout:
  // browser back or any link off it (navbar, logo, footer). Links that stay in the monthly
  // pledge (its own sections, the checkout) and Continue are never stopped.
  const [leave, setLeave] = useState<null | (() => void)>(null);
  const leaving = useRef(false);
  const guarded = useRef(false);
  const canGive = !!mission;
  useEffect(() => {
    if (!canGive) return; // Nothing to pledge to, so nothing to stay for.
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    const onPop = () => {
      if (leaving.current) return;
      guarded.current = false;
      setLeave(() => () => { leaving.current = true; history.back(); });
    };
    const onClick = (e: MouseEvent) => {
      if (leaving.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin && /\/monthly-pledge(\/|$)/.test(url.pathname)) return;
      e.preventDefault();
      e.stopPropagation();
      setLeave(() => () => {
        leaving.current = true;
        if (url.origin === location.origin) router.push(url.pathname + url.search + url.hash);
        else location.href = url.href;
      });
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("click", onClick, true);
    return () => { window.removeEventListener("popstate", onPop); document.removeEventListener("click", onClick, true); };
  }, [router, canGive]);
  const stay = () => {
    if (!guarded.current) { history.pushState(history.state, ""); guarded.current = true; }
    setLeave(null);
  };

  return (
    <section className={s.hero} aria-labelledby="pledge-h" id="pledge">
      <StayPrompt open={leave !== null} amount={amount} causeTitle={mission?.title ?? ""} why={mission?.whyMonthly ?? ""} onStay={stay} onLeave={() => { const go = leave; setLeave(null); go?.(); }} />
      <motion.figure className={s.photo} {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.9, ease: EASE } })}>
        <Image src="/images/monthly-pledge/hero-mother-son.webp" alt="A mother smiling at her son in his school uniform" fill priority sizes="100vw" />
      </motion.figure>

      <div className={s.panel}>
        <motion.h1 id="pledge-h" {...rise(0)}>
          <span><LandingText>Make an impact</LandingText></span>
          <span className={s.accent}>
            <span className={s.underline}>
              <LandingText>every month</LandingText>
              <svg viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 9 C 50 2, 120 2, 198 7" /></svg>
            </span>
          </span>
        </motion.h1>
        <motion.p className={s.lead} {...rise(1)}>
          <LandingText>A small, steady gift lets an NGO plan ahead: a child stays in school, a family eats every week, care doesn&apos;t stop halfway.</LandingText>
        </motion.p>
        <motion.ul className={s.trust} {...rise(2)}>
          <li><span className={s.trustIcon}><BadgeCheck size={20} aria-hidden="true" /></span><LandingText>Verified NGOs</LandingText></li>
          <li><span className={s.trustIcon}><HeartHandshake size={20} aria-hidden="true" /></span><LandingText>Continued impact</LandingText></li>
          <li><span className={s.trustIcon}><BellRing size={20} aria-hidden="true" /></span><LandingText>Regular updates</LandingText></li>
        </motion.ul>

        {!mission && status !== "loading" ? (
          <div className={s.form}>
            <div className={s.notice} role="status">
              <b><LandingText>{status === "error" ? "We could not load the causes." : "Monthly pledges are not open right now."}</LandingText></b>
              <p style={{ margin: "6px 0 0" }}><LandingText>{status === "error" ? "Please refresh the page to try again." : "Please check back later."}</LandingText></p>
            </div>
          </div>
        ) : (
        <motion.form className={s.form} onSubmit={submit} noValidate {...rise(3)}>
          <div>
            <span className={s.label} id="pledge-cause-l"><LandingText>Select a cause</LandingText></span>
            {mission
              ? <GlideSelect className={s.selectRoot} triggerClassName={s.selectTrigger} ariaLabel={causeLabel}
                  value={mission.slug} onChange={setCause}
                  options={missions.map((c) => ({ value: c.slug, label: c.title }))} />
              : <span className={s.selectTrigger} style={{ cursor: "default" }} aria-busy="true"><LandingText>Loading causes…</LandingText></span>}
          </div>

          <div>
            <span className={s.label}><LandingText>Monthly amount</LandingText></span>
            <div className={s.presets}>
              {amounts.map((v) => (
                <button key={v} type="button" className={s.preset} aria-pressed={amount === v} onClick={() => setText(String(v))}>
                  {amount === v && <motion.span layoutId="pledge-preset" className={s.presetOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  {v === 3000 && <span className={s.presetTag}><LandingText>Most impactful</LandingText></span>}
                  {inr(v)}<small>/<LandingText>month</LandingText></small>
                </button>
              ))}
            </div>
            <label className={s.custom}>
              <span aria-hidden="true">₹</span>
              <input inputMode="numeric" maxLength={6} placeholder={otherLabel} aria-label={otherLabel}
                value={text}
                aria-invalid={(tried || text !== "") && !!problem} aria-describedby="pledge-amount-err"
                onChange={(e) => setText(e.target.value.replace(/\D/g, ""))} />
              <span aria-hidden="true">/ <LandingText>month</LandingText></span>
            </label>
            <p id="pledge-amount-err" className={s.error} role="alert">
              {problem && (tried || text !== "") && <LandingText>{problem}</LandingText>}
            </p>
          </div>

          <div>
            <button type="submit" className={s.solid} disabled={!mission}>
              <LandingText>Donate monthly</LandingText>{amount && !problem ? <> · {inr(amount)}</> : null}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
            <p className={s.fine}><Lock size={13} aria-hidden="true" /><LandingText>Secure Razorpay autopay. Pause or stop any time.</LandingText></p>
          </div>
        </motion.form>
        )}
      </div>
    </section>
  );
}
