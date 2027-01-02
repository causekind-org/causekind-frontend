"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { LandingText } from "@/components/LandingTranslation";
import { RingLink } from "./bits";
import s from "./give.module.css";

/**
 * "Take action" on phones (owner's pick, 2026-12-12): two rows of real drive
 * photos drifting slowly in opposite directions above the words and buttons.
 * Shown below 761px; desktop keeps the floating round photos (HomeVolunteer).
 * Each row is the photos twice over so the loop has no seam. Reduced motion: still.
 * The rows move only while on screen: off screen they kept slower phones busy (2027-01-02).
 */
export function VolunteerPhone({ photos, action }: { photos: string[]; action: ReactNode }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    if (!sectionRef.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setOnScreen(entries[entries.length - 1].isIntersecting), { rootMargin: "100px" });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={sectionRef} className={`${s.root} ck-x-volphone mx-4 my-6 overflow-hidden rounded-[32px] bg-[var(--wash)] pb-9 pt-6 min-[761px]:hidden`} aria-labelledby="home-volunteer-phone-h">
      <style>{`@keyframes ck-vol-l{to{transform:translateX(-50%)}}@keyframes ck-vol-r{from{transform:translateX(-50%)}to{transform:translateX(0)}}
.ck-vol-l{animation:ck-vol-l 26s linear infinite}.ck-vol-r{animation:ck-vol-r 30s linear infinite}
@media (prefers-reduced-motion:reduce){.ck-vol-l,.ck-vol-r{animation:none}}`}</style>
      {[0, 1].map((row) => {
        const set = row ? [...photos].reverse() : photos;
        return (
          <div key={row} className="mt-2.5 overflow-hidden" aria-hidden>
            <div className={`flex w-max gap-2.5 ${row ? "ck-vol-r" : "ck-vol-l"}`} style={{ animationPlayState: onScreen ? "running" : "paused" }}>
              {[...set, ...set].map((p, k) => (
                <div key={k} className="relative h-[104px] w-[140px] shrink-0 overflow-hidden rounded-[20px] bg-stone-300">
                  <Image src={p} alt="" fill sizes="140px" className="object-cover" />
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <div className="mt-8 flex flex-col items-center gap-3.5 px-5 text-center">
        <span className={s.chip}><LandingText>Take action</LandingText></span>
        <h2 id="home-volunteer-phone-h" className="m-0 text-[2.05rem] font-extrabold leading-[1.05] tracking-[-0.035em]">
          <LandingText>Join us in making</LandingText><br /><LandingText>a difference</LandingText>
        </h2>
        <p className="m-0 max-w-[30ch] text-[0.95rem] leading-relaxed text-[var(--muted)]">
          <LandingText>Give a few hours to pick up, sort or hand over things to people who need them.</LandingText>
        </p>
        <div className={s.volPhoneActions}>
          {action}
          <RingLink href="/about">About our work</RingLink>
        </div>
      </div>
    </section>
  );
}
