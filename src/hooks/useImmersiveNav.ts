"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Whether a full-screen section (the landing film) has asked the site's nav
 * chrome to get out of the way. Sections announce it with a `ck:immersive-nav`
 * window event whose `detail` is the desired hidden state; the header and the
 * mobile dock both listen, so neither has to know which section is asking.
 */
export function useImmersiveNav() {
  const [immersive, setImmersive] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const on = (e: Event) => setImmersive(!!(e as CustomEvent).detail);
    window.addEventListener("ck:immersive-nav", on);
    return () => window.removeEventListener("ck:immersive-nav", on);
  }, []);
  // A new page never starts hidden (owner, 2026-12-02: "nav bar available
  // everywhere"). If a full-screen section is left without saying "show the nav
  // again", the header and dock would otherwise stay parked on every later page.
  useEffect(() => { setImmersive(false); }, [pathname]);
  return immersive;
}
