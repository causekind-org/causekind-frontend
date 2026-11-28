"use client";

import { useEffect } from "react";

/** Show the handover at least this long (ms) before fading on page load. */
const MIN_SHOW_MS = 3400;
const MIN_SHOW_REDUCED_MS = 1500;

/**
 * Fades the opening overlay out once the page has loaded and the handover has
 * played. A click, tap or Esc skips it at once. The CSS failsafe in
 * OpeningIntro removes it at 4 s regardless.
 */
// Unmount clears the marker on the next tick; a remount in the same tick
// (React strict mode's double effect in development) cancels that.
let pendingClear: ReturnType<typeof setTimeout> | undefined;

export function OpeningIntroDismiss() {
  useEffect(() => {
    if (pendingClear) clearTimeout(pendingClear);
    const el = document.getElementById("ck-intro");
    if (!el) return;
    const root = document.documentElement;
    // Not the visitor's entry page load (in-app navigation, repeat visit in
    // this tab, or storage blocked): never show.
    if (!root.classList.contains("ck-intro-play")) {
      el.remove();
      return;
    }

    const started = performance.now();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minMs = reduced ? MIN_SHOW_REDUCED_MS : MIN_SHOW_MS;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;

    // Played once: drop the marker so coming back to home later in this visit
    // never replays it. Done after the fade, because CSS hides the overlay as
    // soon as the class is gone.
    const finish = () => {
      el.remove();
      root.classList.remove("ck-intro-play");
    };
    const dismiss = () => {
      if (done) return;
      done = true;
      el.classList.add("ck-leaving");
      timer = setTimeout(finish, 240);
      cleanupListeners();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    const onLoad = () => {
      const wait = Math.max(0, minMs - (performance.now() - started));
      timer = setTimeout(dismiss, wait);
    };
    function cleanupListeners() {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("load", onLoad);
    }

    window.addEventListener("pointerdown", dismiss, { passive: true });
    window.addEventListener("keydown", onKey);
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);

    return () => {
      cleanupListeners();
      if (timer) clearTimeout(timer);
      pendingClear = setTimeout(() => root.classList.remove("ck-intro-play"), 0);
    };
  }, []);

  return null;
}
