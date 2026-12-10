import { useEffect, useRef } from "react";

/**
 * Runs {@code refresh} every {@code seconds} while the browser tab is visible, and at once when you come
 * back to it, so no manual reload is needed.
 */
export function useWhatsAppAutoRefresh(refresh: () => void, seconds = 5) {
  const latest = useRef(refresh);
  useEffect(() => { latest.current = refresh; });
  useEffect(() => {
    const run = () => { if (document.visibilityState === "visible") latest.current(); };
    const t = setInterval(run, seconds * 1000);
    document.addEventListener("visibilitychange", run);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", run); };
  }, [seconds]);
}
