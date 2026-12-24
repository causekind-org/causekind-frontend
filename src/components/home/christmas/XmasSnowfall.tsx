"use client";

import { useEffect, useRef } from "react";
import { isChristmasThemeActive } from "@/lib/christmas";

/**
 * Snow that keeps falling over the guest home page and settles on the top edges of cards and
 * buttons (Christmas 2026, Atharva's design).
 *
 * - Flakes fall all the time; each one that lands adds to the snow on that surface, so a patch
 *   that was cleared fills up again on its own.
 * - Moving the mouse through settled snow kicks that bit up into the air; it falls back down.
 * - A click or tap knocks the snow off at that spot; it falls and settles on whatever card or
 *   button is below it, or drops off the bottom of the screen.
 * - Press and hold the mouse, then drag through snow: it rolls up into a snowball that grows as
 *   it picks snow up. Let go and the ball drops and sits on whatever it lands on. Click a ball
 *   to break it.
 *
 * Surfaces are the elements marked `data-xsnow`, plus the links and buttons inside a
 * `data-xsnow-area`. The snow follows each one's real top edge, tilt included (the hero label is
 * rotated). One full-screen canvas that never takes a pointer event. Off for signed-in visitors
 * (data-ck-role-theme on <html>), outside the Christmas window, for reduced motion, and while
 * the tab is hidden.
 */

const COL = 3; // px per snow column
const MAX_DEPTH = 26; // deepest snow can get, px
const MAX_FLAKES = 170;
const MAX_BALLS = 8;

type Surface = { el: Element; h: Float32Array; w: number; hh: number; cx: number; cy: number; c: number; s: number; R: number; seed: number; perf: [number, number] | null };
type P = { x: number; y: number; vx: number; vy: number; r: number; grain: boolean; sway: number };
type Ball = { r: number; x: number; y: number; vy: number; on: Element | null; lx: number; spin: number; under: Ball | null; blink: number; phase: number };

export function XmasSnowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv || !isChristmasThemeActive()) return;
    if (document.documentElement.hasAttribute("data-ck-role-theme")) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    let W = 0, H = 0;
    const size = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();

    // ---------- surfaces ----------
    const store = new WeakMap<Element, Float32Array>(); // snow survives scrolling
    const tilt = new WeakMap<Element, number>();
    const radius = new WeakMap<Element, number>();
    const seeds = new WeakMap<Element, number>();
    // a stamp's perforated edge (a repeating radial-gradient mask): [hole radius, spacing]
    const perfs = new WeakMap<Element, [number, number] | null>();
    const perfOf = (el: Element): [number, number] | null => {
      if ((el as HTMLElement).dataset.xsnow === "plain") return null;
      const st = getComputedStyle(el) as CSSStyleDeclaration & { webkitMaskImage?: string; webkitMaskSize?: string };
      const img = st.maskImage || st.webkitMaskImage || "";
      const m = img.match(/radial-gradient\(\s*(?:circle\s+)?([\d.]+)px/);
      if (!m) return null;
      const size = parseFloat((st.maskSize || st.webkitMaskSize || "").split(/[ ,]/)[0]) || 14;
      return [parseFloat(m[1]), size];
    };
    let els: Element[] = [];
    let surfaces: Surface[] = [];

    const solid = (el: Element) => {
      const st = getComputedStyle(el);
      const a = st.backgroundColor.match(/rgba?\([^)]*?(?:,\s*([\d.]+))?\)$/);
      const bg = st.backgroundColor !== "transparent" && (!a || a[1] === undefined || +a[1] > 0.05);
      return bg || parseFloat(st.borderTopWidth) > 0 || st.backgroundImage !== "none";
    };
    // a link is often a bare wrapper: the snow belongs on the box you can actually see
    const visibleBox = (el: Element): Element => {
      if (solid(el)) return el;
      const queue: [Element, number][] = [...el.children].map((c) => [c, 1]);
      while (queue.length) {
        const [c, d] = queue.shift()!;
        if ((c as HTMLElement).offsetWidth >= 30 && solid(c)) return c;
        if (d < 3) for (const k of c.children) queue.push([k, d + 1]);
      }
      return el;
    };
    const angleOf = (el: Element) => {
      let a = 0;
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const r = getComputedStyle(e).rotate;
        if (r && r !== "none") a += (parseFloat(r) || 0) * (r.includes("rad") ? 180 / Math.PI : 1);
      }
      return (a * Math.PI) / 180;
    };
    const collect = () => {
      const list = new Set<Element>();
      document.querySelectorAll("[data-xsnow]").forEach((e) => list.add(e));
      document.querySelectorAll("[data-xsnow-area] a, [data-xsnow-area] button").forEach((e) => list.add(visibleBox(e)));
      els = [...list];
      for (const e of els) {
        tilt.set(e, angleOf(e));
        radius.set(e, parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0);
        if (!seeds.has(e)) seeds.set(e, Math.random() * 100);
        perfs.set(e, perfOf(e));
      }
    };
    // How deep snow can stand at column i: soft drifts that rise and fall along the edge, and
    // taper to nothing as the edge curves away round a rounded corner.
    const cap = (s: Surface, i: number) => {
      const top = Math.min(MAX_DEPTH, Math.max(7, s.w * 0.07));
      const lx = (i + 0.5) * COL, e = Math.min(lx, s.w - lx);
      const R = Math.max(s.R * 1.05, top * 1.4);
      const end = e >= R ? 1 : Math.sqrt(Math.max(0, 1 - (1 - e / R) ** 2));
      const u = lx / Math.max(1, s.w);
      const dune = 0.72 + 0.2 * Math.sin(u * 7.3 + s.seed) + 0.1 * Math.sin(u * 15.1 + s.seed * 2.1);
      return top * end * Math.min(1, dune);
    };
    const measure = () => {
      const out: Surface[] = [];
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.width < 30 || r.height < 16 || r.bottom < -40 || r.top > H + 40) continue;
        const he = el as HTMLElement;
        const w = he.offsetWidth || r.width, hh = he.offsetHeight || r.height, a = tilt.get(el) ?? 0;
        const n = Math.max(3, Math.round(w / COL));
        const s: Surface = { el, h: store.get(el) ?? new Float32Array(n), w, hh, cx: r.left + r.width / 2, cy: r.top + r.height / 2, c: Math.cos(a), s: Math.sin(a), R: Math.min(radius.get(el) ?? 0, w / 2, hh / 2), seed: seeds.get(el) ?? 0, perf: perfs.get(el) ?? null };
        if (s.h.length !== n) s.h = new Float32Array(n);
        if (!store.has(el) || store.get(el) !== s.h) {
          for (let i = 0; i < n; i++) s.h[i] = cap(s, i) * 0.55; // starts snowy
          store.set(el, s.h);
        }
        out.push(s);
      }
      surfaces = out;
    };
    // the element's top edge, in screen coordinates, at local x
    const edgeX = (s: Surface, lx: number) => s.cx + s.c * (lx - s.w / 2) + s.s * (s.hh / 2);
    // dips down round the element's rounded top corners
    const bend = (s: Surface, lx: number) => {
      const e = Math.min(lx, s.w - lx);
      return e >= s.R ? 0 : s.R - Math.sqrt(Math.max(0, s.R * s.R - (s.R - Math.max(0, e)) ** 2));
    };
    // how far a stamp's half-circle holes dip below the top edge at local x; the snow fills them
    const notch = (s: Surface, lx: number) => {
      if (!s.perf) return 0;
      const [hr, size] = s.perf, step = s.w / Math.max(1, Math.round(s.w / size)); // mask-repeat: round
      const d = Math.abs(lx - Math.round(lx / step) * step);
      return d >= hr ? 0 : Math.sqrt(hr * hr - d * d);
    };
    const edgeY = (s: Surface, lx: number) => s.cy + s.s * (lx - s.w / 2) - s.c * (s.hh / 2 - bend(s, lx));
    const localX = (s: Surface, x: number) => (x - s.cx - s.s * (s.hh / 2)) / s.c + s.w / 2;
    const colAt = (s: Surface, x: number) => Math.floor(localX(s, x) / COL);
    collect(); measure();

    // ---------- particles ----------
    const ps: P[] = [];
    const balls: Ball[] = [];
    const flake = (top: boolean): P => ({
      x: Math.random() * W, y: top ? -6 : Math.random() * H,
      vx: 0, vy: 0.5 + Math.random() * 0.9, r: 1.2 + Math.random() * 2.2, grain: false, sway: Math.random() * 6.28,
    });
    for (let i = 0; i < MAX_FLAKES * 0.7; i++) ps.push(flake(false));

    const surfaceAt = (x: number, y0: number, y1: number) => {
      let best: Surface | null = null, by = Infinity, bi = 0;
      for (const s of surfaces) {
        const i = colAt(s, x);
        if (i < 0 || i >= s.h.length) continue;
        const top = edgeY(s, (i + 0.5) * COL) - s.h[i];
        if (top >= y0 - 1.5 && top <= y1 + 1.5 && top < by) { best = s; by = top; bi = i; }
      }
      return best ? { s: best, i: bi, y: by } : null;
    };
    const deposit = (s: Surface, i0: number, amt: number) => {
      for (let k = -6; k <= 6; k++) {
        const i = i0 + k;
        if (i < 0 || i >= s.h.length) continue;
        s.h[i] = Math.min(cap(s, i), s.h[i] + amt * Math.exp(-(k * k) / 14) * 0.07);
      }
    };
    // take snow off a stretch of a surface; returns how much was taken, per column
    const scoop = (s: Surface, x: number, rad: number, each: (x: number, y: number, take: number) => void) => {
      const c = localX(s, x), i0 = Math.max(0, Math.floor((c - rad) / COL)), i1 = Math.min(s.h.length - 1, Math.ceil((c + rad) / COL));
      for (let i = i0; i <= i1; i++) {
        const f = 1 - Math.abs((i + 0.5) * COL - c) / rad;
        if (f <= 0 || s.h[i] < 0.3) continue;
        const take = s.h[i] * Math.min(1, f * 1.6);
        s.h[i] -= take;
        each(edgeX(s, (i + 0.5) * COL), edgeY(s, (i + 0.5) * COL), take);
      }
    };
    const grains = (x: number, y: number, take: number, kick: () => [number, number]) => {
      const n = Math.min(4, Math.ceil(take / 2.5));
      for (let k = 0; k < n && ps.length < MAX_FLAKES + 320; k++) {
        const [vx, vy] = kick();
        ps.push({ x: x + (Math.random() - 0.5) * COL, y: y - Math.random() * take, vx, vy, r: 0.9 + Math.random() * 1.6, grain: true, sway: 0 });
      }
    };
    const near = (s: Surface, x: number, y: number, pad: number) => {
      const i = colAt(s, x);
      if (i < -pad / COL || i > s.h.length + pad / COL) return false;
      const ii = Math.max(0, Math.min(s.h.length - 1, i));
      const top = edgeY(s, (ii + 0.5) * COL);
      return y > top - s.h[ii] - pad && y < top + pad * 0.6;
    };

    // ---------- pointer ----------
    let mx = -1e4, my = -1e4, held = false, dragged = false, sx = 0, sy = 0;
    let rolling: Ball | null = null;
    // a ball picked up to be put somewhere else; anything stacked on it comes along
    let carried: Ball | null = null, grabDX = 0, grabDY = 0;
    let lastTap: { b: Ball; t: number } | null = null;
    const move = (e: PointerEvent) => {
      if (carried) { carried.x = e.clientX + grabDX; carried.y = e.clientY + grabDY; carried.vy = 0; mx = e.clientX; my = e.clientY; return; }
      if (e.pointerType !== "mouse") return;
      const dx = e.clientX - mx, dy = e.clientY - my;
      mx = e.clientX; my = e.clientY;
      if (held && !dragged && Math.hypot(mx - sx, my - sy) > 8) dragged = true;
      if (Math.hypot(dx, dy) < 0.5) return;
      for (const s of surfaces) {
        if (!near(s, mx, my, 14)) continue;
        if (held && dragged) {
          // rolling a snowball: the snow goes into the ball
          if (!rolling && balls.length < MAX_BALLS) { rolling = { r: 3, x: mx, y: my, vy: 0, on: null, lx: 0, spin: 0, under: null, blink: 0, phase: Math.random() * 6.283 }; balls.push(rolling); }
          if (rolling) {
            const b = rolling;
            scoop(s, mx, 10 + b.r * 0.6, (_x, _y, take) => { const v = b.r ** 3 + take * COL * 2.2; b.r = Math.min(30, Math.cbrt(v)); });
          }
        } else {
          scoop(s, mx, 16, (x, y, take) => grains(x, y, take, () => [Math.sign(x - mx || 1) * (0.4 + Math.random() * 1.4) + dx * 0.08, -(0.8 + Math.random() * 1.8)]));
        }
      }
      if (rolling) { rolling.spin += dx * 0.05; rolling.x = mx; rolling.y = my - rolling.r * 0.7; }
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      held = e.pointerType === "mouse"; dragged = false; sx = mx = e.clientX; sy = my = e.clientY;
      // on a ball: a double click or double tap breaks it; otherwise pick it up to move it
      const hitBall = [...balls].sort((a, b) => level(b) - level(a)).find((b) => b !== rolling && Math.hypot(b.x - e.clientX, b.y - e.clientY) <= b.r + 6);
      if (hitBall) {
        held = false;
        const now = performance.now();
        if (lastTap && lastTap.b === hitBall && now - lastTap.t < 380) {
          lastTap = null; carried = null;
          const q = balls.indexOf(hitBall);
          if (q >= 0) { balls.splice(q, 1); crumble(hitBall); }
          return;
        }
        lastTap = { b: hitBall, t: now };
        carried = hitBall; carried.on = null; carried.under = null; carried.vy = 0;
        grabDX = hitBall.x - e.clientX; grabDY = hitBall.y - e.clientY;
        return;
      }
      if (e.pointerType !== "mouse") knock(e.clientX, e.clientY);
    };
    const knock = (x: number, y: number) => {
      for (const s of surfaces) {
        if (!near(s, x, y, 40)) continue;
        // knocked off: it slides off the edge and falls to whatever is below
        scoop(s, x, 42, (gx, gy, take) => grains(gx, gy, take, () => [(gx - x) * 0.03 + (Math.random() - 0.5) * 0.8, -(Math.random() * 0.6)]));
      }
    };
    const up = (e: PointerEvent) => {
      if (carried) { carried.vy = 0; carried = null; return; } // put down: it drops onto what is below
      if (e.pointerType !== "mouse" || !held) return;
      held = false;
      if (rolling) { rolling.vy = 0; rolling = null; return; } // let go: it drops
      if (!dragged) knock(e.clientX, e.clientY);
    };
    addEventListener("pointermove", move, { passive: true });
    addEventListener("pointerdown", down, { passive: true });
    addEventListener("pointerup", up, { passive: true });
    addEventListener("pointercancel", up, { passive: true });
    addEventListener("resize", size);

    // fine grain, like packed snow
    const gc = document.createElement("canvas");
    gc.width = gc.height = 96;
    const gx = gc.getContext("2d");
    let grain: CanvasPattern | null = null;
    if (gx) {
      // only a whisper of texture: soft, very faint blue-grey specks, so it stays white
      for (let k = 0; k < 160; k++) {
        gx.fillStyle = `rgba(150, 170, 190, ${(0.03 + Math.random() * 0.05).toFixed(3)})`;
        gx.beginPath(); gx.arc(Math.random() * 96, Math.random() * 96, 0.5 + Math.random() * 1.1, 0, 6.283); gx.fill();
      }
      grain = ctx.createPattern(gc, "repeat");
    }

    // how many balls high a stack is, counting this one
    const level = (b: Ball) => { let n = 1; for (let o = b.under; o; o = o.under) n++; return n; };
    const crumble = (b: Ball) => {
      for (let n = 0; n < b.r * 3; n++) {
        const a = Math.random() * 6.283, v = Math.random() * 2.2;
        ps.push({ x: b.x + Math.cos(a) * b.r * 0.7, y: b.y + Math.sin(a) * b.r * 0.7, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2, r: 1 + Math.random() * 1.8, grain: true, sway: 0 });
      }
    };

    // ---------- snowman parts, all soft curves with round ends ----------
    const arms = (b: Ball, t: number) => {
      ctx.strokeStyle = "#5b4636"; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const side of [-1, 1]) {
        const x0 = b.x + side * b.r * 0.72, y0 = b.y - b.r * 0.22;
        // a slow, lazy wave: each arm swings a little about the shoulder, out of step with the other
        const sw = Math.sin(t * 0.0011 + b.phase + (side > 0 ? 0 : 1.9)) * 0.22;
        const rot = (px: number, py: number): [number, number] => { const ax = px - x0, ay = py - y0, c = Math.cos(sw * side), s2 = Math.sin(sw * side); return [x0 + ax * c - ay * s2, y0 + ax * s2 + ay * c]; };
        const [x1, y1] = rot(b.x + side * b.r * 1.6, b.y - b.r * 0.85);
        const [qx, qy] = rot(b.x + side * b.r * 1.25, b.y - b.r * 0.32); // a gentle bend at the elbow
        ctx.lineWidth = Math.max(1.6, b.r * 0.075);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(qx, qy, x1, y1); ctx.stroke();
        // three twig fingers fanning out from the hand
        const dir = Math.atan2(y1 - qy, x1 - qx), len = Math.max(3, b.r * 0.24);
        ctx.lineWidth = Math.max(1.1, b.r * 0.05);
        for (const da of [-0.62, 0, 0.62]) {
          const a = dir + da * side;
          const fx = x1 + Math.cos(a) * len, fy = y1 + Math.sin(a) * len;
          ctx.beginPath(); ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(x1 + Math.cos(a - 0.25 * side) * len * 0.55, y1 + Math.sin(a - 0.25 * side) * len * 0.55, fx, fy);
          ctx.stroke();
        }
      }
    };
    const face = (b: Ball, t: number) => {
      // blinks now and then: every 2.5 to 6 seconds, for about a seventh of a second
      if (!b.blink) b.blink = t + 1500 + Math.random() * 3500;
      const shut = t > b.blink && t < b.blink + 140;
      if (t >= b.blink + 140) b.blink = t + 2500 + Math.random() * 3500;
      ctx.fillStyle = "#2f2f2f";
      const er = Math.max(1.1, b.r * 0.085);
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(b.x + side * b.r * 0.28, b.y - b.r * 0.14, er, shut ? er * 0.18 : er, 0, 0, 6.283); ctx.fill(); }
      // a carrot: rounded at the face, a soft cone to a blunt tip
      const nx = b.x - b.r * 0.02, ny = b.y + b.r * 0.12, L = b.r * 0.5, T = b.r * 0.12;
      const g = ctx.createLinearGradient(nx, ny - T, nx, ny + T);
      g.addColorStop(0, "#f59a5b"); g.addColorStop(1, "#d9622a");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(nx, ny - T);
      ctx.quadraticCurveTo(nx + L * 0.6, ny - T * 0.55, nx + L, ny - T * 0.12);
      ctx.quadraticCurveTo(nx + L * 1.06, ny, nx + L, ny + T * 0.12);
      ctx.quadraticCurveTo(nx + L * 0.6, ny + T * 0.6, nx, ny + T);
      ctx.quadraticCurveTo(nx - T * 0.9, ny, nx, ny - T);
      ctx.fill();
    };
    // a red knitted muffler round the neck, its end hanging down over the body
    const muffler = (b: Ball) => {
      const u = b.under!;
      const ny = b.y + b.r * 0.86, wr = b.r * 0.92, th = Math.max(3, b.r * 0.26);
      ctx.fillStyle = "#b3181d";
      // the hanging end, behind the band
      ctx.beginPath();
      const ex = b.x + b.r * 0.35;
      ctx.moveTo(ex - th * 0.45, ny);
      ctx.quadraticCurveTo(ex + th * 0.2, ny + u.r * 0.5, ex + th * 0.1, ny + u.r * 0.75);
      ctx.lineTo(ex + th * 1.15, ny + u.r * 0.72);
      ctx.quadraticCurveTo(ex + th * 1.05, ny + u.r * 0.4, ex + th * 0.6, ny);
      ctx.closePath(); ctx.fill();
      // fringe at the end
      ctx.strokeStyle = "#8f1418"; ctx.lineWidth = 1; ctx.lineCap = "round";
      for (let f = 0; f < 3; f++) { const fx = ex + th * (0.25 + f * 0.38), fy = ny + u.r * 0.735; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 0.5, fy + Math.max(2, th * 0.45)); ctx.stroke(); }
      // the band, a soft rounded strip that curves with the neck
      ctx.fillStyle = "#c92a2f";
      ctx.beginPath();
      ctx.moveTo(b.x - wr, ny - th * 0.35);
      ctx.quadraticCurveTo(b.x, ny + th * 0.35, b.x + wr, ny - th * 0.35);
      ctx.quadraticCurveTo(b.x + wr + th * 0.35, ny + th * 0.15, b.x + wr, ny + th * 0.6);
      ctx.quadraticCurveTo(b.x, ny + th * 1.35, b.x - wr, ny + th * 0.6);
      ctx.quadraticCurveTo(b.x - wr - th * 0.35, ny + th * 0.15, b.x - wr, ny - th * 0.35);
      ctx.fill();
      // two knit stripes
      ctx.strokeStyle = "rgba(255, 236, 214, .7)"; ctx.lineWidth = Math.max(0.8, th * 0.12);
      for (const t of [0.3, 0.62]) { ctx.beginPath(); ctx.moveTo(b.x - wr * 0.9, ny - th * 0.35 + th * t * 1.1); ctx.quadraticCurveTo(b.x, ny + th * (0.35 + t), b.x + wr * 0.9, ny - th * 0.35 + th * t * 1.1); ctx.stroke(); }
    };

    // ---------- loop ----------
    let raf = 0, tick = 0, last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(2.5, (now - last) / 16.7); last = now;
      if (++tick % 90 === 0) collect();
      measure();

      let flakes = 0;
      for (let k = ps.length - 1; k >= 0; k--) {
        const p = ps[k], y0 = p.y;
        if (p.grain) { p.vy = Math.min(5, p.vy + 0.16 * dt); p.vx *= 0.985; }
        else { flakes++; p.sway += 0.02 * dt; p.vx = Math.sin(p.sway) * 0.35; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y > H + 10 || p.x < -20 || p.x > W + 20) { ps.splice(k, 1); continue; }
        if (p.vy > 0) {
          const hit = surfaceAt(p.x, y0, p.y);
          if (hit) { deposit(hit.s, hit.i, p.grain ? 1.5 : 1 + p.r * 0.3); ps.splice(k, 1); }
        }
      }
      for (let n = flakes; n < MAX_FLAKES && Math.random() < 0.5; n++) ps.push(flake(true));

      // balls: one being rolled follows the mouse; a dropped one falls until it lands, then rides along
      for (let k = balls.length - 1; k >= 0; k--) {
        const b = balls[k];
        if (b === rolling || b === carried) continue;
        if (b.under) {
          // the head of a snowman sits on the ball below; if that one goes, it falls
          if (!balls.includes(b.under)) { b.under = null; b.on = null; b.vy = 0; }
          else { b.x = b.under.x; b.y = b.under.y - b.under.r - b.r * 0.78; continue; }
        }
        if (b.on) {
          const s = surfaces.find((q) => q.el === b.on);
          if (!s) { if (!document.contains(b.on)) balls.splice(k, 1); continue; } // off screen: keep it for later
          const i = Math.max(0, Math.min(s.h.length - 1, Math.floor(b.lx / COL)));
          b.x = edgeX(s, b.lx); b.y = edgeY(s, b.lx) - s.h[i] - b.r * 0.92;
          continue;
        }
        const y0 = b.y + b.r;
        b.vy = Math.min(9, b.vy + 0.35 * dt); b.y += b.vy * dt;
        if (b.y - b.r > H + 20) { balls.splice(k, 1); continue; }
        // landing on a ball that is already sitting somewhere makes a snowman (three balls at most)
        const base = balls.find((o) => o !== b && o !== rolling && (o.on || o.under) && !balls.some((q) => q.under === o) && Math.abs(o.x - b.x) < o.r * 0.9 && b.y + b.r >= o.y - o.r * 0.9 && y0 <= o.y);
        if (base) {
          if (b.r > base.r) {
            // heavier than what it lands on: everything under it caves in, and it keeps falling
            for (let o: Ball | null = base; o; o = o.under) { const q = balls.indexOf(o); if (q >= 0) { balls.splice(q, 1); crumble(o); } }
            k = Math.min(k, balls.length);
            continue;
          }
          if (level(base) < 3) { b.under = base; b.vy = 0; continue; }
          b.x += (b.x >= base.x ? 1 : -1) * (base.r + b.r) * 0.5; // a fourth one rolls off the side
        }
        const hit = surfaceAt(b.x, y0, b.y + b.r);
        if (hit) {
          b.on = hit.s.el; b.lx = (hit.i + 0.5) * COL; b.vy = 0;
          for (let n = 0; n < b.r; n++) ps.push({ x: b.x + (Math.random() - 0.5) * b.r * 2, y: hit.y, vx: (Math.random() - 0.5) * 2, vy: -Math.random() * 1.5, r: 0.8 + Math.random() * 1.2, grain: true, sway: 0 });
        }
      }

      // settle: steep steps slide down and the surface smooths out, so piles stay soft and round
      for (const s of surfaces) {
        const h = s.h, n = h.length;
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < n; i++) {
            const d = h[i] - h[i - 1];
            if (Math.abs(d) > 0.9) { const m = (d - Math.sign(d) * 0.9) * 0.3; h[i] -= m; h[i - 1] += m; }
          }
        }
        let prev = h[0];
        for (let i = 1; i < n - 1; i++) { const cur = h[i]; h[i] = cur * 0.7 + (prev + h[i + 1]) * 0.15; prev = cur; }
        for (let i = 0; i < n; i++) h[i] = Math.min(h[i], cap(s, i));
      }

      // ---------- draw ----------
      ctx.clearRect(0, 0, W, H);
      for (const s of surfaces) {
        const h = s.h, n = h.length;
        const pt = (i: number): [number, number] => { const lx = Math.min(s.w, Math.max(0, (i + 0.5) * COL)); return [edgeX(s, lx), edgeY(s, lx) - h[i]]; };
        ctx.beginPath();
        ctx.moveTo(edgeX(s, 0), edgeY(s, 0));
        let [px, py] = pt(0);
        ctx.lineTo(px, py);
        for (let i = 1; i < n; i++) { const [x, y] = pt(i); ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2); px = x; py = y; }
        ctx.lineTo(edgeX(s, s.w), edgeY(s, s.w));
        // back along the element's own edge, 2px under it, so no gap ever shows
        // (down into a stamp's holes too)
        for (let lx = s.w; lx >= 0; lx -= s.perf ? 0.75 : COL * 2) { const dip = 2 + notch(s, lx); ctx.lineTo(edgeX(s, lx) - s.s * dip, edgeY(s, lx) + s.c * dip); }
        ctx.closePath();
        const mid = edgeY(s, s.w / 2);
        const g = ctx.createLinearGradient(0, mid - MAX_DEPTH, 0, mid + 2);
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.7, "#ffffff"); g.addColorStop(1, "#f1f4f7");
        ctx.fillStyle = g;
        ctx.shadowColor = "rgba(80, 95, 110, .12)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
        ctx.fill();
        ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        if (grain) { ctx.fillStyle = grain; ctx.fill(); }
      }
      // bottom balls first, so each one sits in front of the one under it
      const order = [...balls].sort((a, b) => level(a) - level(b));
      const top = (b: Ball) => !balls.some((q) => q.under === b);
      for (const b of order) {
        const head = !!b.under && top(b);
        const body = !!balls.find((q) => q.under === b && top(q)); // the ball right under the head wears the arms
        if (!b.under) {
          ctx.fillStyle = "rgba(40, 50, 60, .12)";
          ctx.beginPath(); ctx.ellipse(b.x, b.y + b.r * 0.92, b.r * 0.85, b.r * 0.16, 0, 0, 6.283); ctx.fill();
        }
        if (body) arms(b, now);
        const g = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.05, b.x, b.y, b.r * 1.05);
        g.addColorStop(0, "#ffffff"); g.addColorStop(0.6, "#fbfcfd"); g.addColorStop(1, "#e3e9ef");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 6.283); ctx.fill();
        if (grain) { ctx.fillStyle = grain; ctx.fill(); }
        if (head) { face(b, now); if (level(b) === 3) muffler(b); }
      }
      ctx.fillStyle = "rgba(255,255,255,.95)";
      ctx.shadowColor = "rgba(70, 95, 125, .45)"; ctx.shadowBlur = 2;
      ctx.beginPath();
      for (const p of ps) { ctx.moveTo(p.x + p.r, p.y); ctx.arc(p.x, p.y, p.r, 0, 6.283); }
      ctx.fill();
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    document.addEventListener("visibilitychange", vis);
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      removeEventListener("pointerdown", down);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      removeEventListener("resize", size);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  if (!isChristmasThemeActive()) return null;
  return <canvas ref={ref} aria-hidden="true" className="ck-xd ck-xd-snowfall" />;
}
