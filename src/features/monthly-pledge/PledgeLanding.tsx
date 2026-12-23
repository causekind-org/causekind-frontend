"use client";

import { useState } from "react";
import { ArrowDown, ArrowRight, BellRing, CalendarHeart, HandCoins, PauseCircle, Receipt, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { CampaignPhoto } from "./CampaignPhoto";
import { CAUSES, DEFAULT_AMOUNT, PRESETS, checkoutHref, inr, type CauseSlug, type PledgeCause } from "./causes";
import { storyFor } from "./causeStories";
import { FIELD_STRIP } from "./fieldPhotos";
import { campaignFor, causeMission, fmtDay, fundedCampaign, heroCauses, shortInr, updatesOf } from "./missionData";
import { AmountPicker, Faqs, YearChart, YearLine } from "./PledgeParts";
import { useMonthlyCampaigns, type MonthlyCampaigns } from "./useMonthlyCampaigns";
import m from "./mp.module.css";
import p from "./pledgeSite.module.css";

const HERO = "/images/monthly-pledge/hero-mother-son.webp";

const FAQS = [
  { q: "Can I pause or stop?", a: "Yes, anytime. Use the private link in your email, or My monthly giving when you are signed in. Payments already made are not refunded." },
  { q: "How is the money taken each month?", a: "You approve autopay once, through Razorpay. After that the same amount is taken each month until you pause or stop it." },
  { q: "Do I get a receipt?", a: "Yes, one by email for every payment received, with 80G if you ask for it." },
  { q: "Where does my money go?", a: "To a live campaign run by Sahas Charitable Trust on CauseKind. You see its name before you pay. Optional support to CauseKind is separate." },
  { q: "What if a cause has no campaign of its own?", a: "Your pledge then goes to another open campaign, and the page tells you which one before you pay." },
];

/** /monthly-pledge — photo hero with the pledge card, the eight missions, the year chart, field photos, questions. */
export function PledgeLanding() {
  const state = useMonthlyCampaigns();
  const data = state.status === "ready" ? state.data : null;
  // Until the visitor picks, follow the first cause that has a campaign of its own.
  const [picked, setSlug] = useState<CauseSlug | null>(null);
  const [amount, setAmount] = useState<number | null>(DEFAULT_AMOUNT);
  const [year, setYear] = useState<number>(PRESETS[0]);
  const slug = picked ?? heroCauses(data)[0].slug;
  const cause = CAUSES.find((c) => c.slug === slug) ?? CAUSES[0];
  const mission = data ? causeMission(cause.slug, data) : null;
  const campaign = mission ? campaignFor(mission.campaigns, amount) : null;
  const closed = state.status === "ready" && !campaign;
  const news = data ? Object.values(data.details).flatMap((d) => updatesOf(d).map((u) => ({ ...u, campaign: d.card.title })))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, 3) : [];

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
            <a href="#missions" className={p.heroLink}><LandingText>See all eight missions</LandingText><ArrowDown size={18} aria-hidden="true" /></a>
          </div>

          <div className={p.card} id="pledge">
            <label className={p.causePick}>
              {/* eslint-disable-next-line @next/next/no-img-element -- cause thumbnail */}
              {cause.image && <img key={cause.slug} src={cause.image} alt="" />}
              <span>
                <small><LandingText>I want to support</LandingText></small>
                <select value={cause.slug} onChange={(e) => setSlug(e.target.value as CauseSlug)}>
                  {CAUSES.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
                </select>
              </span>
            </label>
            <AmountPicker amount={amount} onChange={setAmount} />
            <YearLine amount={amount} />
            {closed || amount === null ? (
              <span className={m.cta} aria-disabled="true"><LandingText>{closed ? "Monthly giving is not open right now" : "Choose an amount"}</LandingText></span>
            ) : (
              <Link href={checkoutHref(cause.slug, amount)} className={m.cta}><span><LandingText>Pledge</LandingText> {inr(amount)} <LandingText>a month</LandingText></span></Link>
            )}
            <p className={p.goes} aria-live="polite">
              {state.status === "loading" ? <LandingText>Finding the live campaign…</LandingText>
                : state.status === "error" ? <LandingText>Live campaign details did not load. You will see the campaign before you pay.</LandingText>
                : campaign ? <><LandingText>Goes to</LandingText> <b><LandingText>{campaign.title.replace(/\s+/g, " ")}</LandingText></b></>
                : <LandingText>Nothing would be charged. Please check back soon.</LandingText>}
            </p>
          </div>
        </div>
      </section>

      <ul className={p.trust} aria-label="What you can count on">
        <li><ShieldCheck size={20} aria-hidden="true" /><LandingText>Verified campaigns</LandingText></li>
        <li><Receipt size={20} aria-hidden="true" /><LandingText>Receipt for every payment</LandingText></li>
        <li><HandCoins size={20} aria-hidden="true" /><LandingText>80G if you ask for it</LandingText></li>
        <li><PauseCircle size={20} aria-hidden="true" /><LandingText>Pause or stop anytime</LandingText></li>
      </ul>

      <section id="missions" className={`${p.wrap} ${p.section} ${p.missionsTop}`} aria-labelledby="mp-missions">
        <div className={p.head}>
          <h2 id="mp-missions"><LandingText>Eight missions. Choose the one you cannot forget.</LandingText></h2>
        </div>
        <div className={p.missions}>
          {CAUSES.map((c) => <MissionCard key={c.slug} cause={c} data={data} />)}
        </div>
        {state.status === "error" && <p className={m.err} role="alert"><LandingText>We could not load the live campaign figures. Please refresh to try again.</LandingText></p>}
      </section>

      <section className={p.year} aria-labelledby="mp-year">
        <div className={p.yearIn}>
          <div className={p.yearText}>
            <h2 id="mp-year"><LandingText>Small each month. Look at it after twelve.</LandingText></h2>
            <p><LandingText>One gift helps for a day. The same gift, repeated, is something a programme can plan around.</LandingText></p>
            <div className={p.yearPick} role="group" aria-label="Monthly amount">
              {PRESETS.map((v) => <button key={v} type="button" aria-pressed={v === year} onClick={() => setYear(v)}>{inr(v)}</button>)}
            </div>
          </div>
          <YearChart amount={year} />
        </div>
      </section>

      <section className={`${p.wrap} ${p.section} ${p.how}`} aria-labelledby="mp-how">
        <h2 id="mp-how"><LandingText>Set it once. Stay part of it.</LandingText></h2>
        <ol>
          <li><span aria-hidden="true"><HandCoins size={26} /></span><b><LandingText>Choose a mission</LandingText></b><p><LandingText>Pick a cause and an amount that feels easy to keep.</LandingText></p></li>
          <li><span aria-hidden="true"><CalendarHeart size={26} /></span><b><LandingText>Approve autopay</LandingText></b><p><LandingText>One approval through Razorpay. After that it runs each month until you pause or stop it.</LandingText></p></li>
          <li><span aria-hidden="true"><BellRing size={26} /></span><b><LandingText>Follow it</LandingText></b><p><LandingText>A receipt for every payment, and the campaign&apos;s own updates in one place.</LandingText></p></li>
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
            {news.map((u) => <li key={u.id}><time dateTime={u.publishedAt ?? undefined}>{fmtDay(u.publishedAt)}</time><b><LandingText>{u.title}</LandingText></b><span>{u.campaign}</span></li>)}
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

/** One mission: its photo, its line, and only the progress that is really its own. */
export function MissionCard({ cause, data }: { cause: PledgeCause; data: MonthlyCampaigns | null }) {
  const x = data ? causeMission(cause.slug, data) : null;
  const done = data && x?.fallback ? fundedCampaign(cause.slug, data) : null;
  return (
    <Link href={`/monthly-pledge/${cause.slug}`} className={p.mission}>
      {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
      {cause.image && <img src={cause.image} alt="" loading="lazy" />}
      <span className={p.missionShade} aria-hidden="true" />
      <span className={p.missionBody}>
        <b><LandingText>{cause.title}</LandingText></b>
        <span className={p.missionLine}><LandingText>{storyFor(cause.slug).headline}</LandingText></span>
        {x?.pct != null && <span className={p.track} aria-hidden="true"><i style={{ width: `${Math.max(x.pct, 2)}%` }} /></span>}
        <span className={p.missionFoot}>
          <span>{x?.pct != null ? <>{shortInr(x.raised ?? 0)} <LandingText>raised of</LandingText> {shortInr(x.target ?? 0)}</>
            : done ? <LandingText>Last goal reached</LandingText>
            : x?.fallback ? <LandingText>Supports our open campaigns</LandingText>
            : <LandingText>Give monthly</LandingText>}</span>
          <ArrowRight size={20} aria-hidden="true" />
        </span>
      </span>
    </Link>
  );
}
