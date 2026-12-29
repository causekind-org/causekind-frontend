"use client";

import { clearNgoStatus } from "@/lib/ngoStatusCache";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";

export type AuthUser = {
  id?: number;
  userId?: number;
  fullName?: string;
  email: string;
  role: string;
  phone?: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  /** True until storage rehydration + background server check complete. */
  isLoading: boolean;
  /**
   * True only until localStorage has been read — one effect tick, never a
   * network round trip.
   *
   * <p>Use this for anything PRESENTATIONAL that has a safe guest default: a
   * CTA's label and href, a signup prompt. Getting it wrong shows a guest CTA
   * to a signed-in user for a frame, and it corrects itself.
   *
   * <p>Use {@link isLoading} for anything that REDIRECTS. Getting that wrong
   * bounces someone holding a valid cookie but empty storage — cleared site
   * data, or a session opened in another tab — to /login, which does not
   * correct itself. Every route guard in the app is on `isLoading` for that
   * reason and must stay there.
   */
  isRestoring: boolean;
  /**
   * Fix #4: replaces the old setAuth(token, rememberMe).
   * Accepts user metadata only — the actual JWT now lives in an httpOnly cookie
   * set by the server and is never accessible to JavaScript.
   */
  setUser: (user: AuthUser) => void;
  /**
   * Merges changed account fields (name, phone) into the signed-in user after a
   * profile save, so every screen reading useAuth shows them at once. Unlike
   * setUser it does not trigger the welcome overlay.
   */
  updateUser?: (patch: Partial<Pick<AuthUser, "fullName" | "phone">>) => void;
  logout: () => void;
  /** @deprecated use setUser() — kept for transition compatibility */
  setAuth: (token: string, remember?: boolean) => void;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  isRestoring: true,
  setUser: () => {},
  updateUser: () => {},
  logout: () => {},
  setAuth: () => {},
});

const USER_KEY = "ck_user";

function sameUser(a: AuthUser, b: AuthUser): boolean {
  return a.id === b.id && a.userId === b.userId && a.email === b.email && a.role === b.role
    && (a.fullName ?? null) === (b.fullName ?? null) && (a.phone ?? null) === (b.phone ?? null);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading]  = useState(true);
  const [isRestoring, setIsRestoring] = useState(true);

  // ── Hydration ─────────────────────────────────────────────────────────────
  // Fix #4: We no longer store the JWT in localStorage.
  // We store only {email, role} — non-secret metadata — for instant UI hydration.
  // The real token lives in an httpOnly cookie the browser sends automatically.
  useEffect(() => {
    // 1. Instant hydration from cached metadata (no spinner on every page load)
    let restoredFromCache = false;
    try {
      const stored = localStorage.getItem(USER_KEY);
      if (stored) {
        const parsed: AuthUser = JSON.parse(stored);
        if (parsed?.email && parsed?.role) {
          setUserState(parsed);
          restoredFromCache = true;
        }
      }
    } catch {}

    /*
      The storage question is now answered, whichever way it went. This is the
      flag presentational surfaces wait on, and it costs one effect tick.

      It has to be separate from `isLoading`. Flipping `isLoading` here for
      everyone would resolve a cookie-holding, storage-empty visitor to "guest"
      and every route guard would bounce them to /login. Flipping neither — what
      shipped before — left the hero's primary CTA inert for a guest until
      /users/me came back, which on a cold Neon is not milliseconds. Guests are
      exactly the people that CTA is for.
    */
    setIsRestoring(false);

    /*
      Resolved the moment the cache answers — the whole point of step 1.

      `setIsLoading(false)` used to live in step 2's `.finally()`, so "instant
      hydration" never actually flipped the flag: everything gated on
      `isLoading` waited for a round trip to /api/v1/users/me. That is not a
      few milliseconds here. The Hikari pool is deliberately cold so NeonDB can
      auto-suspend, so the first authenticated call after an idle spell wakes
      the database, and the hero's primary CTA sat inert while it did.

      Deliberately asymmetric. With no cached user we genuinely do not know
      whether this person is signed in, and resolving to "guest" early would
      bounce someone holding a valid cookie but empty storage — cleared site
      data, or a session started in another tab — straight to /login from every
      page that redirects on `!isLoading && !user`. That case keeps waiting.
    */
    if (restoredFromCache) setIsLoading(false);

    // 2. Background server validation — evicts stale localStorage if cookie expired
    const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 2000) : null;

    // GET /auth/session always answers 200: { authenticated: false } for a guest
    // or an expired cookie, instead of the 401 /users/me gave, which logged a
    // console error on every page (Lighthouse 23–26 Nov, all 55 pages).
    fetch(`${BASE}/api/v1/auth/session`, {
      credentials: "include",
      signal: controller?.signal,
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.authenticated === false) {
          localStorage.removeItem(USER_KEY);
          setUserState(null);
          return;
        }
        if (data?.email && data?.role) {
          const fresh: AuthUser = { id: data.id, userId: data.id, email: data.email, role: data.role, fullName: data.fullName, phone: data.phone };
          localStorage.setItem(USER_KEY, JSON.stringify(fresh));
          // Same details as the cached copy: keep that object, so everything that
          // depends on the user (the live notification stream too) does not restart.
          setUserState((prev) => (prev && sameUser(prev, fresh) ? prev : fresh));
        }
      })
      .catch(() => {}) // network offline — keep cached state
      // Harmless when the cache already resolved it above; the one that matters
      // is the no-cache path, which is still waiting on this.
      .finally(() => setIsLoading(false));
  }, []);

  // ── setUser ───────────────────────────────────────────────────────────────
  const setUser = useCallback((newUser: AuthUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(newUser));
    // Signal other components to show the role-based welcome overlay
    try { sessionStorage.setItem("ck_welcome_pending", "1"); } catch {}
    setUserState(newUser);
  }, []);

  // ── updateUser ────────────────────────────────────────────────────────────
  const updateUser = useCallback((patch: Partial<Pick<AuthUser, "fullName" | "phone">>) => {
    setUserState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      try { localStorage.setItem(USER_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  // ── logout ────────────────────────────────────────────────────────────────
  // Fix #4: clears the httpOnly cookie server-side so the browser deletes it.
  // State is cleared immediately; the server call is fire-and-forget.
  const logout = useCallback(() => {
    localStorage.removeItem(USER_KEY);
    // Also clear any legacy token key from old sessions
    localStorage.removeItem("ck_token");
    sessionStorage.removeItem("ck_token");
    sessionStorage.removeItem("ck_ngo_profile_toast_shown");
    clearNgoStatus(); // the next account must never see this NGO's last-known status
    setUserState(null);

    const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
    fetch(`${BASE}/api/v1/auth/logout`, { method: "POST", credentials: "include" })
      .catch(() => {}); // silently ignore — cookie will expire naturally
  }, []);

  // ── setAuth (deprecated shim) ─────────────────────────────────────────────
  // Callers that haven't been updated yet pass the JWT here.
  // We extract email/role from it and call setUser() — the token itself is discarded.
  const setAuth = useCallback((token: string) => {
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      if (payload?.sub && payload?.role) {
        setUser({ email: payload.sub, role: payload.role });
      }
    } catch {}
  }, [setUser]);

  const value = useMemo(
    () => ({ user, isLoading, isRestoring, setUser, updateUser, logout, setAuth }),
    [user, isLoading, isRestoring, setUser, updateUser, logout, setAuth],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
