"use client";

import { useState } from "react";
import { BadgeCheck, ExternalLink, Info, PackageCheck } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import type { MissionMedia, MissionUpdate } from "@/lib/api";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import { CampaignPhoto } from "./CampaignPhoto";
import { inr } from "./causes";
import { fmtDay, impactFor, type Mission, type Price } from "./missionData";
import s from "./pledge.module.css";
import p from "./pledgeSite.module.css";

/** What the amount does, from the prices staff wrote on the mission. Shows nothing when there are none. */
export function RealImpact({ prices, amount }: { prices: Price[]; amount: number | null }) {
  if (prices.length === 0) return null;
  const best = impactFor(prices, amount);
  const times = best && amount ? Math.floor(amount / best.amount) : 0;
  return (
    <div className={s.tiles}>
      <p className={s.tilesKicker}><LandingText>What your amount does</LandingText></p>
      <div aria-live="polite">
        {best && amount ? (
          <>
            <p className={s.tilesTitle}>{inr(best.amount)}: <LandingText>{best.text}</LandingText></p>
            {times > 1 && <p className={s.priceTimes}><LandingText>Your</LandingText> {inr(amount)} <LandingText>a month covers this</LandingText> {times} <LandingText>times.</LandingText></p>}
          </>
        ) : <p className={s.tilesTitle}><LandingText>Every amount adds up towards these.</LandingText></p>}
      </div>
      <ul className={s.prices}>
        {prices.map((t) => (
          <li key={`${t.amount}-${t.text}`} data-on={t === best}>
            <b>{inr(t.amount)}</b><span><LandingText>{t.text}</LandingText></span>
          </li>
        ))}
      </ul>
      <p className={s.caveat}><Info size={14} aria-hidden="true" /><LandingText>Prices are set by the team that runs this mission.</LandingText></p>
    </div>
  );
}

/** Where the money goes, said before the donor pays. */
export function GoesTo({ title }: { title: string }) {
  return (
    <div className={`${p.dest} ${s.goesTo}`}>
      <small><LandingText>Your money goes to</LandingText></small>
      <b><LandingText>{title}</LandingText></b>
      <span><LandingText>Run by Sahas Charitable Trust. Updates are posted on this page.</LandingText></span>
    </div>
  );
}

/** An update's photos and video. */
export function UpdateMedia({ media }: { media: MissionMedia[] }) {
  const shown = media.filter((x) => x.url);
  if (shown.length === 0) return null;
  return (
    <div className={p.media} data-n={Math.min(shown.length, 3)}>
      {shown.map((x) => x.video
        ? <video key={x.url} controls playsInline preload="metadata" src={resolveMediaUrl(x.url) ?? undefined} aria-label={x.alt ?? "Video from this update"} />
        : <CampaignPhoto key={x.url} src={x.url} alt={x.alt} lazy />)}
    </div>
  );
}

const FIRST = 3;

/** The mission's own dated updates, newest first. "Delivered" shows only where staff ticked it. */
export function DeliveryTimeline({ updates }: { updates: MissionUpdate[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? updates : updates.slice(0, FIRST);
  return (
    <section aria-labelledby="ms-upd">
      <h2 id="ms-upd"><LandingText>Track the impact</LandingText></h2>
      {updates.length === 0
        ? <p className={p.quiet}><LandingText>No updates yet. When the team posts news, it shows here with its date.</LandingText></p>
        : (
          <ol className={p.timeline} id="ms-upd-list">
            {shown.map((u, i) => (
              <li key={u.id} data-done={u.delivered}>
                <span className={p.stamp}>
                  <span>#{updates.length - i}</span>
                  {u.delivered && <span className={p.badge}><PackageCheck size={16} aria-hidden="true" /><LandingText>Delivered</LandingText></span>}
                  <time dateTime={u.publishedAt ?? undefined}>{fmtDay(u.publishedAt)}</time>
                </span>
                {u.title && <b><LandingText>{u.title}</LandingText></b>}
                {u.note && <p><LandingText>{u.note}</LandingText></p>}
                <UpdateMedia media={u.media} />
              </li>
            ))}
          </ol>
        )}
      {updates.length > FIRST && (
        <button type="button" className={p.more} aria-expanded={all} aria-controls="ms-upd-list" onClick={() => setAll(!all)}>
          {all ? <LandingText>Show fewer updates</LandingText> : <><LandingText>Show all updates</LandingText> ({updates.length})</>}
        </button>
      )}
    </section>
  );
}

/** Sourced figures about the problem, then who does the work. */
export function WhyItMatters({ facts }: { facts: Mission["facts"] }) {
  return (
    <>
      {facts.length > 0 && (
        <section aria-labelledby="ms-why">
          <h2 id="ms-why"><LandingText>Why this matters</LandingText></h2>
          <ul className={p.facts}>
            {facts.map((f) => (
              <li key={f.figure + f.text}>
                <strong>{f.figure}</strong>
                <p><LandingText>{f.text}</LandingText></p>
                {f.href ? <a href={f.href} target="_blank" rel="noopener noreferrer"><LandingText>{f.source ?? "Source"}</LandingText><ExternalLink size={13} aria-hidden="true" /></a>
                  : f.source && <small><LandingText>{f.source}</LandingText></small>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="ms-ngo">
        <h2 id="ms-ngo"><LandingText>Who does the work</LandingText></h2>
        <div className={p.ngo}>
          <span aria-hidden="true"><BadgeCheck size={28} /></span>
          <div>
            <b>Sahas Charitable Trust</b>
            <p><LandingText>A registered charity in Palghar, Maharashtra, with 12A and 80G approval. It started CauseKind, and it receives your pledge and runs this mission.</LandingText></p>
          </div>
        </div>
      </section>
    </>
  );
}
