"use client";

/**
 * RotatingText — React Bits "Rotating Text" (owner, 2026-12-08: used in the
 * home hero heading). TypeScript port on framer-motion (same API as
 * `motion/react`). Styles: `styles/rotating-text.css` (components layer).
 */

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import {
  motion,
  AnimatePresence,
  MotionConfig,
  animate as animateValue,
  useMotionValue,
  useReducedMotion,
  type TargetAndTransition,
  type Transition,
} from "framer-motion";

const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("en", { granularity: "grapheme" }) : null;
const splitChars = (t: string) => (segmenter ? Array.from(segmenter.segment(t), (s) => s.segment) : Array.from(t));

type State = TargetAndTransition;
const withFilter = (s: State, filter: string): State => ({ ...s, filter });

const LAYOUT_SPRING: Transition = { type: "spring", damping: 25, stiffness: 300 };
const WIDTH_SPRING: Transition = { type: "spring", damping: 34, stiffness: 320 };
const FLIP_STYLE: CSSProperties = { transformOrigin: "50% 50% -0.45em", backfaceVisibility: "hidden" };

type Preset = { initial: State; animate: State; exit: State; transition: Transition; exitTransition?: Transition };
const EFFECTS: Record<string, (up: boolean) => Preset> = {
  slide: (up) => ({
    initial: { y: up ? "100%" : "-100%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: up ? "-120%" : "120%", opacity: 0 },
    transition: { type: "spring", damping: 25, stiffness: 300 },
  }),
  flip: (up) => ({
    initial: { rotateX: up ? -90 : 90, opacity: 0, transformPerspective: 480 },
    animate: { rotateX: 0, opacity: 1, transformPerspective: 480 },
    exit: { rotateX: up ? 90 : -90, opacity: 0, transformPerspective: 480 },
    transition: { type: "tween", duration: 0.6, ease: [0.34, 1.4, 0.64, 1] },
    exitTransition: { type: "tween", duration: 0.32, ease: [0.5, 0, 0.75, 0] },
  }),
  blur: (up) => ({
    initial: { y: up ? "45%" : "-45%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: up ? "-45%" : "45%", opacity: 0 },
    transition: { type: "tween", duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  }),
  scale: (up) => ({
    initial: { scale: up ? 0.35 : 1.7, opacity: 0 },
    animate: { scale: 1, opacity: 1 },
    exit: { scale: up ? 1.7 : 0.35, opacity: 0 },
    transition: { type: "spring", damping: 17, stiffness: 240 },
  }),
  drop: () => ({
    initial: { y: "-110%", opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: "110%", opacity: 0 },
    transition: { type: "spring", damping: 18, stiffness: 320, mass: 0.9 },
    exitTransition: { type: "tween", duration: 0.3, ease: [0.55, 0, 1, 0.45] },
  }),
};

const readableText = (color: string): string | undefined => {
  const v = String(color ?? "").trim();
  let rgb: number[] | null = null;
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hex) {
    const d = hex[1].length < 6 ? [...hex[1].slice(0, 3)].map((c) => c + c).join("") : hex[1].slice(0, 6);
    rgb = [0, 2, 4].map((i) => parseInt(d.slice(i, i + 2), 16));
  } else {
    const fn = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    if (fn) rgb = fn.slice(1, 4).map(Number);
  }
  if (!rgb) return undefined;
  const [r, g, b] = rgb.map((ch) => {
    const c = Math.min(Math.max(ch / 255, 0), 1);
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#0b0b0c" : "#ffffff";
};

export interface RotatingTextRef {
  next: () => void;
  previous: () => void;
  jumpTo: (index: number) => void;
  reset: () => void;
}

export interface RotatingTextProps {
  texts: string[];
  transition?: Transition;
  initial?: State;
  animate?: State;
  exit?: State;
  effect?: "slide" | "flip" | "blur" | "scale" | "drop";
  direction?: "up" | "down";
  highlight?: boolean;
  highlightColor?: string;
  animatePresenceMode?: "wait" | "sync";
  animatePresenceInitial?: boolean;
  rotationInterval?: number;
  staggerDuration?: number;
  staggerFrom?: "first" | "last" | "center" | "random" | number;
  loop?: boolean;
  auto?: boolean;
  pauseOnHover?: boolean;
  blur?: number;
  splitBy?: "characters" | "words" | "lines" | string;
  onNext?: (index: number) => void;
  onMouseEnter?: (e: MouseEvent<HTMLSpanElement>) => void;
  onMouseLeave?: (e: MouseEvent<HTMLSpanElement>) => void;
  mainClassName?: string;
  splitLevelClassName?: string;
  elementLevelClassName?: string;
  style?: CSSProperties;
}

export const RotatingText = forwardRef<RotatingTextRef, RotatingTextProps>(function RotatingText(props, ref) {
  const {
    texts,
    transition,
    initial,
    animate,
    exit,
    effect = "slide",
    direction = "up",
    highlight = false,
    highlightColor = "#a855f7",
    animatePresenceMode = "wait",
    animatePresenceInitial = false,
    rotationInterval = 2000,
    staggerDuration = 0,
    staggerFrom = "first",
    loop = true,
    auto = true,
    pauseOnHover = false,
    blur = 0,
    splitBy = "characters",
    onNext,
    onMouseEnter,
    onMouseLeave,
    mainClassName,
    splitLevelClassName,
    elementLevelClassName,
    style,
  } = props;

  const [currentTextIndex, setCurrentTextIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const indexRef = useRef(0);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  const contentRef = useRef<HTMLSpanElement>(null);
  const width = useMotionValue<number | string>("auto");
  const reduceMotion = useReducedMotion();

  const lastIndex = Math.max(texts.length - 1, 0);
  const activeIndex = Math.min(currentTextIndex, lastIndex);

  const elements = useMemo(() => {
    const t = texts[activeIndex] ?? "";
    if (splitBy === "characters") {
      const words = t.split(" ");
      return words.map((w, i) => ({ characters: splitChars(w), needsSpace: i !== words.length - 1 }));
    }
    const sep = splitBy === "words" ? " " : splitBy === "lines" ? "\n" : splitBy;
    return t.split(sep).map((p, i, arr) => ({ characters: [p], needsSpace: i !== arr.length - 1 }));
  }, [texts, activeIndex, splitBy]);

  const order = useMemo(() => {
    const total = elements.reduce((s, w) => s + w.characters.length, 0);
    const shuffled = Array.from({ length: total }, (_, i) => i).sort(() => Math.random() - 0.5);
    return { total, shuffled };
  }, [elements]);

  const getStaggerDelay = (i: number) => {
    const { total, shuffled } = order;
    if (staggerFrom === "first") return i * staggerDuration;
    if (staggerFrom === "last") return (total - 1 - i) * staggerDuration;
    if (staggerFrom === "center") return Math.abs(Math.floor(total / 2) - i) * staggerDuration;
    if (staggerFrom === "random") return shuffled[i] * staggerDuration;
    return Math.abs(staggerFrom - i) * staggerDuration;
  };

  const goTo = useCallback((i: number) => {
    if (i === indexRef.current) return;
    indexRef.current = i;
    setCurrentTextIndex(i);
    onNextRef.current?.(i);
  }, []);
  const next = useCallback(() => {
    const c = Math.min(indexRef.current, lastIndex);
    goTo(c < lastIndex ? c + 1 : loop ? 0 : c);
  }, [lastIndex, loop, goTo]);
  const previous = useCallback(() => {
    const c = Math.min(indexRef.current, lastIndex);
    goTo(c > 0 ? c - 1 : loop ? lastIndex : c);
  }, [lastIndex, loop, goTo]);
  const jumpTo = useCallback((i: number) => goTo(Math.max(0, Math.min(i, lastIndex))), [lastIndex, goTo]);
  const reset = useCallback(() => goTo(0), [goTo]);
  useImperativeHandle(ref, () => ({ next, previous, jumpTo, reset }), [next, previous, jumpTo, reset]);

  const paused = pauseOnHover && hovered;
  useEffect(() => {
    if (!auto || paused) return;
    const id = setTimeout(next, rotationInterval);
    return () => clearTimeout(id);
  }, [next, rotationInterval, auto, paused, activeIndex]);

  useIsoLayoutEffect(() => {
    const content = contentRef.current;
    if (!highlight || !content) {
      width.set("auto");
      return undefined;
    }
    let controls: { stop: () => void } | null = null;
    let settled = false;
    const fit = () => {
      const target = content.offsetWidth + 1;
      controls?.stop();
      if (!settled || reduceMotion) {
        settled = true;
        width.set(target);
        return;
      }
      controls = animateValue(width, target, WIDTH_SPRING);
    };
    fit();
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    observer?.observe(content);
    return () => {
      observer?.disconnect();
      controls?.stop();
    };
  }, [highlight, reduceMotion, width]);

  const preset = (EFFECTS[effect] ?? EFFECTS.slide)(direction !== "down");
  const blurAmount = blur > 0 ? blur : effect === "blur" ? 10 : 0;
  const enterState = initial ?? preset.initial;
  const restState = animate ?? preset.animate;
  const leaveState = exit ?? preset.exit;
  const charTransition = transition ?? preset.transition;
  const exitTransition = transition || exit ? null : preset.exitTransition;
  const enterFrom = blurAmount > 0 ? withFilter(enterState, `blur(${blurAmount}px)`) : enterState;
  const enterTo = blurAmount > 0 ? withFilter(restState, "blur(0px)") : restState;
  const leaveTo = blurAmount > 0 ? withFilter(leaveState, `blur(${blurAmount}px)`) : leaveState;
  const charStyle = effect === "flip" ? FLIP_STYLE : undefined;

  const blockStyle = highlight
    ? { ...style, width, backgroundColor: highlightColor, color: readableText(highlightColor) ?? style?.color }
    : style;

  const presence = (
    <AnimatePresence mode={animatePresenceMode} initial={animatePresenceInitial}>
      <motion.span key={activeIndex} className={splitBy === "lines" ? "text-rotate-lines" : "text-rotate"} layout={!highlight} aria-hidden="true">
        {elements.map((w, wi, arr) => {
          const before = arr.slice(0, wi).reduce((s, x) => s + x.characters.length, 0);
          return (
            <span key={wi} className={cn("text-rotate-word", splitLevelClassName)}>
              {w.characters.map((ch, ci) => {
                const delay = getStaggerDelay(before + ci);
                return (
                  <motion.span
                    key={ci}
                    initial={enterFrom}
                    animate={enterTo}
                    exit={exitTransition ? { ...leaveTo, transition: { ...exitTransition, delay } } : leaveTo}
                    transition={{ ...charTransition, delay }}
                    className={cn("text-rotate-element", elementLevelClassName)}
                    style={charStyle}
                  >
                    {ch}
                  </motion.span>
                );
              })}
              {w.needsSpace && <span className="text-rotate-space"> </span>}
            </span>
          );
        })}
      </motion.span>
    </AnimatePresence>
  );

  return (
    <MotionConfig reducedMotion="user">
      <motion.span
        className={cn("text-rotate", highlight && "text-rotate-highlight", mainClassName)}
        style={blockStyle}
        onMouseEnter={(e) => {
          if (pauseOnHover) setHovered(true);
          onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          setHovered(false);
          onMouseLeave?.(e);
        }}
        layout={!highlight}
        transition={transition ?? LAYOUT_SPRING}
      >
        <span className="text-rotate-sr-only">{texts[activeIndex]}</span>
        {highlight ? (
          <span ref={contentRef} className="text-rotate-highlight-content">
            {presence}
          </span>
        ) : (
          presence
        )}
      </motion.span>
    </MotionConfig>
  );
});

export default RotatingText;
