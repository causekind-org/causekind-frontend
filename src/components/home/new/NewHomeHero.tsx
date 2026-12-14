"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/AppLink";
import Image from "next/image";
import { ArrowRight, BadgeCheck, BookOpen, ClipboardList, Gift, HandCoins, Heart, HeartHandshake, Home, Play, Shirt } from "lucide-react";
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
    if (FEATURES.ngoDrives) getNgoDrives().then((rows) => { if (live) setDrives((rows ?? []).filter((d) => (d.status ?? "").toUpperCase() === "LIVE")); }).catch(() => {});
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

  // 2026-12-09 (owner): hero rebuilt from a reference layout he supplied —
  // big three-line heading, cut-out hand-over photo on a soft circle,
  // category photo cards, and "what you can do here" rows. CauseKind content
  // and real numbers only; the accent is the visitor's role colour.
  const ROWS = [
    { icon: ClipboardList, t: "Item needs", s: "Real people, each one checked", href: "/requests", n: initialRequests.length },
    { icon: HandCoins, t: "Fundraisers", s: "Money for one person's need", href: "/fundraisers", n: fr.length },
    { icon: HeartHandshake, t: "CauseKind campaigns", s: "Run by Sahas Charitable Trust", href: "/sahas", n: ck.length },
    { icon: BadgeCheck, t: "Certificates", s: "QR proof for every gift", href: "/scan", n: 0 },
  ];
  const CARDS = [
    { img: "/images/stories/education.webp", icon: BookOpen, t: "Education", s: "Books, bags and laptops" },
    { img: "/images/stories/clothing.webp", icon: Shirt, t: "Clothing", s: "Warm clothes for every season" },
    { img: "/images/stories/household.webp", icon: Home, t: "Household", s: "Things that make a home" },
  ];
  const primaryHref = isDonee ? (isLoggedIn ? "/requests/new" : loginUrlFor("/requests/new")) : "/requests";

  return (
    <section aria-labelledby="new-home-h" className="relative overflow-hidden">
      <div className="mx-auto grid w-full max-w-[1320px] items-center gap-10 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-6 lg:pb-16 lg:pt-6">
        {/* Left */}
        <div className="relative z-10">
          <p className="m-0 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.32em] text-stone-500 dark:text-stone-400">
            {isDonee ? <LandingText>Ask once, get help near you</LandingText> : <LandingText>Give what you don&apos;t use</LandingText>}
            <span className="h-px w-10 bg-stone-400/70" aria-hidden />
          </p>
          <h1 id="new-home-h" className="m-0 mt-4 text-[44px] font-extrabold leading-[1.02] tracking-[-0.03em] text-stone-950 sm:text-[60px] xl:text-[66px] dark:text-stone-50">
            {isDonee ? (
              <><LandingText>The Things</LandingText><br /><LandingText>You Need Are</LandingText><br />
                <span className="text-[var(--ck-role-accent)] dark:text-[var(--ck-role-highlight)]"><LandingText>Nearby</LandingText></span></>
            ) : (
              <><LandingText>Your Spare Things</LandingText><br /><LandingText>Can Change</LandingText><br />
                <span className="text-[var(--ck-role-accent)] dark:text-[var(--ck-role-highlight)]"><LandingText>Someone&apos;s Life</LandingText></span></>
            )}
          </h1>
          <p className="mt-5 max-w-[30rem] text-[17px] leading-relaxed text-stone-600 dark:text-stone-300">
            {isDonee
              ? <LandingText>Post what you need. Our team checks it once, and a donor near you offers it. Free, always.</LandingText>
              : <LandingText>People post what they need. Our team checks every person. You hand the item over yourself and get a certificate. Free, always.</LandingText>}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-5">
            <Link href={primaryHref}
              className="inline-flex h-[52px] items-center gap-3 rounded-full bg-[var(--ck-role-accent)] px-7 text-[15px] font-semibold text-[var(--ck-role-on-accent)] no-underline shadow-[0_14px_30px_-14px_var(--ck-role-accent)] transition hover:-translate-y-0.5 hover:bg-[var(--ck-role-hover)]">
              {isDonee ? <LandingText>Post a need</LandingText> : <LandingText>See needs near you</LandingText>}
              <ArrowRight className="size-[18px]" aria-hidden />
            </Link>
            <a href="#how-it-works" className="group inline-flex items-center gap-3 text-sm font-semibold text-stone-900 no-underline dark:text-stone-100">
              <span className="grid size-[52px] place-items-center rounded-full border-4 border-stone-200 bg-white transition group-hover:scale-105 dark:border-zinc-700 dark:bg-zinc-900">
                <Play className="size-4 translate-x-px fill-current" aria-hidden />
              </span>
              <LandingText>See how it works</LandingText>
            </a>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-4">
            {CARDS.map((c) => (
              <Link key={c.t} href="/requests" className="group overflow-hidden rounded-2xl bg-white no-underline shadow-[0_18px_40px_-28px_rgba(28,25,23,.45)] transition hover:-translate-y-1 dark:bg-zinc-900">
                <div className="relative h-24 overflow-hidden sm:h-[110px]">
                  <Image src={c.img} alt="" fill sizes="200px" className="object-cover transition duration-500 group-hover:scale-105" />
                </div>
                <div className="relative px-3 pb-3.5 pt-6 sm:px-3.5">
                  <span className="absolute -top-5 left-3 grid size-10 place-items-center rounded-full bg-white text-[var(--ck-role-accent)] shadow-md dark:bg-zinc-800 dark:text-[var(--ck-role-highlight)]">
                    <c.icon className="size-[18px]" aria-hidden />
                  </span>
                  <b className="block text-[13px] font-semibold text-stone-900 sm:text-sm dark:text-stone-50"><LandingText>{c.t}</LandingText></b>
                  <span className="mt-0.5 hidden text-[11px] text-stone-500 sm:block"><LandingText>{c.s}</LandingText></span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Right: hand-over photo on a soft circle, proof badge, and what you can do here */}
        <div className="relative min-h-[420px] lg:min-h-[620px]">
          {/* Reference look: a big soft circle and a tight, oversized crop of the
              hands passing the box, bleeding past the column like the reference. */}
          <span aria-hidden className="absolute left-[38%] top-1/2 size-[360px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#efe3d1] sm:size-[520px] dark:bg-zinc-800/70" />
          <span aria-hidden className="absolute left-[38%] top-1/2 size-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#efe3d1]/80 sm:size-[640px] dark:border-zinc-800" />
          <div className="absolute -top-6 bottom-0 left-[-12%] right-[230px] overflow-hidden lg:-top-10" style={{ WebkitMaskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 70%, transparent 100%)", maskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 70%, transparent 100%)" }}>
            <Image src="/images/causekind-hero-foreground.webp" alt="Hands passing a box of books, clothes and a teddy bear to someone who needs them" width={1600} height={900} priority
              className="absolute left-1/2 top-1/2 w-[200%] max-w-none -translate-x-[50%] -translate-y-[56%] select-none" />
          </div>
          <p aria-hidden className="absolute right-2 top-2 m-0 rotate-[-8deg] text-right font-serif text-[30px] italic leading-[1.05] text-stone-400/80 sm:text-[36px]">
            <LandingText>Small things,</LandingText><br /><LandingText>big change</LandingText> ♡
          </p>

          <div className="absolute right-0 top-[30%] hidden w-[250px] lg:block">
            <div className="flex items-center gap-3 rounded-full bg-white py-2 pl-2 pr-5 shadow-[0_16px_36px_-20px_rgba(28,25,23,.45)] dark:bg-zinc-900">
              <span className="flex -space-x-3">
                {CARDS.map((c) => (
                  <span key={c.t} className="relative size-10 overflow-hidden rounded-full border-2 border-white dark:border-zinc-900">
                    <Image src={c.img} alt="" fill sizes="40px" className="object-cover" />
                  </span>
                ))}
              </span>
              <span>
                <b className="block text-xl font-extrabold leading-none text-stone-950 dark:text-stone-50">{initialRequests.length}</b>
                <span className="whitespace-nowrap text-[11px] text-stone-500"><LandingText>checked needs open</LandingText></span>
              </span>
            </div>
            <ul className="m-0 mt-6 grid list-none gap-4 p-0">
              {ROWS.map((r) => (
                <li key={r.t}>
                  <Link href={r.href} className="group flex items-center gap-3.5 no-underline">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-[var(--ck-role-accent)] shadow-[0_10px_24px_-14px_rgba(28,25,23,.4)] transition group-hover:scale-105 dark:bg-zinc-900 dark:text-[var(--ck-role-highlight)]">
                      <r.icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <b className="block text-sm font-semibold text-stone-900 dark:text-stone-50"><LandingText>{r.t}</LandingText>{r.n > 0 ? ` · ${r.n}` : ""}</b>
                      <span className="block truncate text-xs text-stone-500"><LandingText>{r.s}</LandingText></span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
