"use client";
import { GiftBadge } from "@/features/fundraising/GiftPicker";
import { useTranslations } from "next-intl";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useParams } from "next/navigation";
import Link from "@/components/AppLink";
import { FEATURES } from "@/lib/features";
import { fundraisers, type FundraiserDetail } from "@/lib/api";
import { useFundraisingLabels, formatINR } from "@/features/fundraising/ui";
import s from "@/features/fundraising/fundraising.module.css";
import x from "@/features/fundraising/detail.module.css";
import { ShieldCheck, BadgeCheck, ReceiptText, Share2, ArrowLeft, ArrowRight, ArrowUpRight, FileText, MapPin } from "lucide-react";

import { UiText, useUiText } from "@/components/UiText";
/** F22 — public campaign page, Live (canvas F22-Campaign-Live.dc.html). */
export default function FundraiserPage() {
  const fmt = useFundraisingLabels();
  const ui = useUiText();
  const docLabel = (type: string): string => ({
    MEDICAL_REPORT: ui("Medical report"), TREATMENT_ESTIMATE: ui("Treatment estimate"),
    ENROLMENT_PROOF: ui("Admission or enrolment letter"), FEE_STATEMENT: ui("Fee demand"),
    NEED_PROOF: ui("Proof of need"), INSTITUTION_LETTER: ui("Letter from school or college"),
    EVENT_EVIDENCE: ui("Proof of what happened"), COST_PROOF: ui("Cost proof"), OTHER: ui("Supporting document"),
  } as Record<string, string>)[type] ?? ui("Document");
  const t = useTranslations("fundraiserFlow");
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<FundraiserDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  // Read the clock once, so "days left" stays stable across re-renders.
  const [now] = useState(() => Date.now());
  // Picked quick amount, carried to the donate page (null = let the donor choose there).
  const [pick, setPick] = useState<number | null>(1000);

  useEffect(() => { if (FEATURES.fundraising) fundraisers.detail(Number(id)).then(setD).catch(() => setMissing(true)); }, [id]);

  if (!FEATURES.fundraising || missing) {
    return (
      <div className={`${s.root} ${s.publicTheme}`}><div className={s.wrap} style={{ paddingTop: 64, display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className={s.serif} style={{ fontSize: 28 }}><UiText>This fundraiser isn&apos;t available</UiText></h1>
        <Link href="/fundraisers"><UiText>See other fundraisers</UiText></Link>
      </div></div>
    );
  }
  if (!d) return <div className={`${s.root} ${s.publicTheme}`} aria-busy="true" />;

  const c = d.card;
  const pct = c.target ? Math.min(100, Math.round((c.raised / c.target) * 100)) : 0;
  async function share() {
    const url = window.location.href;
    if (navigator.share) { navigator.share({ title: c.title ?? "Fundraiser", url }).catch(() => {}); return; }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
  }

  const statusLabel = d.acceptingDonations ? ui("Live", "campaign status") : d.status === "PAUSED" ? ui("Paused", "campaign status") : d.outcome ? ui("Outcome published", "campaign status") : d.remaining === 0 ? ui("Target reached", "campaign status") : ui("Collections closed", "campaign status");
  const daysLeft = c.endDate ? Math.max(0, Math.ceil((new Date(c.endDate).getTime() - now) / 86_400_000)) : null;
  const docs = d.documents ?? [];
  const costTotal = d.costs.reduce((sum, r) => sum + (r.amount ?? 0), 0) || 1;
  const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  // Donut slices: each expense's share of the costs, in order.
  const ends = d.costs.map((_, i) => d.costs.slice(0, i + 1).reduce((sum, r) => sum + (r.amount ?? 0), 0) / costTotal * 360);
  const donut = `conic-gradient(${d.costs.map((_, i) => `${SWATCHES[i % SWATCHES.length]} ${i ? ends[i - 1] : 0}deg ${ends[i]}deg`).join(", ") || "#efe7de 0deg 360deg"})`;
  // Same examples as the donate page; never offer more than is still needed.
  const quick = AMOUNTS.filter((a) => d.remaining == null || a <= d.remaining);
  const chosen = pick != null && quick.includes(pick) ? pick : null;
  const bubbleAt = Math.min(92, Math.max(8, pct));
  const top = d.supporters.slice(0, 3);
  const rest = d.supporters.slice(3);
  const jumps: [string, string][] = [
    ["st", d.beneficiary ? t("storyOf", { name: d.beneficiary }) : ui("The story")],
    ["cb", ui("Where the money goes")],
    ...(docs.length > 0 ? [["dc", ui("Documents")] as [string, string]] : []),
    ...(d.updates.length > 0 ? [["up", ui("Updates")] as [string, string]] : []),
    ["sp", ui("Supporters")],
  ];
  const facts: [string, string | null | undefined][] = [
    [ui("Organiser"), c.organiser], [ui("For"), d.beneficiary], [ui("Category"), c.category ? fmt.category(c.category) : null],
    [ui("Location"), c.location], [ui("Raising"), formatINR(c.target)], [ui("Ends"), c.endDate ? fmt.date(c.endDate) : null],
  ];

  return (
    <div className={`${s.root} ${s.publicTheme} ${x.page}`} style={{ fontSize: 16, lineHeight: 1.6 }}>
      <header className={x.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.coverUrl && <img src={c.coverUrl} alt={c.coverAltText ?? ""} />}
        <div className={`${x.container} ${x.heroInner}`}>
          <Link href="/fundraisers" className={x.crumb}><ArrowLeft size={15} aria-hidden="true" /><UiText>All fundraisers</UiText></Link>
          <div className={x.tags}>
            <span className={`${x.tag} ${d.acceptingDonations ? x.tagLive : ""}`}>{statusLabel}</span>
            {c.category && <span className={x.tag}>{fmt.category(c.category)}</span>}
            {c.location && <span className={x.tag}><MapPin size={13} aria-hidden="true" />{c.location}</span>}
            
          </div>
          <h1 className={`${s.serif} ${x.title}`}>{c.title}</h1>
          <p className={x.by}>
            {c.organiser ? t.rich("organisedByRich", { organiser: c.organiser, strong: (chunks) => <strong>{chunks}</strong> }) : ui("Organiser not shown")}
            {d.beneficiary ? t("forBeneficiary", { name: d.beneficiary }) : ""}
          </p>
        </div>
      </header>

      <div className={`${x.container} ${x.layout}`}>
        <div className={x.bento}>
          {/* Phones and tablets (owner, 2026-12-03): the donate card sits below the whole
              story on one column, so give a Donate button up here too. */}
          {d.acceptingDonations && (
            <div className={`${x.mini} ${x.s6}`}>
              <p className={s.tabular}><span className={x.amount} style={{ fontSize: 26 }}>{formatINR(c.raised)}</span> <span className={`${s.muted} ${s.small}`}>{t("confirmedOfTarget", { target: formatINR(c.target) })}</span></p>
              <div className={x.prog} aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
              <Link href={`/fundraisers/${c.id}/donate`} className={x.donate}><UiText>Donate</UiText><ArrowRight size={18} aria-hidden="true" /></Link>
            </div>
          )}

          <nav className={`${x.jump} ${x.s6}`} aria-label={ui("On this page")}>
            {jumps.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>

          <section id="st" className={`${x.tile} ${x.story} ${x.s4}`} aria-labelledby="st-h">
            <h2 id="st-h" className={`${s.serif} ${x.h2}`}>{d.beneficiary ? t("storyOf", { name: d.beneficiary }) : ui("The story")}</h2>
            <p className={x.storyText}>{d.story}</p>
          </section>

          <section className={`${x.tile} ${x.glance} ${x.s2}`} aria-label={ui("At a glance")}>
            <p className={x.eyebrow}><UiText>At a glance</UiText></p>
            <dl className={x.glanceList}>
              {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </section>

          <section id="cb" className={`${x.tile} ${x.s4}`} aria-labelledby="cb-h">
            <h2 id="cb-h" className={`${s.serif} ${x.h2}`}><UiText>Where the money goes</UiText></h2>
            <div className={x.costWrap}>
              <div className={x.donut} style={{ background: donut }} aria-hidden="true">
                <span className={s.tabular}><b>{formatINR(c.target)}</b><UiText>Raising</UiText></span>
              </div>
              <div className={`${x.costList} ${s.tabular}`}>
                {d.costs.map((r, i) => (
                  <div key={i} className={x.costRow}>
                    <span className={x.swatch} style={{ background: SWATCHES[i % SWATCHES.length] }} aria-hidden="true" />
                    <span>{r.expense}</span>
                    <span>{formatINR(r.amount)}</span>
                  </div>
                ))}
                <div className={x.costTotal}><span><UiText>Raising</UiText></span><span>{formatINR(c.target)}</span></div>
              </div>
            </div>
          </section>

          <section className={`${x.tile} ${x.stamp} ${x.s2}`} aria-labelledby="vc">
            <span className={x.stampMark} aria-hidden="true"><BadgeCheck size={30} /></span>
            <h2 id="vc" style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)" }}><UiText>What CauseKind checked</UiText></h2>
            <p className={s.small}><UiText>Our team reviewed the organiser&apos;s identity and the documents behind this need, and checked this page against them before it went live. A review is not a guarantee.</UiText></p>
          </section>

          {docs.length > 0 && (
            <section id="dc" className={`${x.tile} ${x.s6}`} aria-labelledby="dc-h">
              <h2 id="dc-h" className={`${s.serif} ${x.h2}`}><UiText>Documents</UiText></h2>
              <p className={`${s.muted} ${s.small}`}><UiText>The documents behind this need, as sent to our team. Identity and family documents stay private.</UiText></p>
              <div className={x.docs}>
                {docs.map((doc, i) => (
                  <a key={i} className={x.doc} href={doc.url} target="_blank" rel="noreferrer">
                    <span className={x.docIcon} aria-hidden="true"><FileText size={20} /></span>
                    <span style={{ flex: 1, minWidth: 0 }}><strong style={{ display: "block" }}>{docLabel(doc.type)}</strong>{doc.fileName && <span className={`${s.muted} ${s.small}`} style={{ display: "block", overflowWrap: "anywhere" }}>{doc.fileName}</span>}</span>
                    <span className={x.docView}><ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"><UiText>View</UiText></span></span>
                  </a>
                ))}
              </div>
              <p className={`${s.muted} ${s.small}`}><UiText>If a document doesn&apos;t open, reload this page.</UiText></p>
            </section>
          )}

          {d.outcome && (
            <section className={`${x.tile} ${x.s6}`} style={{ borderColor: "#bcd9c6" }} aria-labelledby="oc">
              <h2 id="oc" className={`${s.serif} ${x.h2}`}><UiText>Outcome</UiText></h2>
              {d.outcome.publishedAt && <p className={`${s.small} ${s.muted}`}>{t("publishedReviewed", { date: fmt.date(d.outcome.publishedAt) })}</p>}
              <div><strong className={s.small}><UiText>What the money paid for</UiText></strong><p style={{ whiteSpace: "pre-wrap" }}>{d.outcome.moneyUsed}</p></div>
              <div><strong className={s.small}><UiText>How things are now</UiText></strong><p style={{ whiteSpace: "pre-wrap" }}>{d.outcome.currentSituation}</p></div>
              {d.outcome.evidence.length > 0 && (
                <ul className={s.small} style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                  {d.outcome.evidence.map((e, i) => <li key={i}><strong>{e.label}</strong> · {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer"><UiText>View receipt</UiText></a> : <span className={s.muted}>{e.explanation}</span>}</li>)}
                </ul>
              )}
            </section>
          )}

          {d.updates.length > 0 && (
            <section id="up" className={`${x.tile} ${x.s6}`} aria-labelledby="up-h">
              <h2 id="up-h" className={`${s.serif} ${x.h2}`}><UiText>Updates</UiText></h2>
              <div className={x.timeline}>
                {d.updates.map((u) => (
                  <article key={u.id}>
                    <p className={`${s.small} ${s.muted}`}>{fmt.date(u.decidedAt ?? u.createdAt)}</p>
                    <strong>{u.title}</strong>
                    <p style={{ whiteSpace: "pre-wrap" }}>{u.body}</p>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section id="sp" className={`${x.tile} ${x.s6}`} aria-labelledby="sp-h">
            <h2 id="sp-h" className={`${s.serif} ${x.h2}`}><UiText>Supporters</UiText></h2>
            {d.supporters.length === 0 ? <p className={`${s.small} ${s.muted}`}><UiText>Be the first to support this fundraiser.</UiText></p> : (
              <>
                {/* Leaderboard (owner, 2026-11-26): the server sends supporters biggest donation first. */}
                <ol className={x.podium} style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {top.map((p, i) => (
                    <li key={i} className={`${x.top} ${i === 0 ? x.top1 : ""}`} data-rank={i + 1} aria-label={`Rank ${i + 1}`}>
                      <span className={x.avatar} style={{ background: SWATCHES[i % SWATCHES.length] }} aria-hidden="true">{initials(p.name)}</span>
                      <span style={{ position: "relative", zIndex: 1, display: "flex", flexDirection: "column" }}>
                        <strong style={{ color: "var(--ink)", overflowWrap: "anywhere" }}>{p.name}</strong>
                        <span className={`${s.muted} ${s.small}`}>{fmt.date(p.at)}</span>
                      </span>
                      {p.amount != null && <span className={`${x.topAmt} ${s.tabular}`}>{formatINR(p.amount)}</span>}
                    </li>
                  ))}
                </ol>
                {rest.length > 0 && (
                  <ol className={`${x.rest} ${s.small}`} start={4}>
                    {rest.map((p, i) => (
                      <li key={i} aria-label={`Rank ${i + 4}`}>
                        <span className={`${s.tabular} ${s.muted}`} style={{ width: 22, fontWeight: 700 }}>{i + 4}</span>
                        <span className={x.avatar} style={{ background: SWATCHES[(i + 3) % SWATCHES.length] }} aria-hidden="true">{initials(p.name)}</span>
                        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                          <span style={{ overflowWrap: "anywhere", color: "var(--ink)" }}>{p.name}</span>
                          <span className={s.muted}>{fmt.date(p.at)}</span>
                        </span>
                        {p.amount != null && <strong className={s.tabular} style={{ color: "var(--ink)" }}>{formatINR(p.amount)}</strong>}
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
            <p className={`${s.small} ${s.muted}`}><UiText>Biggest donations first. Supporters who chose to hide their name show as Anonymous.</UiText></p>
          </section>
        </div>

        <aside className={x.card} aria-label={ui("Donate")}>
          {d.status === "PAUSED" && <p className={x.paused} role="status">{d.pauseNotice || ui("Donations are paused while we review some information.")}</p>}
          <div>
            <p className={x.raisedLbl}><UiText>Raised so far</UiText></p>
            <p className={`${x.amount} ${s.tabular}`}>{formatINR(c.raised)}</p>
            <p className={`${s.muted} ${s.small}`}>{t("confirmedOfTarget", { target: formatINR(c.target) })}</p>
            <div className={x.track} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("pctOfTarget", { pct })}>
              <span className={x.trackFill} style={{ width: `${pct}%` }} />
              {[25, 50, 75].map((m) => <span key={m} className={x.trackTick} style={{ left: `${m}%` }} />)}
              <span className={`${x.trackBubble} ${s.tabular}`} style={{ left: `${bubbleAt}%` }}>{pct}%</span>
            </div>
          </div>
          <div className={`${x.facts} ${s.tabular}`}>
            <div><b>{pct}%</b><span><UiText>funded</UiText></span></div>
            <div><b>{c.donationCount}</b><span><UiText>donations</UiText></span></div>
            <div><b>{daysLeft ?? "—"}</b><span><UiText>days left</UiText></span></div>
          </div>
          {d.acceptingDonations && quick.length > 0 && (
            <div className={x.chips}>
              {quick.map((a, index) => (
                <button key={a} type="button" className={`${x.chip} ${s.tabular}`} aria-pressed={pick === a} onClick={() => setPick(pick === a ? null : a)}>
                  {pick === a && <motion.span layoutId="fundraiser-amount" className={x.chipOn} transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  {c.raised > 0
                    ? index === 1 && <GiftBadge label="Most donated" />
                    : index === 0 && <GiftBadge label="Be the first one" />}
                  {formatINR(a)}
                </button>
              ))}
            </div>
          )}
          {d.acceptingDonations
            ? <Link href={`/fundraisers/${c.id}/donate${chosen ? `?amount=${chosen}` : ""}`} className={x.donate}>{chosen ? <>{ui("Donate")} {formatINR(chosen)}</> : <UiText>Donate</UiText>}<ArrowRight size={19} aria-hidden="true" /></Link>
            : <div aria-disabled="true" className={x.closed}>{d.status === "PAUSED" ? ui("Donations paused") : d.remaining === 0 ? ui("Target reached — thank you") : ui("No longer accepting donations")}</div>}
          <button type="button" className={x.share} onClick={share}><Share2 size={16} aria-hidden="true" />{copied ? ui("Link copied") : ui("Share")}</button>
          <div className={x.trust}>
            <span className={x.trustItem}><ShieldCheck size={20} aria-hidden="true" /><UiText>Secured by Razorpay</UiText></span>
            <span className={x.trustItem}><BadgeCheck size={20} aria-hidden="true" /><UiText>Reviewed by CauseKind</UiText></span>
            <span className={x.trustItem}><ReceiptText size={20} aria-hidden="true" />{d.taxReceiptOffered ? ui("80G tax receipt") : ui("Donation certificate")}</span>
          </div>
          <div className={x.note}>
            <strong><UiText>Where your money goes</UiText></strong>
            <span>{t.rich(d.taxReceiptOffered ? "trustNotice80G" : "trustNotice", { pct: d.platformFeePercent, strong: (chunks) => <strong>{chunks}</strong> })}</span>
          </div>
          {c.endDate && <p className={x.fine}>{t("donationCount", { count: c.donationCount })} · {t("endsOnLower", { date: fmt.date(c.endDate) })}</p>}
          <p className={x.fine}><UiText>The total counts only payments our server has confirmed.</UiText></p>
          <Link href={`/fundraisers/${c.id}/report`} className={x.fine} style={{ alignSelf: "flex-start" }}><UiText>Report this fundraiser</UiText></Link>
        </aside>
      </div>
    </div>
  );
}

/** Same example amounts as the donate page (EXAMPLES there). */
const AMOUNTS = [500, 1000, 2500, 5000];
/** Cost slices and supporter initials: distinct, readable with white text. */
const SWATCHES = ["#e07032", "#e07032", "#3d5a80", "#8a5a14", "#6b3f7a", "#2f7f86"];
