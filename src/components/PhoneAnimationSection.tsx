"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { gsap as Gsap } from "gsap";
import { loadGsap } from "@/lib/gsapLoader";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Burst, FloatingObject, type DemoFlow, type Director } from "./phone-demo/parts";
import { guestFlow } from "./phone-demo/guestFlow";
import { donorFlow } from "./phone-demo/donorFlow";
import { doneeFlow } from "./phone-demo/doneeFlow";
import { XmasSantaHat } from "@/components/home/christmas/XmasDecor";

/*
 * "See how it works": a phone that plays the app, with the steps listed beside it.
 * Each audience has its own story in ./phone-demo (guest, donor, donee).
 * GSAP plays the small moments inside the phone; Framer Motion moves the screens,
 * the step list, and the phone itself.
 */

/** Seconds each step stays on screen. Change this to make the whole demo slower or faster. */
const STEP_SECONDS = 4.6;
/* Layout box around the phone, in pixels before zoom. */
const STAGE_W = 420;
const STAGE_H = 548;
/* Where the phone body (with its side buttons) sits inside the stage. */
const PHONE_LEFT = 102;
const PHONE_RIGHT = 370;

type Audience = "guest" | "donor" | "donee";
const FLOWS: Record<Audience, DemoFlow> = { guest: guestFlow, donor: donorFlow, donee: doneeFlow };
/** --pa = main colour, --pa-dark = the same for text in dark mode. Rust for givers, navy for donees. */
const RUST = { "--pa": "#b04a15", "--pa-dark": "#fdba74" } as React.CSSProperties;
const NAVY = { "--pa": "#1e3a60", "--pa-dark": "#7fb0e8" } as React.CSSProperties;

const SOFT = [0.5, 0, 0.15, 1] as const;
const GLIDE = [0.22, 1, 0.36, 1] as const;

function buildTimeline(gsap: typeof Gsap, root: HTMLElement, flow: DemoFlow) {
  const $ = (name: string) => root.querySelectorAll(`[data-a="${name}"]`);
  const tl = gsap.timeline({ paused: true, repeat: -1, defaults: { ease: "power3.out", duration: 0.5 } });
  const at = (step: number, seconds: number) => step * STEP_SECONDS + seconds;

  const director: Director = {
    tl, $, at,
    rise: (name, when) => { tl.fromTo($(name), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.65, stagger: 0.1 }, when); },
    show: (name, when) => { tl.fromTo($(name), { opacity: 0 }, { opacity: 1, duration: 0.3 }, when); },
    pop: (name, when) => { tl.fromTo($(name), { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.8)" }, when); },
    tap: (name, when) => {
      tl.fromTo($(name), { opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1, duration: 0.3 }, when);
      tl.to($(name), { opacity: 0, scale: 1.5, duration: 0.3 }, when + 0.38);
      // the whole phone gives slightly with each tap
      tl.to($("hand"), { keyframes: [{ y: 4, rotation: 0.35, duration: 0.14, ease: "power2.out" }, { y: 0, rotation: 0, duration: 0.55, ease: "power2.out" }] }, when + 0.2);
      const target = $(`${name}-target`);
      if (target.length) tl.fromTo(target, { scale: 1 }, { scale: 0.96, duration: 0.14, yoyo: true, repeat: 1, ease: "power2.inOut" }, when + 0.22);
    },
    burst: (name, when) => {
      tl.fromTo(
        $(name),
        { opacity: 1, scale: 1, x: 0, y: 0 },
        {
          x: (i: number) => Math.cos((i / 12) * Math.PI * 2) * (46 + (i % 3) * 22),
          y: (i: number) => Math.sin((i / 12) * Math.PI * 2) * (46 + (i % 3) * 22),
          opacity: 0, scale: 0.3, duration: 1.1, ease: "power2.out", immediateRender: false,
        },
        when,
      );
    },
  };
  flow.direct(director);

  // Floating objects: swing in, glow as they settle, drift away when the step ends.
  flow.objects.forEach((o, i) => {
    const el = root.querySelector(`[data-obj="${i}"]`);
    if (!el) return;
    const start = at(o.step, o.at);
    tl.fromTo(
      el,
      { opacity: 0, scale: 0.45, y: o.drop ? -110 : 60, rotation: o.tilt * -2.2 },
      { opacity: 1, scale: 1, y: 0, rotation: o.tilt, duration: 1.1, ease: "back.out(1.35)" },
      start,
    );
    if (!o.back) {
      tl.fromTo(
        el.querySelector("[data-glow]"),
        { opacity: 0, scale: 0.6 },
        { keyframes: [{ opacity: 1, scale: 1, duration: 0.4 }, { opacity: 0, scale: 1.35, duration: 0.9 }], ease: "power1.out" },
        start + 0.45,
      );
    }
    tl.to(el, { opacity: 0, scale: 0.8, y: -36, duration: 0.5, ease: "power2.in" }, at(o.step + 1, -0.5));
  });

  // Every step lasts the same time, even if its last moment ends early.
  tl.set({}, {}, flow.steps.length * STEP_SECONDS);
  return tl;
}

/** A new audience (for example after logging in) starts a fresh story. */
export function PhoneAnimationSection({ audience = "guest" }: { audience?: Audience }) {
  return <PhoneDemo key={audience} audience={audience} />;
}

function PhoneDemo({ audience }: { audience: Audience }) {
  const flow = FLOWS[audience];
  const sectionRef = useRef<HTMLElement>(null);
  const screensRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const reducedRef = useRef(false); // device has motion turned off: show still screens
  const still = useReducedMotion() ?? false;
  const dotId = useId();

  const [step, setStep] = useState(0);
  const [phoneZoom, setPhoneZoom] = useState(1);
  // Below 768px the phone sits beside its caption, cropped to its body, without the floating objects.
  const [narrow, setNarrow] = useState(false);
  const stepFrac = useMotionValue(0);
  const n = flow.steps.length;
  // The group ("Give money" / "Give items") the current step belongs to.
  const group = flow.steps.slice(0, step + 1).reverse().find((s) => s.group)?.group;
  const current = flow.steps[step];

  // The phone rises into view once, then leans a little toward the mouse.
  const riseY = useMotionValue(0);
  const riseOpacity = useMotionValue(1);
  const tiltX = useSpring(0, { stiffness: 60, damping: 18 });
  const tiltY = useSpring(0, { stiffness: 60, damping: 18 });

  // Desktop: as tall as fits under the top menu, but never wider than ~40% of the
  // screen (at 1024px it pushed the floating hearts off the edge). Tablet: beside
  // the steps, ~44% of the width. Phone: beside its caption.
  useEffect(() => {
    const fit = () => {
      const w = window.innerWidth;
      setNarrow(w < 768);
      // Phone: the body takes ~40% of the row, the caption the rest.
      setPhoneZoom(w >= 1024
        ? Math.min(1.3, Math.max(0.85, (window.innerHeight - 168) / STAGE_H), (w * (w < 1280 ? 0.34 : 0.4)) / STAGE_W)
        : w >= 768 ? Math.min(0.9, (w * 0.44) / STAGE_W)
        : Math.min(0.6, Math.max(0.46, ((w - 40) * 0.4) / (PHONE_RIGHT - PHONE_LEFT))));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const screens = screensRef.current;
    if (!section || !screens) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let tl: gsap.core.Timeline | undefined;
    let ctx: gsap.Context | undefined;
    let inView = false;
    let stopped = false;
    // gsap arrives after the page is idle; the phone shows its first screen until then.
    loadGsap().then(({ gsap }) => {
    if (stopped) return;
    ctx = gsap.context(() => { tl = buildTimeline(gsap, screens, flow); });
    const timeline = tl!;
    tlRef.current = timeline;
    timeline.eventCallback("onUpdate", () => {
      const t = timeline.time();
      const i = Math.min(flow.steps.length - 1, Math.floor(t / STEP_SECONDS));
      setStep(i); // React skips the render when the number is unchanged
      // How far through this step: fills the phone view's progress segment, no re-render.
      stepFrac.set(reduced ? 1 : Math.min(1, (t - i * STEP_SECONDS) / STEP_SECONDS));
    });
    if (reduced) {
      reducedRef.current = true;
      timeline.seek(STEP_SECONDS * 0.87, false);
    } else if (inView) timeline.play();
    }).catch(() => { /* offline: the still first screen stays */ });

    // Play only while the section can be seen.
    const seen = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (inView && !reduced) tl?.play();
      else tl?.pause();
    }, { threshold: 0.25 });
    seen.observe(section);

    let risen: IntersectionObserver | undefined;
    if (!reduced) {
      riseY.set(130);
      riseOpacity.set(0);
      risen = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        risen?.disconnect();
        animate(riseY, 0, { type: "spring", stiffness: 55, damping: 15 });
        animate(riseOpacity, 1, { duration: 0.9, ease: GLIDE });
      }, { threshold: 0.15 });
      risen.observe(screens);
    }
    return () => { stopped = true; seen.disconnect(); risen?.disconnect(); ctx?.revert(); tl?.kill(); tlRef.current = null; };
  }, [flow, riseY, riseOpacity, stepFrac]);

  // With motion turned off, jump to the moment the step's screen is fully filled in.
  const goTo = (i: number) => tlRef.current?.seek(i * STEP_SECONDS + (reducedRef.current ? STEP_SECONDS * 0.87 : 0), false);

  const lean = (e: React.PointerEvent) => {
    if (still || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    tiltY.set(((e.clientX - r.left) / r.width - 0.5) * 9);
    tiltX.set(((e.clientY - r.top) / r.height - 0.5) * -6);
  };
  const straighten = () => { tiltX.set(0); tiltY.set(0); };

  const move = still ? { duration: 0 } : { duration: 0.9, ease: SOFT };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="see-it-work-h"
      style={audience === "donee" ? NAVY : RUST}
      onPointerMove={lean}
      onPointerLeave={straighten}
      className="relative overflow-x-clip py-12 md:py-16 lg:flex lg:min-h-[100dvh] lg:flex-col lg:justify-center lg:pb-14 lg:pt-[104px]"
    >
      {/* Phones: heading; then the phone and the words for its current step side by
          side, like a captioned screenshot; then one slim row of step bars and arrows.
          From 768px: the step list on the left, the phone on the right. */}
      <div className="mx-auto grid w-full max-w-7xl grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-6 px-5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-8 md:gap-y-5 md:px-6 lg:grid-cols-[minmax(0,460px)_auto] lg:justify-center lg:gap-x-16 xl:grid-cols-[minmax(0,540px)_auto] xl:gap-x-28">
        <div className="col-span-2 text-center md:col-span-1 md:self-end md:text-left">
          <span className="md:hidden">How it works</span>
          <h2 id="see-it-work-h" className="text-2xl font-extrabold tracking-tight text-stone-900 dark:text-white sm:text-4xl">
            {flow.heading}
          </h2>
          <p className="mt-1.5 text-sm font-medium text-stone-600 dark:text-stone-400 sm:mt-2 sm:text-base">{flow.sub}</p>
        </div>

        {/* Phones: the words for the step on screen, right beside the phone. */}
        <div className="col-start-2 row-start-2 min-w-0 self-center md:hidden">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--pa)] dark:text-[var(--pa-dark)]">{group}</span>
            <span className="text-xs font-semibold tabular-nums text-stone-600 dark:text-stone-400">{step + 1}/{n}</span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} className="mt-3" aria-live="polite"
              initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }}
              transition={still ? { duration: 0 } : { duration: 0.35, ease: GLIDE }}>
              <span className="flex size-9 items-center justify-center rounded-full bg-[var(--pa)] text-white dark:bg-[var(--pa-dark)] dark:text-stone-900">
                <current.Icon className="size-4" aria-hidden />
              </span>
              <span className="mt-2.5 block text-[17px] font-bold leading-[1.25] text-stone-900 dark:text-white">{current.title}</span>
              <span className="mt-1.5 block text-sm leading-[1.5] text-stone-600 dark:text-stone-400">{current.desc}</span>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Phones: every step as a bar (tap to jump; the current one fills in time
            with the phone), with previous and next at the end of the row. */}
        <div className="col-span-2 row-start-3 flex items-center gap-3 md:hidden">
          <div className="flex flex-1 items-center gap-1.5">
            {flow.steps.map((s, i) => (
              <button key={s.title} type="button" onClick={() => goTo(i)} aria-label={`${i + 1}. ${s.title}`}
                aria-current={i === step ? "step" : undefined} className="relative h-10 flex-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--pa)]">
                <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800">
                  <motion.span className="block h-full origin-left rounded-full bg-[var(--pa)] dark:bg-[var(--pa-dark)]"
                    style={{ scaleX: i < step ? 1 : i === step ? stepFrac : 0 }} />
                </span>
              </button>
            ))}
          </div>
          {[-1, 1].map((d) => (
            <button key={d} type="button" onClick={() => goTo((step + d + n) % n)} aria-label={d < 0 ? "Previous step" : "Next step"}
              className="flex size-10 shrink-0 items-center justify-center rounded-full border border-stone-200 text-stone-700 transition-colors hover:border-[var(--pa)] hover:bg-[var(--pa)] hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--pa)] dark:border-zinc-700 dark:text-stone-200">
              {d < 0 ? <ChevronLeft className="size-[18px]" aria-hidden /> : <ChevronRight className="size-[18px]" aria-hidden />}
            </button>
          ))}
        </div>

        <ol className="order-2 m-0 hidden list-none self-start p-0 md:col-start-1 md:row-start-2 md:block lg:min-h-[420px]">
          {flow.steps.map((s, i) => {
            const on = i === step;
            return (
              <li key={s.title} className={s.group && i > 0 ? "mt-5" : ""}>
                {s.group && <p className="mb-1 text-sm font-bold text-[var(--pa)] dark:text-[var(--pa-dark)]">{s.group}</p>}
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-current={on ? "step" : undefined}
                  className="group flex w-full cursor-pointer gap-4 rounded-2xl py-1.5 text-left focus-visible:outline-2 focus-visible:outline-[var(--pa)]"
                >
                  <span className="relative isolate flex size-9 shrink-0 items-center justify-center rounded-full bg-white dark:bg-zinc-900">
                    {/* One coloured dot that glides from step to step. */}
                    {on && (
                      <motion.span
                        layoutId={dotId}
                        aria-hidden
                        transition={still ? { duration: 0 } : { type: "spring", stiffness: 95, damping: 18 }}
                        className="absolute -inset-[3px] rounded-full bg-[var(--pa)]"
                      >
                        <span className="ck-step-glow" />
                      </motion.span>
                    )}
                    <s.Icon className={`relative size-4 transition-colors duration-500 ${on ? "text-white" : "text-stone-600 dark:text-stone-300"}`} />
                  </span>
                  <span className="min-w-0 flex-1 pt-1.5">
                    <motion.span
                      initial={false}
                      animate={{ scale: on ? 1.35 : 1 }}
                      transition={move}
                      style={{ originX: 0 }}
                      className={`block text-base font-bold leading-6 transition-colors duration-[900ms] ${on ? "text-stone-900 dark:text-white" : "text-stone-600 group-hover:text-[var(--pa)] dark:text-zinc-400 dark:group-hover:text-[var(--pa-dark)]"}`}
                    >
                      {s.title}
                    </motion.span>
                    <motion.span initial={false} animate={{ height: on ? "auto" : 0 }} transition={move} className="block overflow-hidden">
                      <motion.span
                        initial={false}
                        animate={on ? { opacity: 1, y: 0, filter: "blur(0px)" } : { opacity: 0, y: 8, filter: "blur(4px)" }}
                        transition={still ? { duration: 0 } : on ? { duration: 0.7, delay: 0.3, ease: GLIDE } : { duration: 0.35 }}
                        className="block min-h-[66px] pb-2 pt-2.5 text-[15px] font-medium leading-6 text-stone-600 dark:text-stone-400 lg:max-w-[430px]"
                      >
                        {s.desc}
                      </motion.span>
                    </motion.span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* Phone */}
        {/* Phones: left column, cropped to the phone's own body so it lines up with the
            text; the stage box is wider than the phone (room for floating objects). */}
        <div className="relative col-start-1 row-start-2 flex justify-center md:col-start-2 md:row-span-2 md:row-start-1">
          <div ref={screensRef} aria-hidden className="pointer-events-none relative"
            style={{ width: STAGE_W, height: STAGE_H, zoom: phoneZoom, ...(narrow ? { marginLeft: -PHONE_LEFT, marginRight: -(STAGE_W - PHONE_RIGHT) } : null) }}>
            {/* After effect: a soft wave of colour leaves the phone each time the step changes. */}
            {!still && (
              <motion.span
                key={`wave-${step}`}
                className="absolute left-[20px] top-[60px] h-[430px] w-[430px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--pa)_26%,transparent),transparent)] dark:bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--pa-dark)_22%,transparent),transparent)]"
                initial={{ opacity: 0, scale: 0.75 }}
                animate={{ opacity: [0, 1, 0], scale: 1.3 }}
                transition={{ duration: 2.2, ease: "easeOut" }}
              />
            )}
            {!narrow && flow.objects.map((o, i) => o.back && <FloatingObject key={i} o={o} i={i} />)}

            {/* The phone (drawn in CSS) with the live screens inside. */}
            <motion.div className="absolute inset-0" style={{ y: riseY, opacity: riseOpacity, rotateX: tiltX, rotateY: tiltY, transformPerspective: 1200 }}>
              <div className="ck-hand-float absolute inset-0">
                <div data-a="hand" className="absolute inset-0 origin-[55%_100%]">
                  <XmasSantaHat />
                  {/* Phone body: side buttons, metal edge, black bezel. */}
                  <span className="absolute left-[363px] top-[128px] h-[58px] w-[5px] rounded-r-[3px] bg-gradient-to-r from-stone-800 to-stone-500" />
                  <span className="absolute left-[103px] top-[112px] h-[38px] w-[5px] rounded-l-[3px] bg-gradient-to-l from-stone-800 to-stone-500" />
                  <span className="absolute left-[103px] top-[160px] h-[38px] w-[5px] rounded-l-[3px] bg-gradient-to-l from-stone-800 to-stone-500" />
                  <div className="absolute left-[106px] top-px h-[530px] w-[259px] rounded-[38px] bg-gradient-to-br from-stone-500 via-stone-900 to-stone-600 p-[2.5px] shadow-[0_34px_54px_-22px_rgba(60,35,15,.42),0_10px_22px_-10px_rgba(60,35,15,.22)]">
                    <div className="h-full w-full rounded-[35.5px] bg-[#0b0a0a]" />
                  </div>
                  <div className="absolute left-[117px] top-[12px] h-[508px] w-[237px] overflow-hidden rounded-[27px] bg-white">
                    <div className="relative z-20 flex items-center justify-between bg-white px-5 pt-2.5">
                      <span className="text-4xs font-bold text-stone-800">9:41</span>
                      <span className="h-[9px] w-[18px] rounded-[2.5px] border border-stone-800 p-[1.5px]"><span className="block h-full w-3 rounded-[1px] bg-stone-800" /></span>
                    </div>
                    <div className="absolute inset-x-px bottom-px top-8 overflow-hidden">
                      {flow.screens.map((screen, i) => {
                        const on = i === step;
                        return (
                          <motion.div
                            key={i}
                            data-screen
                            initial={false}
                            // Screens already seen wait on the left, the coming ones on the right.
                            animate={{ x: on ? "0%" : i < step ? "-22%" : "34%", scale: on ? 1 : 0.96, opacity: on ? 1 : 0 }}
                            transition={still ? { duration: 0 } : { duration: on ? 0.75 : 0.5, ease: GLIDE }}
                            className={`absolute inset-0 ${on ? "z-10" : ""}`}
                          >
                            {screen}
                          </motion.div>
                        );
                      })}
                    </div>
                    {/* After effect: light sweeps across the glass as a screen changes. */}
                    {!still && (
                      <motion.span
                        key={`shine-${step}`}
                        className="absolute inset-y-0 left-0 z-30 w-2/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                        initial={{ x: "-160%" }}
                        animate={{ x: "260%" }}
                        transition={{ duration: 1.3, delay: 0.1, ease: GLIDE }}
                      />
                    )}
                    <div className="absolute bottom-2 left-1/2 z-30 h-[3px] w-20 -translate-x-1/2 rounded-full bg-stone-300" />
                  </div>
                </div>
              </div>
            </motion.div>

            {!narrow && flow.objects.map((o, i) => !o.back && <FloatingObject key={i} o={o} i={i} />)}
            {flow.bursts.map((b) => <Burst key={b.name} {...b} />)}
          </div>
        </div>
      </div>
    </section>
  );
}
