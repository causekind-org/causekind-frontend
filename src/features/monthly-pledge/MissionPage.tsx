"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Info, PartyPopper, Share2, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { toast } from "@/lib/toast";
import type { SahasCampaignCard } from "@/lib/api";
import { CampaignPhoto } from "./CampaignPhoto";
import { CAUSES, PRESETS, inr, type CauseSlug } from "./causes";
import { artSrc, bandFor, storyFor } from "./causeStories";
import { FIELD_PHOTOS } from "./fieldPhotos";
import { campaignFor, causeMission, fmtDay, fundedCampaign, impactFor, shortInr, updatesOf } from "./missionData";
import { MissionCard } from "./PledgeLanding";
import { Faqs } from "./PledgeParts";
import { PledgeCheckout } from "./PledgeCheckout";
import s from "./pledge.module.css";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import m from "./mp.module.css";
import p from "./pledgeSite.module.css";

/** Shown when the campaign has no FAQs of its own: only what the website really does. */
const FACTS = [
  { q: "Can I pause or stop?", a: "Anytime, from the private link in your email or from My monthly giving. Payments already made are not refunded." },
  { q: "Do I get a receipt?", a: "Yes, one by email for every payment received, with 80G if you ask for it." },
  { q: "Where does my money go?", a: "To the campaign named on this page, run by Sahas Charitable Trust on CauseKind. Your full donation goes to it; optional support to CauseKind is separate." },
];
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * /monthly-pledge/[cause]: Prachi's mission page, and the pledge itself (owner, 2026-12-23).
 * Photo hero with live progress, then the donation and details form with the summary card,
 * then the cause's story, then other missions. There is no separate checkout page any more.
 */
export function MissionPage({ slug }: { slug: CauseSlug }) {
  return (
    <div className={`${m.root} ${p.page} ${s.page} ${s.secure}`}>
      <PledgeCheckout slug={slug} hero={<MissionHero slug={slug} />} after={<OtherMissions slug={slug} />}>
        {(amount, setAmount) => <MissionStory slug={slug} amount={amount} setAmount={setAmount} />}
      </PledgeCheckout>
    </div>
  );
}

function useMission(slug: CauseSlug, amount: number | null) {
  const state = useMonthlyCampaigns();
  const cause = CAUSES.find((c) => c.slug === slug) ?? CAUSES[0];
  const data = state.status === "ready" ? state.data : null;
  const mission = data ? causeMission(cause.slug, data) : null;
  const campaign = mission ? campaignFor(mission.campaigns, amount) : null;
  const detail = campaign && data ? data.details[campaign.slug] : null;
  const own = !!mission && !mission.fallback;
  return { state, cause, story: storyFor(cause.slug), data, mission, campaign, detail, own };
}

function MissionHero({ slug }: { slug: CauseSlug }) {
  const { state, cause, story, data, mission, campaign, detail, own } = useMission(slug, null);
  const done = data && mission?.fallback ? fundedCampaign(cause.slug, data) : null;
  const doneDonors = done && data ? data.details[done.slug]?.donors?.count ?? null : null;
  const share = () => {
    const url = `${window.location.origin}/monthly-pledge/${cause.slug}`;
    if (navigator.share) { navigator.share({ title: `${cause.title} | CauseKind`, text: story.headline, url }).catch(() => {}); return; }
    void navigator.clipboard?.writeText(url).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy the link"));
  };
  return (
    <>
      <section className={`${p.hero} ${p.mHero}`} aria-labelledby="ms-h1">
        {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
        {cause.image && <img className={p.heroImg} src={cause.image} alt="" fetchPriority="high" />}
        <div className={p.heroShade} aria-hidden="true" />
        <div className={p.mTop}>
          <Link href="/monthly-pledge"><ArrowLeft size={18} aria-hidden="true" /><LandingText>All missions</LandingText></Link>
          <button type="button" onClick={share}><Share2 size={18} aria-hidden="true" /><LandingText>Share</LandingText></button>
        </div>
        <div className={p.heroIn}>
          <div className={p.heroText}>
            <span className={p.causeName}><LandingText>{cause.title}</LandingText></span>
            <h1 id="ms-h1"><LandingText>{story.headline}</LandingText></h1>
          </div>
        </div>
      </section>

      <div className={`${p.wrap} ${p.progressWrap}`}>
        <section className={p.progress} aria-label="Progress" aria-busy={state.status === "loading"}>
          {state.status === "loading" ? <div className={m.skel} style={{ height: 56, flex: 1 }} />
            : state.status === "error" ? <p role="alert"><b><LandingText>Live figures did not load.</LandingText></b> <LandingText>Please refresh the page to try again.</LandingText></p>
            : done ? <>
                <span className={p.doneIcon} aria-hidden="true"><PartyPopper size={26} /></span>
                <p><b>{tidy(done.title)}</b> <LandingText>reached its goal of</LandingText> {inr(done.targetAmount ?? 0)}{doneDonors ? <>, <LandingText>thanks to</LandingText> {doneDonors} <LandingText>{doneDonors === 1 ? "donor" : "donors"}</LandingText></> : null}. <LandingText>Until its next campaign opens, monthly pledges go to the campaign named below.</LandingText></p>
              </>
            : campaign ? <Progress campaign={campaign} own={own} raised={own ? mission?.raised ?? campaign.amountRaised ?? 0 : campaign.amountRaised ?? 0}
                goal={own ? mission?.target ?? null : campaign.targetAmount ?? null} donors={own ? mission?.donors ?? null : detail?.donors?.count ?? null} />
            : <p><b><LandingText>Monthly giving is not open right now.</LandingText></b> <LandingText>No campaign is taking monthly gifts, so nothing can be charged. Please check back soon.</LandingText></p>}
        </section>
      </div>

    </>
  );
}

function MissionStory({ slug, amount, setAmount }: { slug: CauseSlug; amount: number | null; setAmount: (v: number) => void }) {
  const reduced = !!useReducedMotion();
  const { cause, story, campaign, detail, own } = useMission(slug, amount);
  const band = bandFor(amount);
  const tier = story.amounts[band];
  const campaignTier = own ? impactFor(detail, amount) : null;
  const updates = own ? updatesOf(detail).slice(0, 5) : [];
  const gallery = (detail?.page?.gallery ?? []).filter((g) => g.url);
  const field = FIELD_PHOTOS[cause.slug] ?? [];
  const faqs = own ? (detail?.page?.faqs ?? []).filter((f) => f.question && f.answer).map((f) => ({ q: f.question!, a: f.answer! })) : [];
  const choose = setAmount;
  return (
    <>
          <section className={p.why} aria-label="Why it matters">
            <p className={p.statement}><LandingText>{story.message}</LandingText></p>
            <dl>
              <div><dt><LandingText>Who it is for</LandingText></dt><dd><LandingText>{story.whoBenefits}</LandingText></dd></div>
              <div><dt><LandingText>Why every month</LandingText></dt><dd><LandingText>{story.whyMonthly}</LandingText></dd></div>
            </dl>
          </section>

          <section aria-labelledby="ms-journey">
            <h2 id="ms-journey"><LandingText>{story.journeyName}</LandingText></h2>
            <ol className={p.journey}>
              {story.journey.map(({ Icon, label }) => <li key={label}><span aria-hidden="true"><Icon size={44} /></span><b><LandingText>{label}</LandingText></b></li>)}
            </ol>
          </section>

          <section className={p.impact} aria-labelledby="ms-impact">
            <div className={p.impactHead}>
              <h2 id="ms-impact"><LandingText>{own ? "What your amount can help with" : "What this cause needs"}</LandingText></h2>
              <div className={p.seg} role="group" aria-label="Monthly amount">
                {PRESETS.map((v) => <button key={v} type="button" aria-pressed={amount === v} onClick={() => choose(v)}>{inr(v)}</button>)}
              </div>
            </div>
            <div aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={band} className={p.impactBody}
                  {...(reduced ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: { duration: 0.22 } })}>
                  <ul>
                    {tier.supports.map((s) => (
                      <li key={s.label}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- small static picture */}
                        <img src={artSrc(s.art)} alt="" width={256} height={256} loading="lazy" decoding="async" />
                        <LandingText>{s.label}</LandingText>
                      </li>
                    ))}
                  </ul>
                  <div><b><LandingText>{tier.title}</LandingText></b><p><LandingText>{tier.body}</LandingText></p></div>
                </motion.div>
              </AnimatePresence>
            </div>
            <p className={p.impactNote}><Info size={16} aria-hidden="true" /><span>
              {campaignTier ? <><LandingText>In the campaign&apos;s own words</LandingText>: {inr(campaignTier.amount)} <LandingText>{campaignTier.text}</LandingText></>
                : !own && campaign ? <><LandingText>These show what the cause needs. Right now your pledge goes to</LandingText> <b><LandingText>{tidy(campaign.title)}</LandingText></b>.</>
                : <LandingText>Examples of what monthly gifts support. They are pooled for the campaign, not tied to one item.</LandingText>}
            </span></p>
          </section>

          {field.length > 0 && (
            <section aria-labelledby="ms-field">
              <h2 id="ms-field"><LandingText>From the field</LandingText></h2>
              <div className={p.collage} data-n={field.length}>
                {field.map((f) => <figure key={f.src}><CampaignPhoto src={f.src} alt={f.alt} lazy /><figcaption><LandingText>{f.caption}</LandingText></figcaption></figure>)}
              </div>
            </section>
          )}

          {own && (
            <section aria-labelledby="ms-upd">
              <h2 id="ms-upd"><LandingText>Campaign updates</LandingText></h2>
              {updates.length === 0 ? <p className={p.quiet}><LandingText>No updates yet. When the campaign posts news, it shows here with its date.</LandingText></p> : (
                <ol className={p.timeline}>
                  {updates.map((u, i) => (
                    <li key={u.id}>
                      <time dateTime={u.publishedAt ?? undefined}>{fmtDay(u.publishedAt)}</time>
                      <b><LandingText>{u.title}</LandingText></b>
                      {u.body && <p><LandingText>{u.body}</LandingText></p>}
                      <CampaignPhoto src={gallery[i]?.url} alt={gallery[i]?.altText} lazy />
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          <section aria-labelledby="ms-faq">
            <h2 id="ms-faq"><LandingText>Good to know</LandingText></h2>
            <Faqs items={faqs.length ? faqs : FACTS} />
          </section>
    </>
  );
}

function OtherMissions({ slug }: { slug: CauseSlug }) {
  const { cause, data } = useMission(slug, null);
  const others = CAUSES.filter((c) => c.slug !== cause.slug);
  const next = [0, 1, 2].map((i) => others[(CAUSES.indexOf(cause) + i) % others.length]);
  return (
      <section className={`${p.wrap} ${p.section}`} aria-labelledby="ms-more">
        <h2 id="ms-more"><LandingText>Other missions</LandingText></h2>
        <div className={`${p.missions} ${p.three}`}>{next.map((c) => <MissionCard key={c.slug} cause={c} data={data} />)}</div>
      </section>

  );
}

function Progress({ campaign, own, raised, goal, donors }: { campaign: SahasCampaignCard; own: boolean; raised: number; goal: number | null; donors: number | null }) {
  const pct = goal ? Math.min(100, Math.round((raised / goal) * 100)) : null;
  return (
    <>
      <div className={p.progressMain}>
        {!own && <span className={p.progressFor}><LandingText>Now supporting</LandingText> <b><LandingText>{tidy(campaign.title)}</LandingText></b></span>}
        <span className={p.progressTop}><strong>{inr(raised)}</strong> {goal ? <><LandingText>raised of</LandingText> {shortInr(goal)}</> : <LandingText>raised so far</LandingText>}{pct !== null && <em>{pct}%</em>}</span>
        {pct !== null && <span className={p.track} role="img" aria-label={`${pct}% of the goal raised`}><i style={{ width: `${Math.max(pct, 2)}%` }} /></span>}
      </div>
      {donors ? <dl><div><dd>{donors.toLocaleString("en-IN")}</dd><dt><LandingText>{donors === 1 ? "donor" : "donors"}</LandingText></dt></div></dl> : null}
    </>
  );
}
