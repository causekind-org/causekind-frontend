"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { refreshScrollTrigger } from "@/lib/gsapLoader";

/**
 * Renders `children` only once the visitor scrolls within `margin` of this
 * spot (2026-11-20, homepage speed). Until then it holds the space with an
 * empty block of `minHeight`, so nothing jumps when the section arrives —
 * and because it arrives well before it is on screen, any size difference
 * settles off-screen.
 *
 * Use it only for sections with little SEO text (photos, reviews): their
 * content is not in the first HTML. Pair it with next/dynamic so the
 * section's JavaScript is also downloaded only then.
 *
 * Once a section has loaded it stays loaded for the visit (`name`): the
 * homepage rebuilds its tree when the opening film finishes, and without this
 * a section the visitor had already reached went back to "waiting".
 *
 * When the section mounts, the page above every later GSAP section has
 * changed height, so ScrollTrigger positions are refreshed.
 */
const loadedThisVisit = new Set<string>();

export function LoadWhenNear({ name, children, minHeight, margin = "800px", id }: {
  name: string;
  children: ReactNode;
  minHeight: string;
  margin?: string;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNearState] = useState(() => loadedThisVisit.has(name));
  const setNear = (v: boolean) => { if (v) loadedThisVisit.add(name); setNearState(v); };

  useEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: `${margin} 0px` });
    io.observe(el);
    return () => io.disconnect();
  }, [near, margin]);

  useEffect(() => {
    if (!near) return;
    // Two frames: the section's own layout lands first.
    let r2 = 0;
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => refreshScrollTrigger()); });
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2); };
  }, [near]);

  // Its own Suspense boundary, holding the same space (2026-12-12). The children
  // are next/dynamic sections, and they suspend while their code downloads.
  // Without a boundary here React fell back to the route's loading.tsx: the
  // whole home page was hidden mid-scroll, the page shrank to ~1,350px, the
  // browser clamped the scroll position, and the visitor was thrown to another
  // part of the page when it came back.
  return (
    <div ref={ref} id={id} data-load-when-near={near ? "loaded" : "waiting"} style={near ? undefined : { minHeight }}>
      {near ? <Suspense fallback={<div aria-hidden="true" style={{ minHeight }} />}>{children}</Suspense> : null}
    </div>
  );
}
