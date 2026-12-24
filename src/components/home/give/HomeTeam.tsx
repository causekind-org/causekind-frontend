"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { UserRound } from "lucide-react";
import { SwipeHint } from "@/components/home/SwipeHint";
import { XmasSanta } from "@/components/home/christmas/XmasDecor";

/**
 * "Meet our team" — sits right below the founder's note on the new home.
 * To add a real person: fill in name, role and photo (a path under /public,
 * e.g. "/images/team/sushil.webp"). A null photo shows a placeholder.
 * The ?v= tag forces browsers to fetch a replaced photo kept under the same name;
 * bump it whenever a photo is swapped.
 * `focus` ("x% y%") keeps the person in frame when the photo is cropped.
 */
type Member = { name: string; role: string; photo: string | null; focus?: string };

export const TEAM: Member[] = [
  { name: "Gaurav Yadav", role: "Full Stack Developer", photo: "/images/team/gaurav-yadav.webp?v=2026-12-12", focus: "47% 28%" },
  { name: "Sushil Motiray", role: "Full Stack Developer", photo: "/images/team/sushil-motiray.webp?v=2026-12-12", focus: "46% 33%" },
  { name: "Atharva Raorane", role: "Marketing & Frontend Developer", photo: "/images/team/atharva-raorane.webp?v=2026-12-12", focus: "51% 28%" },
  { name: "Prachi Madane", role: "Full Stack Developer", photo: "/images/team/prachi.webp?v=2026-12-12", focus: "53% 20%" },
  { name: "Varun Soni", role: "Frontend Developer", photo: "/images/team/varun-soni.webp?v=2026-12-12", focus: "47% 18%" },
];

/**
 * Phones: the team as a filmstrip (owner's pick, 2026-12-12): full portrait cards,
 * slightly tilted, in an endless strip with name and role under each. It drifts by
 * itself and can be swiped either way (2026-12-14); a touch pauses the drift.
 * Reduced motion: no drift, still swipeable.
 */
export function HomeTeam() {
  return <><TeamFilmstrip /><TeamGrid /></>;
}

/** Tablet and desktop (768px+): the five-column grid from staging, unchanged. */
function TeamGrid() {
  return (
    <section aria-labelledby="home-team-grid-h" className="relative mx-auto hidden w-full max-w-[1360px] px-5 py-16 sm:px-12 md:block lg:px-20 lg:py-24">
      <XmasSanta className="ck-xd-santa-grid" />
      <div className="mx-auto max-w-xl text-center">
        <h2 id="home-team-grid-h" className="font-serif text-4xl font-semibold tracking-tight text-neutral-900 sm:text-5xl dark:text-stone-50">
          Meet our team
        </h2>
        <p className="mt-4 text-base leading-relaxed text-neutral-600 dark:text-stone-300">
          The people who check every need and make sure your gift reaches the right hands.
        </p>
      </div>
      <ul className="mt-12 grid grid-cols-2 gap-6 lg:mt-16 lg:grid-cols-5">
        {TEAM.map((m) => (
          <li key={m.name} className="group">
            <div className="relative aspect-[4/5] w-full">
              <div className="absolute right-[14%] top-0 h-6 w-[28%] rounded-t-2xl bg-neutral-200" />
              <div data-xsnow className="absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-[28px] rounded-tr-[22px] bg-neutral-200">
                {m.photo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={m.photo} alt={m.name} loading="lazy" className="h-full w-full object-cover" />
                  : <div className="flex h-full w-full items-center justify-center"><UserRound aria-hidden className="h-20 w-20 text-neutral-400" strokeWidth={1.2} /></div>}
              </div>
            </div>
            <h3 className="mt-5 font-serif text-2xl font-semibold text-neutral-900 dark:text-stone-50">{m.name}</h3>
            <p className="mt-1 text-sm text-neutral-500 dark:text-stone-400">{m.role}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Phones (< 768px): the filmstrip. */
function TeamFilmstrip() {
  // Three copies of the team, so a swipe either way never reaches an end: the
  // strip starts on the middle copy and jumps back by one copy's width at the edges.
  const reel = [...TEAM, ...TEAM, ...TEAM];
  const strip = useRef<HTMLDivElement>(null);
  const resumeAt = useRef(0);
  const reduced = !!useReducedMotion();

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const copy = () => el.scrollWidth / 3;
    el.scrollLeft = copy();
    // Keep the scroll position inside the middle copy (the jump is invisible: identical content).
    const wrap = () => {
      const c = copy();
      if (el.scrollLeft < c * 0.5) el.scrollLeft += c;
      else if (el.scrollLeft > c * 1.5) el.scrollLeft -= c;
    };
    // Drift slowly on its own; a touch pauses it until 2.5 s after the finger lifts.
    let raf = 0, last = 0, carry = 0;
    const tick = (t: number) => {
      if (last && !reduced && t > resumeAt.current) {
        carry += (t - last) * 0.03; // ~30 px a second
        const step = Math.floor(carry);
        if (step) { el.scrollLeft += step; carry -= step; wrap(); }
      }
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const hold = () => { resumeAt.current = Number.POSITIVE_INFINITY; };
    const release = () => { resumeAt.current = performance.now() + 2500; };
    el.addEventListener("pointerdown", hold);
    el.addEventListener("touchstart", hold, { passive: true });
    window.addEventListener("pointerup", release);
    el.addEventListener("touchend", release);
    el.addEventListener("scroll", wrap, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", hold);
      el.removeEventListener("touchstart", hold);
      window.removeEventListener("pointerup", release);
      el.removeEventListener("touchend", release);
      el.removeEventListener("scroll", wrap);
    };
  }, [reduced]);

  return (
    <section aria-labelledby="home-team-h" className="w-full overflow-hidden py-12 md:hidden">
      <div className="relative px-5 text-center">
        <XmasSanta className="ck-xd-santa-m" />
        <span className="inline-block rounded-lg px-3.5 py-1.5 text-[13px] font-bold" style={{ background: "color-mix(in srgb, var(--ck-role-accent) 13%, transparent)", color: "var(--ck-role-accent)" }}>
          The people behind CauseKind
        </span>
        <h2 id="home-team-h" className="mt-4 font-serif text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">Meet our team</h2>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-stone-600 dark:text-stone-300">
          The people who check every need and make sure your gift reaches the right hands.
        </p>
      </div>
      {/* Swipe it, or let it drift; touching pauses the drift. */}
      <div className="relative mt-10">
        <div ref={strip} className="overflow-x-auto overscroll-x-contain pb-4 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ul className="m-0 flex w-max list-none gap-5 p-0 px-2.5">
            {reel.map((m, k) => (
              <li key={k} aria-hidden={k < TEAM.length || k >= TEAM.length * 2 || undefined} className="w-[200px] shrink-0" style={{ rotate: `${k % 2 ? 1.5 : -1.5}deg` }}>
                <div className="aspect-[3/4] overflow-hidden rounded-[24px] bg-stone-300 shadow-[0_20px_40px_-28px_rgb(40_25_10/0.6)] dark:bg-zinc-800">
                  {m.photo
                    // eslint-disable-next-line @next/next/no-img-element -- small local photos
                    ? <img src={m.photo} alt={k >= TEAM.length && k < TEAM.length * 2 ? m.name : ""} loading="lazy" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: m.focus ?? "50% 25%" }} />
                    : <span className="grid h-full w-full place-items-center text-stone-400"><UserRound className="h-1/3 w-1/3" strokeWidth={1.2} aria-hidden /></span>}
                </div>
                <h3 className="mt-3 text-center font-serif text-lg font-semibold text-stone-900 dark:text-stone-50">{m.name}</h3>
                <p className="text-center text-xs text-stone-500 dark:text-stone-400">{m.role}</p>
              </li>
            ))}
          </ul>
        </div>
        <SwipeHint />
      </div>
    </section>
  );
}
