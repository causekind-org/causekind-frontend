"use client";

import { useEffect, useRef } from "react";
import styles from "./OpeningIntro.module.css";

/** Complete the branded sequence before exposing the page. */
export function OpeningIntro() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (!root.dataset.ckIntro) return;
    let cancelled = false;
    let secondFrame = 0;
    let safetyTimer = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        if (cancelled || !root.dataset.ckIntro) return;
        // Start only after the overlay has a chance to paint, not in the head.
        root.dataset.ckIntro = "on";
        safetyTimer = window.setTimeout(() => { delete root.dataset.ckIntro; }, 4000);
        const animation = ref.current?.getAnimations()[0];
        if (animation) void animation.finished.then(() => {
          if (!cancelled) delete root.dataset.ckIntro;
        }, () => {});
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  return (
    <div id="ck-opening-intro" ref={ref} className={styles.overlay} aria-hidden="true" translate="no">
      <div className={styles.lockup}>
        <div className={styles.title}>
          <span className={styles.cause}>Cause</span>
          <span className={styles.kind}>Kind</span>
          <span className={styles.light}>CauseKind</span>
        </div>
        <div className={styles.divider} />
        <div className={styles.mask}>
          <p className={styles.attribution}>An initiative of Sahas Charitable Trust</p>
        </div>
      </div>
    </div>
  );
}
