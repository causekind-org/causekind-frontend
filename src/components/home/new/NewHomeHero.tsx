"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/AppLink";
import { Gift, Heart } from "lucide-react";
import { LandingText } from "@/components/LandingTranslation";
import { RotatingText } from "@/components/ui/rotating-text";

/** Words the hero heading rotates through: "Give your ___ to checked people near you." */
// Kept short on purpose: the box is as wide as the longest word, and it has to
// fit beside "Give your" on the same line.
const HERO_ITEMS = ["books", "clothes", "school bags", "toys", "shoes"];

/** Who the home is for (owner, 2026-12-08): guests, signed-in donors and donees share this hero. */
export type HomeAudience = "guest" | "donor" | "donee";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { CategoryName } from "@/components/CategoryName";
import { loginUrlFor } from "@/lib/safeRedirect";
import { formatINR } from "@/features/fundraising/ui";
import { FEATURES } from "@/lib/features";
import {
  fundraisers, sahasCampaigns, getNgoDrives,
  type FundraiserCard, type SahasCampaignCard, type PublicItemRequest, type PublicNgoDrive,
} from "@/lib/api";

/**
 * New guest home, phase 1 (2026-12-08): the hero with two doors beside one
 * panel that rotates between Fundraisers, CauseKind campaigns and Item needs.
 * Replaces HeroSection + HomeSahasCampaigns + HomeFundraisers + the Live Board
 * on the guest home when FEATURES.newHome is on. Design source:
 * _design-drafts/home-focused/index.html.
 *
 * A tab only shows when it has something in it, so with money switched off
 * (no live fundraisers or campaigns) the panel simply shows Item needs.
 */

type Tab = "fr" | "ck" | "drives" | "needs";
const DWELL_MS = 7000;

const DONOR = "#b04a15";
const DONEE = "#1e3a60";

function pct(raised: number, target: number | null) {
  return target && target > 0 ? Math.min(100, Math.round((raised / target) * 100)) : 0;
}
function daysLeft(end: string | null) {
  if (!end) return null;
  const d = Math.ceil((new Date(end).getTime() - Date.now()) / 86_400_000);
  return d > 0 ? d : null;
}

/** Compact need card for the hero panel — same footprint as MoneyCard (owner, 2026-12-08: "compact this part"). */
function NeedCard({ category, title, description, where, urgent, viewHref, giveHref, giveLabel }: {
  category: string; title: string; description?: string | null; where: string; urgent: boolean;
  viewHref: string; giveHref: string; giveLabel: string;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-stone-200 bg-white p-3 transition hover:-translate-y-0.5 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-1.5">
        <span className="rounded-md px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide" style={{ background: "var(--ck-role-soft)", color: "var(--ck-role-accent)" }}>
          <CategoryName id={category} />
        </span>
        {urgent && <span className="rounded-md bg-red-500/10 px-2 py-0.5 text-[10.5px] font-bold uppercase text-red-600"><LandingText>Urgent</LandingText></span>}
      </div>
      <Link href={viewHref} className="mt-2 text-[15px] font-bold leading-snug text-stone-900 no-underline line-clamp-2 hover:underline dark:text-stone-50">
        <TranslatedText text={title} />
      </Link>
      {description && <p className="m-0 mt-1 text-xs leading-relaxed text-stone-500 line-clamp-2 dark:text-stone-400"><TranslatedText text={description} /></p>}
      <p className="m-0 mt-2 truncate text-[11.5px] text-stone-500">{where}</p>
      <Link href={giveHref} className="mt-auto inline-flex items-center justify-center gap-1 rounded-xl pt-0 text-xs font-bold text-white no-underline transition hover:opacity-90" style={{ background: "var(--ck-role-accent)", height: 34, marginTop: 10 }}>
        <LandingText>{giveLabel}</LandingText> →
      </Link>
    </div>
  );
}

function MoneyCard({ href, img, alt, tag, tagTone = "green", title, by, raised, target, foot }: {
  href: string; img: string | null; alt: string; tag: string;
  /** green = checked/verified (and NGO); brand = CauseKind's own campaigns. */
  tagTone?: "green" | "brand"; title: string; by: string;
  raised: number; target: number | null; foot: string;
}) {
  const p = pct(raised, target);
  return (
    <Link href={href} className="group flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white no-underline transition hover:-translate-y-0.5 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
      <div className="relative h-24 overflow-hidden bg-stone-200 dark:bg-zinc-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img && <img src={img} alt={alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
        <span className={`absolute left-2 top-2 rounded-md px-2 py-1 text-[11px] font-bold text-white ${tagTone === "brand" ? "bg-[var(--ck-role-accent)]" : "bg-[#1E6B4F]"}`}>
          <LandingText>{tag}</LandingText>
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="m-0 text-[15px] font-bold leading-snug text-stone-900 dark:text-stone-50"><TranslatedText text={title} /></p>
        <p className="m-0 text-xs text-stone-500 dark:text-stone-400">{by}</p>
        {target ? (
          <>
            <p className="m-0 mt-1 flex items-baseline justify-between text-xs text-stone-500">
              <span><b className="text-base text-stone-900 dark:text-stone-50">{formatINR(raised)}</b> <LandingText>of</LandingText> {formatINR(target)}</span>
              <span>{p}%</span>
            </p>
            <span className="block h-1.5 overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
              <span className="block h-full rounded-full transition-[width] duration-1000" style={{ width: `${p}%`, background: "var(--ck-role-accent)" }} />
            </span>
          </>
        ) : null}
        <p className="m-0 mt-auto pt-1 text-xs text-stone-500">{foot}</p>
      </div>
    </Link>
  );
}

export function NewHomeHero({ initialRequests, isLoggedIn, audience = "guest" }: { initialRequests: PublicItemRequest[]; isLoggedIn: boolean; audience?: HomeAudience }) {
  // Signed-in donors and donees already know which side they are on: no door picker,
  // and the page takes their role colour (--ck-role-*, lib/roleTheme.ts).
  const [door, setDoor] = useState<"give" | "ask">(audience === "donee" ? "ask" : "give");
  const isDonee = audience === "donee";
  const signedIn = audience !== "guest";
  const [fr, setFr] = useState<FundraiserCard[]>([]);
  const [ck, setCk] = useState<SahasCampaignCard[]>([]);
  const [drives, setDrives] = useState<PublicNgoDrive[]>([]);
  const [tab, setTab] = useState<Tab>("needs");
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);
  const picked = useRef(false);

  useEffect(() => {
    let live = true;
    // One retry: a cold backend (NeonDB wakes up) can fail the first call, which used to drop the tab.
    const loadFr = (again: boolean) => fundraisers.live().then((c) => { if (live) setFr(c ?? []); }).catch(() => { if (again && live) setTimeout(() => loadFr(false), 2500); });
    loadFr(true);
    if (FEATURES.ngoRegistration) getNgoDrives().then((rows) => { if (live) setDrives((rows ?? []).filter((d) => (d.status ?? "").toUpperCase() === "LIVE")); }).catch(() => {});
    sahasCampaigns.live()
      .then((all) => { if (live) setCk((all ?? []).filter((c) => c.phase === "OPEN" || c.phase === "UPCOMING")); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const needs = useMemo(() => initialRequests.slice(0, 3), [initialRequests]);
  const tabs = useMemo(() => {
    const t: { key: Tab; label: string }[] = [];
    if (fr.length) t.push({ key: "fr", label: "Fundraisers" });
    if (ck.length) t.push({ key: "ck", label: "CauseKind campaigns" });
    if (drives.length) t.push({ key: "drives", label: "NGO drives" });
    t.push({ key: "needs", label: "Item needs" });
    return t;
  }, [fr.length, ck.length, drives.length]);

  // Open on Fundraisers once they load, unless the visitor already picked a tab.
  useEffect(() => { if (!picked.current && fr.length) setTab("fr"); }, [fr.length]);

  // Rotate between the tabs; pause while the pointer is on the panel.
  useEffect(() => {
    if (tabs.length < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => {
      const i = tabs.findIndex((t) => t.key === tab);
      setTab(tabs[(i + 1) % tabs.length].key);
      setTick((n) => n + 1);
    }, DWELL_MS);
    return () => clearTimeout(id);
  }, [tab, tabs, paused, tick]);

  const head = {
    fr: { t: "Fundraisers for real people", s: "Money raised for one person's need. Each one reviewed by our team.", all: "/fundraisers", allL: "See all fundraisers" },
    ck: { t: "CauseKind campaigns", s: "Food, school and relief help, run by Sahas Charitable Trust. Every campaign checked.", all: "/sahas", allL: "See all campaigns" },
    drives: { t: "NGO drives", s: "Approved NGOs collect many items for one cause. Pledge what you can.", all: "/requests?type=ngos", allL: "See all drives" },
    needs: { t: "Real people. Real needs.", s: "Item requests, each checked by our team.", all: "/requests", allL: "See all needs" },
  }[tab];

  return (
    <section aria-labelledby="new-home-h" className="relative mx-auto w-full max-w-[1500px] px-4 pb-10 pt-6 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-10">
        {/* Left: the promise and the two doors */}
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--ck-role-soft)] px-3 py-1.5 text-[13px] font-semibold text-[var(--ck-role-accent)] dark:bg-[color-mix(in_srgb,var(--ck-role-accent)_20%,transparent)] dark:text-[var(--ck-role-highlight)]">
            <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />
            {isDonee ? <LandingText>Your details stay private</LandingText> : <LandingText>Every person checked by our team</LandingText>}
          </span>
          <h1 id="new-home-h" className="mt-4 text-[40px] font-extrabold leading-[1] tracking-tight text-stone-900 sm:text-5xl xl:text-[58px] dark:text-stone-50">
            <span className="sm:whitespace-nowrap">{isDonee ? <LandingText>Get the</LandingText> : <LandingText>Give your</LandingText>}{" "}
            {/* RotatingText (owner, 2026-12-08): the box follows each word and
                springs to its width, in the visitor's role colour. */}
            <RotatingText
              texts={HERO_ITEMS}
              effect="slide"
              direction="up"
              highlight
              highlightColor="var(--ck-role-accent)"
              style={{ color: "var(--ck-role-on-accent)" }}
              staggerFrom="last"
              staggerDuration={0.02}
              rotationInterval={2600}
              mainClassName="inline-flex align-baseline"
              splitLevelClassName="overflow-hidden pb-[0.12em]"
            />
            </span>
            {/* The second line always starts on its own line, never beside the box (owner, 2026-12-08). */}
            <br />
            {isDonee ? (
              <>
                <LandingText>you need from</LandingText>{" "}
                <span className="font-serif font-medium italic text-[var(--ck-role-accent)] dark:text-[var(--ck-role-highlight)]"><LandingText>kind donors</LandingText></span>{" "}
                <LandingText>near you.</LandingText>
              </>
            ) : (
              <>
                <LandingText>to</LandingText>{" "}
                <span className="font-serif font-medium italic text-[var(--ck-role-accent)] dark:text-[var(--ck-role-highlight)]"><LandingText>checked people</LandingText></span>{" "}
                <LandingText>near you.</LandingText>
              </>
            )}
          </h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-stone-600 dark:text-stone-300">
            {isDonee
              ? <LandingText>Post what you need. Our team checks it once. A donor near you offers it, and you confirm the handover with your code. Free, always.</LandingText>
              : <LandingText>People post what they need. Our team checks every person. You hand the item over yourself, confirm it with their code, and get a certificate. Free, always.</LandingText>}
          </p>

          {!signedIn && <div className="mt-5 grid grid-cols-2 gap-3" role="group" aria-label="What would you like to do?">
            {([
              { key: "give", icon: Gift, title: "I want to give", sub: "Find a need near you", c: DONOR, soft: "#fbeadf" },
              { key: "ask", icon: Heart, title: "I need help", sub: "Post what you need", c: DONEE, soft: "#e4ecf6" },
            ] as const).map((d) => {
              const on = door === d.key;
              return (
                <button key={d.key} type="button" onClick={() => setDoor(d.key)} aria-pressed={on}
                  className="rounded-2xl border-[1.5px] bg-white p-3.5 text-left transition hover:-translate-y-0.5 dark:bg-zinc-900"
                  style={{ borderColor: on ? d.c : "rgb(231 229 228)", boxShadow: on ? `0 0 0 4px ${d.soft}` : undefined }}>
                  <span className="grid size-9 place-items-center rounded-xl" style={{ background: d.soft, color: d.c }}>
                    <d.icon className="size-5" aria-hidden />
                  </span>
                  <b className="mt-2.5 block text-[17px] text-stone-900 dark:text-stone-50"><LandingText>{d.title}</LandingText></b>
                  <span className="text-sm text-stone-500 dark:text-stone-400"><LandingText>{d.sub}</LandingText></span>
                </button>
              );
            })}
          </div>}

          {signedIn ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link href={isDonee ? "/requests/new" : "/requests"} className="inline-flex h-12 items-center rounded-xl bg-[var(--ck-role-accent)] px-5 font-semibold text-[var(--ck-role-on-accent)] no-underline hover:bg-[var(--ck-role-hover)]">
                {isDonee ? <LandingText>Post a need</LandingText> : <LandingText>See needs near you</LandingText>} →
              </Link>
              <Link href={isDonee ? "/dashboard" : "/items/new"} className="inline-flex h-12 items-center rounded-xl border-[1.5px] border-[var(--ck-role-accent)] px-5 font-semibold text-[var(--ck-role-accent)] no-underline hover:bg-[var(--ck-role-soft)] dark:text-[var(--ck-role-highlight)]">
                {isDonee ? <LandingText>My requests</LandingText> : <LandingText>List an item</LandingText>}
              </Link>
            </div>
          ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {door === "give" ? (
              <Link href="/requests" className="inline-flex h-12 items-center rounded-xl px-5 font-semibold text-white no-underline" style={{ background: DONOR }}>
                <LandingText>Browse all needs</LandingText> →
              </Link>
            ) : (
              <Link href={isLoggedIn ? "/requests/new" : loginUrlFor("/requests/new")} className="inline-flex h-12 items-center rounded-xl px-5 font-semibold text-white no-underline" style={{ background: DONEE }}>
                <LandingText>Post a need</LandingText> →
              </Link>
            )}
            <small className="text-[13px] text-stone-500">
              {door === "give" ? <LandingText>No sign-up needed to look</LandingText> : <LandingText>Free. Your details stay private.</LandingText>}
            </small>
          </div>
          )}

          <dl className="mt-6 flex gap-8 border-t border-stone-200 pt-4 dark:border-zinc-800">
            <div><dt className="sr-only">Open needs</dt><dd className="m-0 text-2xl font-bold">{initialRequests.length}</dd><span className="text-[13px] text-stone-500"><LandingText>open needs</LandingText></span></div>
            {fr.length > 0 && <div><dt className="sr-only">Fundraisers</dt><dd className="m-0 text-2xl font-bold">{fr.length}</dd><span className="text-[13px] text-stone-500"><LandingText>live fundraisers</LandingText></span></div>}
            {ck.length > 0 && <div><dt className="sr-only">Campaigns</dt><dd className="m-0 text-2xl font-bold">{ck.length}</dd><span className="text-[13px] text-stone-500"><LandingText>CauseKind campaigns</LandingText></span></div>}
          </dl>
        </div>

        {/* Right: the rotating panel, or the first step of posting a need */}
        {door === "give" ? (
          <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-[0_40px_80px_-60px_rgba(17,22,20,.5)] dark:border-zinc-800 dark:bg-zinc-950"
            onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
            {tabs.length > 1 && (
              <div role="tablist" aria-label="What to show" className="mb-3 flex gap-1 rounded-2xl border border-stone-200 bg-stone-50 p-1 dark:border-zinc-800 dark:bg-zinc-900">
                {tabs.map((t) => {
                  const on = t.key === tab;
                  return (
                    <button key={t.key} role="tab" aria-selected={on} type="button"
                      onClick={() => { picked.current = true; setTab(t.key); setTick((n) => n + 1); }}
                      className={`relative flex-1 overflow-hidden rounded-xl px-2 py-2.5 text-sm font-semibold transition ${on ? "bg-white text-stone-900 shadow-sm dark:bg-zinc-800 dark:text-stone-50" : "text-stone-500"}`}>
                      <LandingText>{t.label}</LandingText>
                      {on && !paused && (
                        <span key={tick} aria-hidden className="absolute inset-x-3 bottom-1 h-0.5 origin-left rounded bg-current opacity-50"
                          style={{ animation: `ck-tabfill ${DWELL_MS}ms linear forwards` }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-start justify-between gap-3 px-1 pb-3">
              <div>
                <h2 className="m-0 text-[17px] font-bold text-stone-900 dark:text-stone-50"><LandingText>{head.t}</LandingText></h2>
                <p className="m-0 mt-0.5 text-[13px] text-stone-500"><LandingText>{head.s}</LandingText></p>
              </div>
            </div>

            <div key={tab} role="tabpanel" className="grid min-h-[360px] content-start gap-3 sm:grid-cols-2 xl:grid-cols-3 [animation:ck-panelin_.5s_cubic-bezier(.22,1,.36,1)]">
              {tab === "fr" && fr.slice(0, 3).map((c) => {
                const d = daysLeft(c.endDate);
                return (
                  <MoneyCard key={c.id} href={`/fundraisers/${c.id}`} img={c.coverUrl} alt={c.coverAltText ?? c.title ?? ""}
                    tag="✓ Reviewed" title={c.title ?? ""} by={[c.organiser, c.location].filter(Boolean).join(" · ")}
                    raised={c.raised} target={c.target}
                    foot={`${c.donationCount} ${c.donationCount === 1 ? "donor" : "donors"}${d ? ` · ${d} days left` : ""}`} />
                );
              })}
              {tab === "ck" && ck.slice(0, 3).map((c) => (
                <MoneyCard key={c.slug} href={`/sahas/${c.slug}`} img={c.imageUrl} alt={c.coverAltText ?? c.title}
                  tag={c.featured ? "Featured" : "CauseKind campaign"} tagTone="brand" title={c.title}
                  by={`Run by Sahas Charitable Trust${c.city ? ` · ${c.city}` : ""}`}
                  raised={c.amountRaised ?? 0} target={c.collectsMoney ? c.targetAmount : null}
                  foot={c.phase === "UPCOMING" ? "Starting soon" : c.collectsItems && !c.collectsMoney ? "Collecting items" : "Open now"} />
              ))}
              {tab === "drives" && drives.slice(0, 3).map((d) => (
                <MoneyCard key={d.id} href={`/drives/${d.id}`} img={d.referencePhotoUrl ?? d.photoUrls?.[0] ?? null} alt=""
                  tag="✓ Approved NGO" title={d.title}
                  by={[d.ngoOrganizationName, d.ngoCity ?? d.locationCity].filter(Boolean).join(" · ")}
                  raised={d.quantityPledged ?? 0} target={null}
                  foot={`${d.quantityPledged ?? 0} of ${d.quantityNeeded} ${d.unit} pledged`} />
              ))}
              {tab === "needs" && needs.map((n) => (
                <NeedCard key={n.id}
                  category={n.category} title={n.title} description={n.description}
                  where={[n.city, `Qty ${n.quantity}`, n.doneeFirstName ?? n.organizationName].filter(Boolean).join(" · ")}
                  urgent={n.urgency === "CRITICAL" || !!n.emergency}
                  viewHref={`/requests/${n.id}`}
                  giveHref={isLoggedIn ? `/requests/${n.id}/offer` : loginUrlFor(`/requests/${n.id}/offer`)}
                  giveLabel={isLoggedIn ? "Give this item" : "Log in to give"} />
              ))}
              {tab === "needs" && needs.length === 0 && (
                <p className="col-span-full py-16 text-center text-sm text-stone-500"><LandingText>New needs appear here as soon as our team checks them.</LandingText></p>
              )}
            </div>
            <div className="flex justify-end px-1 pt-3">
              <Link href={head.all} className="text-[13px] font-semibold text-[var(--ck-role-accent)] no-underline dark:text-[var(--ck-role-highlight)]">
                <LandingText>{head.allL}</LandingText> →
              </Link>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-[0_40px_80px_-60px_rgba(17,22,20,.5)] dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-4 flex gap-2" aria-hidden>
              <span className="h-1.5 flex-1 rounded-full" style={{ background: DONEE }} />
              <span className="h-1.5 flex-1 rounded-full bg-stone-200" />
              <span className="h-1.5 flex-1 rounded-full bg-stone-200" />
            </div>
            <h2 className="m-0 text-xl font-bold text-stone-900 dark:text-stone-50"><LandingText>Ask for what you need</LandingText></h2>
            <p className="m-0 mt-1 text-sm text-stone-500"><LandingText>Three short steps. We save your details for next time.</LandingText></p>
            <ol className="mt-5 grid gap-3 pl-0">
              {["Tell us what you need and why it helps", "Our team checks your details", "A donor near you offers it, and you meet with a code"].map((s, i) => (
                <li key={s} className="flex items-center gap-3 rounded-xl border border-stone-200 p-3 text-[15px] dark:border-zinc-800">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold text-white" style={{ background: DONEE }}>{i + 1}</span>
                  <LandingText>{s}</LandingText>
                </li>
              ))}
            </ol>
            <p className="mt-4 rounded-xl bg-[#e4ecf6] p-3 text-[13px] text-[#12253f] dark:bg-[#1e3a60]/30 dark:text-[#a9c6ec]">
              🔒 <LandingText>Only our checking team sees your ID. Donors see your first name, city and need, never your phone number.</LandingText>
            </p>
            <Link href={isLoggedIn ? "/requests/new" : loginUrlFor("/requests/new")} className="mt-5 flex h-12 items-center justify-center rounded-xl font-semibold text-white no-underline" style={{ background: DONEE }}>
              <LandingText>Post a need</LandingText>
            </Link>
          </div>
        )}
      </div>
      <style>{`@keyframes ck-tabfill{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes ck-panelin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){[role=tabpanel]{animation:none!important}}`}</style>
    </section>
  );
}
