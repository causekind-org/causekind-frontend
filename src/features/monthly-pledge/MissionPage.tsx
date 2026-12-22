"use client";

import { useState } from "react";
import { ArrowLeft, BookOpen, HandHeart, Heart, House, PauseCircle, Receipt, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { CAUSES, DEFAULT_AMOUNT, PRESETS, checkoutHref, inr, type CauseSlug } from "./causes";
import { campaignFor, causeMission, daysLeft, fmtDay, impactFor, shortInr, updatesOf } from "./missionData";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import m from "./mp.module.css";

const TILE_ICONS = [HandHeart, House, BookOpen];
/** Shown when the campaign has no FAQs of its own: only what the website really does. */
const FACTS = [
  { q: "Can I pause or stop?", a: "Anytime, from the private link in your email or from My monthly giving. Payments already made are not refunded." },
  { q: "Do I get a receipt?", a: "Yes, one by email for every payment received, with 80G if you ask for it." },
  { q: "Where does my money go?", a: "To this campaign, run by Sahas Charitable Trust on CauseKind. Your full donation goes to it; optional support to CauseKind is separate." },
];

/** /monthly-pledge/[cause] — the live campaign behind a cause, with the monthly pledge panel. */
export function MissionPage({ slug }: { slug: CauseSlug }) {
  const state = useMonthlyCampaigns();
  const [amount, setAmount] = useState<number>(DEFAULT_AMOUNT);
  const cause = CAUSES.find((c) => c.slug === slug) ?? CAUSES[0];
  const data = state.status === "ready" ? state.data : null;
  const mission = data ? causeMission(cause.slug, data) : null;
  const campaign = mission ? campaignFor(mission.campaigns, amount) : null;
  const detail = campaign && data ? data.details[campaign.slug] : null;
  // Same totals as the landing card: all of this cause's own campaigns. A fallback cause shows only the campaign it borrows.
  const own = mission && !mission.fallback;
  const raised = own ? mission.raised ?? campaign?.amountRaised ?? 0 : campaign?.amountRaised ?? 0;
  const goal = own ? mission.target : campaign?.targetAmount ?? null;
  const pct = goal ? Math.min(100, Math.round((raised / goal) * 100)) : null;
  const donorCount = own ? mission.donors : detail?.donors?.count ?? null;
  const left = daysLeft(campaign);
  const tiers = (detail?.page?.tiers ?? []).filter((t) => t.amount && t.text).slice(0, 3);
  const updates = updatesOf(detail).slice(0, 4);
  const gallery = (detail?.page?.gallery ?? []).filter((g) => g.url);
  const faqs = (detail?.page?.faqs ?? []).filter((f) => f.question && f.answer).map((f) => ({ q: f.question!, a: f.answer! }));
  const tier = impactFor(detail, amount);
  const cover = campaign?.imageUrl ?? cause.image;

  return (
    <div className={m.root}>
      <div className={m.nav}>
        <Link href="/monthly-pledge" style={{ fontSize: 14, fontWeight: 700, textDecoration: "none", display: "inline-flex", gap: 6, alignItems: "center" }}>
          <ArrowLeft size={16} aria-hidden="true" /><LandingText>All missions</LandingText>
        </Link>
      </div>

      <section className={m.mHero} aria-labelledby="ms-h1">
        {/* eslint-disable-next-line @next/next/no-img-element -- campaign cover or cause photo */}
        {cover && <img className={m.heroImg} src={cover} alt={campaign?.coverAltText ?? ""} />}
        <div className={m.scrimUp} aria-hidden="true" />
        <div className={m.mHeroText}>
          <span className={m.glass}><LandingText>{cause.title}</LandingText>{campaign?.city ? <> · {campaign.city}</> : null}</span>
          <h1 id="ms-h1">{campaign ? campaign.title : <LandingText>{cause.title}</LandingText>}</h1>
          {state.status === "loading" ? <p><LandingText>Loading the live campaign…</LandingText></p>
            : campaign ? (
              <p><ShieldCheck size={20} aria-hidden="true" style={{ color: "#f0b97a", flex: "0 0 20px" }} />
                <span><LandingText>A Sahas Charitable Trust campaign on CauseKind</LandingText>{campaign.endDate ? <> · <LandingText>until</LandingText> {fmtDay(campaign.endDate)}</> : null}</span></p>
            ) : null}
          {mission?.fallback && campaign && <p><LandingText>This cause has no campaign of its own yet. Monthly gifts go to the campaign above.</LandingText></p>}
        </div>
      </section>

      <div className={m.mBody}>
        <main className={m.mMain}>
          {state.status === "error" ? (
            <div className={m.state} role="alert"><b><LandingText>We could not load this campaign.</LandingText></b><LandingText>Please refresh the page to try again.</LandingText></div>
          ) : state.status === "loading" ? (
            <div className={m.skel} style={{ height: 420 }} aria-busy="true" aria-label="Loading" />
          ) : !campaign ? (
            <div className={m.state} role="status"><b><LandingText>Monthly giving is not open right now.</LandingText></b><LandingText>No campaign is taking monthly gifts, so nothing can be charged. Please check back soon.</LandingText></div>
          ) : (
            <>
              <section className={m.stats} aria-label="Progress">
                {pct !== null && (
                  <svg role="img" aria-label={`${pct}% of the goal raised`} width="132" height="132" viewBox="0 0 120 120" style={{ flex: "0 0 132px" }}>
                    <circle cx="60" cy="60" r="48" fill="none" stroke="var(--track)" strokeWidth="12" />
                    <circle className={m.ring} cx="60" cy="60" r="48" fill="none" stroke="#e07032" strokeWidth="12" strokeLinecap="round"
                      strokeDasharray="302" strokeDashoffset={302 - (302 * pct) / 100} transform="rotate(-90 60 60)" />
                    <text x="60" y="67" textAnchor="middle" fontSize="24" fontWeight="800" fill="currentColor">{pct}%</text>
                  </svg>
                )}
                <dl>
                  <div><dt>{goal ? <><LandingText>of</LandingText> {shortInr(goal)} <LandingText>goal</LandingText></> : <LandingText>raised so far</LandingText>}</dt><dd>{shortInr(raised)}</dd></div>
                  {donorCount !== null && <div><dt><LandingText>{donorCount === 1 ? "donor" : "donors"}</LandingText></dt><dd>{donorCount.toLocaleString("en-IN")}</dd></div>}
                  {left !== null && <div><dt><LandingText>{left === 1 ? "day left" : "days left"}</LandingText></dt><dd>{left}</dd></div>}
                </dl>
              </section>

              {tiers.length > 0 ? (
                <section className={m.col} style={{ gap: 20 }} aria-labelledby="ms-funds">
                  <h2 id="ms-funds" className={m.h3}><LandingText>Where the money goes</LandingText></h2>
                  <div className={m.tiles}>
                    {tiers.map((t, i) => { const Icon = TILE_ICONS[i % 3]; return (
                      <div key={i} className={m.tile}><span className={m.ico} aria-hidden="true"><Icon size={24} /></span><b>{inr(Number(t.amount))}</b><span><LandingText>{t.text!}</LandingText></span></div>
                    ); })}
                  </div>
                </section>
              ) : (detail?.description || campaign.summary) ? (
                <section className={m.col} style={{ gap: 16 }} aria-labelledby="ms-about">
                  <h2 id="ms-about" className={m.h3}><LandingText>About this campaign</LandingText></h2>
                  <p className={m.about}>{detail?.description ?? campaign.summary}</p>
                </section>
              ) : null}

              <section className={m.col} style={{ gap: 20 }} aria-labelledby="ms-upd">
                <h2 id="ms-upd" className={m.h3}><LandingText>Campaign updates</LandingText></h2>
                {updates.length === 0 ? (
                  <div className={m.state}><b><LandingText>No updates yet</LandingText></b><LandingText>When the campaign posts news, it shows here with its date.</LandingText></div>
                ) : (
                  <div className={m.updates}>
                    {updates.map((u, i) => (
                      <article key={u.id} className={m.upd}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- campaign gallery photo */}
                        {gallery[i] && <img src={gallery[i].url!} alt={gallery[i].altText ?? ""} loading="lazy" />}
                        <div>
                          <time dateTime={u.publishedAt ?? undefined}>{fmtDay(u.publishedAt)}</time>
                          <b>{u.title}</b>
                          {u.body && <p>{u.body}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className={m.faq} aria-labelledby="ms-faq">
                <h2 id="ms-faq" className={m.h3} style={{ marginBottom: 10 }}><LandingText>Good to know</LandingText></h2>
                {(faqs.length ? faqs : FACTS).map((f) => (
                  <details key={f.q}><summary><LandingText>{f.q}</LandingText></summary><p><LandingText>{f.a}</LandingText></p></details>
                ))}
              </section>
            </>
          )}
        </main>

        <aside className={m.mAside} aria-labelledby="ms-give">
          <b id="ms-give" style={{ fontSize: 20 }}><LandingText>Give monthly</LandingText></b>
          <div className={m.grid3} role="group" aria-label="Monthly amount">
            {PRESETS.map((v) => <button key={v} type="button" className={m.amt} aria-pressed={v === amount} onClick={() => setAmount(v)}>{inr(v)}</button>)}
          </div>
          <div className={m.units} aria-live="polite">
            {state.status === "loading" ? <span className={m.skel} style={{ height: 60 }} />
              : tier ? <><b><LandingText>{tier.text}</LandingText></b><span><LandingText>each month</LandingText></span><small>{inr(tier.amount)} · <LandingText>in the campaign&apos;s own words</LandingText></small></>
              : <><b>{inr(amount)} <LandingText>a month</LandingText></b><span><LandingText>to</LandingText> {campaign ? campaign.title : <LandingText>{cause.title}</LandingText>}</span><small><LandingText>This campaign has not listed what each amount does yet</LandingText></small></>}
          </div>
          {campaign ? (
            <Link href={checkoutHref(cause.slug, amount)} className={m.cta}><Heart size={18} aria-hidden="true" /><LandingText>Pledge</LandingText> {inr(amount)} <LandingText>a month</LandingText></Link>
          ) : (
            <span className={m.cta} aria-disabled="true"><LandingText>{state.status === "loading" ? "Loading…" : "Not open right now"}</LandingText></span>
          )}
          <div className={m.trust}>
            <span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}><ShieldCheck size={14} aria-hidden="true" /><LandingText>Autopay</LandingText></span>
            <span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}><PauseCircle size={14} aria-hidden="true" /><LandingText>Pause anytime</LandingText></span>
            <span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}><Receipt size={14} aria-hidden="true" /><LandingText>80G receipt</LandingText></span>
          </div>
        </aside>
      </div>
    </div>
  );
}
