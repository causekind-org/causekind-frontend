"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarHeart, CircleStop, Heart, Mail, PauseCircle, PlayCircle, Receipt, Settings2 } from "lucide-react";
import Link from "@/components/AppLink";
import { LandingText } from "@/components/LandingTranslation";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, monthlyGifts, type MonthlyGiftView, type SahasCampaignDetail } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { categoryCause, causeBySlug, inr } from "./causes";
import { fmtDay, updatesOf } from "./missionData";
import { CampaignPhoto } from "./CampaignPhoto";
import { useMonthlyCampaigns } from "./useMonthlyCampaigns";
import m from "./mp.module.css";

const LABEL: Record<MonthlyGiftView["status"], string> = {
  CREATED: "Waiting for autopay approval", ACTIVE: "Active", PAUSED: "Paused", CANCELLED: "Stopped", COMPLETED: "Finished",
};
const PILL: Record<MonthlyGiftView["status"], string> = {
  CREATED: m.pillWarn, ACTIVE: m.pillOk, PAUSED: m.pillWarn, CANCELLED: m.pillOff, COMPLETED: m.pillOff,
};
const isLive = (g: MonthlyGiftView) => g.status === "CREATED" || g.status === "ACTIVE" || g.status === "PAUSED";

type GiftState = { at: "loading" } | { at: "signin" } | { at: "error"; message: string } | { at: "ready"; gift: MonthlyGiftView };

/** One gift: by the emailed private link (?t=) or, signed in, from the donor's own list. */
export function useGift(id: number, token: string | null): [GiftState, (g: MonthlyGiftView) => void] {
  const { user, isLoading } = useAuth();
  const [fetched, setState] = useState<GiftState>({ at: "loading" });
  const bad = !Number.isFinite(id);
  const signin = !token && !isLoading && !user;
  useEffect(() => {
    if (bad || (!token && (isLoading || !user))) return;
    const fail = (e: unknown) => setState({ at: "error", message: e instanceof ApiError && e.status === 404
      ? "We could not find this monthly gift. Please open the link from your email again." : "Something went wrong. Please try again." });
    if (token) { monthlyGifts.view(id, token).then((gift) => setState({ at: "ready", gift })).catch(fail); return; }
    monthlyGifts.mine().then((list) => {
      const gift = list.find((g) => g.id === id);
      setState(gift ? { at: "ready", gift } : { at: "error", message: "We could not find this monthly gift in your account." });
    }).catch(fail);
  }, [id, token, user, isLoading, bad]);
  const state: GiftState = bad ? { at: "error", message: "This link is not complete. Please open the link from your email again." }
    : signin ? { at: "signin" } : fetched;
  return [state, (gift) => setState({ at: "ready", gift })];
}

/** The live campaign behind a gift, when it is still listed. */
function useCampaignOf(campaignId: number | null): SahasCampaignDetail | null {
  const c = useMonthlyCampaigns();
  return useMemo(() => (c.status === "ready" && campaignId !== null
    ? Object.values(c.data.details).find((d) => d.campaignId === campaignId) ?? null : null), [c, campaignId]);
}

/** Shown when the campaign's own cover does not load: its cause photo, else the pledge page's photo. */
const coverFallback = (d: SahasCampaignDetail | null) =>
  causeBySlug(categoryCause(d?.category ?? null))?.image ?? "/images/monthly-pledge/hero-mother-son.webp";

const q = (token: string | null) => (token ? `?t=${encodeURIComponent(token)}` : "");

function Shell({ children }: { children: React.ReactNode }) {
  return <div className={m.root}><div className={m.wrap} style={{ padding: "32px 20px 72px", display: "flex", flexDirection: "column", gap: 28, maxWidth: 1080 }}>{children}</div></div>;
}

function GiftGate({ state, path }: { state: Exclude<GiftState, { at: "ready" }>; path: string }) {
  if (state.at === "loading") return <div className={m.skel} style={{ height: 320, borderRadius: 32 }} aria-busy="true" aria-label="Loading" />;
  if (state.at === "signin") return (
    <div className={m.state}><b><LandingText>Please sign in to see this gift.</LandingText></b>
      <Link href={loginUrlFor(path)}><LandingText>Sign in</LandingText></Link> · <LandingText>Gave as a guest? Use the link in your email.</LandingText></div>
  );
  return <div className={m.state} role="alert"><b><LandingText>We could not open this gift.</LandingText></b><LandingText>{state.message}</LandingText></div>;
}

/** /monthly-giving/[id] — the monthly trail: what was given, what is next, and the campaign's own updates. */
export function PledgeTrail({ id, token }: { id: number; token: string | null }) {
  const [state] = useGift(id, token);
  const gift = state.at === "ready" ? state.gift : null;
  const detail = useCampaignOf(gift?.campaignId ?? null);
  const updates = updatesOf(detail);
  const gallery = (detail?.page?.gallery ?? []).filter((g) => g.url);
  const cover = detail?.card.imageUrl ?? null;

  return (
    <Shell>
      <Link href="/monthly-giving" style={{ fontSize: 14, fontWeight: 700 }}><LandingText>My monthly giving</LandingText></Link>
      {!gift ? <GiftGate state={state as Exclude<GiftState, { at: "ready" }>} path={`/monthly-giving/${id}`} /> : (
        <>
          <section className={m.tHead} aria-labelledby="tr-h">
            <div className={m.tHeadText}>
              <span className={PILL[gift.status]}><LandingText>{LABEL[gift.status]}</LandingText></span>
              <h1 id="tr-h">{gift.campaignTitle}</h1>
              <dl className={m.tNums}>
                <div><dt><LandingText>given in all</LandingText></dt><dd>{inr(gift.totalGiven)}</dd></div>
                <div><dt><LandingText>{gift.chargesCount === 1 ? "payment" : "payments"}</LandingText></dt><dd>{gift.chargesCount}</dd></div>
                <div><dt><LandingText>every month</LandingText></dt><dd>{inr(gift.amount)}</dd></div>
              </dl>
              <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", color: "#f3e7da" }}>
                <CalendarHeart size={18} aria-hidden="true" />
                {gift.status === "ACTIVE" && gift.nextChargeAt ? <><LandingText>Next payment</LandingText>: <b>{fmtDay(gift.nextChargeAt)}</b></>
                  : gift.status === "CREATED" ? <LandingText>Waiting for your bank or UPI app to approve the autopay.</LandingText>
                  : gift.status === "PAUSED" ? <LandingText>Paused. Nothing is charged until you start it again.</LandingText>
                  : <><LandingText>{gift.endReason ?? "Ended"}</LandingText>{gift.endedAt ? <> · {fmtDay(gift.endedAt)}</> : null}</>}
              </p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                {isLive(gift) && <Link href={`/monthly-giving/${gift.id}/manage${q(token)}`} className={m.cta}><Settings2 size={18} aria-hidden="true" /><LandingText>Manage pledge</LandingText></Link>}
                <a href="#tr-receipts" className={m.ghostDark}><Receipt size={18} aria-hidden="true" style={{ marginRight: 8 }} /><LandingText>Receipts</LandingText></a>
              </div>
            </div>
            {cover && (
              <div className={m.tPic}>
                <CampaignPhoto src={cover} alt={detail?.card.coverAltText} fallback={coverFallback(detail)} />
                <div className={m.tPicCap}><b><LandingText>Since</LandingText> {fmtDay(gift.createdAt)}</b><span><LandingText>A Sahas Charitable Trust campaign on CauseKind</LandingText></span></div>
              </div>
            )}
          </section>

          <section className={m.col} style={{ gap: 20 }} aria-labelledby="tr-upd">
            <h2 id="tr-upd" className={m.h2}><LandingText>From the campaign</LandingText></h2>
            {updates.length === 0 ? (
              <div className={m.state}><b><LandingText>No updates yet</LandingText></b><LandingText>When the campaign posts news, it shows here with its date.</LandingText></div>
            ) : (
              <ol className={m.tList}>
                {updates.map((u, i) => (
                  <li key={u.id} className={m.tCard}>
                    <CampaignPhoto className={m.tCardPic} src={gallery[i]?.url} alt={gallery[i]?.altText} lazy
                      empty={<div className={m.tCardIcon} aria-hidden="true"><span className={m.pulse}><Heart size={24} /></span></div>} />
                    <div className={m.tCardBody}>
                      <div className={m.tCardTop}><h3 style={{ margin: 0, fontSize: 22 }}>{u.title}</h3><time dateTime={u.publishedAt ?? undefined} className={m.fine}>{fmtDay(u.publishedAt)}</time></div>
                      {u.body && <p>{u.body}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section id="tr-receipts" className={m.state} aria-labelledby="tr-rc">
            <b id="tr-rc"><LandingText>Receipts</LandingText></b>
            <Mail size={18} aria-hidden="true" style={{ verticalAlign: "middle", marginRight: 6 }} />
            <LandingText>A receipt is emailed after each payment we receive. A list of past payments is not shown here yet.</LandingText>
          </section>
        </>
      )}
    </Shell>
  );
}

/** /monthly-giving/[id]/manage — pause, start again or stop, each with a plain confirm. */
export function PledgeManage({ id, token }: { id: number; token: string | null }) {
  const [state, setGift] = useGift(id, token);
  const gift = state.at === "ready" ? state.gift : null;
  const detail = useCampaignOf(gift?.campaignId ?? null);
  const [ask, setAsk] = useState<null | "pause" | "resume" | "cancel">(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function run(a: "pause" | "resume" | "cancel") {
    if (!gift) return;
    setBusy(true); setError(null);
    try {
      setGift(await monthlyGifts.act(gift.id, a, token));
      setDone(a === "pause" ? "Paused. Nothing will be charged until you start it again." : a === "resume" ? "Started again. Thank you." : "Stopped. Nothing more will be charged.");
      setAsk(null);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }

  const COPY = {
    pause: { t: "Pause this pledge?", p: "No payment is taken while it is paused. You can start it again any time.", b: "Yes, pause" },
    resume: { t: "Start this pledge again?", p: "Monthly payments start again on the next due date.", b: "Yes, start again" },
    cancel: { t: "Stop this pledge?", p: "Nothing more will be charged. Money already given stays with the campaign and is not refunded.", b: "Yes, stop it" },
  } as const;

  return (
    <Shell>
      <Link href={`/monthly-giving/${id}${q(token)}`} style={{ fontSize: 14, fontWeight: 700 }}><LandingText>Back to my pledge</LandingText></Link>
      {!gift ? <GiftGate state={state as Exclude<GiftState, { at: "ready" }>} path={`/monthly-giving/${id}/manage`} /> : (
        <section className={m.mCard} aria-labelledby="mg-h">
          <div className={m.mTop}>
            {detail?.card.imageUrl
              ? <CampaignPhoto src={detail.card.imageUrl} fallback={coverFallback(detail)} />
              : <span className={m.mThumb} aria-hidden="true" />}
            <div>
              <span className={PILL[gift.status]} style={{ alignSelf: "flex-start" }}><LandingText>{LABEL[gift.status]}</LandingText></span>
              <h1 id="mg-h" style={{ margin: 0, fontSize: 22 }}>{gift.campaignTitle}</h1>
              <b>{inr(gift.amount)} <small style={{ fontSize: 16, fontWeight: 600 }}><LandingText>a month</LandingText></small></b>
            </div>
          </div>

          {done && <p className={m.pillOk} role="status" style={{ alignSelf: "flex-start" }}><LandingText>{done}</LandingText></p>}

          {ask ? (
            <div className={m.ask} role="alertdialog" aria-labelledby="mg-ask">
              <b id="mg-ask"><LandingText>{COPY[ask].t}</LandingText></b>
              <p><LandingText>{COPY[ask].p}</LandingText></p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button type="button" className={m.solidDark} disabled={busy} onClick={() => run(ask)}><LandingText>{busy ? "Please wait…" : COPY[ask].b}</LandingText></button>
                <button type="button" className={m.ghost} disabled={busy} onClick={() => setAsk(null)}><LandingText>Keep it as it is</LandingText></button>
              </div>
            </div>
          ) : isLive(gift) ? (
            <div className={m.actions}>
              {gift.status === "ACTIVE" && <button type="button" className={m.act} onClick={() => { setDone(null); setAsk("pause"); }}><PauseCircle size={24} aria-hidden="true" /><b><LandingText>Pause</LandingText></b><small><LandingText>Skip payments for now</LandingText></small></button>}
              {gift.status === "PAUSED" && <button type="button" className={m.actOn} onClick={() => { setDone(null); setAsk("resume"); }}><PlayCircle size={24} aria-hidden="true" /><b><LandingText>Start again</LandingText></b><small><LandingText>Back to monthly giving</LandingText></small></button>}
              <button type="button" className={m.act} onClick={() => { setDone(null); setAsk("cancel"); }}><CircleStop size={24} aria-hidden="true" /><b><LandingText>Stop</LandingText></b><small><LandingText>End the pledge</LandingText></small></button>
              <a href="#mg-rc" className={m.act}><Receipt size={24} aria-hidden="true" /><b><LandingText>Receipts</LandingText></b><small><LandingText>Emailed after each payment</LandingText></small></a>
            </div>
          ) : (
            <div className={m.state}><b><LandingText>This pledge has ended.</LandingText></b><Link href="/monthly-pledge"><LandingText>Start a new monthly pledge</LandingText></Link></div>
          )}
          {error && <p className={m.err} role="alert">{error}</p>}
          <p id="mg-rc" className={m.fine}><LandingText>Receipts go to your email after each payment. Changing the amount is not available yet: stop this pledge and start a new one.</LandingText></p>
        </section>
      )}
    </Shell>
  );
}

/** /monthly-giving — the signed-in donor's pledges, each opening its trail. */
export function GiftList() {
  const { user, isLoading } = useAuth();
  const [gifts, setGifts] = useState<MonthlyGiftView[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { if (user) monthlyGifts.mine().then(setGifts).catch(() => setError(true)); }, [user]);

  return (
    <Shell>
      <div className={m.secHead}><h1 className={m.h2}><LandingText>My monthly giving</LandingText></h1><p className={m.sub}><LandingText>See, pause or stop the gifts you give every month.</LandingText></p></div>
      {isLoading ? <div className={m.skel} style={{ height: 160 }} aria-busy="true" aria-label="Loading" />
        : !user ? <div className={m.state}><b><LandingText>Please sign in to see your pledges.</LandingText></b><Link href={loginUrlFor("/monthly-giving")}><LandingText>Sign in</LandingText></Link> · <LandingText>Gave as a guest? Use the link in your email.</LandingText></div>
        : error ? <div className={m.state} role="alert"><b><LandingText>Something went wrong.</LandingText></b><LandingText>Please try again.</LandingText></div>
        : !gifts ? <div className={m.skel} style={{ height: 160 }} aria-busy="true" aria-label="Loading" />
        : gifts.length === 0 ? <div className={m.state}><b><LandingText>You have no monthly pledges yet.</LandingText></b><Link href="/monthly-pledge"><LandingText>Start one</LandingText></Link></div>
        : <ul className={m.tList}>{gifts.map((g) => (
            <li key={g.id}><Link href={`/monthly-giving/${g.id}`} className={m.tCard} style={{ textDecoration: "none", color: "inherit" }}>
              <div className={m.tCardBody}>
                <div className={m.tCardTop}><h2>{g.campaignTitle}</h2><span className={PILL[g.status]}><LandingText>{LABEL[g.status]}</LandingText></span></div>
                <p>{inr(g.amount)} <LandingText>a month</LandingText> · {inr(g.totalGiven)} <LandingText>given in all</LandingText> · <LandingText>since</LandingText> {fmtDay(g.createdAt)}</p>
              </div>
            </Link></li>
          ))}</ul>}
    </Shell>
  );
}
