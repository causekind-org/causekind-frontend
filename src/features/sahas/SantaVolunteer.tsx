"use client";

import { useEffect, useRef, useState } from "react";
import { UiText } from "@/components/UiText";
import { santaFonts } from "./santaFonts";
import "./santaVolunteer.css";

const WORK = [
  "Free eye check-up camps and cataract surgeries",
  "Free education and support for underprivileged students",
  "Blood donation camps",
  "Food distribution drives for people in need",
  "Visits to old age homes and orphanages",
  "Women empowerment programmes",
  "Beach clean-ups and environmental awareness drives",
];

/** The Sahas volunteer behind the Secret Santa drive, shown under the gift shop. */
export function SantaVolunteer() {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  // Plays once, when the section first comes into view.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={ref} data-seen={seen} className={`ckv ${santaFonts} mt-12 overflow-hidden rounded-2xl border border-[#EADFD3] bg-white shadow-[0_18px_40px_-28px_#0006] dark:border-zinc-800 dark:bg-zinc-900`}
      style={{ fontFamily: "var(--ckl-text), system-ui, sans-serif" }} aria-labelledby="santa-volunteer-title">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="relative flex items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_80%_70%_at_50%_45%,#2a6a54,#14483a)] px-8 pb-12 pt-10 md:py-12">
          <div aria-hidden className="ckv-dots absolute inset-0 opacity-25 [background:radial-gradient(circle,#fff_1.2px,transparent_1.6px)_0_0/22px_22px]" />
          <div className="ckv-float relative w-full max-w-[260px]">
          <figure className="ckv-photo relative m-0 w-full max-w-[260px] -rotate-2 rounded-md bg-[#fffaf0] p-3 pb-4 shadow-[0_22px_34px_-14px_#000a] hover:rotate-0">
            <span aria-hidden className="ckv-tape absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-2 rounded-sm bg-[#f2c14e]/85 shadow-sm" />
            <img src="/sahas/saniza-maredia.jpg" alt="Saniza Maredia, smiling, in a white kurta with maroon embroidery"
              width={598} height={720} loading="lazy" className="block aspect-[4/5] w-full rounded-sm object-cover object-top ring-1 ring-black/10" />
            <figcaption className="pt-3 text-center text-lg text-[#14483a]" style={{ fontFamily: "var(--ckl-hand), cursive" }}>Saniza, Sahas</figcaption>
          </figure>
          </div>
        </div>
        <div className="flex flex-col gap-4 p-6 sm:p-8">
          <div className="ckv-in" style={{ "--d": 1 } as React.CSSProperties}>
            <p className="m-0 text-sm font-semibold text-[#a4161a]"><UiText>Volunteer, Sahas Charitable Trust</UiText></p>
            <h2 id="santa-volunteer-title" className="m-0 mt-1 text-[clamp(28px,3vw,38px)] font-normal leading-tight text-[#14483a] dark:text-[#f2e6c9]"
              style={{ fontFamily: "var(--ckl-sign), Georgia, serif" }}>Saniza Maredia</h2>
          </div>
          <p className="ckv-in m-0 text-[17px] leading-relaxed text-[#4A3B30] dark:text-stone-300" style={{ "--d": 2 } as React.CSSProperties}>
            <UiText>Saniza has worked in the social sector for the past five to six years with Sahas Charitable Trust. She has played a big part in this Secret Santa drive and in bringing these children&apos;s wishes to life.</UiText>
          </p>
          <div>
            <p className="ckv-in m-0 mb-2 font-semibold text-[#1F140D] dark:text-stone-100" style={{ "--d": 3 } as React.CSSProperties}><UiText>Her work with Sahas includes</UiText></p>
            <ul className="m-0 list-none gap-x-8 p-0 sm:columns-2 text-[15px] leading-snug text-[#4A3B30] dark:text-stone-300">
              {WORK.map((w, i) => <li key={w} style={{ "--d": 4 + i * 0.6 } as React.CSSProperties} className="ckv-in mb-2.5 flex break-inside-avoid items-start gap-2.5"><span aria-hidden className="mt-px shrink-0 text-[#a4161a]">✦</span><UiText>{w}</UiText></li>)}
            </ul>
          </div>
          <blockquote style={{ "--d": 9, fontFamily: "var(--ckl-hand), cursive" } as React.CSSProperties} className="ckv-in m-0 border-l-4 border-[#f2c14e] pl-4 text-xl leading-snug text-[#14483a] dark:text-[#f2e6c9]">
            <UiText>“Even a small act of kindness can make a meaningful difference in someone&apos;s life.”</UiText>
          </blockquote>
        </div>
      </div>
    </section>
  );
}
