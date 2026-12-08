"use client";

/**
 * JellyRadio — React Bits "Jelly Radio" (owner, 2026-12-08), ported to
 * TypeScript on framer-motion (same API as `motion/react`). The chosen chip
 * swells with a wide-before-tall jelly spring and shoves its neighbours aside.
 * Styles: `styles/jelly-radio.css` (imported in styles.css, components layer).
 */

import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { animate, motion, motionValue, useReducedMotion, useTransform, type MotionValue } from "framer-motion";

export type JellyItem = { value: string; label: ReactNode; icon?: ReactNode; disabled?: boolean; title?: string };
type MV = { x: MotionValue<number>; sx: MotionValue<number>; sy: MotionValue<number> };

const SIZES = { sm: [28, 12, 12], md: [36, 13, 16], lg: [44, 14, 18] } as const;

const spring = (k: number, m: number, bounce: number) => ({
  type: "spring" as const,
  stiffness: k,
  damping: 2 * Math.sqrt(k * m) * (1 - bounce),
  mass: m,
});

const Chip = forwardRef<HTMLButtonElement, { mv: MV; children: ReactNode } & React.ComponentProps<typeof motion.button>>(
  function Chip({ mv, children, ...rest }, ref) {
    const transform = useTransform(() => `translateX(${mv.x.get()}px) scale(${mv.sx.get()}, ${mv.sy.get()})`);
    return (
      <motion.button ref={ref} style={{ transform }} {...rest}>
        {children}
      </motion.button>
    );
  },
);

export interface JellyRadioProps {
  items: (string | JellyItem)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, index: number) => void;
  /** Multi-select: every chip toggles; chosen chips all swell. */
  multiple?: boolean;
  values?: string[];
  onValuesChange?: (values: string[]) => void;
  size?: keyof typeof SIZES;
  gap?: number;
  radius?: number;
  swell?: number;
  barge?: number;
  shrink?: number;
  jelly?: number;
  bounce?: number;
  stagger?: number;
  stiffness?: number;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

export function JellyRadio({
  items,
  value,
  defaultValue,
  onChange,
  multiple = false,
  values,
  onValuesChange,
  size = "md",
  gap = 8,
  radius = 18,
  swell = 0.2,
  barge = 6,
  shrink = 0.05,
  jelly = 1,
  bounce = 0.25,
  stagger = 22,
  stiffness = 580,
  disabled = false,
  ariaLabel = "Options",
  className = "",
  style,
}: JellyRadioProps) {
  const list: JellyItem[] = items.map((it) => (typeof it === "string" ? { value: it, label: it } : it));
  const [inner, setInner] = useState(() => defaultValue ?? list[0]?.value);
  const current = value ?? inner;
  const at = Math.max(0, list.findIndex((it) => it.value === current));
  const [innerMulti, setInnerMulti] = useState<string[]>([]);
  const picked = values ?? innerMulti;
  const onSet = list.map((it) => (multiple ? picked.includes(it.value) : it.value === current));
  const onKey = onSet.map((b) => (b ? 1 : 0)).join("");
  const reduce = useReducedMotion();
  const groupRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const widths = useRef<number[]>([]);
  const mvs = useRef<MV[]>([]);
  const applied = useRef(at);
  const lastKey = useRef(onKey);
  const selIdx = () => onSet.map((b, k) => (b ? k : -1)).filter((k) => k >= 0);
  const cfg = useRef({ swell, barge, shrink, jelly, bounce, stagger, stiffness, reduce, count: list.length });
  cfg.current = { swell, barge, shrink, jelly, bounce, stagger, stiffness, reduce, count: list.length };
  const [h, font, px] = SIZES[size] ?? SIZES.md;
  const itemsKey = list.map((it) => it.value).join("|");

  const mvFor = (i: number) => {
    let mv = mvs.current[i];
    if (!mv) {
      mv = { x: motionValue(0), sx: motionValue(1), sy: motionValue(1) };
      mvs.current[i] = mv;
    }
    return mv;
  };

  const apply = (selArg: number | number[], instant: boolean) => {
    const C = cfg.current;
    const group = groupRef.current;
    const rtl = group ? getComputedStyle(group).direction === "rtl" : false;
    const sels = Array.isArray(selArg) ? selArg : [selArg];
    const sel = sels[sels.length - 1] ?? -1;
    for (let i = 0; i < C.count; i++) {
      const mv = mvFor(i);
      const on = sels.includes(i);
      const far = sel < 0 ? 0 : Math.abs(i - sel);
      let x = 0;
      for (const q of sels) {
        if (q === i) continue;
        x += Math.sign(i - q) * (rtl ? -1 : 1) * (((widths.current[q] ?? 0) * C.swell) / 2 + C.barge);
      }
      const s = on ? 1 + C.swell : 1 - C.shrink;
      if (instant || C.reduce) {
        mv.x.jump(x);
        mv.sx.jump(s);
        mv.sy.jump(s);
        continue;
      }
      const k = C.stiffness * (1 - 0.12 * Math.min(far, 3));
      const inFlight = mv.x.isAnimating() || mv.sx.isAnimating() || mv.sy.isAnimating();
      const delay = inFlight ? 0 : (far * C.stagger) / 1000;
      animate(mv.x, x, { ...spring(k, 0.9, C.bounce), delay });
      const j = C.jelly;
      animate(mv.sx, s, { ...spring(k * (1 + 0.24 * j), 0.9 - 0.1 * j, Math.min(0.85, C.bounce + 0.3 * j)), delay });
      animate(mv.sy, s, { ...spring(k * (1 - 0.14 * j), 0.9 + 0.05 * j, C.bounce), delay: delay + 0.05 * j });
    }
  };

  const measure = () => {
    const group = groupRef.current;
    if (!group) return;
    widths.current = chipRefs.current.map((el) => el?.offsetWidth ?? 0);
    const chipH = chipRefs.current[0]?.offsetHeight ?? 0;
    const maxW = Math.max(0, ...widths.current);
    group.style.setProperty("--jr-pad-x", `${Math.ceil((maxW * swell * 1.3) / 2 + barge) + 2}px`);
    group.style.setProperty("--jr-pad-y", `${Math.ceil((chipH * swell) / 2) + 2}px`);
  };
  useLayoutEffect(() => {
    const settle = () => {
      measure();
      apply(multiple ? selIdx() : applied.current, true);
    };
    settle();
    const observer = new ResizeObserver(settle);
    if (groupRef.current) observer.observe(groupRef.current);
    document.fonts?.ready.then(settle);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, size, gap, swell, barge, shrink]);
  useEffect(() => {
    if (multiple) {
      if (lastKey.current !== onKey) apply(selIdx(), true);
      lastKey.current = onKey;
      return;
    }
    if (applied.current === at) return;
    applied.current = at;
    apply(at, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, onKey]);
  useEffect(() => {
    const all = mvs.current;
    return () =>
      all.forEach((mv) => {
        mv.x.destroy();
        mv.sx.destroy();
        mv.sy.destroy();
      });
  }, []);

  const commit = (i: number, instant: boolean) => {
    if (multiple) {
      if (disabled || !list[i] || list[i].disabled) return;
      const v = list[i].value;
      const next = picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v];
      const idx = list.map((it, k) => (next.includes(it.value) ? k : -1)).filter((k) => k >= 0);
      lastKey.current = list.map((it) => (next.includes(it.value) ? 1 : 0)).join("");
      apply(idx, instant);
      if (values === undefined) setInnerMulti(next);
      onValuesChange?.(next);
      return;
    }
    if (disabled || i === at || !list[i] || list[i].disabled) return;
    applied.current = i;
    apply(i, instant);
    if (value === undefined) setInner(list[i].value);
    onChange?.(list[i].value, i);
  };
  const stepFrom = (i: number, dir: number) => {
    const n = list.length;
    let j = i;
    for (let tries = 0; tries < n; tries++) {
      j = (j + dir + n) % n;
      if (!list[j].disabled) return j;
    }
    return i;
  };
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = stepFrom(i, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = stepFrom(i, -1);
    else if (e.key === "Home") next = stepFrom(-1, 1);
    else if (e.key === "End") next = stepFrom(list.length, -1);
    else if (e.key === " " || e.key === "Enter") next = i;
    if (next === null) return;
    e.preventDefault();
    if (multiple) {
      // Arrows only move focus; Space/Enter toggles.
      if (e.key === " " || e.key === "Enter") commit(i, true);
      else chipRefs.current[next]?.focus();
      return;
    }
    commit(next, true);
    chipRefs.current[next]?.focus();
  };

  return (
    <div
      ref={groupRef}
      role={multiple ? "group" : "radiogroup"}
      aria-label={ariaLabel}
      data-disabled={disabled ? "" : undefined}
      className={`jelly-radio${className ? ` ${className}` : ""}`}
      style={
        {
          "--jr-gap": `${gap}px`,
          "--jr-radius": `${radius}px`,
          "--jr-h": `${h}px`,
          "--jr-font": `${font}px`,
          "--jr-px": `${px}px`,
          ...style,
        } as CSSProperties
      }
    >
      {list.map((it, i) => (
        <Chip
          key={it.value}
          mv={mvFor(i)}
          ref={(el) => {
            chipRefs.current[i] = el;
          }}
          type="button"
          role={multiple ? undefined : "radio"}
          title={it.title}
          aria-checked={multiple ? undefined : i === at}
          aria-pressed={multiple ? onSet[i] : undefined}
          tabIndex={multiple ? 0 : i === at ? 0 : -1}
          disabled={disabled || !!it.disabled}
          className="jelly-radio__chip"
          data-on={onSet[i] ? "true" : "false"}
          onClick={(e) => commit(i, e.detail === 0)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          <span className="jelly-radio__skin">
            {it.icon ? <span className="jelly-radio__icon">{it.icon}</span> : null}
            <span className="jelly-radio__label">{it.label}</span>
          </span>
        </Chip>
      ))}
    </div>
  );
}

export default JellyRadio;
