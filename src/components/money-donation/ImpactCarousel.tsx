"use client";

import React, { useRef, useEffect, useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { preload } from 'react-dom';
import Image from 'next/image';
import { DONATE_FORM_ID, scrollToSection } from '@/lib/donateScroll';

/* ── video sources ──
   Each clip has a matching poster frame in /videos/posters, generated from the
   clip itself. The poster is ~10-20 KB against a 0.2-2.3 MB clip, so the fan
   paints complete on the first frame and the video fades in behind it. */
const POSTERS = [1, 2, 3, 4, 5, 6, 7].map((n) => `/videos/posters/impact-${n}.webp`);

const VIDEOS = [
  "/videos/impact-1-ration-handover.mp4",
  "/videos/impact-2-volunteer-with-child.mp4",
  "/videos/impact-3-rakhi-with-girl.mp4",
  "/videos/impact-4-rakhi-tying.mp4",
  "/videos/impact-5-ration-drive.mp4",
  "/videos/impact-6-classroom-talk.mp4",
  "/videos/impact-7-child-portrait.mp4",
];



/* Slot 0 is the centre card at load. It is placed with plain CSS so its poster is
   in the first paint instead of waiting for the script (it is the page's largest
   element); the draw loop then takes over the same card from the same spot.
   0.4216 = measure()'s 0.68 height share x 0.62 card aspect; 42% = its arc offset. */
const FIRST_CARD_STYLE: React.CSSProperties = {
  left: '50%',
  top: '42%',
  width: 'min(45vw, calc(clamp(300px, 52dvh, 480px) * 0.4216))',
  aspectRatio: '0.62',
  transform: 'translate(-50%, -50%)',
};

const clamp = (min: number, max: number, value: number) => Math.max(min, Math.min(max, value));

/* ── carousel config ── */
const DRAG_SMOOTHING = 14;
const VELOCITY_WINDOW = 90;
const MAX_FLICK = 9;
const STAGGER_LAG_STRENGTH = 0.85;
const MIN_FOLLOW_FRACTION = 0.6;

function usePrefersReducedMotion() {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setMatches(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return matches;
}

export function ImpactCarousel() {
  preload(POSTERS[0], { as: 'image', fetchPriority: 'high' });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const discRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const innerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const reduceMotion = usePrefersReducedMotion();

  /**
   * Whether the clips may start downloading.
   *
   * <p>The fan mounts 12-14 slots, every one of them a <video>. With a src set
   * at mount the browser begins fetching all of them the moment the page
   * renders — and this section sits SECOND on the page, so it competes with the
   * hero and the donation form for bandwidth even though the visitor may never
   * look at it. Worse, arriving from a "Donate Now" button scrolls straight
   * past it to the form.
   *
   * <p>So the src is withheld until the section is within 300px of the
   * viewport, and the poster carries the visuals until then. Once armed it
   * stays armed — re-hiding a loaded clip would only make it reload later.
   */
  const [clipsArmed, setClipsArmed] = useState(false);

  const total = VIDEOS.length;

  // Carousel parameters
  // Flatter arc. The vertical drop of an off-centre card is roughly x squared
  // over 2r, so a bigger radius curves the fan down far less for the same
  // horizontal spread — which is what was pushing the outer cards off screen.
  const radiusRatio = 1.35;
  const cardRatio = 0.28;
  const minCardWidth = 200;
  const maxCardWidth = 400;
  const cardAspect = 0.62;
  const overlap = -0.04;
  const arcOffset = 0.5;
  const smoothing = 5.5;
  const dragSensitivity = 0.65; // Lowered to make dragging/scrolling less sensitive
  const momentumVal = 0.65; // Lowered to reduce the massive spin after a flick
  const autoRotateSpeed = 0.12;
  const pauseOnHover = true;

  const [slotCount, setSlotCount] = useState(() => Math.max(total, 12));
  /** How far the outermost visible cards hang below the stage (2026-10-08). */
  const [hang, setHang] = useState(0);

  const layoutRef = useRef({ radius: 900, cardWidth: 220, cardHeight: 330, step: 0.14, centerX: 0, centerY: 0, maxAngle: 1 });
  const currentRef = useRef(0);
  const targetRef = useRef(0);
  const slotOffsetsRef = useRef<number[]>([]);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);
  const samplesRef = useRef<{ t: number; value: number }[]>([]);
  const revealRef = useRef(reduceMotion ? 1 : 0);
  const revealStartRef = useRef(0);
  const wheelSettleRef = useRef(0);
  const hoveredRef = useRef(false);

  const measure = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || !total) return;
    const width = stage.offsetWidth;
    const height = stage.offsetHeight;
    
    // Dynamically scale card size based on screen width so it fits mobile
    const isMobile = width < 768;
    const dynamicCardRatio = isMobile ? 0.45 : cardRatio;
    const dynamicMinCardWidth = isMobile ? 120 : minCardWidth;
    
    // Card size is bounded by the stage HEIGHT as well as its width.
    //
    // It used to be derived from width alone: `width * 0.28` clamped to 400,
    // which at a 1520px stage gives a 400px card and — at cardAspect 0.62 — a
    // 645px-tall one inside a stage only ~680px high. The cards then ran past
    // the bottom of the arc and off the screen. Nothing capped that, so the
    // taller the viewport got the worse it looked, and on a short laptop window
    // the whole fan was clipped.
    //
    // 0.68 of the stage, paired with the raised arc centre below: the cards sit
    // on a circle, so the further one is from centre the LOWER it hangs, and a
    // cap alone is not enough — the arc has to be lifted too or the outer cards
    // still drop out of the frame.
    //
    const cardWidthFittingHeight = height * 0.68 * cardAspect;
    const cardWidth = clamp(
      dynamicMinCardWidth,
      Math.max(dynamicMinCardWidth, Math.min(maxCardWidth, cardWidthFittingHeight)),
      width * dynamicCardRatio,
    );
    const cardHeight = cardWidth / cardAspect;
    const radius = Math.max(width * radiusRatio, cardWidth * 4.2);
    const step = (cardWidth * (1 - clamp(-0.5, 0.85, overlap))) / radius;
    const centerX = width / 2;
    // Shift the arc higher so the outer cards, which hang lower on the circle,
    // stay inside the frame.
    const dynamicArcOffset = 0.42;
    const centerY = height * dynamicArcOffset + radius;
    const discRadius = radius - cardHeight * 0.66;
    const reach = Math.min(1, (width / 2 + cardWidth * 1.2) / radius);
    const maxAngle = Math.asin(reach) + 0.12;
    layoutRef.current = { radius, cardWidth, cardHeight, step, centerX, centerY, maxAngle };
    // The cards sit on a circle, so the ones at the screen edges hang lowest.
    // Reserve that drop below the stage so the whole fan shows (owner: do not
    // cut the carousel off) rather than clipping it at the section edge.
    const edge = Math.asin(Math.min(1, (width / 2) / radius));
    const lowest = centerY - radius * Math.cos(edge)
      + (cardHeight / 2) * Math.cos(edge) + (cardWidth / 2) * Math.sin(edge);
    setHang(Math.max(0, Math.ceil(lowest - height)));
    const disc = discRef.current;
    if (disc) {
      disc.style.width = `${discRadius * 2}px`;
      disc.style.height = `${discRadius * 2}px`;
      disc.style.left = `${centerX}px`;
      disc.style.top = `${centerY - discRadius}px`;
    }
    const needed = Math.ceil((maxAngle * 2) / step) + 2;
    setSlotCount((prev) => {
      const next = Math.max(total, Math.ceil(needed / total) * total);
      return next === prev ? prev : next;
    });
  }, [total]);

  useLayoutEffect(() => {
    measure();
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [measure]);

  // Video playback is now seamlessly integrated into the GSAP draw loop below,
  // eliminating the need for a separate 500ms setInterval polling loop.

  // Arm the clips once the section is nearly in view. Observes the STAGE rather
  // than the section so it works regardless of what wraps it; 300px of margin
  // means the clips are usually ready by the time a scrolling visitor arrives.
  //
  // Nothing arms before the visitor's first scroll. This section is second on
  // the page, so on most screens it is already "in view" at load, and on bare
  // intersection all seven clips (17 MB, measured) downloaded on every visit
  // without anyone scrolling. The posters carry the fan until then.
  const [hasScrolled, setHasScrolled] = useState(false);
  /** False while the whole stage is off screen; the draw loop must not restart clips then. */
  const stageOnScreenRef = useRef(true);
  useEffect(() => {
    if (hasScrolled) return;
    const onScroll = () => setHasScrolled(true);
    // Already scrolled when this mounts (a reload restores the position).
    if (window.scrollY > 0) {
      const frame = requestAnimationFrame(onScroll);
      return () => cancelAnimationFrame(frame);
    }
    window.addEventListener('scroll', onScroll, { passive: true, once: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [hasScrolled]);

  useEffect(() => {
    if (clipsArmed || !hasScrolled) return;
    const stage = stageRef.current;
    if (!stage) return;
    if (typeof IntersectionObserver === 'undefined') { setClipsArmed(true); return; }

    // Dwell, not mere intersection. A "Donate Now" button scrolls the visitor
    // from the top of the page to the form, and that journey passes straight
    // through this section — on bare intersection it would spend ~11 MB on
    // clips nobody stopped to watch. Requiring the section to stay in view
    // briefly distinguishes "arrived here" from "went past here".
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        const inView = entries.some((e) => e.isIntersecting);
        if (inView && dwell === undefined) {
          dwell = setTimeout(() => { setClipsArmed(true); io.disconnect(); }, 400);
        } else if (!inView && dwell !== undefined) {
          clearTimeout(dwell);
          dwell = undefined;
        }
      },
      // No margin: the stage itself has to be on screen.
      { rootMargin: '0px' },
    );
    io.observe(stage);
    return () => { if (dwell !== undefined) clearTimeout(dwell); io.disconnect(); };
  }, [clipsArmed, hasScrolled]);

  // Once the clips are loaded, stop them whenever the whole section is off
  // screen and resume the visible cards when it comes back. The draw loop only
  // pauses cards that rotate out of the fan, not a fan nobody can see.
  useEffect(() => {
    if (!clipsArmed) return;
    const stage = stageRef.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      const onScreen = entries.some((e) => e.isIntersecting);
      stageOnScreenRef.current = onScreen;
      videoRefs.current.forEach((vid, i) => {
        if (!vid) return;
        if (!onScreen) { if (!vid.paused) vid.pause(); return; }
        if (cardRefs.current[i]?.style.visibility !== 'hidden' && vid.paused) vid.play().catch(() => {});
      });
    });
    io.observe(stage);
    return () => io.disconnect();
  }, [clipsArmed]);

  // Render loop
  useEffect(() => {
    if (!total) return;
    const draw = (dt: number) => {
      const { radius, cardWidth, cardHeight, step, centerX, centerY, maxAngle } = layoutRef.current;
      const span = slotCount * step;
      const half = span / 2;
      const reveal = revealRef.current;
      const rate = draggingRef.current ? DRAG_SMOOTHING : reduceMotion ? DRAG_SMOOTHING : smoothing;
      const useUnifiedOffset = reduceMotion;
      const slotOffsets = slotOffsetsRef.current;
      if (slotOffsets.length !== slotCount) { slotOffsets.length = slotCount; slotOffsets.fill(currentRef.current); }

      for (let i = 0; i < slotCount; i += 1) {
        const card = cardRefs.current[i];
        if (!card) continue;
        if (useUnifiedOffset) { slotOffsets[i] = currentRef.current; } else {
          let rankAngle = (i * step - slotOffsets[i]) % span;
          if (rankAngle < -half) rankAngle += span; else if (rankAngle >= half) rankAngle -= span;
          const distanceFactor = clamp(0, 1, Math.abs(rankAngle) / maxAngle);
          const followRate = Math.max(rate * (1 - distanceFactor * STAGGER_LAG_STRENGTH), rate * MIN_FOLLOW_FRACTION);
          const followLerp = 1 - Math.exp(-followRate * dt);
          slotOffsets[i] += (currentRef.current - slotOffsets[i]) * followLerp;
        }
        let baseAngle = (i * step - slotOffsets[i]) % span;
        if (baseAngle < -half) baseAngle += span; else if (baseAngle >= half) baseAngle -= span;
        
        if (Math.abs(baseAngle) > maxAngle) { 
          if (card.style.visibility !== 'hidden') {
            card.style.visibility = 'hidden'; 
            const vid = videoRefs.current[i];
            if (vid && !vid.paused) vid.pause();
          }
          continue; 
        }
        
        if (card.style.visibility === 'hidden') {
          card.style.visibility = 'visible';
          const vid = videoRefs.current[i];
          // Not while the section is off screen: see stageOnScreenRef.
          if (vid && vid.paused && stageOnScreenRef.current) vid.play().catch(() => {});
        }
        
        const x = centerX + radius * Math.sin(baseAngle) - cardWidth / 2;
        const y = centerY - radius * Math.cos(baseAngle) - cardHeight / 2;
        card.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${baseAngle}rad)`;
        card.style.width = `${cardWidth}px`;
        card.style.height = `${cardHeight}px`;
        card.style.zIndex = `${Math.round((baseAngle + half) * 1000)}`;
        const inner = innerRefs.current[i];
        // Slot 0 is already on screen from the first paint: never fade it out and in.
        if (inner && reveal < 1 && i !== 0) {
          const delay = Math.min(1, Math.abs(baseAngle) / maxAngle) * 0.45;
          const p = clamp(0, 1, (reveal - delay) / (1 - delay || 1));
          const eased = 1 - Math.pow(1 - p, 3);
          inner.style.opacity = `${eased}`;
          inner.style.transform = `translate3d(0, ${(1 - eased) * cardHeight * 0.35}px, 0)`;
        } else if (inner && inner.style.opacity !== '1') {
          inner.style.opacity = '1';
          inner.style.transform = 'translate3d(0, 0, 0)';
        }
      }
    };
    const tick = (_time: number, deltaTime: number) => {
      const dt = Math.min(deltaTime, 50) / 1000;
      const rate = draggingRef.current ? DRAG_SMOOTHING : reduceMotion ? DRAG_SMOOTHING : smoothing;
      const lerp = 1 - Math.exp(-rate * dt);
      const delta = targetRef.current - currentRef.current;
      currentRef.current += delta * lerp;
      if (Math.abs(delta) < 0.00002) currentRef.current = targetRef.current;
      if (revealRef.current < 1) {
        const now = performance.now();
        if (!revealStartRef.current) revealStartRef.current = now;
        revealRef.current = Math.min(1, (now - revealStartRef.current) / 1100);
      }
      if (autoRotateSpeed && !reduceMotion && !draggingRef.current && !(pauseOnHover && hoveredRef.current)) {
        targetRef.current += autoRotateSpeed * dt;
      }
      draw(dt);
    };
    // Hand the CSS-placed first card over to the loop, in the same frame.
    const firstCard = cardRefs.current[0];
    if (firstCard) { firstCard.style.left = '0'; firstCard.style.top = '0'; firstCard.style.aspectRatio = 'auto'; }
    draw(1);
    // A plain frame loop: this was the page's only use of gsap, which it had to download first.
    let last = performance.now();
    let frame = requestAnimationFrame(function loop(now) {
      tick(now, Math.max(0, now - last));
      last = now;
      frame = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, slotCount, total]);

  // Pointer drag + flick
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !total) return;
    
    const pushSample = () => {
      const now = performance.now();
      const samples = samplesRef.current;
      samples.push({ t: now, value: targetRef.current });
      while (samples.length > 2 && now - samples[0].t > VELOCITY_WINDOW) samples.shift();
    };
    
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      draggingRef.current = true;
      pointerIdRef.current = e.pointerId;
      lastXRef.current = e.clientX;
      samplesRef.current = [{ t: performance.now(), value: targetRef.current }];
      targetRef.current = currentRef.current;
      stage.setPointerCapture(e.pointerId);
      stage.style.cursor = 'grabbing';
    };
    
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current || e.pointerId !== pointerIdRef.current) return;
      const dx = e.clientX - lastXRef.current;
      lastXRef.current = e.clientX;
      targetRef.current -= (dx * dragSensitivity) / layoutRef.current.radius;
      pushSample();
    };
    
    const endDrag = (e: PointerEvent) => {
      if (!draggingRef.current || e.pointerId !== pointerIdRef.current) return;
      draggingRef.current = false;
      pointerIdRef.current = null;
      stage.style.cursor = 'grab';
      if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
      pushSample();

      let projected = targetRef.current;
      if (!reduceMotion) {
        const samples = samplesRef.current;
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dt = last && first ? (last.t - first.t) / 1000 : 0;
        if (dt > 0.008) {
          const velocity = (last.value - first.value) / dt;
          const throw_ = clamp(-MAX_FLICK, MAX_FLICK, velocity / smoothing) * momentumVal;
          projected = targetRef.current + throw_;
        }
      }
      targetRef.current = projected;
      samplesRef.current = [];
    };
    
    const onWheel = (e: WheelEvent) => {
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal) return;
      const delta = e.deltaX;
      e.preventDefault();
      targetRef.current += (delta * dragSensitivity) / layoutRef.current.radius;
    };
    
    const onKeyDown = (e: KeyboardEvent) => {
      const { step } = layoutRef.current;
      if (e.key === 'ArrowRight') { e.preventDefault(); targetRef.current += step; }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); targetRef.current -= step; }
    };
    
    const onPointerEnter = () => { hoveredRef.current = true; };
    const onPointerLeave = () => { hoveredRef.current = false; };

    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerenter', onPointerEnter);
    stage.addEventListener('pointerleave', onPointerLeave);
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('keydown', onKeyDown);
    return () => {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerup', endDrag);
      stage.removeEventListener('pointercancel', endDrag);
      stage.removeEventListener('pointerenter', onPointerEnter);
      stage.removeEventListener('pointerleave', onPointerLeave);
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(wheelSettleRef.current);
    };
  }, [reduceMotion, total]);

  const slots = Array.from({ length: slotCount }, (_, i) => VIDEOS[i % total]);

  return (
    <section 
      className="relative z-0 overflow-x-clip ck-below-nav pb-5 pt-8 lg:pb-8 lg:pt-12"
      id="stories"
      style={{ isolation: 'isolate', transform: 'translateZ(0)', paddingBottom: hang ? `${hang + 24}px` : undefined }}
    >
      {/* The page's hero (owner, 2026-10-08): the old MoneyHero's wording over
          the impact carousel, which replaces the photo slideshow as the first
          thing on the page. */}
      <div className="relative z-10 flex flex-col items-center px-4 pb-2 text-center sm:pb-3">
        {/* Ripples of impact (owner, 2026-10-08): rings spreading out from behind
            the headline. Decorative; stills under reduced motion (styles.css). */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-8 bottom-0 -z-10 overflow-hidden">
          <span className="ck-ripple" />
          <span className="ck-ripple ck-ripple-2" />
          <span className="ck-ripple ck-ripple-3" />
        </div>
        <div className="mb-4 inline-flex items-center gap-3 rounded-full border border-brand-500/30 bg-brand-50 py-1.5 pl-2 pr-4 text-[0.625rem] font-bold uppercase tracking-widest text-brand-700 sm:mb-6 sm:py-2 sm:pr-5 sm:text-xs dark:bg-brand-900/60 dark:text-brand-200">
          <Image
            src="/images/money-donation/sahas-logo-transparent.webp"
            alt="Sahas Logo"
            width={28}
            height={28}
            className="object-contain"
          />
          An initiative of Sahas Charitable Trust
        </div>
        <h1 className="mb-4 text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground sm:mb-6 sm:text-6xl lg:text-7xl">
          Give money. <br className="hidden sm:block" /> Change lives.
        </h1>
        <p className="mx-auto mb-6 max-w-2xl text-base leading-relaxed text-stone-600 sm:mb-8 sm:text-xl dark:text-stone-300">
          This is CauseKind’s official donation page. All of your donation goes to the trust and pays for school, health and help for families in need.
        </p>
        <button
          type="button"
          onClick={() => scrollToSection(DONATE_FORM_ID)}
          className="inline-flex cursor-pointer items-center justify-center rounded-full bg-brand-600 px-8 py-4 text-base font-bold text-white shadow-[0_12px_30px_-10px_rgba(176,74,21,0.6)] transition-all duration-300 hover:scale-105 hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:hover:scale-100 sm:px-10 sm:py-5 sm:text-lg"
        >
          Donate Now
        </button>
      </div>

      {/* Carousel */}
      {/* Height is an INLINE STYLE, deliberately, not `h-[58vh] min-h-[400px]`.
          Those arbitrary Tailwind classes silently failed to emit here — no
          build error, no warning — and because every card inside is absolutely
          positioned, the wrapper collapsed from 576px to 32px and took the whole
          carousel with it. A plain CSS class in styles.css had the same problem
          from the other end (the dev server did not recompile it).

          This height is load-bearing rather than decorative: measure() derives
          the card size from the stage's height, so if it ever resolves to auto
          the cards clamp to their minimum and the fan is destroyed. An inline
          style is the one form that cannot be dropped by a build step, and it
          keeps the value next to the code that depends on it. The clamp covers
          phone and tablet; desktop restores the original 85vh / min 650px. */}
      <div
        className="relative pb-4 lg:pb-8 mt-2 sm:mt-3"
        style={{ height: 'clamp(300px, 52dvh, 480px)' }}
      >
        <div
          ref={stageRef}
          tabIndex={0}
          role="region"
          aria-label="Donation impact video carousel"
          className="absolute inset-0 cursor-grab outline-none"
          style={{ touchAction: 'pan-y' }}
        >
          {/* Disc */}
          <div
            ref={discRef}
            aria-hidden
            className="pointer-events-none absolute -translate-x-1/2 rounded-full bg-[#fffbf5] dark:bg-[#1a0b04]"
            style={{ boxShadow: 'none' }}
          />

          {slots.map((videoSrc, i) => (
            <div
              key={i}
              ref={(el) => { cardRefs.current[i] = el; }}
              className="group absolute top-0 left-0 will-change-transform"
              style={i === 0 ? FIRST_CARD_STYLE : { visibility: 'hidden' }}
            >
              <div
                ref={(el) => { innerRefs.current[i] = el; }}
                data-video-src={videoSrc}
                className="relative h-full w-full overflow-hidden rounded-[10px] bg-stone-200 dark:bg-zinc-800"
                style={{
                  opacity: reduceMotion || i === 0 ? 1 : 0,
                  boxShadow: '0 18px 40px -12px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.15)',
                }}
              >
                <video aria-hidden="true"
                  ref={(el) => { videoRefs.current[i] = el; }}
                  // No src until the section is approached — see `clipsArmed`.
                  // `undefined` rather than "" : an empty src resolves to the
                  // page URL and the browser tries to decode the HTML as media.
                  src={clipsArmed ? videoSrc : undefined}
                  poster={POSTERS[i % POSTERS.length]}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload={clipsArmed ? 'metadata' : 'none'}
                  className="pointer-events-none block h-full w-full object-cover select-none"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
