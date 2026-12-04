"use client";

import { useEffect, useRef } from "react";
import { TURNSTILE_SITE_KEY, setTurnstileToken, onTurnstileTokenUsed } from "@/lib/turnstile";

/**
 * The "I'm not a robot" box (Cloudflare Turnstile). Put it inside a form, above the
 * submit button. It renders nothing when NEXT_PUBLIC_TURNSTILE_SITE_KEY is not set.
 * Most people never have to click it: Cloudflare checks quietly in the background.
 */

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => { scriptPromise = null; reject(new Error("Turnstile failed to load")); };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export function TurnstileWidget({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    let widgetId: string | undefined;
    let cancelled = false;

    loadScript().then(() => {
      if (cancelled || !box.current || !window.turnstile) return;
      widgetId = window.turnstile.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (t: string) => setTurnstileToken(t),
        "expired-callback": () => setTurnstileToken(null),
        "error-callback": () => setTurnstileToken(null),
      });
    }).catch(() => { /* blocked by an ad blocker etc.: the server will say what to do */ });

    // A token works once. After a protected call uses it, get a fresh one.
    const stop = onTurnstileTokenUsed(() => {
      if (widgetId && window.turnstile) window.turnstile.reset(widgetId);
    });

    return () => {
      cancelled = true;
      stop();
      setTurnstileToken(null);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, []);

  if (!TURNSTILE_SITE_KEY) return null;
  return <div ref={box} className={className ?? "my-4 flex justify-center"} />;
}
