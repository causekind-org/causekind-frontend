"use client";

import { useState } from "react";
import { ArrowDown, ArrowRight, BellRing, CalendarHeart, HandCoins, PauseCircle, Receipt, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { CampaignPhoto } from "./CampaignPhoto";
import { DEFAULT_AMOUNT, checkoutHref, inr } from "./causes";
import { FIELD_STRIP } from "./fieldPhotos";
import { fmtDay, liveOnly } from "./missionData";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { AmountPicker, Faqs, YearLine } from "./PledgeParts";
import { MonthlyMissions, WhyMonthly } from "./PledgeSections";
import { useMonthlyMissions } from "./useMonthlyMissions";
import m from "./mp.module.css";
import p from "./pledgeSite.module.css";

const HERO = "/images/monthly-pledge/hero-mother-son.webp";

const FAQS = [
  { q: "Can I pause or stop?", a: "Yes, anytime. Use the private link in your email, or My monthly giving when you are signed in. Payments already made are not refunded." },
  { q: "How is the money taken each month?", a: "You approve autopay once, through Razorpay. After that the same amount is taken each month until you pause or stop it." },
  { q: "Do I get a receipt?", a: "Yes, one by email for every payment received, with 80G if you ask for it." },
  { q: "Where does my money go?", a: "To the mission you pick, run by Sahas Charitable Trust on CauseKind. A 5% platform fee is deducted from your donation. Optional support to CauseKind is separate." },
];

/** /monthly-pledge — photo hero with the pledge card, the eight missions, the year chart, field photos, questions. */
export function PledgeLanding() {
  const { status, missions: all } = useMonthlyMissions();
  const missions = liveOnly(all);
  // Until the visitor picks: the first live mission.
  const [picked, setSlug] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(DEFAULT_AMOUNT);
  const mission = missions.find((x) => x.slug === picked) ?? missions[0];
  const news = missions.flatMap((x) => x.updates.map((u) => ({ ...u, mission: x.title })))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, 3);

  if (!mission) return null;
  return (
    <div className={`${m.root} ${p.page}`}>
      <section className={p.hero} aria-labelledby="mp-h1">
        {/* eslint-disable-next-line @next/next/no-img-element -- static hero photo */}
        <img className={p.heroImg} src={HERO} alt="" fetchPriority="high" />
        <div className={p.heroShade} aria-hidden="true" />
        <div className={p.heroIn}>
          <div className={p.heroText}>
            <h1 id="mp-h1"><LandingText>Be there for them, every month.</LandingText></h1>
            <p><LandingText>Pick a cause, set an amount once, and follow what happens next.</LandingText></p>
            <a href="#missions" className={p.heroLink}><LandingText>See all missions</LandingText><ArrowDown size={18} aria-hidden="true" /></a>
          </div>

          <div className={p.card} id="pledge">
            <label className={p.causePick}>
              {/* eslint-disable-next-line @next/next/no-img-element -- cause thumbnail */}
              {mission.image && <img key={mission.slug} src={resolveMediaUrl(mission.image) ?? undefined} alt="" />}
              <span>
                <small><LandingText>I want to support</LandingText></small>
                <select value={mission.slug} onChange={(e) => setSlug(e.target.value)}>
                  {missions.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
                </select>
              </span>
            </label>
            <AmountPicker amount={amount} presets={mission.amounts} onChange={setAmount} />
            <YearLine amount={amount} />
            {amount === null ? (
              <span className={m.cta} aria-disabled="true"><LandingText>Choose an amount</LandingText></span>
            ) : (
              <Link href={checkoutHref(mission.slug, amount)} className={m.cta}><span><LandingText>Pledge</LandingText> {inr(amount)} <LandingText>a month</LandingText></span></Link>
            )}
            <p className={p.goes} aria-live="polite">
              <LandingText>Run by Sahas Charitable Trust, with updates on the mission&apos;s page.</LandingText>
            </p>
          </div>
        </div>
      </section>

      <ul className={p.trust} aria-label="What you can count on">
        <li><ShieldCheck size={20} aria-hidden="true" /><LandingText>Run by a registered charity</LandingText></li>
        <li><Receipt size={20} aria-hidden="true" /><LandingText>Receipt for every payment</LandingText></li>
        <li><HandCoins size={20} aria-hidden="true" /><LandingText>80G if you ask for it</LandingText></li>
        <li><PauseCircle size={20} aria-hidden="true" /><LandingText>Pause or stop anytime</LandingText></li>
      </ul>

      <div id="missions" className={p.missionsTop}>
        <MonthlyMissions />
        {status === "error" && <p className={m.err} role="alert"><LandingText>We could not load the missions. Please refresh to try again.</LandingText></p>}
      </div>

      <WhyMonthly />

      <section className={`${p.wrap} ${p.section} ${p.how}`} aria-labelledby="mp-how">
        <h2 id="mp-how"><LandingText>Set it once. Stay part of it.</LandingText></h2>
        <ol>
          <li><span aria-hidden="true"><HandCoins size={26} /></span><b><LandingText>Choose a mission</LandingText></b><p><LandingText>Pick a cause and an amount that feels easy to keep.</LandingText></p></li>
          <li><span aria-hidden="true"><CalendarHeart size={26} /></span><b><LandingText>Approve autopay</LandingText></b><p><LandingText>One approval through Razorpay. After that it runs each month until you pause or stop it.</LandingText></p></li>
          <li><span aria-hidden="true"><BellRing size={26} /></span><b><LandingText>Follow it</LandingText></b><p><LandingText>A receipt for every payment, and the mission&apos;s own updates in one place.</LandingText></p></li>
        </ol>
        <Link href="/monthly-giving" className={p.textLink}><LandingText>Already giving? See my monthly giving</LandingText><ArrowRight size={17} aria-hidden="true" /></Link>
      </section>

      <section className={p.field} aria-labelledby="mp-field">
        <h2 id="mp-field" className={p.wrap}><LandingText>This is what showing up looks like.</LandingText></h2>
        <div className={p.strip} tabIndex={0} role="group" aria-label="Photos from our work">
          {FIELD_STRIP.map((f) => (
            <figure key={f.src}>
              <CampaignPhoto src={f.src} alt={f.alt} lazy />
              <figcaption><LandingText>{f.caption}</LandingText></figcaption>
            </figure>
          ))}
        </div>
        {news.length > 0 && (
          <ul className={`${p.wrap} ${p.news}`}>
            {news.map((u) => <li key={u.id}><time dateTime={u.publishedAt ?? undefined}>{fmtDay(u.publishedAt)}</time><b><LandingText>{u.title}</LandingText></b><span>{u.mission}</span></li>)}
          </ul>
        )}
      </section>

      <section className={`${p.wrap} ${p.section} ${p.faqWrap}`} aria-labelledby="mp-faq">
        <h2 id="mp-faq"><LandingText>Good to know before you start</LandingText></h2>
        <Faqs items={FAQS} />
      </section>

      <section className={p.final} aria-labelledby="mp-final">
        <h2 id="mp-final"><LandingText>Someone&apos;s next month can start with you.</LandingText></h2>
        <a href="#pledge" className={p.finalCta}><LandingText>Start my monthly pledge</LandingText><ArrowRight size={20} aria-hidden="true" /></a>
      </section>
    </div>
  );
}
