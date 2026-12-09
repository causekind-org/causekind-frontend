"use client";

import { ArrowRight, Building2, HandHeart, PackagePlus, Sparkles } from "lucide-react";
import Link from "@/components/AppLink";
import { NewRequestLink } from "@/components/NewRequestLink";
import { LandingText } from "@/components/LandingTranslation";
import { FEATURES } from "@/lib/features";
import { loginUrlFor } from "@/lib/safeRedirect";

const DONOR = "#b04a15";
const DONEE = "#1e3a60";
const NGO = "#1e6b4f";

/**
 * Phase 2 Asymmetric 4-Path Bento (2026-12-08):
 * Separates the four distinct ways a guest can participate in CauseKind,
 * matching Taxplan-style visual weight hierarchy without duplicating links.
 * Keeps Flow 2 direct offers (/requests) strictly distinct from Flow 1
 * private donor inventory (/items/new), Donee needs (/requests/new), and
 * NGO quantity drives (/requests?type=ngos).
 */
export function NewHomeActionsBento({ isLoggedIn }: { isLoggedIn: boolean }) {
  const listHref = isLoggedIn ? "/items/new" : loginUrlFor("/items/new");
  const needHref = isLoggedIn ? "/requests/new" : loginUrlFor("/requests/new");
  const ngoHref = FEATURES.ngoRegistration ? "/requests?type=ngos" : "/ngo";

  return (
    <section
      aria-labelledby="new-actions-h"
      className="mx-auto w-full max-w-[1440px] border-t border-stone-200/80 px-4 py-14 sm:px-6 lg:px-10 lg:py-20 dark:border-zinc-800"
    >
      <div className="max-w-2xl">
        <span className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#b04a15] dark:text-[#f0b97a]">
          <LandingText>How you can take part</LandingText>
        </span>
        <h2
          id="new-actions-h"
          className="mt-2.5 text-3xl font-extrabold leading-[1.06] tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50"
        >
          <LandingText>Four distinct paths,</LandingText>{" "}
          <span className="font-serif font-medium italic text-[#b04a15] dark:text-[#f0b97a]">
            <LandingText>one verified flow.</LandingText>
          </span>
        </h2>
        <p className="mt-3 text-base leading-relaxed text-stone-600 dark:text-stone-300">
          <LandingText>
            Answer a specific public request, list spare items privately for 10 km matching, post a verified need, or pledge quantities to an NGO drive.
          </LandingText>
        </p>
      </div>

      <div className="mt-9 grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Tall Hero Tile — Flow 2 Direct Offer */}
        <article className="flex min-h-[300px] flex-col justify-between rounded-3xl bg-[#161210] p-7 text-stone-50 shadow-sm sm:p-9 dark:border dark:border-zinc-800">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5a95c]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f0b97a]">
              <Sparkles className="size-3.5" aria-hidden />
              <LandingText>Direct Offer · Flow 2</LandingText>
            </span>
            <h3 className="mt-5 text-2xl font-extrabold leading-tight sm:text-3xl">
              <LandingText>Answer a specific public request</LandingText>
            </h3>
            <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-stone-300 sm:text-[15px]">
              <LandingText>
                Browse verified requests nearby, offer an item you already own (with AI photo screening), or commit to buying and delivering it new.
              </LandingText>
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <span className="text-xs font-medium text-stone-400">
              <LandingText>City &amp; first name only · Dual OTP handover</LandingText>
            </span>
            <Link
              href="/requests"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white no-underline transition hover:-translate-y-0.5"
              style={{ background: DONOR }}
            >
              <LandingText>Explore public requests</LandingText>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </article>

        {/* Right Stack — Private Inventory + Donee/NGO Pair */}
        <div className="grid gap-4">
          {/* Wide Tile — Flow 1 Private Donor Inventory */}
          <article className="flex flex-col justify-between rounded-3xl border border-[#b04a15]/20 bg-[#fdf2ec] p-6 sm:p-7 dark:border-[#b04a15]/30 dark:bg-[#b04a15]/10">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#b04a15] dark:bg-zinc-900 dark:text-[#f0b97a]">
                  <PackagePlus className="size-3.5" aria-hidden />
                  <LandingText>Private Inventory · Flow 1</LandingText>
                </span>
                <h3 className="mt-3 text-xl font-extrabold text-stone-900 sm:text-2xl dark:text-stone-50">
                  <LandingText>List something you own for quiet matching</LandingText>
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                  <LandingText>
                    Your spare items never sit on a public marketplace. Our screening and 10 km matching engine quietly pairs them with verified needs first and asks you before anyone else.
                  </LandingText>
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold text-[#8c380d] dark:text-[#f0b97a]">
                <LandingText>Never publicly browsable · 10 km radius matching</LandingText>
              </span>
              <Link
                href={listHref}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-stone-900 px-4 text-xs font-bold text-white no-underline transition hover:bg-stone-800 dark:bg-white dark:text-stone-900"
              >
                <LandingText>{isLoggedIn ? "List a spare item" : "Log in to list an item"}</LandingText>
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </article>

          {/* Bottom Pair — Post a Need + NGO Drives */}
          <div className="grid gap-4 sm:grid-cols-2">
            <article className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-6 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf1f9] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1e3a60] dark:bg-[#1e3a60]/30 dark:text-[#9fc2ed]">
                  <HandHeart className="size-3.5" aria-hidden />
                  <LandingText>Post a Need</LandingText>
                </span>
                <h3 className="mt-3 text-lg font-extrabold text-stone-900 dark:text-stone-50">
                  <LandingText>Ask for an item you need</LandingText>
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
                  <LandingText>
                    Save household and ID details once in a reusable profile, then submit requests in 3 short steps.
                  </LandingText>
                </p>
              </div>

              <div className="mt-5">
                {isLoggedIn ? (
                  <NewRequestLink
                    href="/requests/new"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e3a60] no-underline hover:underline dark:text-[#9fc2ed]"
                  >
                    <LandingText>Post a need</LandingText>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </NewRequestLink>
                ) : (
                  <Link
                    href={needHref}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e3a60] no-underline hover:underline dark:text-[#9fc2ed]"
                  >
                    <LandingText>Log in to post a need</LandingText>
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                )}
              </div>
            </article>

            <article className="flex flex-col justify-between rounded-3xl border border-stone-200 bg-white p-6 shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e7f4ee] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#1e6b4f] dark:bg-[#1e6b4f]/30 dark:text-[#7ee2b8]">
                  <Building2 className="size-3.5" aria-hidden />
                  <LandingText>NGO Drives</LandingText>
                </span>
                <h3 className="mt-3 text-lg font-extrabold text-stone-900 dark:text-stone-50">
                  <LandingText>Pledge quantities to NGOs</LandingText>
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
                  <LandingText>
                    Approved NGOs collect quantities for schools and shelters and share handover proof photos.
                  </LandingText>
                </p>
              </div>

              <div className="mt-5">
                <Link
                  href={ngoHref}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e6b4f] no-underline hover:underline dark:text-[#7ee2b8]"
                >
                  <LandingText>
                    {FEATURES.ngoRegistration ? "Browse live NGO drives" : "Learn about NGO drives"}
                  </LandingText>
                  <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
