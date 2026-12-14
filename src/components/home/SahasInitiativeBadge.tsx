"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { SahasLogo } from "@/components/money-donation/SahasLogo";
import { LandingText, useLandingTranslation } from "@/components/LandingTranslation";

const DISMISS_KEY = "ck-sahas-initiative-dismissed";

/**
 * Small note in the bottom-left corner of the home page: "An initiative by
 * Sahas Charitable Trust" (owner, 2026-12-01). It slides up shortly after the
 * page loads and stays fixed while the visitor scrolls. The cross hides it
 * for the rest of the visit (sessionStorage), so it comes back on a later
 * visit. Mounted only in HomeClient, so it never shows on other pages.
 * Desktop and tablet only: phones show SahasByline under the header (2026-12-14).
 */
export function SahasInitiativeBadge() {
  const [shown, setShown] = useState(false);
  const closeLabel = useLandingTranslation("Close");

  useEffect(() => {
    // Owner 2026-12-09: show it on every home load; the cross only hides it
    // until the next load. Clear the old per-tab flag so it comes back.
    try {
      sessionStorage.removeItem(DISMISS_KEY);
    } catch {
      /* ignore */
    }
    const id = window.setTimeout(() => setShown(true), 1200);
    return () => window.clearTimeout(id);
  }, []);

  function close() {
    setShown(false);
  }

  return (
    <aside
      aria-label="CauseKind and Sahas Charitable Trust"
      aria-hidden={!shown}
      inert={!shown ? true : undefined}
      className={`fixed left-3 right-3 z-40 flex max-md:hidden items-center sm:right-auto sm:max-w-[calc(100vw-2.5rem)] gap-2.5 rounded-xl border border-stone-200 bg-white/95 py-2 pl-2.5 pr-1.5 text-stone-800 shadow-[0_10px_28px_-10px_rgba(28,25,23,0.35)] backdrop-blur-sm transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-stone-100 sm:left-5 bottom-[calc(var(--ck-bottom-chrome,0px)+1rem)] lg:bottom-5 ${
        shown ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <SahasLogo size={28} />
      <p className="m-0 min-w-0 flex-1 text-[0.8rem] font-semibold leading-snug sm:flex-none">
        <LandingText>An initiative by Sahas Charitable Trust</LandingText>
      </p>
      <button
        type="button"
        onClick={close}
        aria-label={closeLabel}
        className="ml-1 grid size-7 shrink-0 place-items-center rounded-md text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ck-home-accent,#b04a15)] dark:text-stone-400 dark:hover:bg-zinc-800 dark:hover:text-stone-100"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
