"use client";

/**
 * TextLoop — React Bits "Text Loop" (owner, 2026-12-08: a live-donations tape
 * under the navbar). TypeScript port on gsap's ticker.
 *
 * Trimmed to what a page-wide tape needs: a straight "line" (or "wave") path,
 * the ribbon, edge fade and hover pause. Cross bands, drag and scroll boost
 * from the original were left out. One change on purpose: the viewBox width
 * follows the real element width, so 1 SVG unit = 1 CSS pixel and the text
 * stays the same size on a phone and on a wide screen (the original fixed
 * 1200-wide viewBox made it tiny on phones and huge on desktops).
 * Styles: `styles/text-loop.css` (imported in styles.css, components layer).
 */

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { gsap } from "gsap";

const FADE_STEPS = 8;
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (v: number, length: number) => ((v % length) + length) % length;

const buildFade = (edgeFade: number) => {
  const width = Math.min(1, Math.max(0, edgeFade)) * 0.3;
  if (width <= 0) return [];
  const stops: { offset: number; opacity: number }[] = [];
  for (let i = 0; i <= FADE_STEPS; i++) stops.push({ offset: (i / FADE_STEPS) * width, opacity: smootherstep(i / FADE_STEPS) });
  for (let i = FADE_STEPS; i >= 0; i--) stops.push({ offset: 1 - (i / FADE_STEPS) * width, opacity: smootherstep(i / FADE_STEPS) });
  return stops;
};

export interface TextLoopProps {
  text: string;
  shape?: "line" | "wave";
  speed?: number;
  direction?: "forward" | "reverse";
  separator?: string;
  curviness?: number;
  fontSize?: number;
  fontWeight?: number;
  letterSpacing?: number;
  uppercase?: boolean;
  color?: string;
  ribbon?: boolean;
  ribbonColor?: string;
  /** Band thickness in px; also the height of the whole tape. */
  ribbonWidth?: number;
  edgeFade?: number;
  pauseOnHover?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Accessible name; defaults to `text`. */
  label?: string;
}

export function TextLoop({
  text,
  shape = "line",
  speed = 60,
  direction = "forward",
  separator = "✦",
  curviness = 6,
  fontSize = 14,
  fontWeight = 700,
  letterSpacing = 0.5,
  uppercase = false,
  color,
  ribbon = true,
  ribbonColor = "#b04a15",
  ribbonWidth = 36,
  edgeFade = 0,
  pauseOnHover = true,
  className = "",
  style,
  label,
}: TextLoopProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const measureRef = useRef<SVGTextElement>(null);
  const headRef = useRef<SVGTextPathElement>(null);
  const tailRef = useRef<SVGTextPathElement>(null);
  const progressRef = useRef(0);

  const [viewW, setViewW] = useState(1200);
  const [metrics, setMetrics] = useState({ length: 0, reps: 1 });
  // Width of one "text + separator" unit, measured before the path is built.
  const [unitW, setUnitW] = useState(0);

  const rawId = useId();
  const pathId = `text-loop-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fadeId = `${pathId}-fade`;
  const maskId = `${pathId}-mask`;

  const H = Math.max(ribbonWidth, fontSize + 8);
  const CY = H / 2;
  // The path is a whole number of text units long (and at least the screen
  // plus padding), so textLength never has to squeeze or stretch the letters.
  // The original fit N units into a fixed path, which crushed one long string
  // (a list of donations) into an unreadable smear.
  const pathLen = useMemo(() => {
    const min = viewW + 400;
    if (!unitW) return min;
    return Math.ceil(min / unitW) * unitW;
  }, [viewW, unitW]);
  const d = useMemo(() => {
    const pad = 200;
    if (shape === "wave") {
      const a = Math.min(curviness, CY - 2);
      const step = 160;
      let p = `M ${-pad} ${CY} Q ${-pad + step / 2} ${CY - a} ${-pad + step} ${CY}`;
      for (let x = -pad + step * 2; x <= -pad + pathLen; x += step) p += ` T ${x} ${CY}`;
      return p;
    }
    return `M ${-pad} ${CY} L ${-pad + pathLen} ${CY}`;
  }, [shape, curviness, pathLen, CY]);
  const fade = useMemo(() => buildFade(edgeFade), [edgeFade]);
  const fill = color || (ribbon ? "#ffffff" : "currentColor");

  const unit = useMemo(() => {
    const base = uppercase ? text.toUpperCase() : text;
    const gap = separator ? `  ${separator}  ` : "   ";
    return `${base}${gap}`;
  }, [text, separator, uppercase]);

  const textStyle = useMemo<CSSProperties>(
    () => ({ fontSize: `${fontSize}px`, fontWeight, letterSpacing: `${letterSpacing}px` }),
    [fontSize, fontWeight, letterSpacing],
  );

  // Track the real width so the viewBox maps 1:1 to pixels.
  useIsoLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const set = () => setViewW(Math.max(200, Math.round(el.getBoundingClientRect().width)));
    set();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useIsoLayoutEffect(() => {
    const pathEl = pathRef.current;
    const measureEl = measureRef.current;
    if (!pathEl || !measureEl) return undefined;
    let cancelled = false;
    const measure = () => {
      if (cancelled) return;
      let length = 0;
      let unitWidth = 0;
      try {
        length = pathEl.getTotalLength();
        unitWidth = measureEl.getComputedTextLength();
      } catch {
        return;
      }
      if (!length) return;
      if (unitWidth > 0) setUnitW((w) => (Math.abs(w - unitWidth) < 0.5 ? w : unitWidth));
      const reps = unitWidth > 0 ? Math.max(1, Math.round(length / unitWidth)) : 1;
      setMetrics((prev) => (prev.length === length && prev.reps === reps ? prev : { length, reps }));
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [d, unit, fontSize, fontWeight, letterSpacing]);

  useIsoLayoutEffect(() => {
    const { length } = metrics;
    const head = headRef.current;
    const tail = tailRef.current;
    const root = rootRef.current;
    if (!head || !tail || !root || !length) return undefined;

    let travel = progressRef.current * length;
    const apply = () => {
      const offset = wrap(travel, length);
      progressRef.current = offset / length;
      head.setAttribute("startOffset", String(offset));
      tail.setAttribute("startOffset", String(offset - length));
    };
    apply();

    const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const sign = direction === "reverse" ? -1 : 1;
    const base = reduced ? 0 : Math.max(0, speed) * sign;
    const hover = { scale: 1 };
    let running = false;

    const tick = (_: number, deltaMs: number) => {
      const dt = Math.min(0.05, deltaMs / 1000);
      const v = base * hover.scale;
      if (Math.abs(v) < 0.01) return;
      travel += v * dt;
      apply();
    };
    const start = () => {
      if (running || reduced) return;
      running = true;
      gsap.ticker.add(tick);
    };
    const stop = () => {
      if (!running) return;
      running = false;
      gsap.ticker.remove(tick);
    };
    const glide = (hovered: boolean) =>
      gsap.to(hover, { scale: hovered ? 0 : 1, duration: hovered ? 0.6 : 0.9, ease: hovered ? "power2.out" : "power2.inOut", overwrite: true });
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== "touch") glide(true);
    };
    const onLeave = () => glide(false);

    if (pauseOnHover) {
      root.addEventListener("pointerenter", onEnter);
      root.addEventListener("pointerleave", onLeave);
    }
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()))
        : null;
    if (observer) observer.observe(root);
    else start();

    return () => {
      observer?.disconnect();
      stop();
      gsap.killTweensOf(hover);
      root.removeEventListener("pointerenter", onEnter);
      root.removeEventListener("pointerleave", onLeave);
    };
  }, [metrics, speed, direction, pauseOnHover]);

  const loopText = unit.repeat(metrics.reps);
  const fitLength = metrics.length || undefined;

  return (
    <div ref={rootRef} className={`text-loop ${className}`.trim()} style={style}>
      <svg className="text-loop-svg" viewBox={`0 0 ${viewW} ${H}`} height={H} preserveAspectRatio="none" role="img" aria-label={label ?? text}>
        <defs>
          {fade.length > 0 && (
            <linearGradient id={fadeId} x1="0" y1="0" x2="1" y2="0">
              {fade.map((s, i) => (
                <stop key={i} offset={s.offset} stopColor="#ffffff" stopOpacity={s.opacity} />
              ))}
            </linearGradient>
          )}
          {fade.length > 0 && (
            <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={viewW} height={H}>
              <rect width={viewW} height={H} fill={`url(#${fadeId})`} />
            </mask>
          )}
        </defs>
        <text ref={measureRef} className="text-loop-measure" style={textStyle} aria-hidden="true">
          {unit}
        </text>
        <g mask={fade.length > 0 ? `url(#${maskId})` : undefined}>
          <path ref={pathRef} id={pathId} d={d} fill="none" stroke={ribbon ? ribbonColor : "none"} strokeWidth={ribbon ? ribbonWidth : 0} />
          {[headRef, tailRef].map((ref, i) => (
            <text key={i} className="text-loop-text" style={textStyle} fill={fill} dominantBaseline="central" aria-hidden="true" textLength={fitLength} lengthAdjust="spacing">
              <textPath ref={ref} href={`#${pathId}`} startOffset={0}>
                {loopText}
              </textPath>
            </text>
          ))}
        </g>
      </svg>
    </div>
  );
}

export default TextLoop;
