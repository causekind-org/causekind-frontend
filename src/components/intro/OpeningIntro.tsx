"use client";

import { useEffect, useRef } from "react";
import styles from "./OpeningIntro.module.css";

/** Complete the branded sequence before exposing the page. */
export function OpeningIntro() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.ckIntro !== "on") return;
    const element = ref.current;
    let cancelled = false;
    const finish = () => {
      if (!cancelled) delete root.dataset.ckIntro;
    };
    // CSS owns the timeline from first paint, not from hydration or page readiness.
    // finished also resolves when hydration occurs after the sequence has ended.
    const animation = element?.getAnimations()[0];
    if (animation) void animation.finished.then(finish, () => {});
    return () => { cancelled = true; };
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
