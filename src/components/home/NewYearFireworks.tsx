"use client";

import { useEffect, useRef, useState } from "react";
import { useAfterLoadIdle } from "@/hooks/useAfterLoadIdle";

/**
 * New Year 2027 on the home page: rockets rise from the bottom of the screen and burst into
 * glittering sparks, and some burst into a golden "2027". The page itself is not dimmed, so the
 * sparks are crisp and deep-coloured (brighter in the dark theme), with no glow (owner,
 * 2026-12-31). About 8 seconds, once per page load, then the canvas is removed. Clicks and scrolling pass through it. Not shown to visitors who ask for reduced
 * motion. Dates: lib/newYear.ts.
 *
 * Every spark's position is worked out from the time alone, so there is no per-frame state.
 *
 * Kept light, because it froze phones (owner, 2027-01-02): it waits for the page to load and the
 * opening animation to end, "2027" is painted once and then copied, phones get fewer sparks and
 * 30 frames a second, and if the page is still slow it steps down and then stops early.
 */

type Rgb = readonly [number, number, number];
/** Each colour on the light page, and in the dark theme. */
type Color = { light: Rgb; dark: Rgb };
const PURPLE: Color = { light: [123, 24, 184], dark: [206, 150, 255] };
const BLUE: Color = { light: [14, 36, 176], dark: [120, 178, 255] };
const RED: Color = { light: [200, 10, 22], dark: [255, 104, 104] };
const GREEN: Color = { light: [0, 122, 62], dark: [98, 236, 160] };
const GOLD: Color = { light: [184, 112, 0], dark: [255, 206, 84] };
const PINK: Color = { light: [214, 0, 110], dark: [255, 132, 190] };
const RAINBOW = [PURPLE, BLUE, RED, GREEN, GOLD, PINK];
const DOT_FILL = "#FFB700";
const DOT_EDGE = "#6E3A00";

const RISE = 0.95; // seconds from the bottom edge to the burst
const BURST_LIFE = 2.6;
const BREAK_UP = 0.95; // seconds after the burst when the streaks start turning into glitter
const TEXT_LIFE = 3.4;
const END = 8.6;
/** Slower than this between frames (ms) and a computer also draws 30 times a second, like phones. */
const BUSY_FRAME = 20;
/** Slower than this between frames (ms) and the show gets lighter, then stops. Above 33, the pace of a phone saving battery. */
const SLOW_FRAME = 42;

/** Sharpness, sparks per burst, and whether the long faint trail is drawn. Each step down is lighter. */
const DESKTOP_LEVELS = [
  { dpr: 1.5, sparks: 110, trail: true },
  { dpr: 1, sparks: 60, trail: false },
];
const PHONE_LEVELS = [
  { dpr: 1.5, sparks: 54, trail: false },
  { dpr: 1, sparks: 30, trail: false },
];

/** Launch time (s), where it starts and bursts (share of the screen), size, colours. */
const BURSTS = [
  { at: 0, from: 0.3, x: 0.2, y: 0.28, size: 1, colors: [PURPLE] },
  { at: 0.3, from: 0.74, x: 0.84, y: 0.24, size: 0.9, colors: RAINBOW },
  { at: 0.9, from: 0.4, x: 0.36, y: 0.56, size: 0.75, colors: [BLUE] },
  { at: 1.5, from: 0.2, x: 0.1, y: 0.58, size: 0.8, colors: [RED] },
  { at: 2.1, from: 0.8, x: 0.92, y: 0.6, size: 0.9, colors: [GREEN] },
  { at: 2.8, from: 0.3, x: 0.26, y: 0.24, size: 1, colors: RAINBOW },
  { at: 3.4, from: 0.5, x: 0.46, y: 0.7, size: 0.75, colors: [PINK] },
  { at: 4.1, from: 0.88, x: 0.86, y: 0.2, size: 1, colors: [BLUE] },
  { at: 4.5, from: 0.12, x: 0.14, y: 0.5, size: 0.85, colors: [GREEN] },
  { at: 5, from: 0.4, x: 0.42, y: 0.22, size: 1, colors: [PURPLE, RED] },
];

/** Rockets that burst into "2027"; the second is the big one (right of the hero card on wide screens). */
const TEXTS = [
  { at: 0.8, from: 0.58, x: 0.62, y: 0.17, size: 0.42, tilt: -0.1 },
  { at: 1.9, from: 0.6, x: 0.7, y: 0.42, size: 1, tilt: -0.05 },
  { at: 3.7, from: 0.62, x: 0.74, y: 0.74, size: 0.42, tilt: 0.08 },
];

type Speck = { at: number; jx: number; jy: number; seed: number };
type Spark = { dx: number; dy: number; color: number; specks: Speck[] };
/** Offsets are in units of the text height. */
type Dot = { dx: number; dy: number; seed: number };

let playedThisPageLoad = false;

const css = ([r, g, b]: Rgb) => `rgb(${r},${g},${b})`;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Directions spread over a ball, so the burst looks round and full, not like a flat ring. */
function makeSparks(count: number, colors: number): Spark[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = Math.random() * Math.PI * 2;
    const z = Math.random() * 1.8 - 0.9;
    const r = Math.sqrt(1 - z * z) * (0.94 + Math.random() * 0.1);
    return {
      dx: Math.cos(angle) * r,
      dy: Math.sin(angle) * r,
      color: i % colors,
      specks: Array.from({ length: 9 }, () => ({
        at: 0.3 + Math.random() * 1.3,
        jx: (Math.random() - 0.5) * 9,
        jy: (Math.random() - 0.5) * 9,
        seed: Math.random() * 1000,
      })),
    };
  });
}

/** "2027" as evenly but irregularly scattered dots. */
function makeTextDots(): Dot[] {
  const size = 200;
  const gap = 8.2;
  const canvas = document.createElement("canvas");
  canvas.width = size * 2.6;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.font = `700 ${size}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  [..."2027"].forEach((char, i) => ctx.fillText(char, canvas.width / 2 + (i - 1.5) * size * 0.63, size / 2));
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const spots: { x: number; y: number }[] = [];
  // Spots by square, so each new one is compared only with its neighbours.
  const columns = Math.ceil(canvas.width / gap) + 2;
  const squares = new Map<number, { x: number; y: number }[]>();
  const isFree = (x: number, y: number, column: number, row: number) => {
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = column - 1; c <= column + 1; c++) {
        if (squares.get(r * columns + c)?.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < gap * gap)) return false;
      }
    }
    return true;
  };
  for (let tries = 0; tries < 14000; tries++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    if (data[(Math.floor(y) * canvas.width + Math.floor(x)) * 4 + 3] < 128) continue;
    const column = Math.floor(x / gap) + 1;
    const row = Math.floor(y / gap) + 1;
    if (!isFree(x, y, column, row)) continue;
    const spot = { x, y };
    const key = row * columns + column;
    squares.set(key, [...(squares.get(key) ?? []), spot]);
    spots.push(spot);
  }
  return spots.map(({ x, y }) => ({
    dx: (x - canvas.width / 2) / size,
    dy: (y - size / 2) / size,
    seed: Math.random(),
  }));
}

/** One golden dot with its dark edge. */
function paintDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, edge: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = DOT_EDGE;
  ctx.lineWidth = edge;
  ctx.stroke();
  ctx.fillStyle = DOT_FILL;
  ctx.fill();
}

/** "2027" already tilted, painted twice with slightly different dots: swapping them makes it twinkle. */
function paintNumber(dots: Dot[], size: number, tilt: number, dpr: number): HTMLCanvasElement[] {
  const cos = Math.cos(tilt) * size;
  const sin = Math.sin(tilt) * size;
  const radius = Math.max(0.9, size * 0.0165);
  return [0, Math.PI].map((phase) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(size * 2.8 * dpr);
    canvas.height = Math.ceil(size * 1.5 * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;
    ctx.scale(dpr, dpr);
    ctx.translate(size * 1.4, size * 0.75);
    for (const d of dots) {
      const twinkle = 0.92 + 0.12 * Math.sin(phase + d.seed * 70);
      paintDot(ctx, d.dx * cos - d.dy * sin, d.dx * sin + d.dy * cos, radius * (0.85 + d.seed * 0.35) * twinkle, Math.max(0.8, radius * 0.5));
    }
    return canvas;
  });
}

/** Half the width of the single-dot picture, as a share of the number's height. */
const DOT_BOX = 0.024;

/** One dot on its own, for when the number comes apart. */
function paintSingleDot(size: number, dpr: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const half = size * DOT_BOX;
  canvas.width = canvas.height = Math.ceil(half * 2 * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(canvas.width / (half * 2), canvas.height / (half * 2));
  const radius = Math.max(0.9, size * 0.0165);
  paintDot(ctx, half, half, radius, Math.max(0.8, radius * 0.5));
  return canvas;
}

export function NewYearFireworks() {
  const ready = useAfterLoadIdle(12000);
  return ready ? <FireworksShow /> : null;
}

function FireworksShow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || playedThisPageLoad || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }

    const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
    const isPhone = window.innerWidth < 640 || window.matchMedia("(pointer: coarse)").matches;
    const levels = isPhone ? PHONE_LEVELS : DESKTOP_LEVELS;
    let level = 0;
    const bursts = BURSTS.map((b) => ({ ...b, sparks: makeSparks(levels[0].sparks, b.colors.length), css: b.colors.map((c) => css(c[theme])) }));
    const dots = makeTextDots();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let numbers: { size: number; frames: HTMLCanvasElement[]; dot: HTMLCanvasElement }[] = [];
    const layout = () => {
      dpr = Math.min(window.devicePixelRatio || 1, levels[level].dpr);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "butt";
      const full = Math.min(width * (width >= 1024 ? 0.2 : 0.35), height * 0.36, 240);
      numbers = TEXTS.map((b) => ({ size: full * b.size, frames: paintNumber(dots, full * b.size, b.tilt, dpr), dot: paintSingleDot(full * b.size, dpr) }));
    };
    layout();
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) layout();
    });
    observer.observe(canvas);

    /** A thin streak that slows as it climbs; its tail lingers a moment after the burst. */
    const rocket = (t: number, fromX: number, toX: number, toY: number, color: Color) => {
      const at = (s: number) => {
        const p = 1 - (1 - clamp(s / RISE)) ** 2;
        return [(fromX + (toX - fromX) * p) * width, height + (toY * height - height) * p] as const;
      };
      const [hx, hy] = at(t);
      const [tx, ty] = at(t - 0.38);
      if (Math.hypot(hx - tx, hy - ty) < 1) return;
      const rgb = color[theme].join(",");
      const tail = ctx.createLinearGradient(tx, ty, hx, hy);
      tail.addColorStop(0, `rgba(${rgb},0)`);
      tail.addColorStop(0.8, `rgba(${rgb},0.5)`);
      tail.addColorStop(0.82, `rgba(${rgb},1)`);
      tail.addColorStop(1, `rgba(${rgb},1)`);
      ctx.globalAlpha = 1 - clamp((t - RISE) / 0.38);
      ctx.strokeStyle = tail;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    };

    const burst = (t: number, b: (typeof bursts)[number]) => {
      const x = b.x * width;
      const y = b.y * height;
      const sparks = b.sparks.length > levels[level].sparks ? b.sparks.slice(0, levels[level].sparks) : b.sparks;
      const reach = Math.min(width * 0.4, height * 0.28, 260) * b.size;
      const spot = (s: Spark, at: number) => {
        const out = reach * (1 - Math.exp(-2.4 * at));
        return [x + s.dx * out, y + s.dy * out + reach * 0.14 * at * at] as const;
      };
      const breaking = clamp((t - BREAK_UP) / 0.55);
      // Each spark: a long faint trail and a solid, sharp tip. One path per colour and part.
      const tip = 0.045 + t * 0.075;
      const parts = [
        ...(levels[level].trail ? [{ from: tip * 6, to: tip * 3.4, alpha: 0.14 }] : []),
        { from: tip * 3.4, to: tip, alpha: 0.36 },
        { from: tip, to: 0, alpha: 1 },
      ];
      ctx.lineWidth = 2.2 * (1 - breaking * 0.6);
      if (breaking < 1) {
        b.css.forEach((color, c) => {
          ctx.strokeStyle = color;
          for (const part of parts) {
            if (t <= part.to) continue;
            ctx.globalAlpha = part.alpha * (1 - breaking);
            ctx.beginPath();
            for (const s of sparks) {
              if (s.color !== c) continue;
              const [ax, ay] = spot(s, Math.max(0, t - part.from));
              const [bx, by] = spot(s, t - part.to);
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
            }
            ctx.stroke();
          }
        });
      }
      if (breaking <= 0) return;
      // Glitter left hanging along each path: hard-edged specks that blink, and die out in number.
      const share = 0.6 * breaking * (1 - clamp((t - 1.3) / (BURST_LIFE - 1.3)));
      const beat = Math.floor(t * 16);
      ctx.globalAlpha = 1;
      b.css.forEach((color, c) => {
        ctx.fillStyle = color;
        for (const s of sparks) {
          if (s.color !== c) continue;
          for (const speck of s.specks) {
            const noise = Math.sin(speck.seed + beat * 12.9898) * 43758.5453;
            if (noise - Math.floor(noise) > share) continue;
            const [px, py] = spot(s, Math.min(speck.at, t));
            ctx.fillRect(px + speck.jx, py + speck.jy + 14 * Math.max(0, t - speck.at), 2, 2);
          }
        }
      });
    };

    const text = (t: number, index: number) => {
      const b = TEXTS[index];
      const { size, frames, dot } = numbers[index];
      const grow = 1 - Math.exp(-4.5 * t);
      // Keep the whole number on the screen.
      const half = size * 1.3;
      const x = Math.max(half, Math.min(width - half, b.x * width));
      const y = b.y * height + size * 0.02 * t * t;
      ctx.globalAlpha = 1;
      if (t < TEXT_LIFE * 0.62) {
        const w = size * 2.8 * grow;
        const h = size * 1.5 * grow;
        // On whole pixels, so the dots stay sharp.
        const snap = (n: number) => Math.round(n * dpr) / dpr;
        ctx.drawImage(frames[Math.floor(t * 7) % 2], snap(x - w / 2), snap(y - h / 2), w, h);
        return;
      }
      // Coming apart: each dot falls and shrinks, copied from one painted dot.
      const cos = Math.cos(b.tilt) * size * grow;
      const sin = Math.sin(b.tilt) * size * grow;
      for (const d of dots) {
        const falling = Math.max(0, t - TEXT_LIFE * (0.62 + d.seed * 0.2));
        const left = 1 - falling / (TEXT_LIFE * 0.18);
        if (left <= 0) continue;
        const r = size * DOT_BOX * (0.85 + d.seed * 0.35) * 0.92 * left;
        ctx.drawImage(dot, x + d.dx * cos - d.dy * sin - r, y + d.dx * sin + d.dy * cos + size * 0.7 * falling * falling - r, r * 2, r * 2);
      }
    };

    let now = -0.4; // lets the page settle first
    let last = 0;
    let drawn = 0;
    let checkedAt = 0;
    let frames = 0;
    let slowChecks = 0;
    let halfPace = isPhone;
    const finish = () => {
      playedThisPageLoad = true;
      setDone(true);
    };
    const onVisibility = () => {
      last = 0;
      checkedAt = 0;
    };
    document.addEventListener("visibilitychange", onVisibility);
    let frame = requestAnimationFrame(function draw(time) {
      // The first visit's opening animation covers the page; wait for it to go.
      if (document.documentElement.dataset.ckIntro) {
        frame = requestAnimationFrame(draw);
        return;
      }
      // Real time, so a slow phone is never kept busy for longer. Only a hidden tab pauses the show.
      now += last ? (time - last) / 1000 : 0;
      last = time;
      if (now >= END) return finish();

      // Checked twice a second. Slow twice in a row (one pause does not count): draw less, and if that is not enough, stop.
      if (!checkedAt) {
        checkedAt = time;
        frames = 0;
      } else if (++frames && time - checkedAt > 500) {
        const pace = (time - checkedAt) / frames;
        if (pace > BUSY_FRAME) halfPace = true;
        slowChecks = pace > SLOW_FRAME ? slowChecks + 1 : 0;
        if (slowChecks === 2) {
          slowChecks = 0;
          if (level === levels.length - 1) return finish();
          level++;
          layout();
        }
        checkedAt = time;
        frames = 0;
      }

      if (halfPace && time - drawn < 30) {
        frame = requestAnimationFrame(draw);
        return;
      }
      drawn = time;
      ctx.clearRect(0, 0, width, height);
      for (const b of bursts) {
        const t = now - b.at;
        if (t > 0 && t < RISE + 0.38) rocket(t, b.from, b.x, b.y, b.colors[0]);
        if (t > RISE && t < RISE + BURST_LIFE) burst(t - RISE, b);
      }
      TEXTS.forEach((b, index) => {
        const t = now - b.at;
        if (t > 0 && t < RISE + 0.38) rocket(t, b.from, b.x, b.y, GOLD);
        if (t > RISE && t < RISE + TEXT_LIFE) text(t - RISE, index);
      });
      frame = requestAnimationFrame(draw);
    });

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
    };
  }, []);

  if (done) return null;
  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[60] h-lvh w-full" />;
}
