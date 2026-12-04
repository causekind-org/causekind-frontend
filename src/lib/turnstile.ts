/**
 * "I'm not a robot" check (Cloudflare Turnstile).
 *
 * The widget (components/TurnstileWidget) puts its token here. `request()` in lib/api.ts
 * sends it as the `X-Turnstile-Token` header on the protected calls below, then uses it
 * up: a token works only once, so the widget is told to fetch a fresh one.
 *
 * Always on (the site key has a fallback below). The backend only enforces it once
 * TURNSTILE_SECRET_KEY is set, so until then the token is sent and simply ignored.
 */

/**
 * Public by design (Cloudflare shows it in every page), so a fallback in code is safe. It
 * only works on the hostnames set in Cloudflare. The env var still wins when the build has it.
 * The SECRET key must never be here; it lives only on the backend (TURNSTILE_SECRET_KEY).
 */
const PUBLIC_SITE_KEY = "0x4AAAAAAGfUyTmhDr71hWgx";

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || PUBLIC_SITE_KEY;

/** Calls that need the check. Must match TurnstileVerifier.PROTECTED on the backend. */
const PROTECTED = [
  "/api/v1/auth/register/initiate",
  "/api/v1/auth/register/ngo",
  "/api/v1/auth/login",
  "/api/v1/auth/forgot-password",
  "/api/v1/subscribers",
];

let token: string | null = null;
const resetListeners = new Set<() => void>();

export function setTurnstileToken(value: string | null) {
  token = value;
}

export function onTurnstileTokenUsed(listener: () => void) {
  resetListeners.add(listener);
  return () => { resetListeners.delete(listener); };
}

/** Returns the header for this call (and uses the token up), or nothing. */
export function takeTurnstileHeader(path: string, method: string): Record<string, string> {
  if (!TURNSTILE_SITE_KEY || method !== "POST") return {};
  const p = path.split("?")[0];
  if (!PROTECTED.some((x) => p === x)) return {};
  const t = token;
  token = null;
  resetListeners.forEach((fn) => fn());
  return t ? { "X-Turnstile-Token": t } : {};
}
