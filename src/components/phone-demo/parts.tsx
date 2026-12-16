"use client";

import Image from "next/image";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import type gsap from "gsap";

/* Shared building blocks for the "See how it works" phone demo.
   Colours come from --pa (set by PhoneAnimationSection): rust for givers, navy for people asking for help. */

export const IMG = {
  heart: [400, 358], coin: [388, 284], coins: [369, 383], receipt: [400, 412], clothes: [400, 369],
  teddy: [400, 459], schoolbooks: [400, 339], box: [400, 305], medal: [285, 441],
} as const;

export type DemoObject = { step: number; img: keyof typeof IMG; x: number; y: number; w: number; at: number; tilt: number; drop?: boolean; back?: boolean };
export type DemoStep = { group?: string; Icon: LucideIcon; title: string; desc: string };
/** What a flow uses to write its own part of the timeline. */
export type Director = {
  tl: gsap.core.Timeline;
  $: (name: string) => NodeListOf<Element>;
  /** Seconds on the timeline for a moment inside a step. */
  at: (step: number, seconds: number) => number;
  rise: (name: string, when: number) => void;
  tap: (name: string, when: number) => void;
  show: (name: string, when: number) => void;
  pop: (name: string, when: number) => void;
  burst: (name: string, when: number) => void;
};
export type DemoFlow = {
  heading: string;
  sub: string;
  steps: DemoStep[];
  screens: React.ReactNode[];
  objects: DemoObject[];
  bursts: { name: string; x: number; y: number }[];
  direct: (d: Director) => void;
};

export function FloatingObject({ o, i }: { o: DemoObject; i: number }) {
  const [w, h] = IMG[o.img];
  const height = (o.w * h) / w;
  return (
    <div data-obj={i} className="absolute opacity-0" style={{ left: o.x - o.w / 2, top: o.y - height / 2, width: o.w, height }}>
      <span data-glow className="absolute -inset-[30%] rounded-full bg-[radial-gradient(closest-side,rgba(242,170,80,0.5),transparent)] opacity-0" />
      <Image
        src={`/images/giving-demo/${o.img}.webp`}
        alt=""
        width={w}
        height={h}
        className={`ck-demo-float relative size-full ${o.back ? "opacity-80 blur-[1.5px]" : "drop-shadow-[0_14px_14px_rgba(70,40,15,0.22)]"}`}
        style={{ animationDelay: `${-i * 0.9}s` }}
      />
    </div>
  );
}

/** A small burst of gold dots, played at the two happy moments. */
export const Burst = ({ name, x, y }: { name: string; x: number; y: number }) => (
  <div className="absolute" style={{ left: x, top: y }}>
    {Array.from({ length: 12 }, (_, i) => (
      <span key={i} data-a={name} className={`absolute rounded-full opacity-0 ${i % 3 === 0 ? "size-2 bg-[var(--pa)]" : i % 3 === 1 ? "size-1.5 bg-[#e6b450]" : "size-1 bg-[#f0cf85]"}`} />
    ))}
  </div>
);

/** The round "finger" that presses a button. Its parent must be `relative`. */
export const Tap = ({ name }: { name: string }) => (
  <span data-a={name} className="pointer-events-none absolute left-1/2 top-1/2 -ml-3.5 -mt-3.5 size-7 rounded-full bg-stone-900/30 opacity-0 ring-4 ring-stone-900/10" />
);

export const Back = ({ children }: { children: React.ReactNode }) => (
  <div className="mb-2.5 flex items-center gap-1.5 border-b border-stone-100 pb-2 text-4xs font-bold text-stone-800">
    <ArrowLeft className="size-3 text-stone-500" /> {children}
  </div>
);

export const MainButton = ({ children, tap }: { children: React.ReactNode; tap: string }) => (
  <div data-a={`${tap}-target`} className="relative flex h-8 w-full shrink-0 items-center justify-center rounded-full bg-[var(--pa)] text-4xs font-bold text-white">
    {children}
    <Tap name={tap} />
  </div>
);

export const Photo = ({ src, className }: { src: string; className: string }) => (
  <div className={`relative overflow-hidden bg-stone-100 ${className}`}>
    <Image src={src} alt="" fill sizes="(max-width: 767px) 120px, 290px" className="object-cover" />
  </div>
);

export const SCREEN = "flex h-full flex-col bg-white px-3 pb-5 pt-3 text-stone-900";
