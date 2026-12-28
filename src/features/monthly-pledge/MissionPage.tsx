"use client";

import { ArrowLeft, Share2 } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { toast } from "@/lib/toast";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { CampaignPhoto } from "./CampaignPhoto";
import { CauseIcon } from "./CauseIcon";
import { liveOnly, type Mission } from "./missionData";
import { DeliveryTimeline, RealImpact, WhyItMatters } from "./MissionProof";
import { MissionCard } from "./MissionCard";
import { Faqs } from "./PledgeParts";
import { PledgeCheckout } from "./PledgeCheckout";
import { useMonthlyMissions } from "./useMonthlyMissions";
import s from "./pledge.module.css";
import m from "./mp.module.css";
import p from "./pledgeSite.module.css";

/** Shown when the mission has no FAQs of its own: only what the website really does. */
const FAQS = [
  { q: "Can I pause or stop?", a: "Anytime, from the private link in your email or from My monthly giving. Payments already made are not refunded." },
  { q: "Do I get a receipt?", a: "Yes, one by email for every payment received, with 80G if you ask for it." },
  { q: "Where does my money go?", a: "To this mission, run by Sahas Charitable Trust on CauseKind. A 5% platform fee is deducted from your donation, and the rest goes to the mission. Optional support to CauseKind is separate." },
  { q: "Does my pledge end?", a: "The mission has no end date. Your pledge goes on until you stop it. If we ever close the mission, your pledge stops by itself and we email you." },
];

/**
 * /monthly-pledge/[cause]: a mission's page and the pledge itself (owner, 2026-12-23).
 * Photo hero, the donation form with its summary card, the story, the updates.
 * No amount raised and no donor count: only admins see those (owner, 2026-12-24).
 */
export function MissionPage({ slug }: { slug: string }) {
  const { status, missions } = useMonthlyMissions();
  const mission = missions.find((x) => x.slug === slug);
  if (!mission) return (
    <div className={`${m.root} ${p.page} ${s.page}`}>
      <div className={p.wrap} style={{ paddingBlock: 64 }}>
        {status === "loading" ? <div className={m.skel} style={{ height: 420, borderRadius: 32 }} aria-busy="true" aria-label="Loading" />
          : <div className={m.state} role="alert"><b><LandingText>{status === "error" ? "We could not load this mission." : "This mission is not open."}</LandingText></b> <Link href="/monthly-pledge"><LandingText>See all missions</LandingText></Link></div>}
      </div>
    </div>
  );
  const open = liveOnly(missions);
  const next = open.filter((x) => x.slug !== slug).slice(0, 3);
  return (
    <div className={`${m.root} ${p.page} ${s.page}`}>
      <PledgeCheckout mission={mission} status={status} options={open} hero={<MissionHero mission={mission} />}
        after={next.length > 0 && (
          <section className={`${p.wrap} ${p.section}`} aria-labelledby="ms-more">
            <h2 id="ms-more"><LandingText>Other missions</LandingText></h2>
            <div className={`${p.missions} ${p.three}`}>{next.map((x) => <MissionCard key={x.slug} mission={x} status={status} />)}</div>
          </section>
        )}>
        <MissionStory mission={mission} />
      </PledgeCheckout>
    </div>
  );
}

/** The page as donors will see it, without the form. For the admin's Preview tab. */
export function MissionPreview({ mission }: { mission: Mission }) {
  return (
    <div className={`${m.root} ${p.page} ${s.page}`}>
      <MissionHero mission={mission} preview />
      <div className={p.wrap} style={{ paddingBlock: 48 }}>
        <div className={p.main}>
          <RealImpact prices={mission.prices} amount={mission.amounts[Math.floor(mission.amounts.length / 2)] ?? null} />
          <MissionStory mission={mission} />
        </div>
      </div>
    </div>
  );
}

function MissionHero({ mission, preview }: { mission: Mission; preview?: boolean }) {
  const share = () => {
    const url = `${window.location.origin}/monthly-pledge/${mission.slug}`;
    if (navigator.share) { navigator.share({ title: `${mission.title} | CauseKind`, text: mission.headline, url }).catch(() => {}); return; }
    void navigator.clipboard?.writeText(url).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy the link"));
  };
  const image = resolveMediaUrl(mission.image);
  return (
    <section className={`${p.hero} ${p.mHero}`} data-plain={!image || undefined} aria-labelledby="ms-h1">
      {/* eslint-disable-next-line @next/next/no-img-element -- cause photo */}
      {image && <img className={p.heroImg} src={image} alt={mission.imageAlt} fetchPriority="high" />}
      <div className={p.heroShade} aria-hidden="true" />
      {!preview && (
        <div className={p.mTop}>
          <Link href="/monthly-pledge"><ArrowLeft size={18} aria-hidden="true" /><LandingText>All missions</LandingText></Link>
          <button type="button" onClick={share}><Share2 size={18} aria-hidden="true" /><LandingText>Share</LandingText></button>
        </div>
      )}
      <div className={p.heroIn}>
        <div className={p.heroText}>
          {mission.headline !== mission.title && <span className={p.causeName}><LandingText>{mission.title}</LandingText></span>}
          <h1 id="ms-h1"><LandingText>{mission.headline}</LandingText></h1>
          <ul className={p.pills}>
            {mission.state === "paused" ? <li><LandingText>New pledges are paused</LandingText></li> : <>
              <li><LandingText>Pledge once, donate every month</LandingText></li>
              <li><LandingText>Tax Benefits Available</LandingText></li>
            </>}
          </ul>
        </div>
      </div>
    </section>
  );
}

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function MissionStory({ mission }: { mission: Mission }) {
  return (
    <>
      {(mission.message || mission.whoFor || mission.whyMonthly) && (
        <section className={p.why} aria-label="Why it matters">
          {mission.message && <p className={p.statement}><LandingText>{mission.message}</LandingText></p>}
          {(mission.whoFor || mission.whyMonthly) && (
            <dl>
              {mission.whoFor && (
                <div>
                  <dt><span className={p.whyIcon}><CauseIcon slug={mission.slug} size={26} strokeWidth={1.8} /></span><LandingText>Who it is for</LandingText></dt>
                  <dd><LandingText>{mission.whoFor}</LandingText></dd>
                </div>
              )}
              {mission.whyMonthly && (
                <div>
                  <dt><span className={p.months} aria-hidden="true">{MONTHS.map((x, i) => <i key={i}>{x}</i>)}</span><LandingText>Why every month</LandingText></dt>
                  <dd><LandingText>{mission.whyMonthly}</LandingText></dd>
                </div>
              )}
            </dl>
          )}
        </section>
      )}

      <DeliveryTimeline updates={mission.updates} />

      <WhyItMatters facts={mission.facts} />

      {mission.photos.length > 0 && (
        <section aria-labelledby="ms-field">
          <h2 id="ms-field"><LandingText>From the field</LandingText></h2>
          <div className={p.collage} data-n={mission.photos.length}>
            {mission.photos.map((f) => <figure key={f.src}><CampaignPhoto src={f.src} alt={f.alt} lazy />{f.caption && <figcaption><LandingText>{f.caption}</LandingText></figcaption>}</figure>)}
          </div>
        </section>
      )}

      <section aria-labelledby="ms-faq">
        <h2 id="ms-faq"><LandingText>Good to know</LandingText></h2>
        <Faqs items={mission.faqs.length ? mission.faqs : FAQS} />
      </section>
    </>
  );
}
