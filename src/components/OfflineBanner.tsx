"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { UiText } from "@/components/UiText";

/**
 * A thin bar at the top of the screen while the browser reports no connection.
 *
 * <p>Without it, a visitor on a dropping mobile signal sees only a spinner or a
 * generic error and keeps tapping Submit. The bar says what is happening and
 * that their typing is kept (inputs stay in the page; drafts save once the
 * connection returns). It disappears on its own when the `online` event fires.
 *
 * <p>Starts hidden and reads `navigator.onLine` after mount, so the server
 * render and the first client render match.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 bg-stone-900 px-4 py-2 text-center text-xs font-bold text-white shadow-md dark:bg-zinc-800"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
      <UiText>You&apos;re offline. What you&apos;ve typed is kept; we&apos;ll carry on when the connection is back.</UiText>
    </div>
  );
}
