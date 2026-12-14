"use client";

import { UserRound } from "lucide-react";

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
 * slightly tilted, drifting by in an endless strip with name and role under
 * each. Hover or touch pauses it; reduced motion keeps it still. The strip is
 * the team twice over, so the loop has no seam (the copy is aria-hidden).
 */
export function HomeTeam() {
  return <><TeamFilmstrip /><TeamGrid /></>;
}

/** Tablet and desktop (768px+): the five-column grid from staging, unchanged. */
function TeamGrid() {
  return (
    <section aria-labelledby="home-team-grid-h" className="mx-auto hidden w-full max-w-[1360px] px-5 py-16 sm:px-12 md:block lg:px-20 lg:py-24">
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
              <div className="absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-[28px] rounded-tr-[22px] bg-neutral-200">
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
  const reel = [...TEAM, ...TEAM];
  return (
    <section aria-labelledby="home-team-h" className="w-full overflow-hidden py-12 md:hidden">
      <div className="px-5 text-center">
        <span className="inline-block rounded-lg px-3.5 py-1.5 text-[13px] font-bold" style={{ background: "color-mix(in srgb, var(--ck-role-accent) 13%, transparent)", color: "var(--ck-role-accent)" }}>
          The people behind CauseKind
        </span>
        <h2 id="home-team-h" className="mt-4 font-serif text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl dark:text-stone-50">Meet our team</h2>
        <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-stone-600 dark:text-stone-300">
          The people who check every need and make sure your gift reaches the right hands.
        </p>
      </div>
      <style>{`@keyframes ck-team-reel{to{transform:translateX(-50%)}}
.ck-team-reel{animation:ck-team-reel 38s linear infinite}
.ck-team-strip:hover .ck-team-reel,.ck-team-strip:active .ck-team-reel{animation-play-state:paused}
@media (prefers-reduced-motion:reduce){.ck-team-reel{animation:none}}`}</style>
      <div className="ck-team-strip mt-10">
        <ul className="ck-team-reel m-0 flex w-max list-none gap-5 p-0 px-2.5">
          {reel.map((m, k) => (
            <li key={k} aria-hidden={k >= TEAM.length || undefined} className="w-[200px] shrink-0 sm:w-[240px]" style={{ rotate: `${k % 2 ? 1.5 : -1.5}deg` }}>
              <div className="aspect-[3/4] overflow-hidden rounded-[24px] bg-stone-300 shadow-[0_20px_40px_-28px_rgb(40_25_10/0.6)] dark:bg-zinc-800">
                {m.photo
                  // eslint-disable-next-line @next/next/no-img-element -- small local photos
                  ? <img src={m.photo} alt={k < TEAM.length ? m.name : ""} loading="lazy" draggable={false} className="h-full w-full object-cover" style={{ objectPosition: m.focus ?? "50% 25%" }} />
                  : <span className="grid h-full w-full place-items-center text-stone-400"><UserRound className="h-1/3 w-1/3" strokeWidth={1.2} aria-hidden /></span>}
              </div>
              <h3 className="mt-3 text-center font-serif text-lg font-semibold text-stone-900 dark:text-stone-50">{m.name}</h3>
              <p className="text-center text-xs text-stone-500 dark:text-stone-400">{m.role}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
