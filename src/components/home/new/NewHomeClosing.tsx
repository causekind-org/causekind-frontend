"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, Award, Heart, Lock, ShieldCheck } from "lucide-react";
import Link from "@/components/AppLink";
import { CategoryName } from "@/components/CategoryName";
import { NewRequestLink } from "@/components/NewRequestLink";
import { LandingText } from "@/components/LandingTranslation";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import { FEATURES } from "@/lib/features";
import { getNgoDrives, type PublicNgoDrive } from "@/lib/api";
import { loginUrlFor } from "@/lib/safeRedirect";
import { useTranslations } from "next-intl";
import { FAQ_ITEMS as ALL_FAQ, type FaqCategory } from "@/app/[locale]/faq/faqItems";
import { CONTACT_INFO } from "@/lib/landingConstants";

const DONOR = "#b04a15";
const DONEE = "#1e3a60";
const NGO = "#1e6b4f";

/**
 * Phase 3 Closing Sections (2026-12-08):
 * - NewHomeDrives: quantity-pledge NGO drives, strictly gated on FEATURES.ngoDrives
 *   with clean loading/empty fallbacks.
 * - NewHomeTrust: real privacy boundaries & completion proof specs without exposing PII.
 * - NewHomeFaq: accessible accordion reusing FAQ_ITEMS.
 * - NewHomeFinalCta: clear final actions respecting auth state and AppLink prefetch policy.
 */

export function NewHomeDrives() {
  const [drives, setDrives] = useState<PublicNgoDrive[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!FEATURES.ngoDrives) return;
    let live = true;
    getNgoDrives()
      .then((rows) => {
        if (live) {
          setDrives((rows ?? []).filter((d) => (d.status ?? "").toUpperCase() === "LIVE"));
          setLoaded(true);
        }
      })
      .catch(() => {
        if (live) setLoaded(true);
      });
    return () => { live = false; };
  }, []);

  // Dev only: with no LIVE drives, show sample cards so the design can be seen.
  // Never shown on staging or production.
  const preview = process.env.NODE_ENV !== "production" && loaded && drives.length === 0;
  if (preview) return <NewHomeDrivesView drives={PREVIEW_DRIVES} loaded />;
  if (!FEATURES.ngoDrives || (loaded && drives.length === 0)) return null;
  return <NewHomeDrivesView drives={drives} loaded={loaded} />;
}

const PREVIEW_DRIVES = [
  { id: -1, title: "Winter blankets for Dharavi", tagline: "Warm blankets for families sleeping in the cold.", photoUrls: ["/images/drive-volunteer-team.webp"], quantityPledged: 64, quantityNeeded: 150, unit: "blankets", donorCount: 23, category: "CLOTHING", status: "LIVE" },
  { id: -2, title: "School kits for 200 kids", tagline: "Bags, books and pencils for a new school year.", photoUrls: ["/images/drive-children-notebooks.webp"], quantityPledged: 120, quantityNeeded: 200, unit: "kits", donorCount: 41, category: "EDUCATION", status: "LIVE" },
  { id: -3, title: "Ration packs for daily workers", tagline: "One month of food for families who lost work.", photoUrls: ["/images/drive-mother-child-ration.webp"], quantityPledged: 0, quantityNeeded: 80, unit: "packs", donorCount: 0, category: "FOOD", status: "LIVE" },
] as unknown as PublicNgoDrive[];

function NewHomeDrivesView({ drives, loaded }: { drives: PublicNgoDrive[]; loaded: boolean }) {

  return (
    <section
      aria-labelledby="new-drives-h"
      className="mx-auto w-full max-w-[1440px] px-4 py-14 sm:px-6 lg:px-10 lg:py-20"
    >
      <span className="text-xs font-extrabold uppercase tracking-[0.14em]" style={{ color: NGO }}>
        <LandingText>NGO drives</LandingText>
      </span>
      <h2
        id="new-drives-h"
        className="mt-2.5 text-3xl font-extrabold leading-[1.06] tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50"
      >
        <LandingText>Give into a drive,</LandingText>{" "}
        <span className="font-serif font-medium italic" style={{ color: NGO }}>
          <LandingText>together.</LandingText>
        </span>
      </h2>
      <p className="mt-3 max-w-xl text-base text-stone-600 dark:text-stone-300">
        <LandingText>
          Approved NGOs collect specific item quantities for one cause. You pledge what you can, and they share handover proof when items reach people.
        </LandingText>
      </p>

      {!loaded ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-hidden>
          {[0, 1, 2].map((k) => (
            <div key={k} className="h-[30rem] animate-pulse rounded-[28px] border border-stone-200 bg-stone-100/80 dark:border-zinc-800 dark:bg-zinc-900" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Card look after the owner's reference (2026-12-11): photo inset in a white card, serif title,
              short story, "N raised of M goal", bar, then supporters and a category tag. */}
          {drives.slice(0, 3).map((d) => {
            const img = ("coverPhotoUrl" in d ? d.coverPhotoUrl : d.referencePhotoUrl) ?? d.photoUrls?.[0] ?? null;
            const done = d.quantityPledged ?? 0;
            const p = d.quantityNeeded > 0 ? Math.min(100, Math.round((done / d.quantityNeeded) * 100)) : 0;
            const story = d.tagline || d.description || d.whoFor || d.ngoOrganizationName || "";
            const people = d.donorCount ?? 0;
            return (
              <Link
                key={d.id}
                href={`/drives/${d.id}`}
                className="group flex flex-col rounded-[28px] border border-stone-200/90 bg-white p-4 text-inherit no-underline shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-30px_rgb(30_60_40/0.45)] focus-visible:outline-2 focus-visible:outline-offset-4 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="relative aspect-[6/5] overflow-hidden rounded-[22px] bg-stone-100 shadow-[0_18px_30px_-22px_rgb(0_0_0/0.6)] dark:bg-zinc-800">
                  {img && (
                    <Image src={img} alt="" fill sizes="(max-width: 768px) 100vw, 420px"
                      className="object-cover grayscale transition duration-500 group-hover:scale-[1.03] group-hover:grayscale-0" />
                  )}
                </div>
                <div className="flex flex-1 flex-col px-1 pb-1 pt-5">
                  <h3 className="line-clamp-2 font-serif text-[1.4rem] font-medium leading-snug text-stone-900 dark:text-stone-50">
                    <TranslatedText text={d.title} />
                  </h3>
                  {story && (
                    <p className="mt-2 truncate text-sm text-stone-500 dark:text-stone-400">
                      <TranslatedText text={story} />
                    </p>
                  )}
                  <p className="mt-4 flex items-baseline gap-2 font-serif text-sm text-stone-600 dark:text-stone-300">
                    <b className="text-xl font-semibold text-stone-900 dark:text-stone-50">{done.toLocaleString("en-IN")}</b>
                    <span>
                      <LandingText>pledged of</LandingText> {d.quantityNeeded.toLocaleString("en-IN")} {d.unit}
                    </span>
                  </p>
                  <span className="mt-2.5 block h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p} aria-label={`${p}%`}>
                    <span className="block h-full rounded-full" style={{ width: `${p}%`, background: NGO }} />
                  </span>
                  <div className="mt-4 flex items-center justify-between gap-3 font-serif text-sm text-stone-600 dark:text-stone-300">
                    <span className="inline-flex items-center gap-2">
                      <Heart size={18} fill="#e05a6d" stroke="none" aria-hidden />
                      {people > 0 ? <>{people.toLocaleString("en-IN")} <LandingText>{people === 1 ? "Supporter" : "Supporters"}</LandingText></> : <LandingText>Be the first supporter</LandingText>}
                    </span>
                    <span className="shrink-0 rounded-full border border-stone-400/70 px-2.5 py-0.5 text-[13px] dark:border-zinc-600">
                      <CategoryName id={d.category} />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-sm text-stone-600 dark:text-stone-300">
        <LandingText>Run an NGO?</LandingText>{" "}
        <Link href="/ngo" className="font-semibold no-underline hover:underline" style={{ color: NGO }}>
          <LandingText>Apply to run drives on CauseKind</LandingText> →
        </Link>
      </p>
    </section>
  );
}

export function NewHomeTrust() {
  return (
    <section
      aria-labelledby="new-trust-h"
      className="mx-auto w-full max-w-[1440px] border-t border-stone-200/80 px-4 py-14 sm:px-6 lg:px-10 lg:py-20 dark:border-zinc-800"
    >
      <div className="max-w-2xl">
        <span className="text-xs font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--ck-role-accent)" }}>
          <LandingText>Trust &amp; privacy</LandingText>
        </span>
        <h2
          id="new-trust-h"
          className="mt-2.5 text-3xl font-extrabold leading-[1.06] tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50"
        >
          <LandingText>Private details stay off the board,</LandingText>{" "}
          <span className="font-serif font-medium italic" style={{ color: "var(--ck-role-accent)" }}>
            <LandingText>handovers stay proven.</LandingText>
          </span>
        </h2>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#1e3a60] dark:text-[#9fc2ed]">
            <Lock className="size-4" aria-hidden />
            <LandingText>What stays private</LandingText>
          </div>
          <ul className="mt-4 grid list-none gap-2.5 p-0 text-sm">
            {[
              ["ID & residence documents", "AI & verification team only"],
              ["Phone numbers & street address", "Masked in-app chat"],
              ["Private donor inventory (/items/new)", "Matching engine only"],
            ].map(([label, badge]) => (
              <li
                key={label}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/70 bg-[#faf8f5] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="font-medium text-stone-800 dark:text-stone-200">
                  <LandingText>{label}</LandingText>
                </span>
                <span className="text-xs font-bold text-[#1e3a60] dark:text-[#9fc2ed]">
                  <LandingText>{badge}</LandingText>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#1e6b4f] dark:text-[#7ee2b8]">
            <ShieldCheck className="size-4" aria-hidden />
            <LandingText>What proves every completion</LandingText>
          </div>
          <ul className="mt-4 grid list-none gap-2.5 p-0 text-sm">
            {[
              ["Donor-generated 4-digit handover code", "5-attempt lockout"],
              ["Dual confirmation (donor + donee)", "Required to close"],
              ["Signed QR certificate (CK-IK-2026-••••)", "Publicly verifiable"],
            ].map(([label, badge]) => (
              <li
                key={label}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/70 bg-[#faf8f5] px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <span className="font-medium text-stone-800 dark:text-stone-200">
                  <LandingText>{label}</LandingText>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1e6b4f] dark:text-[#7ee2b8]">
                  <Award className="size-3.5" aria-hidden />
                  <LandingText>{badge}</LandingText>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function NewHomeFaq() {
  return (
    <section
      aria-labelledby="new-faq-h"
      className="mx-auto grid w-full max-w-[1440px] gap-10 border-t border-stone-200/80 px-4 py-14 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-10 lg:py-20 dark:border-zinc-800"
    >
      <div>
        <span className="text-xs font-extrabold uppercase tracking-[0.14em]" style={{ color: "var(--ck-role-accent)" }}>
          <LandingText>Questions</LandingText>
        </span>
        <h2
          id="new-faq-h"
          className="mt-2.5 text-3xl font-extrabold leading-none tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50"
        >
          <LandingText>Simple answers.</LandingText>
        </h2>
        <p className="mt-3 text-base text-stone-600 dark:text-stone-300">
          <LandingText>Still unsure?</LandingText>{" "}
          <a href={`mailto:${CONTACT_INFO.email}`} className="font-semibold no-underline hover:underline" style={{ color: "var(--ck-role-accent)" }}>
            <LandingText>Write to our team</LandingText>
          </a>
        </p>
      </div>
      <FaqTabs />
    </section>
  );
}

export function NewHomeFinalCta({ isLoggedIn, audience = "guest" }: { isLoggedIn: boolean; audience?: "guest" | "donor" | "donee" }) {
  const listHref = isLoggedIn ? "/items/new" : loginUrlFor("/items/new");
  const needHref = isLoggedIn ? "/requests/new" : loginUrlFor("/requests/new");

  // Signed-in donees get their own closing card in the navy role colour (owner, 2026-12-08).
  if (audience === "donee") {
    return (
      <section className="mx-auto w-full max-w-[1440px] px-4 pb-16 sm:px-6 lg:px-10">
        <div className="grid items-end gap-8 rounded-3xl bg-[#0d1522] p-7 text-white sm:p-12 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <h2 className="text-3xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl">
              <LandingText>Tell donors near you</LandingText>{" "}
              <span className="font-serif font-medium italic text-[var(--ck-role-highlight)]"><LandingText>what would help.</LandingText></span>
            </h2>
            <p className="mt-3 text-sm text-[#a6b0c0]"><LandingText>Free. Only our checking team sees your ID. You confirm every handover with your own code.</LandingText></p>
          </div>
          <div className="grid gap-2.5">
            <NewRequestLink href="/requests/new" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--ck-role-accent)] px-5 text-sm font-bold text-white no-underline ring-1 ring-white/20 transition hover:bg-[var(--ck-role-hover)]">
              <LandingText>Post your first need</LandingText>
              <ArrowRight className="size-4" aria-hidden />
            </NewRequestLink>
            <Link href="/dashboard" className="flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white no-underline transition hover:bg-white/10">
              <LandingText>See my requests</LandingText>
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 pb-16 sm:px-6 lg:px-10">
      <div className="grid items-end gap-8 rounded-3xl bg-[#0e1311] p-7 text-white sm:p-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 className="text-3xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl">
            <LandingText>Someone near you is waiting for</LandingText>{" "}
            <span className="font-serif font-medium italic text-[var(--ck-role-highlight)]">
              <LandingText>what you don&apos;t use.</LandingText>
            </span>
          </h2>
          <p className="mt-3 text-sm text-[#a6b0ab]">
            <LandingText>Free for donors and donees. Verified end-to-end with OTP and QR certificate.</LandingText>
          </p>
        </div>

        <div className="grid gap-2.5">
          <Link
            href="/requests"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white no-underline transition hover:opacity-95"
            style={{ background: DONOR }}
          >
            <LandingText>Browse open requests</LandingText>
            <ArrowRight className="size-4" aria-hidden />
          </Link>

          <div className="grid gap-2 sm:grid-cols-2">
            <Link
              href={listHref}
              className="flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-bold text-white no-underline transition hover:bg-white/10"
            >
              <LandingText>List item privately</LandingText>
            </Link>

            {isLoggedIn ? (
              <NewRequestLink
                href="/requests/new"
                className="flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-bold text-white no-underline transition hover:opacity-95"
                style={{ background: DONEE }}
              >
                <LandingText>Post a need</LandingText>
              </NewRequestLink>
            ) : (
              <Link
                href={needHref}
                className="flex min-h-11 items-center justify-center rounded-xl px-4 text-xs font-bold text-white no-underline transition hover:opacity-95"
                style={{ background: DONEE }}
              >
                <LandingText>Post a need</LandingText>
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Home FAQ as topic tabs (owner, 2026-12-09, idea 3 of the FAQ board): the real /faq
 * questions grouped by their tab; each tab shows its first 5, then "See all questions".
 * The NGO tab follows NGO sign-up, which is still "coming soon" in production.
 */
const FAQ_TOPICS: { id: FaqCategory; label: string }[] = [
  { id: "giving", label: "Giving and getting" },
  { id: "trust", label: "Trust and safety" },
  { id: "money", label: "Money" },
  { id: "ngo", label: "NGOs" },
];

function FaqTabs() {
  const t = useTranslations("faq");
  const topics = FAQ_TOPICS.filter((x) => x.id !== "ngo" || FEATURES.ngoRegistration);
  const [tab, setTab] = useState<FaqCategory>("giving");
  const items = ALL_FAQ.filter((f) => f.category === tab).slice(0, 5);
  return (
    <div>
      <div role="tablist" aria-label="Question topics" className="flex flex-wrap gap-2">
        {topics.map((x) => {
          const on = x.id === tab;
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              id={`faq-tab-${x.id}`}
              aria-selected={on}
              aria-controls="faq-panel"
              onClick={() => setTab(x.id)}
              className="min-h-11 rounded-full px-4 text-sm font-bold transition"
              style={on
                ? { background: "var(--ck-role-accent)", color: "var(--ck-role-on-accent)" }
                : { background: "rgba(120,113,108,0.10)", color: "inherit" }}
            >
              <LandingText>{x.label}</LandingText>
            </button>
          );
        })}
      </div>
      <div id="faq-panel" role="tabpanel" aria-labelledby={`faq-tab-${tab}`} className="mt-4">
        {items.map((f, i) => (
          <details key={`${tab}-${f.q}`} open={i === 0} className="group border-b border-stone-200 py-5 dark:border-zinc-800">
            <summary className="flex cursor-pointer list-none justify-between gap-5 text-[16px] font-semibold text-stone-900 dark:text-stone-50 [&::-webkit-details-marker]:hidden">
              {t(f.q)}
              <span className="transition-transform group-open:rotate-45" style={{ color: "var(--ck-role-accent)" }} aria-hidden>+</span>
            </summary>
            <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-stone-600 dark:text-stone-300">{t(f.a)}</p>
          </details>
        ))}
        <Link href="/faq" className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold no-underline hover:underline" style={{ color: "var(--ck-role-accent)" }}>
          <LandingText>See all questions</LandingText> <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
