"use client";

import { useState } from "react";
import { CalendarDays, Heart, PauseCircle, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { CAUSES, DEFAULT_AMOUNT, PRESETS, checkoutHref, inr, type CauseSlug } from "./causes";
import { campaignFor, causeMission, heroCauses, impactFor, photosOf } from "./missionData";
import { CampaignPhoto } from "./CampaignPhoto";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import m from "./mp.module.css";

const HERO = "/images/monthly-pledge/hero-mother-son.webp";

/** /monthly-pledge — photo hero with the pledge panel, mission cards, three steps, the trail band. Live data only. */
export function PledgeLanding() {
  const state = useMonthlyCampaigns();
  const data = state.status === "ready" ? state.data : null;
  const chips = heroCauses(data);
  // Until the visitor picks, follow the first chip, which can change once live data says which causes have campaigns.
  const [picked, setSlug] = useState<CauseSlug | null>(null);
  const slug = picked ?? chips[0].slug;
  const [amount, setAmount] = useState<number>(DEFAULT_AMOUNT);
  const cause = CAUSES.find((c) => c.slug === slug) ?? CAUSES[0];
  const mission = data ? causeMission(cause.slug, data) : null;
  const campaign = mission ? campaignFor(mission.campaigns, amount) : null;
  const closed = state.status === "ready" && !campaign;
  // A photo that does not load makes room for the next one.
  const [dead, setDead] = useState<string[]>([]);
  const photos = data ? photosOf(Object.values(data.details)).filter((p) => !dead.includes(p.url!)).slice(0, 3) : [];

  return (
    <div className={m.root}>
      <section className={m.hero} aria-labelledby="mp-h1" style={{ marginTop: 16 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- static hero photo */}
        <img className={m.heroImg} src={HERO} alt="" fetchPriority="high" />
        <div className={m.scrimSide} aria-hidden="true" />
        <div className={m.heroIn}>
          <div className={`${m.heroText} ${m.rise}`}>
            <span className={m.glass}><LandingText>Monthly pledge</LandingText></span>
            <h1 id="mp-h1" className={m.h1}><LandingText>Be there for them every month.</LandingText></h1>
            <p className={m.lede}><LandingText>A small gift, every month, to a cause you pick. Then see what it did.</LandingText></p>
            <div className={m.icons}>
              <span><ShieldCheck size={20} aria-hidden="true" /><LandingText>Verified campaigns</LandingText></span>
              <span><CalendarDays size={20} aria-hidden="true" /><LandingText>Campaign updates</LandingText></span>
              <span><PauseCircle size={20} aria-hidden="true" /><LandingText>Pause or stop anytime</LandingText></span>
            </div>
          </div>

          <div className={`${m.panel} ${m.rise2}`}>
            <div className={m.col} role="group" aria-labelledby="mp-cause-l">
              <span id="mp-cause-l" className={m.label}><LandingText>I want to support</LandingText></span>
              <div className={m.grid2}>
                {chips.map((c) => (
                  <button key={c.slug} type="button" className={m.chip} aria-pressed={c.slug === cause.slug} onClick={() => setSlug(c.slug)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- cause thumbnail */}
                    {c.image && <img src={c.image} alt="" />}
                    <span><LandingText>{c.title.split(" & ")[0]}</LandingText></span>
                  </button>
                ))}
              </div>
            </div>
            <div className={m.col} role="group" aria-labelledby="mp-amt-l">
              <span id="mp-amt-l" className={m.label}><LandingText>Every month</LandingText></span>
              <div className={m.grid3}>
                {PRESETS.map((v) => (
                  <button key={v} type="button" className={m.amt} aria-pressed={v === amount} onClick={() => setAmount(v)}>
                    {inr(v)}
                    {v === 3000 && <span className={m.amtTag}><LandingText>Most impactful</LandingText></span>}
                  </button>
                ))}
              </div>
            </div>
            <Impact state={state.status} amount={amount} detail={campaign && data ? data.details[campaign.slug] : null}
              title={campaign?.title ?? null} closed={closed} />
            {closed ? (
              <span className={m.cta} aria-disabled="true"><LandingText>Monthly giving is not open right now</LandingText></span>
            ) : (
              <Link href={checkoutHref(cause.slug, amount)} className={m.cta}>
                <LandingText>Pledge</LandingText> {inr(amount)} <LandingText>every month</LandingText>
              </Link>
            )}
            <p className={m.fine}><LandingText>Razorpay autopay · receipt for every payment</LandingText></p>
          </div>
        </div>
      </section>

      <div className={m.wrap}>
        <section className={m.section} aria-labelledby="mp-missions">
          <div className={m.secHead}>
            <h2 id="mp-missions" className={m.h2}><LandingText>Pick a mission. Follow it all year.</LandingText></h2>
            <p className={m.sub}><LandingText>Each one is a live campaign with its own goal and updates.</LandingText></p>
          </div>
          <div className={m.missions}>
            {CAUSES.map((c) => {
              const x = data ? causeMission(c.slug, data) : null;
              return (
                <Link key={c.slug} href={`/monthly-pledge/${c.slug}`} className={m.mc}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
                  {c.image && <img src={c.image} alt="" loading="lazy" />}
                  <span className={m.mcShade} aria-hidden="true" />
                  {x?.donors ? <span className={m.mcBadge}>{x.donors.toLocaleString("en-IN")} <LandingText>{x.donors === 1 ? "donor" : "donors"}</LandingText></span> : null}
                  <span className={m.mcBody}>
                    <b><LandingText>{c.title}</LandingText></b>
                    {x?.pct != null && <span className={m.mcBar} aria-hidden="true"><span style={{ width: `${Math.max(x.pct, 2)}%` }} /></span>}
                    <span className={m.mcFoot}>
                      <span>{state.status === "loading" ? <LandingText>Loading…</LandingText>
                        : x?.pct != null ? <>{x.pct}% <LandingText>of goal</LandingText></>
                        : x?.fallback ? <LandingText>Supports our open campaigns</LandingText>
                        : x ? <LandingText>Open for monthly gifts</LandingText> : null}</span>
                      <strong><LandingText>Give monthly</LandingText> →</strong>
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
          {state.status === "error" && <p className={m.err} role="alert"><LandingText>We could not load the live campaign figures. Please refresh to try again.</LandingText></p>}
        </section>

        <section className={m.steps} aria-label="How it works">
          <div><span aria-hidden="true">1</span><b><LandingText>Choose a mission</LandingText></b><p><LandingText>A campaign we run and verify, with one clear goal.</LandingText></p></div>
          <div><span aria-hidden="true">2</span><b><LandingText>Set it once</LandingText></b><p><LandingText>Autopay each month. Pause or stop anytime.</LandingText></p></div>
          <div><span aria-hidden="true">3</span><b><LandingText>Watch it work</LandingText></b><p><LandingText>A receipt for every payment, and the campaign&apos;s updates.</LandingText></p></div>
        </section>
      </div>

      <section className={m.band} aria-labelledby="mp-trail">
        <div className={m.col} style={{ flex: "1 1 380px", gap: 16 }}>
          <h2 id="mp-trail" className={m.h2}><LandingText>Your month, made visible.</LandingText></h2>
          <p><LandingText>Follow your pledge: what you have given, what is next, and news from the campaign.</LandingText></p>
          <Link href="/monthly-giving" className={m.cta} style={{ alignSelf: "flex-start" }}><LandingText>See my monthly giving</LandingText></Link>
        </div>
        {photos.length > 0 && (
          <div className={m.bandPhotos}>
            {photos.map((p, i) => (
              <figure key={`${p.url}-${i}`}>
                <CampaignPhoto src={p.url} alt={p.altText} lazy onDead={() => setDead((d) => [...d, p.url!])} />
                {p.caption && <figcaption><b>{p.caption}</b></figcaption>}
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/** The panel's impact line: the campaign's own "how you can help" words, or a plain line. Never a guessed number. */
export function Impact({ state, amount, detail, title, closed }: {
  state: "loading" | "ready" | "error"; amount: number; detail: Parameters<typeof impactFor>[0]; title: string | null; closed: boolean;
}) {
  if (state === "loading") return <div className={`${m.impact} ${m.skel}`} style={{ height: 74 }} aria-busy="true" aria-label="Loading" />;
  const tier = impactFor(detail, amount);
  return (
    <div className={m.impact} aria-live="polite">
      <span className={m.heart} aria-hidden="true"><Heart size={22} /></span>
      <span style={{ minWidth: 0 }}>
        {state === "error" ? <><b><LandingText>Live figures did not load</LandingText></b><small><LandingText>Your pledge still works. Refresh to see the campaign.</LandingText></small></>
          : closed ? <><b><LandingText>No campaign is taking monthly gifts</LandingText></b><small><LandingText>Nothing would be charged. Please check back soon.</LandingText></small></>
          : tier ? <><b><LandingText>{tier.text}</LandingText></b><small>{inr(tier.amount)} · <LandingText>in the campaign&apos;s own words</LandingText></small></>
          : <><b><LandingText>Goes to</LandingText> {title ? <LandingText>{title}</LandingText> : null}</b><small><LandingText>This campaign has not listed what each amount does yet</LandingText></small></>}
      </span>
    </div>
  );
}
