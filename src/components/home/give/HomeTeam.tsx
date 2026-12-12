"use client";

import { useId } from "react";
import { UserRound } from "lucide-react";

/**
 * "Meet our team" — sits right below the founder's note on the new home.
 * To add a real person: fill in name, role and photo (a path under /public,
 * e.g. "/images/team/sushil.webp"). A null photo shows the grey placeholder.
 */
type Member = { name: string; role: string; photo: string | null };

export const TEAM: Member[] = [
  { name: "Gaurav Yadav", role: "Full Stack Developer", photo: "/images/team/gaurav-yadav.webp" },
  { name: "Sushil Motiray", role: "Full Stack Developer", photo: "/images/team/sushil-motiray.webp" },
  { name: "Atharva Raorane", role: "Marketing & Frontend Developer", photo: "/images/team/atharva-raorane.webp" },
  { name: "Prachi Madane", role: "Full Stack Developer", photo: "/images/team/prachi.webp" },
  { name: "Varun Soni", role: "Frontend Developer", photo: "/images/team/varun-soni.webp" },
];

export function HomeTeam() {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="mx-auto w-full max-w-[1360px] px-5 py-16 sm:px-12 lg:px-20 lg:py-24">
      <div className="mx-auto max-w-xl text-center">
        <h2 id={titleId} className="font-serif text-4xl font-semibold tracking-tight text-neutral-900 sm:text-5xl">
          Meet our team
        </h2>
        <p className="mt-4 text-base leading-relaxed text-neutral-600">
          The people who check every need and make sure your gift reaches the right hands.
        </p>
      </div>

      <ul className="-mx-5 mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 lg:mt-16 lg:grid-cols-5">
        {TEAM.map((m, i) => (
          <li key={i} className="group w-[72%] shrink-0 snap-start sm:w-auto">
            <div className="relative aspect-[4/5] w-full">
              {/* Tab */}
              <div className="absolute right-[14%] top-0 h-6 w-[28%] rounded-t-2xl bg-neutral-200" />
              {/* Body */}
              <div className="absolute inset-x-0 bottom-0 top-4 overflow-hidden rounded-[28px] rounded-tr-[22px] bg-neutral-200">
                {m.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.photo}
                    alt={m.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <UserRound aria-hidden className="h-20 w-20 text-neutral-400" strokeWidth={1.2} />
                  </div>
                )}
              </div>
            </div>
            <h3 className="mt-5 font-serif text-2xl font-semibold text-neutral-900">{m.name}</h3>
            <p className="mt-1 text-sm text-neutral-500">{m.role}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
