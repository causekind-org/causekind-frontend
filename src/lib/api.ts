export type RedonationNotice = {
  issueId: number;
  requestId: number;
  requestTitle: string;
  itemTitle?: string | null;
  issueType: string;
  /** REDONATE: the donor agreed with our team to send the remaining items ("Help complete this request"). */
  promptType: "QUANTITY" | "QUALITY" | "REDONATE";
  requestedQuantity: number;
  sentQuantity: number;
  receivedQuantity: number;
  missingQuantity: number;
  stillNeededQuantity: number;
  adminMessage?: string | null;
  status: "ACTIVE" | "DISMISSED" | "FULFILLED";
};

import { filterVisibleListings, hideListingLocally } from "./listingActions";
import { errorIdOf, toastErrorId } from "./errorId";
import { takeTurnstileHeader } from "./turnstile";
import { captureUtm } from "@/features/scan-donation/tracking";
import { stagingCard, stagingDetail, stagingHost } from "@/features/fundraising/stagingPhotos";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

function handleUnauthorized() {
  if (typeof window !== "undefined") {
    // Only someone who actually HAD a session can have it "expire" — an anonymous
    // visitor hitting an auth-gated endpoint (e.g. opening global search while
    // logged out) must not be yanked to /login with a misleading expiry banner.
    const hadSession = !!localStorage.getItem("ck_user");
    // Fix #4: clear legacy token keys from old sessions that pre-date cookie auth
    localStorage.removeItem("ck_token");
    sessionStorage.removeItem("ck_token");
    localStorage.removeItem("ck_user");
    if (hadSession) window.location.href = "/login?expired=1";
  }
}

/**
 * A 403 the user cannot resolve by having different permissions: the account
 * behind an otherwise-valid session can no longer use it. Mirrors the codes in
 * the backend's JwtAuthFilter.
 */
function isSessionEndedCode(code: string | undefined): boolean {
  return (
    code === "ACCOUNT_SUSPENDED" ||
    code === "ACCOUNT_INACTIVE" ||
    code === "ACCOUNT_MISSING" ||
    code === "SESSION_REVOKED"
  );
}

type RequestOptions = RequestInit & {
  /** If true, a 401 response throws but does NOT redirect to login.
   *  Use for background/optional fetches where one 401 shouldn't kill the whole session. */
  silent401?: boolean;
  /** Public data a write can't change: a write elsewhere on the page must not restart this GET. */
  ignoreWrites?: boolean;
};

export class ApiError extends Error {
  status: number;
  data?: unknown;

  constructor(status: number, message: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/** A 409 conflict from a super-admin hard-delete carries the exact rows blocking it. */
export type SuperAdminDependent = { table: string; column: string; count: number };
export type ApiConflictError = ApiError & { dependents?: SuperAdminDependent[]; code?: string };

// Request deduplication & GET cache (3s TTL for GET requests to prevent redundant fetch cascades)
const inFlightGetRequests = new Map<string, Promise<any>>();
const getCacheMap = new Map<string, { data: any; timestamp: number }>();
let requestCacheGeneration = 0;
/** Also for a live update: the short GET cache must not answer with what the server just said changed. */
export function invalidateRequestCache() {
  requestCacheGeneration += 1;
  getCacheMap.clear();
  inFlightGetRequests.clear();
}
const CACHE_TTL_MS = 3000;

/**
 * Whether the per-path GET cache and in-flight map above may be used.
 *
 * <p><b>Browser only, and this is a correctness boundary rather than an
 * optimisation.</b> Both are module-level Maps, and a module-level Map on the
 * Next server is process-global — shared by every concurrent visitor, not
 * scoped to one request. They are keyed by `path` alone while every request
 * goes out with `credentials: "include"`, so identity is part of the response
 * but no part of the key.
 *
 * <p>That combination is a cross-user cache waiting to happen: the first
 * caller's response for a user-scoped path such as `/api/v1/users/me` would be
 * handed to whoever asked for the same path within the 3s window — a different
 * person's data, served from memory, with no request to the backend to notice.
 *
 * <p>No such leak exists today, because the only server-side callers are the
 * homepage's public endpoints. The point is that it is one innocuous-looking
 * server-side call away, and the call that triggers it would not look like a
 * security change to anyone reviewing it.
 *
 * <p>In the browser the cache is correct and useful: one user, one session, and
 * a 3s window whose whole job is collapsing render cascades.
 */
const canUseRequestCache = () => typeof window !== "undefined";

/*
 * Request timeout.
 *
 * There was none at all: no signal, no AbortController, no retry. The backend
 * runs on Neon with a deliberately cold connection pool (minimum-idle=0, no
 * keepalive — see causekind-backend/docs/db-connection-policy.md), so the
 * compute is suspended most of the time and the first request after idle pays
 * a resume. With no timeout, a server-side render awaiting that request had
 * nothing to bound it but the host's own function timeout, and the user waited
 * out the whole thing on a blank page.
 *
 * The server budget is the tighter one on purpose: a slow SSR fetch blocks HTML
 * for everyone hitting that route, and every server-side caller already
 * degrades to a fallback rather than failing the page. The browser gets longer
 * because a user-initiated action failing early is worse than one that is
 * merely slow, and by then the compute is usually already awake.
 *
 * Deliberately generous enough to survive a normal cold start (documented as a
 * few hundred ms to ~2s) — this is a backstop against hanging, not an SLA.
 */
const IS_SERVER = typeof window === "undefined";
const REQUEST_TIMEOUT_MS = IS_SERVER ? 8000 : 20000;

/** Sent on window when the server refuses a change until the phone is verified. */
export const PHONE_NOT_VERIFIED_EVENT = "ck:phone-not-verified";

/** Browser GETs only: the wait before each retry of a timed-out or dropped request. */
export const GET_RETRY_DELAYS_MS = [1000, 3000];

/** The message shown instead of a raw "signal timed out" / "Failed to fetch". */
export const SLOW_REQUEST_MESSAGE = "This is taking longer than usual. Please try again.";

/** Our timeout fired, or the network dropped (fetch rejects with a TypeError). */
export function isTimeoutOrNetworkError(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === "TimeoutError" || name === "AbortError" || err instanceof TypeError;
}

function slowRequestError(): ApiError {
  return new ApiError(0, SLOW_REQUEST_MESSAGE, { code: "SLOW_REQUEST" });
}

/** Whether an error is the friendly "taking longer than usual" one (keep showing the old data + Try again). */
export function isSlowRequestError(err: unknown): boolean {
  return err instanceof ApiError && (err.data as { code?: string } | undefined)?.code === "SLOW_REQUEST";
}

/**
 * Reads a successful response's body, tolerating the several legitimate ways a
 * backend says "nothing to return".
 *
 * Returns `undefined` for 204, an explicit zero Content-Length, a non-JSON
 * Content-Type, or a body that is empty/whitespace once read. Only actual JSON
 * text is handed to JSON.parse, so a malformed body surfaces as a real error
 * rather than the browser's "Unexpected end of JSON input", which tells an admin
 * nothing about what went wrong.
 */
async function readJsonBody(res: Response): Promise<unknown> {
  if (res.status === 204 || res.status === 205) return undefined;
  if (res.headers.get("content-length") === "0") return undefined;

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType && !contentType.includes("json")) return undefined;

  // Read as text first: res.json() on an empty body throws, and we cannot know
  // the body is empty until it has been read (Content-Length is often absent
  // under chunked encoding).
  const text = await res.text();
  if (!text.trim()) return undefined;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("The server sent a response we couldn't read. Please try again.");
  }
}

async function request<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const isGet = method === "GET" && !options.body;

  // Invalidate cache on mutations
  if (!isGet) {
    invalidateRequestCache();
  } else if (canUseRequestCache()) {
    const cached = getCacheMap.get(path);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return Promise.resolve(cached.data as T);
    }
    if (inFlightGetRequests.has(path)) {
      return inFlightGetRequests.get(path) as Promise<T>;
    }
  }

  const generation = requestCacheGeneration;
  const { silent401, ignoreWrites, ...fetchOptions } = options;

  const execute = async (): Promise<T> => {
    const headers: Record<string, string> = {
      // Not on a GET, which has no body: the header alone makes the browser send an
      // extra OPTIONS request to the API before every new address.
      ...(isGet ? {} : { "Content-Type": "application/json" }),
      ...(process.env.NODE_ENV === "development"
        ? { "ngrok-skip-browser-warning": "true" }
        : {}),
      ...(fetchOptions.headers as Record<string, string>),
      ...takeTurnstileHeader(path, method),
    };

    // Caller-supplied signals win: a component aborting on unmount must not be
    // overridden by the backstop.
    const send = () => fetch(`${BASE_URL}${path}`, {
      // Without this, GET requests are subject to normal HTTP caching — a
      // browser (or an intermediary) serving a stale cached response for an
      // admin console is worse than a slower request, since it silently
      // hides new rows instead of erroring.
      // On the server (page renders) there is no session, so a GET is public
      // data: cache it for a minute so pages can be prerendered and reused.
      // "no-store" here made every page that fetches render per visit.
      ...(isGet && typeof window === "undefined" ? { next: { revalidate: 60 } } : { cache: "no-store" as const }),
      ...fetchOptions,
      headers,
      credentials: "include",
      signal: fetchOptions.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    let res: Response | undefined;
    // A GET is safe to repeat: retries with a growing wait cover a cold start or
    // a flaky mobile connection that drops for a few seconds. Writes are never
    // repeated (a submit must not happen twice). Server renders get no retries:
    // their tight budget exists so a slow fetch can't hold the HTML hostage.
    const retryDelays = isGet && !IS_SERVER ? GET_RETRY_DELAYS_MS : [];
    for (let attempt = 0; res === undefined; attempt++) {
      try {
        res = await send();
      } catch (err) {
        // A caller's own abort (unmount) is not a failure to retry or report.
        if (fetchOptions.signal?.aborted) throw err;
        if (!isTimeoutOrNetworkError(err)) throw err;
        if (attempt >= retryDelays.length) throw slowRequestError();
        await new Promise(r => setTimeout(r, retryDelays[attempt]));
      }
    }
    if (!res) throw slowRequestError();

    if (!res.ok) {
      if (res.status === 401) {
        const body401 = await res.json().catch(() => ({}));
        const msg401 = body401?.message ?? body401?.title;
        if (!silent401) handleUnauthorized();
        throw new ApiError(401, msg401 ?? "Invalid email or password. Please try again.", body401);
      }
      if (res.status === 403) {
        // Most 403s are ordinary permission errors, but the backend also uses 403
        // to say the account behind an otherwise-valid session can no longer use
        // it (suspended, deactivated, sessions revoked). Those carry a code and
        // have to end the local session — otherwise the user sits in a signed-in
        // UI where every single request fails.
        const body403 = (await res.json().catch(() => ({}))) as {
          code?: string;
          message?: string;
        };
        if (isSessionEndedCode(body403.code)) handleUnauthorized();
        // The popup was not open in this tab (PhoneVerificationGate listens and opens it).
        if (body403.code === "PHONE_NOT_VERIFIED" && typeof window !== "undefined") window.dispatchEvent(new Event(PHONE_NOT_VERIFIED_EVENT));
        throw new ApiError(403, body403.message ?? "You don't have permission to do that.", body403);
      }
      if (res.status === 404) throw new ApiError(404, "The requested item was not found.");
      if (res.status === 409) {
        const body = await res.json().catch(() => ({}));
        const err = new ApiError(409, body?.message ?? "This action has already been done.", body);
        if (Array.isArray(body?.dependents)) (err as unknown as ApiConflictError).dependents = body.dependents;
        if (typeof body?.code === "string") (err as unknown as ApiConflictError).code = body.code;
        throw err;
      }
      if (res.status === 500) {
        const body500 = await res.json().catch(() => ({}));
        const errorId500 = errorIdOf({ data: body500 });
        if (errorId500 && !isGet) toastErrorId(errorId500, typeof body500?.detail === "string" ? body500.detail : null);
        throw new ApiError(500, "Something went wrong on our end. Please try again.", body500);
      }
      // Errors don't always arrive as JSON — a proxy or gateway can return plain
      // text or HTML. Read once as text, then parse only if it actually is JSON,
      // so a non-JSON error still yields something readable instead of a blank
      // "Something went wrong".
      const raw = await res.text().catch(() => "");
      let body: Record<string, unknown> = {};
      if (raw.trim().startsWith("{")) {
        try { body = JSON.parse(raw) as Record<string, unknown>; } catch { /* fall through to raw text */ }
      }
      const plainText = Object.keys(body).length === 0 && raw.trim() && !raw.trim().startsWith("<")
        ? raw.trim().slice(0, 200)
        : null;
      // ApiException bodies carry the real reasons in fieldErrors; their "message" is the
      // code's generic text ("We couldn't read that request"), so the reasons come first.
      const fieldMessages = Array.isArray(body?.fieldErrors)
        ? (body.fieldErrors as { message?: string }[]).map(e => e?.message).filter(Boolean).join(" ")
        : "";
      const msg =
        (fieldMessages || null) ??
        body?.message ??
        body?.detail ??
        (Array.isArray(body?.errors) && body.errors.length > 0
          ? body.errors.map((e: { defaultMessage?: string; field?: string }) =>
              e.field ? `${e.field}: ${e.defaultMessage}` : e.defaultMessage
            ).join(", ")
          : null) ??
        (body?.title !== "Bad Request" ? body?.title : null) ??
        plainText ??
        `Something went wrong (${res.status})`;
      const errorId = errorIdOf({ data: body });
      if (errorId && !isGet) toastErrorId(errorId, String(msg));
      throw new ApiError(res.status, String(msg), body);
    }

    // A successful response does not guarantee a JSON body. 204 is the obvious
    // case, but a `void` Spring handler returns 200 with Content-Length: 0, and
    // calling res.json() on that throws "Unexpected end of JSON input" — a raw
    // browser error with no useful meaning, which is exactly what an admin saw on
    // the Re-run AI button. Check for a body before trying to parse one.
    const data = (await readJsonBody(res)) as T;
    if (isGet && !ignoreWrites && canUseRequestCache() && generation !== requestCacheGeneration) {
      // Existing callers must not paint a stale response over the fresh status.
      return request<T>(path, options);
    }
    if (isGet && generation === requestCacheGeneration && data !== undefined && canUseRequestCache()) {
      getCacheMap.set(path, { data, timestamp: Date.now() });
    }
    return data;
  };

  // Same reasoning as the cache above: two concurrent server-side requests
  // from different users must never be handed the same promise for a path whose
  // response depends on who is asking.
  if (isGet && canUseRequestCache()) {
    const promise = execute().finally(() => {
      if (inFlightGetRequests.get(path) === promise) inFlightGetRequests.delete(path);
    });
    inFlightGetRequests.set(path, promise);
    return promise;
  }

  // Also invalidate after completion: reads triggered while a write was in
  // progress (including SSE refreshes) may still contain the pre-write state.
  return isGet ? execute() : execute().finally(() => {
    invalidateRequestCache();
    // Lets live counters (e.g. the admin fundraising sidebar) refresh after any change.
    if (typeof window !== "undefined") window.dispatchEvent(new Event("ck:data-changed"));
  });
}

// ── Auth ──────────────────────────────────────────────────────────────────────

// Fix #4: login now returns email + role from the JSON body; the JWT itself is
// delivered as an httpOnly cookie — the frontend never sees or stores the token.
type LoginResult = { token: null; email: string; role: string; userId: number; fullName?: string };

/** The server sent a WhatsApp code: confirm it, then repeat the call with the request id as `phoneProof`. */
export type NeedsPhoneCode = { needsPhoneCode: true; requestId: string; phoneHint: string };
/** Login: the saved number must be confirmed or corrected first; the call is repeated with `newPhone`. */
export type NeedsPhoneNumber = { needsPhoneNumber: true; phone: string };
/** The proven number has an account made on WhatsApp: ask before it is moved here, then repeat the call with `confirmMerge`. `oldEmail` is masked. */
export type NeedsMergeConfirm = { needsMergeConfirm: true; oldEmail: string; newEmail: string };

export function login(email: string, password: string, rememberMe = false) {
  return request<LoginResult>(
    "/api/v1/auth/login",
    { method: "POST", body: JSON.stringify({ email, password, rememberMe }) }
  );
}

/** Website login: an unverified phone, or an account made on WhatsApp, needs a phone code first. */
export function loginOrPhoneCode(email: string, password: string, rememberMe: boolean, phoneProof?: string, newPhone?: string, confirmMerge?: boolean) {
  return request<LoginResult | NeedsPhoneCode | NeedsPhoneNumber | NeedsMergeConfirm>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, rememberMe, phoneProof, newPhone, confirmMerge }),
  });
}

export function confirmPhoneProof(requestId: string, code: string) {
  return request<{ code: string; message: string }>("/api/v1/auth/phone/confirm-proof", {
    method: "POST",
    body: JSON.stringify({ requestId, code }),
  });
}

export function sendPhoneCode(phone: string) {
  return request<{ code: string; message: string }>("/api/v1/auth/phone/send-code", {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
}

export function confirmPhoneCode(code: string) {
  return request<{ code: string; message: string }>("/api/v1/auth/phone/confirm", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export function getSession() {
  return request<{ authenticated: boolean; phone?: string; phoneVerificationRequired?: boolean }>("/api/v1/auth/session");
}

// Registration is email-OTP-gated: initiate sends the code, verify confirms it
// and creates the account, resend re-sends if the code expired or was lost.
export function initiateRegistration(data: {
  fullName: string;
  email: string;
  phone: string;
  city: string;
  password: string;
  role: string;
}, phoneProof?: string, confirmMerge?: boolean) {
  return request<{ message: string } | NeedsPhoneCode | NeedsMergeConfirm>("/api/v1/auth/register/initiate", {
    method: "POST",
    body: JSON.stringify({ ...data, phoneProof, confirmMerge }),
  });
}

export function verifyRegistrationOtp(email: string, otp: string, whatsappUpdates?: boolean) {
  return request<{ token: null; email: string; role: string; userId: number; fullName?: string }>(
    "/api/v1/auth/register/verify",
    { method: "POST", body: JSON.stringify({ email, otp, whatsappUpdates }) }
  );
}

export function resendRegistrationOtp(email: string) {
  return request<{ message: string }>("/api/v1/auth/register/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export type NgoSignupData = {
  organizationName: string;
  officialEmail: string;
  phoneNumber: string;
  panNumber: string;
  country?: string;
  state?: string;
  city?: string;
  password: string;
  website?: string;
  /** The "updates on WhatsApp" box. */
  whatsappUpdates?: boolean;
  // PAN card feature: kept but not used yet; will be moved to another place later. The register page sends none of these.
  legalStructure?: NgoLegalStructureValue;
  /** YYYY-MM-DD */
  dateOfFormation?: string;
  organizationNameSource?: PanValueSource;
  dateOfFormationSource?: PanValueSource;
  panNumberSource?: PanValueSource;
  /** City, state and country names, used to start the wizard's office address. */
  locationText?: string;
};

// ── PAN card feature: kept but not used yet; will be moved to another place later.
// Types and calls below are not used by any page; their backend endpoints are not registered.
export type NgoLegalStructureValue = "trust" | "society" | "section8";
/** "card": read from the PAN card and left as read; "typed": entered or changed by the user. */
export type PanValueSource = "card" | "typed";

export type PanCheckWarning = { code: string; severity: "WARNING" | "DANGER"; field: string; message: string };
/** The backend's NgoPanCheck.Result: the PAN letter checks (warnings, never blocking). */
export type PanCheckResult = {
  panNumber: string | null; validFormat: boolean; holderLetter: string | null; holderType: string | null;
  legalStructure: string | null; expectedHolderLetter: string | null; structureMatches: boolean | null;
  personalPan: boolean; nameLetter: string | null; nameLetterMatches: boolean | null;
  warnings: PanCheckWarning[];
};

export type PanCardReadResult = {
  /** false when the reader could not run at all; the user types the details. */
  available: boolean;
  organizationName?: string | null; dateOfFormation?: string | null; panNumber?: string | null;
  panCheck?: PanCheckResult;
};

async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.message === "string" && body.message) return body.message;
  } catch {}
  return fallback;
}

/** NGO signup, before login: reads name, date of formation and PAN from the PAN card. Nothing is stored. */
export async function readNgoPanCard(file: File, legalStructure?: string): Promise<PanCardReadResult> {
  const fd = new FormData();
  fd.append("file", file);
  if (legalStructure) fd.append("legalStructure", legalStructure);
  const res = await fetch(`${BASE_URL}/api/v1/ngo-signup/read-pan-card`, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "We couldn't read this card. Please type the details."));
  return (await res.json()) as PanCardReadResult;
}

/** The shared PAN letter checks (backend NgoPanCheck), before login. */
export function ngoPanCheck(data: { panNumber: string; legalStructure: string; organizationName: string }) {
  return request<PanCheckResult>("/api/v1/ngo-signup/pan-check", { method: "POST", body: JSON.stringify(data) });
}

/** Wizard: the same checks against the PAN this NGO gave at signup. */
export function ngoWizardPanCheck(data: { legalStructure: string; organizationName: string }) {
  return request<PanCheckResult>("/api/v1/ngo-registration/pan-check", { method: "POST", body: JSON.stringify(data) });
}

/** Right after NGO signup: stores the PAN card through the NGO document upload and puts it in the wizard's PAN slot. */
export async function uploadSignupPanCard(file: File): Promise<NgoDraftDto> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}/api/v1/ngo-registration/signup-pan-card`, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "Your PAN card couldn't be saved. You can add it in the registration form."));
  return (await res.json()) as NgoDraftDto;
}

export function registerNgo(data: NgoSignupData) {
  return request<{ token: null; email: string; role: string; userId: number; fullName?: string }>(
    "/api/v1/auth/register/ngo",
    {
      method: "POST",
      body: JSON.stringify(data),
    }
  );
}

/**
 * NGO signup with Google. No email (the server takes the verified Google account's) and
 * no password (the account signs in with Google). Same response and session as registerNgo.
 */
export type NgoGoogleSignupData = Omit<NgoSignupData, "officialEmail" | "password">;

export function registerNgoWithGoogle(googleToken: string, data: NgoGoogleSignupData) {
  return request<{ token: null; email: string; role: string; userId: number; fullName?: string }>(
    "/api/v1/auth/register/ngo/google",
    {
      method: "POST",
      // The browser flow holds an OAuth access token; the server accepts it under either key.
      body: JSON.stringify({ ...data, idToken: googleToken, accessToken: googleToken }),
    }
  );
}

export function serverLogout() {
  return request<void>("/api/v1/auth/logout", { method: "POST" });
}

// ── Platform Stats ────────────────────────────────────────────────────────────

export type PlatformStats = {
  activeCampaigns: number;
  totalDonations: number;
  uniqueDonors: number;
  totalRaised: number;
  topCategory: string;
};

export function getPlatformStats() {
  return request<PlatformStats>("/api/v1/stats");
}

export type FulfilledNeedSummary = { category: string; needs: number };
export function getFulfilledNeedSummaries() {
  return request<FulfilledNeedSummary[]>("/api/v1/stats/fulfilled-needs", { silent401: true });
}

export type InKindStats = {
  itemsListed: number;
  needsPosted: number;
  verifiedHandovers: number;
};

export function getInKindStats() {
  return request<InKindStats>("/api/v1/stats/in-kind");
}

export type RecentActivity = {
  type: "DONATION" | "CAMPAIGN";
  campaignTitle: string;
  city: string;
  category: string;
  amount: number | null;
  createdAt: string;
  /** Donor's name on DONATION rows; null when they chose not to show it. */
  donorName?: string | null;
};

export function getRecentActivity() {
  return request<RecentActivity[]>("/api/v1/stats/recent-activity");
}

export function getPositiveUpdate() {
  return request<{ text: string }>("/api/v1/stats/positive-update");
}

export function forgotPassword(email: string) {
  return request<{ message: string }>("/api/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(token: string, newPassword: string) {
  return request<{ message: string }>("/api/v1/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, newPassword }),
  });
}

export type GoogleAuthResponse =
  | { needsCompletion: false; userId: number; email: string; role: string; fullName?: string }
  | { needsCompletion: true; email: string; fullName: string };

export function googleAuth(accessToken: string, phoneProof?: string, newPhone?: string, confirmMerge?: boolean) {
  return request<GoogleAuthResponse | NeedsPhoneCode | NeedsPhoneNumber | NeedsMergeConfirm>("/api/v1/auth/google", {
    method: "POST",
    // Backend reads `idToken` for both the ID-token verify and the access-token
    // userinfo fallback, so the access token must be sent under `idToken`.
    body: JSON.stringify({ idToken: accessToken, accessToken, phoneProof, newPhone, confirmMerge }),
  });
}

export function googleComplete(accessToken: string, phone: string, city: string, role: string, phoneProof?: string, whatsappUpdates?: boolean, confirmMerge?: boolean) {
  return request<GoogleAuthResponse | NeedsPhoneCode | NeedsMergeConfirm>("/api/v1/auth/google", {
    method: "POST",
    body: JSON.stringify({ idToken: accessToken, accessToken, phone, city, role, phoneProof, whatsappUpdates, confirmMerge }),
  });
}

export type UserProfile = {
  id: number;
  email: string;
  fullName: string;
  organizationName?: string;
  phone: string;
  city: string | null;
  role: string;
  latitude: number | null;
  longitude: number | null;
  /** Donee only: set when a name change leaves the ID document contradicting the profile. */
  documentWarning?: string;
  addressLandmark?: string | null;
};

export function getProfile() {
  return request<UserProfile>("/api/v1/auth/me");
}

export function updateProfile(data: { fullName?: string; organizationName?: string; phone?: string; city?: string }, phoneProof?: string, confirmMerge?: boolean) {
  // A new number is not saved before its WhatsApp code; the name and city are. Call it through useProfileSave.
  return request<UserProfile | ((NeedsPhoneCode | NeedsMergeConfirm) & { documentWarning?: string })>("/api/v1/auth/me", {
    method: "PUT",
    body: JSON.stringify({ ...data, phoneProof, confirmMerge }),
  });
}

// ── Campaigns ─────────────────────────────────────────────────────────────────

export type Campaign = {
  id: number;
  title: string;
  description: string;
  category: string;
  targetAmount: number;
  amountRaised: number;
  city: string;
  state: string;
  status: string;
  rejectionReason: string | null;
  doneeId: number;
  doneeName: string;
  createdAt: string;
  updatedAt: string;
  imageUrl: string | null;
  videoUrl: string | null;
  urgency?: string;
  doneeEmail?: string;
  doneePhone?: string;
};

export function getCampaigns() {
  return request<Campaign[]>("/api/v1/campaigns");
}

export function getCampaign(id: number) {
  return request<Campaign>(`/api/v1/campaigns/${id}`);
}

export function getMyCampaigns() {
  return request<Campaign[]>("/api/v1/campaigns/mine", { silent401: true });
}

export function createCampaign(data: {
  title: string;
  description: string;
  category: string;
  targetAmount: number;
  city: string;
  state: string;
  imageUrl?: string | null;
  videoUrl?: string | null;
}) {
  return request<Campaign>("/api/v1/campaigns", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ── Admin ─────────────────────────────────────────────────────────────────────

/**
 * Admin queue tabs pass `{ excludeNgo: true }`: NGO work (applications, drives, drive
 * offers, proofs) is reviewed only in the NGO tabs. Reports call without it.
 */
export type AdminListOptions = { excludeNgo?: boolean };
function adminListQuery(status?: string, opts?: AdminListOptions) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (opts?.excludeNgo) params.set("excludeNgo", "true");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function adminGetCampaigns(status?: string, opts?: AdminListOptions) {
  return request<Campaign[]>(`/api/v1/admin/campaigns${adminListQuery(status, opts)}`);
}

export function approveCampaign(id: number) {
  return request<Campaign>(`/api/v1/admin/campaigns/${id}/approve`, {
    method: "PATCH",
  });
}

export function rejectCampaign(id: number, reason: string) {
  return request<Campaign>(`/api/v1/admin/campaigns/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

// ── Donations ─────────────────────────────────────────────────────────────────

export type DonationOrder = {
  panUploadToken?: string;
  donationId: number;
  razorpayOrderId: string;
  amountInPaise: number;
  currency: string;
  razorpayKeyId: string;
};

/** Starting a fundraiser donation returns no payment details; those come only from checkout (2026-10-30). */
export type FundraiserDonationStart = { donationId: number; amountInPaise: number; currency: string; guestToken?: string };

/** Fundraiser donation documents, from the server (2026-10-30). */
export type DocumentPolicy = "CERTIFICATE_ONLY" | "RECEIPT_AND_CERTIFICATE";
export type DocumentsStatus =
  | "PENDING" | "ISSUED" | "PARTIAL" | "FAILED" | "UNCERTAIN" | "SUPPRESSED" | "GAVE_UP"
  | "AWAITING_CAPTURE_TIME" | "CAPTURE_TIME_REVIEW" | "PAN_REVIEW";

export type Donation = {
  id: number;
  campaignId: number;
  campaignTitle: string;
  amount: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  status: string;
  createdAt: string;
  donorName?: string;
  /** True when a super admin deleted the fundraiser; the donation and receipt remain. */
  campaignRemoved?: boolean;
  /** Fundraiser donations only; null for general donations and donations not covered by the launch. */
  documentPolicy?: DocumentPolicy | null;
  documentsStatus?: DocumentsStatus | null;
  /** The signed-in donor can download it now. */
  receiptAvailable?: boolean;
  certificateAvailable?: boolean;
  /** Whether the 80G option is offered for fundraiser donations (false until the CA confirms). */
  taxReceiptOffered?: boolean;
};

/** Downloads a donation document for the signed-in donor (cookie auth, so fetched rather than linked). */
export async function downloadDonationDocument(donationId: number, kind: "certificate" | "receipt"): Promise<Blob> {
  const res = await fetch(`${BASE_URL}/api/v1/donations/${donationId}/${kind}.pdf`, { credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, "Couldn't download the document. Try again in a moment.", null);
  return res.blob();
}

/** The ad that brought this visitor (utm_* from the landing link), sent with every donation. */
const adTags = () => (typeof window === "undefined" ? undefined : captureUtm(window.location.search));

export function initiateDonation(campaignId: number, amount: number) {
  return request<DonationOrder>("/api/v1/donations", {
    method: "POST",
    body: JSON.stringify({ campaignId, amount, utm: adTags() }),
  });
}

export function getMyDonations() {
  return request<Donation[]>("/api/v1/donations/mine", { silent401: true });
}

export type TrustDonationPayload = {
  /**
   * What reaches Sahas, and what the 80G receipt is issued against. Never
   * include the tip here — see `tipAmount`.
   */
  amount: number;
  fullName: string;
  email: string;
  mobileNumber?: string;
  /**
   * Taken from every donor (2026-11-05): five letters, four digits, one letter.
   * `wants80g` alone decides the 80G receipt; everyone gets the certificate.
   */
  panNumber: string;
  /** Required with the PAN. Max 300 chars. */
  address: string;
  wants80g: boolean;
  /** Don't display the donor's name publicly. Documents still carry it. */
  anonymous: boolean;
  /** The "updates on WhatsApp" box; sent for guests only. */
  whatsappUpdates?: boolean;
  /**
   * Optional tip to CauseKind, charged in the same payment. Deliberately
   * separate from `amount`: a tip to the platform is not a donation to the
   * trust and is not 80G-eligible, so the backend charges the sum but records
   * the two apart. 0 means the donor was offered a tip and declined.
   */
  tipAmount?: number;
};

/**
 * Starts a general money donation to Sahas Charitable Trust — no campaign, and
 * no login required.
 *
 * <p>The only donation endpoint that accepts guests. When the caller happens to
 * be signed in the backend prefers their account's name and email over whatever
 * is passed here, so the receipt always names the account holder.
 */
/** What the AI read off a PAN card photo (2026-10-08). Nothing is stored by this call. */
export type PanRead = {
  read: boolean;
  panNumber: string | null;
  nameOnCard: string | null;
  confidence: number | null;
  /** Plain-language reason when read is false. */
  message: string | null;
};

export function readPanCard(file: File) {
  const fd = new FormData();
  fd.append("file", file);
  return fetch(`${BASE_URL}/api/v1/donations/trust/pan-read`, { method: "POST", credentials: "include", body: fd })
    .then(async (res) => {
      if (res.status === 429) throw new Error("Too many tries — please wait a minute and try again.");
      if (!res.ok) throw new Error("We couldn't read the card just now. Please type your PAN.");
      return res.json() as Promise<PanRead>;
    });
}

/** Attaches the PAN card photo to a trust donation once it exists (stored privately). */
export function uploadTrustDonationPanPhoto(donationId: number, file: File, uploadToken?: string) {
  const fd = new FormData();
  fd.append("file", file);
  if (uploadToken) fd.append("uploadToken", uploadToken);
  return fetch(`${BASE_URL}/api/v1/donations/trust/${donationId}/pan-photo`, { method: "POST", credentials: "include", body: fd })
    .then((res) => { if (!res.ok) throw new Error("PAN photo upload failed"); });
}

export function initiateTrustDonation(payload: TrustDonationPayload) {
  return request<DonationOrder>("/api/v1/donations/trust", {
    method: "POST",
    body: JSON.stringify({ ...payload, utm: adTags() }),
  });
}

// ── Platform Tips & Handover Feedback ───────────────────────────────────────

export type PlatformTipOrder = {
  tipId: number;
  razorpayOrderId: string;
  amountInPaise: number;
  currency: string;
  razorpayKeyId: string;
};

export type HandoverFeedbackContextType = "OFFER" | "MATCH" | "NGO_DRIVE_OFFER";

export function initiatePlatformTip(
  amount: number,
  contextType: HandoverFeedbackContextType,
  contextId: number
) {
  return request<PlatformTipOrder>("/api/v1/tips", {
    method: "POST",
    body: JSON.stringify({ amount, contextType, contextId }),
  });
}

export function submitHandoverFeedback(params: {
  contextType: HandoverFeedbackContextType;
  contextId: number;
  rating: number;
  note?: string;
  tipId?: number;
  submitterRole?: "DONOR" | "NGO";
}) {
  return request<void>("/api/v1/handover-feedback", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

export function getCampaignDonations(campaignId: number) {
  return request<Donation[]>(`/api/v1/campaigns/${campaignId}/donations`);
}

// ── Item Listings ─────────────────────────────────────────────────────────────

export type ItemListing = {
  id: number;
  title: string;
  category: string;
  subcategory: string | null;
  quantity: number;
  condition: string;
  city: string;
  pincode: string | null;
  locality: string | null;
  description: string | null;
  status: string;
  rejectionReason: string | null;
  donorId: number;
  donorName: string;
  donorEmail: string | null;
  createdAt: string;
  submittedAt: string | null;
  imageUrl: string | null;
  imageUrls: string | null;
  /**
   * Every photo to display, cover first — the listing's approved photos, or the
   * legacy columns above for listings that predate photo rows. Read this for
   * display; `imageUrl`/`imageUrls` are only the legacy columns.
   */
  photoUrls?: string[];
  maximumDeliveryRadius: number | null;
  transportPayerPreference: string | null;
  availabilityExpiry: string | null;
  latitude: number | null;
  longitude: number | null;
  pickupAvailability: string | null;
  recipientRestrictions: string | null;
  // spec §5.1
  brand: string | null;
  model: string | null;
  approximateAge: string | null;
  workingStatus: string | null;
  knownDefects: string | null;
  accessoriesIncluded: string | null;
  dimensions: string | null;
  approximateWeight: string | null;
  // spec §5.3
  pickupDays: string | null;
  pickupTimeSlots: string | null;
  donorDropOffAvailable: boolean;
  maxTravelDistance: number | null;
  packagingAvailable: string | null;
  specialHandling: string | null;
  preferredHandoverDate: string | null;
  preferredHandoverSlots: string | null;
  policyVersion: string | null;
  declarationsAccepted: boolean;
  rejectedByAi: boolean;
  /** INVENTORY: given to the CauseKind centre. Null (older listings) means DIRECT. */
  handoverRoute?: "DIRECT" | "INVENTORY" | null;
  inboundMethod?: "DROP_OFF" | "COURIER" | null;
};

// Listings are private donor inventory — the pool endpoint (GET /api/v1/items) is
// admin-only on the backend. Donor-facing code uses getMyItemListings/getItemListing;
// admin queues use adminGetItemListings.

export async function getMyItemListings(options: { silent401?: boolean } = {}) {
  const listings = await request<ItemListing[]>("/api/v1/items/mine", options);
  return filterVisibleListings(listings);
}

export async function getAvailableDonorListings(options: { silent401?: boolean } = {}) {
  try {
    const listings = await request<ItemListing[]>("/api/v1/items", options);
    return filterVisibleListings(listings);
  } catch {
    return [];
  }
}

export function getItemListing(id: number) {
  return request<ItemListing>(`/api/v1/items/${id}`);
}

/** One status change on the donee's own request, oldest first. */
export type RequestActivityEntry = { fromStatus: string; toStatus: string; changedAt: string };

export function getRequestActivity(id: number) {
  return request<RequestActivityEntry[]>(`/api/v1/item-requests/${id}/activity`);
}

/** One status change on the donor's own listing, oldest first. */
export type ListingActivityEntry = { fromStatus: string; toStatus: string; changedAt: string };

export function getListingActivity(id: number) {
  return request<ListingActivityEntry[]>(`/api/v1/items/${id}/activity`);
}

// ── Spec flow: Draft → Update → Submit ──────────────────────────────────────

export function createItemListingDraft() {
  return request<ItemListing>("/api/v1/items/draft", { method: "POST" });
}

export function updateItemListingDraft(id: number, data: Partial<CreateListingPayload>) {
  return request<ItemListing>(`/api/v1/items/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function submitItemListing(id: number) {
  return request<ItemListing>(`/api/v1/items/${id}/submit`, { method: "POST" });
}

export function pauseItemListing(id: number) {
  return request<ItemListing>(`/api/v1/items/${id}/pause`, { method: "POST" });
}

export function resumeItemListing(id: number) {
  return request<ItemListing>(`/api/v1/items/${id}/resume`, { method: "POST" });
}

export function withdrawItemListing(id: number) {
  return request<ItemListing>(`/api/v1/items/${id}/withdraw`, { method: "POST" });
}

/**
 * Remove a listing from the donor's inventory.
 *
 * <p>The local hide is a safety rail for listings the server keeps but stops
 * showing, and it is applied <b>only after the server has agreed</b>. It used to
 * run first, unconditionally, with both requests' errors swallowed — so a delete
 * the server refused still cleared the row, reported success, and hid the
 * listing in this browser's localStorage forever, while the listing itself
 * stayed on the server where the donor could no longer reach it. A failure has
 * to reach the caller, or the dashboard cannot tell the donor the truth.
 */
export async function deleteMyListing(id: number): Promise<void> {
  try {
    await request<void>(`/api/v1/items/${id}`, { method: "DELETE" });
  } catch (deleteError) {
    // The server keeps some listings it will not erase; withdrawing is the
    // honest fallback, and it is still a change the donor asked for.
    try {
      await request<ItemListing>(`/api/v1/items/${id}/withdraw`, { method: "POST" });
    } catch {
      // Neither worked — say so rather than pretending. Report the delete's
      // reason: the withdraw was our idea, not the donor's.
      throw deleteError;
    }
  }
  hideListingLocally(id);
}

export type CreateListingPayload = {
  title?: string;
  category?: string;
  subcategory?: string;
  quantity?: number;
  condition?: string;
  brand?: string;
  model?: string;
  approximateAge?: string;
  workingStatus?: string;
  knownDefects?: string;
  accessoriesIncluded?: string;
  dimensions?: string;
  approximateWeight?: string;
  description?: string;
  imageUrl?: string | null;
  imageUrls?: string;
  city?: string;
  pincode?: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
  pickupAvailableYN?: boolean;
  pickupDays?: string;
  pickupTimeSlots?: string;
  donorDropOffAvailable?: boolean;
  maxTravelDistance?: number;
  packagingAvailable?: string;
  specialHandling?: string;
  preferredHandoverDate?: string;
  preferredHandoverSlots?: string;
  maximumDeliveryRadius?: number;
  transportPayerPreference?: string;
  policyVersion?: string;
  declarationsAccepted?: boolean;
  handoverRoute?: "DIRECT" | "INVENTORY";
  inboundMethod?: "DROP_OFF" | "COURIER";
};

export function adminGetItemListings(status?: string, opts?: AdminListOptions) {
  return request<ItemListing[]>(`/api/v1/admin/items${adminListQuery(status, opts)}`);
}

export function adminApproveItemListing(id: number) {
  return request<ItemListing>(`/api/v1/admin/items/${id}/approve`, { method: "PATCH" });
}

export function adminRejectItemListing(id: number, reason: string) {
  return request<ItemListing>(`/api/v1/admin/items/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

export function adminMarkListingNeedsInformation(id: number, adminNote: string) {
  return request<ItemListing>(`/api/v1/admin/items/${id}/needs-information`, {
    method: "PATCH",
    body: JSON.stringify({ adminNote }),
  });
}

export type AdminAiReviewResponse = {
  entityType: "LISTING" | "REQUEST";
  entityId: number;
  title: string;
  recommendation: "APPROVE" | "REJECT" | "NEEDS_INFORMATION" | "MANUAL_REVIEW" | string;
  confidence: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | string;
  summary: string;
  suggestedAdminAction: string;
  suggestedAdminReason: string;
  donorMessage: string;
  evidence: string[];
  missingInfo: string[];
  modelVersion: string;
};

export function adminGetListingAiReview(id: number) {
  return request<AdminAiReviewResponse>(`/api/v1/admin/items/${id}/ai-review`, { silent401: true });
}

export type AiAssessmentResponse = {
  id: number;
  listingId: number;
  listingTitle: string;
  modelVersion: string;
  eligibilityResult: string;
  conditionGrade: string;
  confidence: number;
  imageDescriptionScore: number;
  fraudRisk: string;
  safetyWarnings: string | null;
  missingInfoFlags: string | null;
  recommendation: string;
  evidenceNotes: string | null;
  detectedLabels: string | null;
  moderationLabels: string | null;
  createdAt: string;
  // Listing + donor context for auditing the verdict
  listingStatus: string | null;
  category: string | null;
  subcategory: string | null;
  condition: string | null;
  workingStatus: string | null;
  knownDefects: string | null;
  description: string | null;
  city: string | null;
  locality: string | null;
  pincode: string | null;
  images: string[];
  donorId: number | null;
  donorName: string | null;
  donorEmail: string | null;
};

export function adminGetListingAiAssessment(id: number) {
  return request<AiAssessmentResponse>(`/api/v1/admin/items/${id}/ai-assessment`, { silent401: true });
}

export function adminRunAiAssessment(id: number) {
  return request<{ status: string }>(`/api/v1/admin/items/${id}/run-ai-assessment`, { method: "POST" });
}

export function adminGetAllAiAssessments() {
  return request<AiAssessmentResponse[]>(`/api/v1/admin/ai-assessments`);
}

// ── Listing photos — server-owned, screened media ───────────────────────────
//
// These replace uploadListingImage() below as the authority on what a listing's
// photos are. That one is global: it hands back a permanent URL for an image no
// listing owns and nothing has screened, and the wizard then posted those URLs
// back as the listing's photos. Here a photo is a row the server created, and
// its `status` is the only thing that decides whether it counts or is ever
// given an address.

/** The server's own limits, so the client cannot advertise rules it does not enforce. */
export type ListingPhotoCapability = {
  minPhotos: number;
  maxPhotos: number;
  maxBytes: number;
  acceptedMimeTypes: string[];
};

/**
 * One photo as the server sees it.
 *
 * <p>`url` is present only for APPROVED photos and is short-lived — generated
 * per request, never stored. A missing url on a non-approved photo is the
 * contract working, not a loading state.
 */
export type ListingPhoto = {
  id: number;
  status:
    | "UPLOADING" | "QUARANTINED" | "MODERATING_VISUAL"
    | "APPROVED" | "REJECTED" | "REVIEW_REQUIRED" | "FAILED" | "DELETED";
  moderationCode: string | null;
  primary: boolean;
  sortOrder: number;
  url: string | null;
};

export function getListingPhotoCapability() {
  return request<ListingPhotoCapability>("/api/v1/items/photos/capability");
}

export function getListingPhotos(listingId: number) {
  return request<ListingPhoto[]>(`/api/v1/items/${listingId}/photos`);
}

/**
 * Admin-scoped: same shape as {@link getListingPhotos}, but for any listing
 * regardless of who owns it — the donor-facing route 401s an admin viewing
 * someone else's listing, since it checks ownership, not just authentication.
 */
export function adminGetListingPhotos(listingId: number) {
  return request<ListingPhoto[]>(`/api/v1/admin/items/${listingId}/photos`);
}

/**
 * Uploads one photo to one listing and returns the row it created.
 *
 * <p>Returns as soon as the bytes are quarantined — the row comes back
 * QUARANTINED, not APPROVED, and screening runs afterwards. A caller that
 * treats this resolving as success has misread the contract.
 */
export async function uploadListingPhoto(listingId: number, file: File): Promise<ListingPhoto> {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${BASE_URL}/api/v1/items/${listingId}/photos`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) {
    // A 413 is refused before any handler runs — by the servlet container, or
    // further out by nginx, which answers with an empty body and no CORS header.
    // That combination surfaces in the browser as a CORS error rather than a
    // size error, so without this branch the donor is told nothing useful about
    // a photo that never reached the server at all.
    if (res.status === 413) {
      throw new Error("That photo is too large to upload. Please choose another one.");
    }
    // The server's own sentence is used when there is one: it names the actual
    // cause ("You have already added this photo", "up to 5 photos"), where a
    // generic "upload failed" was the old behaviour and named nothing.
    let message = "We couldn't add that photo. Please try again.";
    try {
      const body = await res.json();
      if (typeof body?.message === "string" && body.message) message = body.message;
    } catch { /* non-JSON error body; keep the default */ }
    throw new Error(message);
  }
  return (await res.json()) as ListingPhoto;
}

// ── Request photos and video (2026-12-02) ─────────────────────────────────
// Team-only: only the donee who owns the request and admins can read these.

export type RequestMedia = {
  id: number;
  mediaType: "IMAGE" | "VIDEO";
  status: string;
  moderationCode: string | null;
  durationMs: number | null;
  url: string | null;
};

export function getRequestMedia(requestId: number) {
  return request<RequestMedia[]>(`/api/v1/item-requests/${requestId}/media`);
}

export async function uploadRequestPhoto(requestId: number, file: File): Promise<RequestMedia> {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${BASE_URL}/api/v1/item-requests/${requestId}/photos`, {
    method: "POST", body: fd, credentials: "include",
  });
  if (!res.ok) {
    if (res.status === 413) throw new Error("That photo is too large. Please choose another one.");
    let message = "We couldn't add that photo. Please try again.";
    try { const b = await res.json(); if (typeof b?.message === "string" && b.message) message = b.message; } catch { /* keep default */ }
    throw new Error(message);
  }
  return (await res.json()) as RequestMedia;
}

export function deleteRequestMedia(requestId: number, mediaId: number) {
  return request<void>(`/api/v1/item-requests/${requestId}/media/${mediaId}`, { method: "DELETE" });
}

export function adminGetRequestMedia(requestId: number) {
  return request<RequestMedia[]>(`/api/v1/admin/item-requests/${requestId}/media`);
}

export function getRequestVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/item-requests/video/capability");
}

export function createRequestVideoSlot(requestId: number, contentLength: number, contentType?: string) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(
    `/api/v1/item-requests/${requestId}/video/slot?contentLength=${contentLength}${type}`, { method: "POST" });
}

export function finalizeRequestVideo(requestId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/item-requests/${requestId}/video/${mediaId}/finalize`, { method: "POST" });
}

export function getRequestVideoStatus(requestId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/item-requests/${requestId}/video/${mediaId}`);
}

export function getRequestVideoPlayback(requestId: number, mediaId: number) {
  return request<{ url: string }>(`/api/v1/item-requests/${requestId}/video/${mediaId}/playback`);
}

export function deleteRequestVideo(requestId: number, mediaId: number) {
  return request<void>(`/api/v1/item-requests/${requestId}/video/${mediaId}`, { method: "DELETE" });
}

export async function getCurrentRequestVideo(requestId: number) {
  const res = await fetch(`${BASE_URL}/api/v1/item-requests/${requestId}/video`, { credentials: "include" });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error("Could not load the video status");
  return (await res.json()) as OfferVideoStatus;
}

// ── Phone photo upload (2026-12-02) ─────────────────────────────────────────
// The computer makes a 30-minute link; the phone uses it with no login.

export type ListingPhoneLink = { token: string; expiresAt: number };
export type ListingPhoneSession = {
  listingId: number;
  title: string | null;
  expiresAt: number;
  maxPhotos: number;
  photos: ListingPhoto[];
};

export function createListingPhoneLink(listingId: number) {
  return request<ListingPhoneLink>(`/api/v1/items/${listingId}/phone-link`, { method: "POST" });
}

/** Public: the token is the permission. Throws with the server's sentence. */
export async function getListingPhoneSession(token: string): Promise<ListingPhoneSession> {
  const res = await fetch(`${BASE_URL}/api/v1/phone-upload/${encodeURIComponent(token)}`);
  if (!res.ok) {
    let message = "This link has expired. Make a new one on your computer and scan it again.";
    try { const b = await res.json(); if (typeof b?.message === "string" && b.message) message = b.message; } catch { /* keep default */ }
    throw new Error(message);
  }
  return (await res.json()) as ListingPhoneSession;
}

export type WhatsAppBankView = {
  reference: string; title: string | null; applicantName: string | null; amount: number | null;
  accountLast4: string | null; ifsc: string | null; holderName: string | null;
};

async function waBankCall<T>(token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}/api/v1/whatsapp-fundraiser-bank/${encodeURIComponent(token)}`, init);
  if (!res.ok) {
    let message = res.status === 429 ? "Too many tries. Please wait a minute and try again."
      : "This link has expired. On WhatsApp, tap Receive help → Raise a fundraiser to get a new one.";
    try { const b = await res.json(); if (typeof b?.message === "string" && b.message) message = b.message; } catch { /* keep default */ }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

/** Public (WhatsApp fundraiser bank link): the token is the permission. */
export const getWhatsAppBank = (token: string) => waBankCall<WhatsAppBankView>(token);

export const saveWhatsAppBank = (token: string, body: {
  holderName: string; accountNumber: string; confirmAccountNumber: string; ifsc: string; upi: string;
}) => waBankCall<{ reference: string; submitted: boolean }>(token, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

/** Public: adds one photo to the linked draft from the phone. */
export async function uploadListingPhonePhoto(token: string, file: File): Promise<ListingPhoto> {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${BASE_URL}/api/v1/phone-upload/${encodeURIComponent(token)}/photos`, {
    method: "POST",
    body: fd,
  });
  if (!res.ok) {
    if (res.status === 413) throw new Error("That photo is too large to upload. Please choose another one.");
    let message = "We couldn't add that photo. Please try again.";
    try { const b = await res.json(); if (typeof b?.message === "string" && b.message) message = b.message; } catch { /* keep default */ }
    throw new Error(message);
  }
  return (await res.json()) as ListingPhoto;
}

export function retryListingPhoto(listingId: number, mediaId: number) {
  return request<ListingPhoto>(`/api/v1/items/${listingId}/photos/${mediaId}/retry`, {
    method: "POST",
  });
}

export function deleteListingPhoto(listingId: number, mediaId: number) {
  return request<void>(`/api/v1/items/${listingId}/photos/${mediaId}`, { method: "DELETE" });
}

/**
 * The listing's current video, without needing its media id.
 *
 * <p>What the wizard calls on load. Resolves to null on 204 — the video is
 * optional, and not having one is an ordinary state rather than an error.
 */
export async function getCurrentListingVideo(listingId: number) {
  const res = await fetch(`${BASE_URL}/api/v1/items/${listingId}/video`, {
    credentials: "include",
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error("Could not load the video status");
  return (await res.json()) as OfferVideoStatus;
}

/**
 * Admin-scoped: same contract as {@link getCurrentListingVideo}, but for any
 * listing regardless of who owns it.
 */
export async function adminGetListingVideo(listingId: number) {
  const res = await fetch(`${BASE_URL}/api/v1/admin/items/${listingId}/video`, {
    credentials: "include",
  });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error("Could not load the video status");
  return (await res.json()) as OfferVideoStatus;
}

export async function uploadListingImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("image", file);
  const res = await fetch(`${BASE_URL}/api/v1/items/upload-image`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) throw new Error("Image upload failed");
  const data = await res.json();
  return data.url as string;
}

export type ListingImageAnalysis = {
  aiAvailable: boolean;
  prohibited: boolean;
  prohibitedCategory: string | null;
  /**
   * Stable rejection code (IMAGE_*), mapped server-side from the category.
   *
   * <p>There is deliberately no `prohibitedReason`: the model's sentence is no
   * longer serialised. Render this through PHOTO_COPY, which already has the
   * wording translated in every locale from the listing photo pipeline.
   */
  prohibitedCode: string | null;
  category: string | null;
  subcategory: string | null;
  title: string | null;
  brand: string | null;
  model: string | null;
  condition: string | null;
  workingStatus: string | null;
  approximateAge: string | null;
  knownDefects: string | null;
  dimensions: string | null;
  approximateWeight: string | null;
  description: string | null;
  confidence: number | null;
  uncertainFields: string[] | null;
  note: string | null;
};

/** Sends already-uploaded S3 photo URLs to Claude vision for listing-field suggestions. */
/**
 * Photo autofill. Its own 3-minute timeout: the model reasons over up to five
 * photos before answering (often 20–60s), and the default 20s request timeout
 * aborted it client-side, which read as "Photo analysis failed".
 */
export function analyzeListingImages(imageUrls: string[]) {
  return request<ListingImageAnalysis>(`/api/v1/items/analyze-images`, {
    method: "POST",
    body: JSON.stringify({ imageUrls }),
    signal: AbortSignal.timeout(180_000),
  });
}

/** Same vision analysis as analyzeListingImages(), run against an offer's already-uploaded photos. */
export function analyzeOfferImages(offerId: number) {
  return request<ListingImageAnalysis>(`/api/v1/offers/${offerId}/analyze-images`, { method: "POST" });
}

// ── Item Requests ─────────────────────────────────────────────────────────────

export type ItemRequest = {
  id: number;
  ngoApplicationId?: string | null;
  title: string;
  category: string;
  quantity: number;
  fulfilledQuantity?: number;
  remainingQuantity?: number;
  urgency: string;
  city: string;
  pincode: string | null;
  description: string | null;
  status: string;
  rejectionReason: string | null;
  doneeId: number;
  doneeName: string;
  createdAt: string;
  imageUrl: string | null;
  pickupRadiusKm: number | null;
  latitude: number | null;
  longitude: number | null;
  // Tiered verification (Phase 3) — safe to show the owning donee, no PII/scores
  verificationTier: "TIER_1_BASIC" | "TIER_2_MODERATE" | "TIER_3_HIGH_VALUE" | "TIER_4_EMERGENCY" | null;
  isEmergency: boolean;
  emergencyNature: string | null;
  incidentDate: string | null;
  verificationDueAt: string | null;
  /** From the owner's role on the server (NGO_PARTNER → NGO). Absent on older responses. */
  requesterType?: "PERSON" | "NGO";
  /** Registered organisation name, NGO requests on the browse feed only. Not a verification claim. */
  organizationName?: string | null;
  /**
   * Distance in km from the viewing donor (board only). The board never sends a
   * donor the donee's exact coordinates — those are null except for admins.
   */
  distanceKm?: number | null;
};

/**
 * The guest-browsable projection of a need. Deliberately a *different* type
 * from `ItemRequest`, not a Partial of it — the backend endpoint that serves
 * this omits latitude/longitude/pincode/doneeId/status entirely, and modelling
 * it as an optional-fields variant would invite code that reads
 * `req.latitude ?? fallback` and quietly assumes the data might be there.
 */
export type PublicItemRequest = {
  id: number;
  title: string;
  category: string;
  quantity: number;
  urgency: string;
  city: string;
  description: string | null;
  createdAt: string;
  imageUrl: string | null;
  emergency: boolean;
  /** First name for a person's request; null on NGO requests. */
  doneeFirstName: string | null;
  /** From the owning account's role on the server — never inferred client-side. */
  requesterType?: "PERSON" | "NGO";
  /** Registered organisation name; NGO requests only, and not a verification claim. */
  organizationName?: string | null;
};

/** Single-need public detail facts; never part of the public board DTO. */
export type PublicItemRequestDetail = PublicItemRequest & {
  /*
   * "About this need" facts. Sent on the single-request detail
   * (getPublicItemRequest) only; null/absent on the board. Never a photo.
   */
  verificationTier?: string | null;
  householdSize?: number | null;
  dependents?: number | null;
  peopleAffected?: number | null;
  housingType?: string | null;
  numberOfEarners?: number | null;
  reasonCannotBuy?: string | null;
};

/** One open public request; rejects (404) once it is no longer publicly open. */
export function getPublicItemRequest(id: number) {
  return request<PublicItemRequestDetail>(`/api/v1/item-requests/public/${id}`, { silent401: true });
}

/**
 * Passes a list through and fails on anything else. A 200 is not always the list: while the
 * backend is down or restarting, a gateway (or a cached answer) can say 200 with an object or a
 * web page. As a failed request, callers use their own fallback instead of crashing on it
 * (the whole home page did, 2026-12-28).
 */
function listOrFail<T>(list: T[]): T[] {
  if (!Array.isArray(list)) throw slowRequestError();
  return list;
}

/** Public need board — no auth, no GPS, no distance sorting (newest first). */
export function getPublicItemRequests(categories?: string[]) {
  const params = new URLSearchParams();
  if (categories && categories.length > 0) categories.forEach(c => params.append("categories", c));
  const qs = params.toString() ? `?${params.toString()}` : "";
  return request<PublicItemRequest[]>(`/api/v1/item-requests/public${qs}`, { silent401: true }).then(listOrFail);
}

export function getItemRequests(categories?: string[], lat?: number, lng?: number, opts?: { silent401?: boolean }) {
  const params = new URLSearchParams();
  if (categories && categories.length > 0) {
    categories.forEach(c => params.append("categories", c));
  }
  if (lat !== undefined && lat !== null) params.append("lat", String(lat));
  if (lng !== undefined && lng !== null) params.append("lng", String(lng));
  const qs = params.toString() ? `?${params.toString()}` : "";
  return request<ItemRequest[]>(`/api/v1/item-requests${qs}`, { silent401: opts?.silent401 });
}

export function getMyItemRequests() {
  return request<ItemRequest[]>("/api/v1/item-requests/mine", { silent401: true });
}

export function createItemRequest(data: {
  title: string;
  category: string;
  quantity: number;
  urgency: string;
  city: string;
  pincode?: string;
  description?: string;
  imageUrl?: string | null;
  pickupRadiusKm?: number;
  latitude: number;
  longitude: number;
}) {
  return request<ItemRequest>("/api/v1/item-requests", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ── Tiered verification: draft → update → submit (DONEE, Phase 3/4) ──────────

export function createItemRequestDraft() {
  return request<ItemRequest>("/api/v1/item-requests/draft", { method: "POST" });
}

export type UpdateRequestPayload = {
  title?: string;
  category?: string;
  quantity?: number;
  urgency?: string;
  city?: string;
  pincode?: string;
  description?: string;
  imageUrl?: string | null;
  latitude?: number;
  longitude?: number;
  isEmergency?: boolean;
  emergencyNature?: string;
  incidentDate?: string;
};

export function updateItemRequestDraft(id: number, data: Partial<UpdateRequestPayload>) {
  return request<ItemRequest>(`/api/v1/item-requests/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function submitItemRequestDraft(id: number) {
  return request<ItemRequest>(`/api/v1/item-requests/${id}/submit`, { method: "POST" });
}

/** Fix & Resubmit: reopen a rejected request as an editable draft (REJECTED → DRAFT). */
export function reopenItemRequest(id: number) {
  return request<ItemRequest>(`/api/v1/item-requests/${id}/reopen`, { method: "POST" });
}

/** Withdraw my own request at any stage short of completion — cancels any live
 *  matches/offers against it too. `reason` is optional. */
export function cancelItemRequest(id: number, reason?: string) {
  return request<ItemRequest>(`/api/v1/item-requests/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

/**
 * Permanently delete my own UNSUBMITTED draft. Distinct from cancelItemRequest:
 * a submitted request is withdrawn and keeps its audit trail, whereas a draft was
 * never visible to anyone and is removed outright. The backend enforces both the
 * ownership and the DRAFT-only rule — this is not a client-side decision.
 */
export function deleteItemRequestDraft(id: number) {
  return request<void>(`/api/v1/item-requests/${id}`, { method: "DELETE" });
}

/** "Will you pay the courier charges?" — null when not answered yet. */
export type CourierAnswer = { pays?: boolean | null };

export function getMyCourierAnswer(requestId: number) {
  return request<CourierAnswer>(`/api/v1/item-requests/${requestId}/courier-answer`);
}

/** Only while the request is a draft. */
export function saveMyCourierAnswer(requestId: number, pays: boolean) {
  return request<CourierAnswer>(`/api/v1/item-requests/${requestId}/courier-answer`, {
    method: "PUT",
    body: JSON.stringify({ pays }),
  });
}

// ── An item from the CauseKind centre for my request (donee) ─────────────────

export type InventoryMatch = {
  id: number; requestId: number; requestTitle: string | null; itemName: string; quantity: number;
  status: "ASSIGNED" | "AWAITING_ADDRESS" | "READY_TO_SHIP" | "SHIPPED" | "AWAITING_PHOTO" | "DELIVERED" | "DECLINED" | "CANCELLED";
  /** TO_CONFIRM: the donee can't pay, and the donor has not said yes yet. */
  courierPayer: "DONEE" | "DONOR" | "TO_CONFIRM";
  deliveryAddress: string | null; courierName: string | null; trackingNumber: string | null; receivedPhotoUrl: string | null;
  cancelReason: string | null; canMessageDonor: boolean;
  createdAt: string; updatedAt: string; shippedAt: string | null; deliveredAt: string | null;
};
const INVENTORY_MATCHES = "/api/v1/inventory-matches";
export const getMyInventoryMatches = () => request<InventoryMatch[]>(`${INVENTORY_MATCHES}/mine`);
export const getInventoryMatch = (id: number) => request<InventoryMatch>(`${INVENTORY_MATCHES}/${id}`);
export const answerInventoryMatch = (id: number, accept: boolean) =>
  request<InventoryMatch>(`${INVENTORY_MATCHES}/${id}/answer`, { method: "POST", body: JSON.stringify({ accept }) });
export const saveInventoryAddress = (id: number, body: { name: string; phone: string; address: string }) =>
  request<InventoryMatch>(`${INVENTORY_MATCHES}/${id}/address`, { method: "PUT", body: JSON.stringify(body) });
export const sendInventoryMessage = (id: number, message: string) =>
  request<InventoryMatch>(`${INVENTORY_MATCHES}/${id}/message`, { method: "POST", body: JSON.stringify({ message }) });
export async function confirmInventoryReceived(id: number, photo: File): Promise<InventoryMatch> {
  const fd = new FormData();
  fd.append("file", photo);
  const res = await fetch(`${BASE_URL}${INVENTORY_MATCHES}/${id}/received`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) throw new Error(await errorMessage(res, "Could not send the photo. Please try again."));
  invalidateRequestCache();
  return res.json() as Promise<InventoryMatch>;
}

// ── My listing given to the CauseKind centre (donor) ─────────────────────────

/** The donor never sees who the family is, only their city. */
export type InventoryDonationMatch = {
  id: number; quantity: number; status: "MATCHED" | "ON_THE_WAY" | "DELIVERED"; city: string;
  /** askCourier: the donor can still answer. mustPay: the family can't pay. pays: the answer, null when not given. */
  askCourier: boolean; mustPay: boolean; pays: boolean | null;
  receivedPhotoUrl: string | null; message: string | null; deliveredAt: string | null;
};
export type InventoryDonation = {
  listingId: number; itemName: string; quantity: number; available: number;
  stage: "SEND" | "RECEIVED" | "DELIVERED" | "CLOSED"; inboundMethod: "DROP_OFF" | "COURIER" | null;
  centreAddress: string; centreMapUrl: string; certificateNumber: string | null; matches: InventoryDonationMatch[];
};
const INVENTORY_DONATIONS = "/api/v1/inventory-donations";
/** Our centre, shown before the donor chooses so they can see how far it is. */
export type InventoryCentre = { address: string; mapUrl: string };
export const getInventoryCentre = () => request<InventoryCentre>(`${INVENTORY_DONATIONS}/centre`);
export const getMyInventoryDonations = () => request<InventoryDonation[]>(`${INVENTORY_DONATIONS}/mine`);
export const getInventoryDonation = (listingId: number) => request<InventoryDonation>(`${INVENTORY_DONATIONS}/${listingId}`);
export const answerDonorCourier = (matchId: number, pays: boolean) =>
  request<InventoryDonation>(`${INVENTORY_DONATIONS}/matches/${matchId}/courier`, { method: "POST", body: JSON.stringify({ pays }) });

export function adminGetRequestCourierAnswer(requestId: number) {
  return request<CourierAnswer>(`/api/v1/admin/item-requests/${requestId}/courier-answer`);
}

/** Read back my saved verification form (step 2 answers); undefined if never saved (204). */
export function getMyRequestVerificationDetails(id: number) {
  return request<RequestVerification | undefined>(`/api/v1/item-requests/${id}/verification-details`);
}

export type EducationPurpose = "STUDENT" | "COMMUNITY_LIBRARY" | "SELF_STUDY" | "NO_DOCUMENTS";

export type RequestVerification = {
  requestingForSomeoneElse?: boolean;
  householdSize: number | null;
  dependents: number | null;
  age: number | null;
  gender: string | null;
  addressLandmark: string | null;
  housingType: "OWNED" | "RENTED" | "SHELTER" | "TEMPORARY" | null;
  beneficiaryDetails: string | null;
  reasonCannotBuy: string | null;
  supportingInstitution: string | null;
  monthlyIncome: number | null;
  landlordNameContact: string | null;
  familySize: number | null;
  numberOfEarners: number | null;
  incomeSource: string | null;
  medicalCondition: string | null;
  referrerName: string | null;
  referrerContact: string | null;
  /** Education requests only (2026-11-27): what the items are for — backend EducationPurpose. */
  educationPurpose?: EducationPurpose | null;
  /** Donee agreed CauseKind may contact the reference. */
  referrerContactConsent?: boolean | null;
  altContactName: string | null;
  altContactPhone: string | null;
  detailedStory: string | null;
  mapsPin: string | null;
  peopleAffected: number | null;
  lostDamagedDescription: string | null;
  priorityItems: string | null;
  deliveryAddressDiffers: boolean;
  deliveryAddressReason: string | null;
};

export function saveRequestVerificationDetails(id: number, data: Partial<RequestVerification>) {
  return request<RequestVerification>(`/api/v1/item-requests/${id}/verification-details`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export type VerificationDocumentType =
  | "RESIDENCE_PROOF" | "SELFIE_WITH_ID" | "RATION_CARD" | "VOTER_ID"
  | "PROOF_OF_NEED" | "BPL_CARD" | "INCOME_CERT" | "REFERENCE_LETTER" | "SITUATION_PHOTO"
  | "BANK_PASSBOOK" | "GOVT_ID_ANY" | "EMERGENCY_PROOF" | "SCENE_SELFIE" | "OFFICIAL_LETTER";

export type VerificationDocument = {
  id: number;
  docType: VerificationDocumentType;
  url: string;
  uploadedAt: string;
  aiVerified: boolean | null;
  aiConfidence: number | null;
  aiReason: string | null;
  aiDocumentTypeGuess: string | null;
};

/**
 * Structured rejection from the donee-photo screener. `retryable` distinguishes
 * "this photo isn't acceptable" (422) from "we couldn't check it" (503) — the
 * two need very different messages, so never collapse them.
 */
export type DocUploadError = Error & {
  code?: string;
  prohibitedCategories?: string[];
  retryable?: boolean;
};

export async function uploadVerificationDocument(
  requestId: number, docType: VerificationDocumentType, file: File
): Promise<VerificationDocument> {
  const fd = new FormData();
  fd.append("docType", docType);
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}/api/v1/item-requests/${requestId}/documents`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) {
    // A 413 is refused by the servlet container (or an upstream proxy) before
    // the handler runs, so there is no JSON body to pull a message out of —
    // without this the user just gets the generic "Document upload failed".
    if (res.status === 413) {
      const err: DocUploadError = new Error("That file is too large — please use an image or PDF under 10MB.");
      err.code = "FILE_TOO_LARGE";
      throw err;
    }
    const body = await res.json().catch(() => ({}));
    const err: DocUploadError = new Error(body?.message ?? "Document upload failed");
    if (body?.code) err.code = body.code;
    if (Array.isArray(body?.prohibitedCategories)) err.prohibitedCategories = body.prohibitedCategories;
    err.retryable = body?.retryable === true || res.status === 503;
    throw err;
  }
  return res.json();
}

export function getMyVerificationDocuments(requestId: number) {
  return request<VerificationDocument[]>(`/api/v1/item-requests/${requestId}/documents`);
}

export function deleteVerificationDocument(requestId: number, docId: number) {
  return request<void>(`/api/v1/item-requests/${requestId}/documents/${docId}`, { method: "DELETE" });
}

export type ResidenceProofAnalysis = {
  aiAvailable: boolean;
  looksLikeResidenceProof: boolean | null;
  confidence: number | null;
  documentTypeGuess: string | null;
  note: string | null;
  /**
   * Stable server reason code — see DocumentScreeningCodes on the backend, and
   * documentScreeningCopy for the words.
   *
   * <p>There is deliberately no `reason` here. The model's own sentence is kept
   * server-side for admins and is no longer serialised, so a client cannot render
   * it even by accident.
   */
  code: string | null;
};

/** Fast, non-blocking AI check on an already-uploaded residence-proof document
 *  (S3 URL) — mirrors analyzeListingImages(). Never a hard gate on submission;
 *  a human admin still reviews the whole request afterward. Passing documentId
 *  persists the verdict onto that document row (feeds the admin-side auto-approve
 *  eligibility check) — omit it for a throwaway/preview check. */
export function analyzeResidenceProof(documentUrl: string, documentId?: number) {
  return request<ResidenceProofAnalysis>(`/api/v1/item-requests/analyze-residence-proof`, {
    method: "POST",
    body: JSON.stringify({ documentUrl, documentId }),
  });
}

export type IdProofAnalysis = {
  aiAvailable: boolean;
  looksLikeValidIdProof: boolean | null;
  confidence: number | null;
  documentTypeGuess: string | null;
  note: string | null;
  /**
   * Stable server reason code — see DocumentScreeningCodes on the backend, and
   * documentScreeningCopy for the words.
   *
   * <p>There is deliberately no `reason` here. The model's own sentence is kept
   * server-side for admins and is no longer serialised, so a client cannot render
   * it even by accident.
   */
  code: string | null;
};

/** Fast, non-blocking AI check on an already-uploaded government-ID document
 *  (Aadhaar / PAN / Voter ID / etc., S3 URL) — sibling of analyzeResidenceProof().
 *  Never a hard gate on submission; a human admin still reviews the whole
 *  request afterward. Passing documentId persists the verdict onto that document
 *  row (feeds the admin-side auto-approve eligibility check). */
export function analyzeIdProof(documentUrl: string, documentId?: number) {
  return request<IdProofAnalysis>(`/api/v1/item-requests/analyze-id-proof`, {
    method: "POST",
    body: JSON.stringify({ documentUrl, documentId }),
  });
}

export function adminGetItemRequests(status?: string, opts?: AdminListOptions) {
  return request<ItemRequest[]>(`/api/v1/admin/item-requests${adminListQuery(status, opts)}`);
}

export function adminApproveItemRequest(id: number) {
  return request<ItemRequest>(`/api/v1/admin/item-requests/${id}/approve`, { method: "PATCH" });
}

export function adminRejectItemRequest(id: number, reason: string) {
  return request<ItemRequest>(`/api/v1/admin/item-requests/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

// ── Tiered verification console (ADMIN, Phase 5) ──────────────────────────────

export type NeedAssessment = {
  modelVersion: string;
  needScore: number;
  fraudScore: number;
  duplicateScore: number;
  documentConfidence: number;
  urgencyAssessment: string | null;
  recommendation: string;
  evidenceNotes: string | null;
  missingInfoFlags: string | null;
  /**
   * The single gate that stopped auto-approval, or null if it went through.
   * Present so the queue can explain why a request with an APPROVE verdict is
   * still awaiting review, instead of showing two panels that contradict.
   */
  autoApproveBlockedBy: string | null;
  createdAt: string;
};

export type FraudFlag = {
  id: number;
  flagType: string;
  description: string;
  autoDetected: boolean;
  createdAt: string;
};

export type VerificationChecklistItem = {
  id: number;
  stepNumber: number;
  action: string;
  howToVerify: string;
  /**
   * NOT_APPLICABLE = genuinely doesn't apply (optional evidence not provided, or
   * a conditional step with no trigger) — excluded from required totals, never a
   * failure. UNAVAILABLE = the check couldn't run; absence of a result is not
   * evidence against anyone.
   */
  status: "PENDING" | "PASS" | "FAIL" | "NOT_APPLICABLE" | "UNAVAILABLE" | "ESCALATED";
  /** How this step is decided — see the backend VerificationMethod enum. */
  method:
    | "SYSTEM_RULE" | "AI_VISION" | "AI_DOCUMENT" | "AI_CONSISTENCY"
    | "HUMAN_CONDITIONAL" | "WORKFLOW_ACTION" | null;
  note: string | null;
  /** Admin email, or "AI_AUTOMATION" when the platform decided this step. */
  checkedByEmail: string | null;
  checkedAt: string | null;
  /** Automated steps render read-only — the backend also rejects manual edits. */
  automated: boolean;
  automationSource: string | null;
};

export type AdminRequestVerificationDetail = {
  requestId: number;
  tier: string | null;
  isEmergency: boolean;
  emergencyNature: string | null;
  incidentDate: string | null;
  verificationDueAt: string | null;
  tierOverriddenBy: string | null;
  tierOverrideReason: string | null;
  doneeId: number | null;
  doneeEmail: string | null;
  verification: RequestVerification | null;
  documents: VerificationDocument[];
  needAssessment: NeedAssessment | null;
  fraudFlags: FraudFlag[];
  checklist: VerificationChecklistItem[];
  /**
   * Only the checks that genuinely gate approval. Optional "strengthens your
   * case" evidence is excluded from the denominator, so a missing BPL card can
   * never read as outstanding work.
   */
  requiredChecksPassed: number;
  requiredChecksTotal: number;
  /** Null when nothing is outstanding. */
  requiredChecksBlocker: string | null;
};

export function adminGetItemRequestVerification(id: number) {
  return request<AdminRequestVerificationDetail>(`/api/v1/admin/item-requests/${id}/verification`);
}

export function adminUpdateChecklistItem(requestId: number, itemId: number, status: "PASS" | "FAIL" | "PENDING", note?: string) {
  return request<VerificationChecklistItem>(`/api/v1/admin/item-requests/${requestId}/checklist/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ status, note }),
  });
}

export function adminOverrideTier(requestId: number, tier: string, reason: string) {
  return request<ItemRequest>(`/api/v1/admin/item-requests/${requestId}/override-tier`, {
    method: "PATCH",
    body: JSON.stringify({ tier, reason }),
  });
}

export function adminHoldItemRequest(requestId: number, reason: string) {
  return request<ItemRequest>(`/api/v1/admin/item-requests/${requestId}/hold`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}

export function adminResumeItemRequestReview(requestId: number) {
  return request<ItemRequest>(`/api/v1/admin/item-requests/${requestId}/resume-review`, { method: "PATCH" });
}

export function adminGetItemRequestAiReview(id: number) {
  return request<AdminAiReviewResponse>(`/api/v1/admin/item-requests/${id}/ai-review`, { silent401: true });
}

// ── Matches ───────────────────────────────────────────────────────────────────

export type ItemMatch = {
  id: number;
  matchType: "DONATE_TO_REQUEST" | "REQUEST_LISTING";
  listingId: number | null;
  listingTitle: string | null;
  requestId: number | null;
  requestTitle: string | null;
  donorId: number | null;
  donorName: string;
  donorEmail: string | null;
  donorCity: string;
  donorLatitude: number | null;
  donorLongitude: number | null;
  doneeId: number | null;
  doneeName: string;
  doneeEmail: string | null;
  doneeCity: string;
  doneeLatitude: number | null;
  doneeLongitude: number | null;
  status:
    | "DONOR_REVIEW"
    | "DONOR_REJECTED"
    | "PENDING_APPROVAL"
    | "AWAITING_DONEE_CONFIRMATION"
    | "DONEE_ACCEPTED"
    | "BOTH_PARTIES_ACCEPTED"
    | "LOGISTICS_CONFIRMED"
    | "TRANSPORT_DISCUSSION"
    | "ARRANGEMENT_AGREED"
    | "PICKUP_SCHEDULED"
    | "PICKED_UP"
    | "IN_TRANSIT"
    | "DELIVERY_ATTEMPTED"
    | "DELIVERED_PENDING_CONFIRMATION"
    | "COMPLETED"
    | "FULFILLED"
    | "RESCHEDULED"
    | "FAILED"
    | "CANCELLED"
    | "REJECTED";
  rejectionReason: string | null;
  createdAt: string;
  matchScore: number | null;
  // Match confidence breakdown — admin-only detail, null on donor/donee views.
  scoreCategory: number | null;
  scoreSpec: number | null;
  scoreDistanceKm: number | null;
  scoreDistanceStage: number | null;
  scoreQuantity: number | null;
  scoreUrgency: number | null;
  donorImages: string[];
  donorItemDescription: string | null;
  doneeReason: string | null;
  donorContact: string | null;
  doneeContact: string | null;
  // Request snapshot
  requestCategory: string | null;
  requestQuantity: number | null;
  requestUrgency: string | null;
  requestCity: string | null;
  requestPincode: string | null;
  requestDescription: string | null;
  requestStatus: string | null;
  requestImageUrl: string | null;
  requestLatitude: number | null;
  requestLongitude: number | null;
  requestCreatedAt: string | null;
  // Listing snapshot
  listingCategory: string | null;
  listingSubcategory: string | null;
  listingQuantity: number | null;
  listingCondition: string | null;
  listingCity: string | null;
  listingPincode: string | null;
  listingLocality: string | null;
  listingDescription: string | null;
  listingStatus: string | null;
  listingImageUrl: string | null;
  listingImageUrls: string | null;
  /** The listing's photos to display, cover first (approved photos, else the legacy columns). */
  listingPhotoUrls?: string[];
  listingBrand: string | null;
  listingModel: string | null;
  listingApproximateAge: string | null;
  listingWorkingStatus: string | null;
  listingKnownDefects: string | null;
  listingAccessoriesIncluded: string | null;
  listingDimensions: string | null;
  listingApproximateWeight: string | null;
  listingLatitude: number | null;
  listingLongitude: number | null;
  /**
   * Item-to-need km as the matching engine measured it. Present before
   * acceptance, when the exact coordinates above are withheld.
   */
  distanceKm?: number | null;
  listingCreatedAt: string | null;
  // Logistics
  handoverMethod: string | null;
  transportArrangedBy: string | null;
  transportCostBornBy: string | null;
  pickupDateTime: string | null;
  expectedDeliveryDate: string | null;
  packagingResponsibility: string | null;
  handoverAddress: string | null;
  handoverLatitude: number | null;
  handoverLongitude: number | null;
  deliveryAddress: string | null;
  allocatedQuantity: number | null;
  reservationExpiry: string | null;
  fulfilmentNotes: string | null;
  logisticsRescheduleCount: number;
  logisticsAtRisk: boolean;
  /** Server-computed XOR of the two confirmation timestamps — no status reflects it. */
  handoverPartlyConfirmed: boolean;
  closedAt: string | null;
  completedAt?: string | null;
  hiddenByDonor: boolean;
  hiddenByDonee: boolean;
  // Delivery verification
  deliveryOtpVerified: boolean;
  deliveryVerificationMethod: string | null;
  deliveryProofUrl: string | null;
  verifiedDeliveryCertificate: string | null;
  // Call masking
  callMaskingRequested: boolean;
  donorAllowsDoneeCall: boolean;
  // Dual handover confirmation (Handover Hub)
  donorConfirmedQty: number | null;
  donorConfirmedAt: string | null;
  doneeConfirmedQty: number | null;
  doneeConfirmedAt: string | null;
  doneeConditionRating: string | null;
  doneeConditionNotes: string | null;
  /** Where a courier delivers; null from a backend that predates it. See DeliveryAddress. */
  delivery: DeliveryAddress | null;
  courierName?: string | null;
  trackingNumber?: string | null;
};

export function donateToRequest(requestId: number, images: File[], description: string) {
  const formData = new FormData();
  formData.append("requestId", String(requestId));
  formData.append("description", description);
  images.forEach((img) => formData.append("images", img));
  return fetch(`${BASE_URL}/api/v1/matches/donate`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) {
      if (res.status === 401) { handleUnauthorized(); throw new Error("Session expired. Please log in again."); }
      if (res.status === 403) {
        // Same account-level codes as request() — this path builds its own fetch
        // for the multipart upload, so it needs the check too.
        const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
        if (isSessionEndedCode(body.code)) handleUnauthorized();
        throw new Error(body.message ?? "You don't have permission to do that.");
      }
      if (res.status === 409) throw new Error("You have already offered to donate for this request.");
      if (res.status === 400) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message ?? "Please check your details and try again.");
      }
      if (res.status === 500) throw new Error("Something went wrong on our end. Please try again.");
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.message ?? body?.title ?? "Something went wrong. Please try again.");
    }
    return res.json() as Promise<ItemMatch>;
  });
}

export function donorAcceptMatch(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donor-accept`, { method: "POST" });
}

export function donorRejectMatch(id: number, reason?: string, conditionChanged?: boolean) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donor-reject`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? null, conditionChanged: conditionChanged ? "true" : "false" }),
  });
}

export function doneeAcceptMatch(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donee-accept`, { method: "POST" });
}

export function doneeRejectMatch(id: number, reason?: string) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donee-reject`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

export function donorConfirmMatch(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donor-confirm`, { method: "POST" });
}

export function saveMatchLogistics(id: number, data: {
  handoverMethod?: string;
  transportArrangedBy?: string;
  transportCostBornBy?: string;
  pickupDateTime?: string;
  expectedDeliveryDate?: string;
  packagingResponsibility?: string;
  handoverAddress?: string;
  handoverLatitude?: number;
  handoverLongitude?: number;
  deliveryAddress?: string;
  allocatedQuantity?: number;
  notes?: string;
  courierName?: string;
  trackingNumber?: string;
}) {
  return request<ItemMatch>(`/api/v1/matches/${id}/logistics`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function requestCallMasking(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/request-call`, { method: "POST" });
}

export function setMatchDoneeCallPermission(id: number, allowed: boolean) {
  return request<ItemMatch>(`/api/v1/matches/${id}/donee-call-permission?allowed=${allowed}`, { method: "POST" });
}

export function generateDeliveryOtp(id: number): Promise<{ otp: string }> {
  return request<{ otp: string }>(`/api/v1/matches/${id}/generate-otp`, { method: "POST" });
}

// ── Match Handover Hub: dual confirmation (donor-only schedule via saveMatchLogistics) ──

export function confirmMatchHandoverDonor(id: number, data: {
  quantityHandedOver: number; verificationMethod?: string; notes?: string;
}) {
  return request<ItemMatch>(`/api/v1/matches/${id}/handover/confirm-donor`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Step 2 of a match handover: the recipient enters the donor's code (unlocks both confirmations). */
export function verifyMatchHandoverOtp(id: number, otp: string) {
  return request<ItemMatch>(`/api/v1/matches/${id}/handover/verify-otp`, {
    method: "POST",
    body: JSON.stringify({ otp }),
  });
}

export function confirmMatchHandoverDonee(id: number, data: {
  otp?: string; quantityReceived: number;
  conditionRating?: string; conditionNotes?: string; verificationMethod?: string;
}) {
  return request<ItemMatch>(`/api/v1/matches/${id}/handover/confirm-donee`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ── Match chat (mirrors offer chat, keyed to matchId instead of offerId) ────────

export function getMatchChatMessages(matchId: number) {
  return request<ChatMessage[]>(`/api/v1/matches/${matchId}/chat/messages`);
}

export function getMatchChatMessagesSince(matchId: number, since: string) {
  return request<ChatMessage[]>(
    `/api/v1/matches/${matchId}/chat/messages/since?since=${encodeURIComponent(since)}`,
  );
}

export function sendMatchChatMessage(
  matchId: number,
  content: string,
  messageType = "TEXT",
  recipientTarget?: "DONOR" | "DONEE" | "BOTH",
) {
  return request<ChatMessage>(`/api/v1/matches/${matchId}/chat/messages`, {
    method: "POST",
    body: JSON.stringify({ content, messageType, ...(recipientTarget ? { recipientTarget } : {}) }),
  });
}

export function markMatchChatMessagesRead(matchId: number) {
  return request<void>(`/api/v1/matches/${matchId}/chat/messages/read`, { method: "POST" });
}

export function getMatchChatUnreadCount(matchId: number) {
  return request<{ count: number }>(`/api/v1/matches/${matchId}/chat/messages/unread-count`);
}

export function verifyDeliveryMatch(id: number, data: {
  verificationMethod: string;
  otp?: string;
  proofUrl?: string;
  notes?: string;
}) {
  return request<ItemMatch>(`/api/v1/matches/${id}/verify-delivery`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function reconfirmAvailability(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/reconfirm`, { method: "POST" });
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Types
// ─────────────────────────────────────────────────────────────────────────────

export type DonorFlowType = "ALREADY_OWN" | "WILL_PURCHASE" | "SIMILAR_ITEM";

export type OfferStatus =
  | "DRAFT" | "SUBMITTED" | "AI_ELIGIBILITY_SCREENING" | "AI_COMPATIBILITY_SCREENING"
  | "COMPATIBILITY_CHECKED" | "SOFT_RESERVED_PRIMARY" | "SOFT_RESERVED_BACKUP"
  | "PENDING_DONEE_REVIEW" | "DONEE_ACCEPTED" | "DONEE_DECLINED"
  | "DONOR_RECONFIRMATION_REQUIRED" | "DONOR_RECONFIRMED" | "CONDITION_CHANGED_RESCREENING"
  | "NEEDS_INFORMATION" | "PENDING_ADMIN_APPROVAL" | "ADMIN_APPROVED" | "ADMIN_REJECTED"
  | "HANDOVER_IN_PROGRESS" | "HANDOVER_AT_RISK" | "ISSUE_WINDOW_OPEN" | "ISSUE_RAISED"
  | "COMPLETED" | "CANCELLED" | "WITHDRAWN";

export type CompatibilityIndicator =
  | "STRONG_MATCH" | "POSSIBLE_MATCH" | "SOME_SPECS_DONT_MATCH" | "NOT_ELIGIBLE";

export type CompatibilityResult =
  | "PENDING" | "COMPATIBLE" | "PARTIALLY_COMPATIBLE" | "INCOMPATIBLE" | "REJECTED";

export type OfferHandoverMethod = "PICKUP" | "DROP_OFF" | "COURIER" | "CAUSEKIND_LOGISTICS";

export type AnonymizedRequest = {
  id: number;
  title: string;
  category: string;
  quantity: number;
  urgency: string;
  city: string;
  description: string | null;
  status: string;
  createdAt: string;
  latitude: number | null;
  longitude: number | null;
  quantityRequired: number;
  quantityReserved: number;
  quantityDelivered: number;
  quantityRemaining: number;
  // Trust context — structured, non-identifying facts only
  verificationTier: string | null;
  emergency: boolean;
  imageUrl: string | null;
  householdSize: number | null;
  dependents: number | null;
  peopleAffected: number | null;
  housingType: string | null;
  numberOfEarners: number | null;
  reasonCannotBuy: string | null;
  /** True when this donee consented AND their photo passed screening. */
  doneePhotoAvailable: boolean;
  /**
   * The AI confirmed a face is clearly visible and the photo contains no
   * prohibited content. It did NOT match the face against the government ID —
   * never label this "identity verified" in the UI.
   */
  doneePhotoChecked: boolean;
  /** Relative path to our authenticated image endpoint; null when unavailable. */
  doneePhotoUrl: string | null;
};

/** Absolute URL for the donee portrait. Sent with credentials; re-authorized server-side. */
export function doneePhotoSrc(path: string): string {
  return `${BASE_URL}${path}`;
}

// ── Cancellation ─────────────────────────────────────────────────────────────

/** Mirrors the backend CancellationReason enum. */
export type CancellationReason =
  | "ITEM_NO_LONGER_AVAILABLE" | "CANNOT_ARRANGE_HANDOVER" | "SCHEDULING_PROBLEM"
  | "OTHER_PARTY_UNRESPONSIVE" | "SAFETY_CONCERN" | "CREATED_BY_MISTAKE" | "OTHER"
  | "NO_LONGER_NEEDED" | "RECEIVED_ELSEWHERE";

/** The recipient's own reasons; the donor's list ("item no longer available") made no sense to them. */
export const DONEE_CANCELLATION_REASONS: { value: CancellationReason; label: string; needsDetail: boolean }[] = [
  { value: "NO_LONGER_NEEDED", label: "I no longer need this item", needsDetail: false },
  { value: "RECEIVED_ELSEWHERE", label: "I already got this item elsewhere", needsDetail: false },
  { value: "CANNOT_ARRANGE_HANDOVER", label: "I can't collect or receive it", needsDetail: false },
  { value: "SCHEDULING_PROBLEM", label: "The handover time doesn't work for me", needsDetail: false },
  { value: "OTHER_PARTY_UNRESPONSIVE", label: "The donor isn't responding", needsDetail: false },
  { value: "SAFETY_CONCERN", label: "Safety concern", needsDetail: true },
  { value: "OTHER", label: "Other", needsDetail: true },
];

export function cancellationReasonsFor(role: "DONOR" | "DONEE" = "DONOR") {
  return role === "DONEE" ? DONEE_CANCELLATION_REASONS : CANCELLATION_REASONS;
}

export const CANCELLATION_REASONS: { value: CancellationReason; label: string; needsDetail: boolean }[] = [
  { value: "ITEM_NO_LONGER_AVAILABLE", label: "The item is no longer available", needsDetail: false },
  { value: "CANNOT_ARRANGE_HANDOVER", label: "Unable to arrange handover", needsDetail: false },
  { value: "SCHEDULING_PROBLEM", label: "Scheduling problem", needsDetail: false },
  { value: "OTHER_PARTY_UNRESPONSIVE", label: "The other party is unresponsive", needsDetail: false },
  { value: "SAFETY_CONCERN", label: "Safety concern", needsDetail: true },
  { value: "CREATED_BY_MISTAKE", label: "Created by mistake", needsDetail: false },
  { value: "OTHER", label: "Other", needsDetail: true },
];

/**
 * What the signed-in participant may do to this entity right now.
 *
 * The server is authoritative — the UI renders from this rather than keeping its
 * own status list. The previous hardcoded list claimed to mirror the backend and
 * didn't: it hid withdrawal for three statuses the API accepted, and showed
 * nothing at all for ADMIN_APPROVED, which is how a donor ended up with no exit.
 */
export type CancellationOption = {
  allowed: boolean;
  outcome: "DELETE" | "WITHDRAW" | "CANCEL" | "HIDE" | "DISPUTE" | "NONE";
  actionLabel: string | null;
  requiresReason: boolean;
  /** A counterpart has already committed — warn before proceeding. */
  late: boolean;
  warning: string | null;
  blockedReason: string | null;
  /** Stable codes beside the English above (backend CancellationCopy); absent from older backends.
   *  Render through useCancellationCopy(), never by matching the English. */
  labelCode?: string | null;
  warningCode?: string | null;
  blockedReasonCode?: string | null;
};

export function getOfferCancellationOptions(offerId: number) {
  return request<CancellationOption>(`/api/v1/offers/${offerId}/cancellation-options`);
}

/** Role and resulting status are both decided server-side from ownership + policy. */
export function cancelOffer(offerId: number, reason: CancellationReason | null, details?: string) {
  return request<CancellationOption>(`/api/v1/offers/${offerId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason, details: details ?? null }),
  });
}

/**
 * Re-run the AI need assessment for a request still awaiting review (ADMIN).
 * Re-evaluates every current gate and may auto-approve through the normal path —
 * it never sets a status directly, so a request that genuinely needs review stays
 * in the queue with a fresh, accurate blocker.
 */
export type ReassessmentResponse = {
  requestId: number;
  /** QUEUED = a fresh run started. ALREADY_RUNNING = one was in flight; no duplicate queued. */
  status: "QUEUED" | "ALREADY_RUNNING";
  message: string;
};

export function reassessItemRequest(id: number) {
  return request<ReassessmentResponse>(`/api/v1/admin/item-requests/${id}/reassess`, { method: "POST" });
}

/**
 * Remove a WITHDRAWN request from my dashboard. Soft hide — the row, its status
 * history, offers and matches all survive for admins and auditing; only the
 * donee's own view changes. The backend enforces both ownership and the
 * CANCELLED-only rule.
 */
export function hideWithdrawnRequest(id: number) {
  return request<void>(`/api/v1/item-requests/${id}/hide`, { method: "POST" });
}

/** Allow or withdraw showing my screened photo to donors. Revocable at any time. */
export function setDoneePhotoConsent(requestId: number, consent: boolean) {
  return request<void>(`/api/v1/item-requests/${requestId}/donee-photo-consent?consent=${consent}`, {
    method: "POST",
  });
}

export type QuantityAllocation = {
  requestId: number;
  quantityRequired: number;
  quantityOffered: number;
  quantityReserved: number;
  quantityDelivered: number;
  quantityCancelled: number;
  quantityRemaining: number;
};

export type OfferItemDetails = {
  id: number;
  brand: string | null;
  model: string | null;
  approximateAge: string | null;
  condition: string | null;
  workingStatus: string | null;
  knownDefects: string | null;
  accessoriesIncluded: string | null;
  dimensions: string | null;
  approximateWeight: string | null;
  quantity: number;
  subcategory: string | null;
  specNotes: string | null;
  pickupCity: string | null;
  pickupPincode: string | null;
  pickupLocality: string | null;
  latitude: number | null;
  longitude: number | null;
  donorDropOffAvailable: boolean;
  maxTravelDistanceKm: number | null;
  deliveryCostBornBy: string | null;
  preferredHandoverDate: string | null;
  offerValidUntil: string | null;
};

export type OfferMediaItem = {
  id: number;
  mediaUrl: string;
  mediaType: "IMAGE" | "VIDEO";
  isPrimary: boolean;
  sortOrder: number;
};

export type DonationOffer = {
  id: number;
  flowType: DonorFlowType;
  status: OfferStatus;
  compatibilityResult: CompatibilityResult | null;
  compatibilityIndicator: CompatibilityIndicator | null;
  matchScore: number | null;
  /** Raw, exactly as an admin typed it. Admin/support surfaces only. */
  rejectionReason: string | null;
  /**
   * What a donor or donee should be shown — falls back to
   * "No detailed reason was provided." when the stored value is meaningless.
   * Use this on every user-facing screen; an admin once typed "." and the
   * dashboard rendered "Reason: .".
   */
  displayRejectionReason: string | null;
  declarationsAccepted: boolean;
  submittedAt: string | null;
  createdAt: string;
  /** When the offer reached a terminal status — the date on the Closed card. */
  closedAt: string | null;
  /** The donor archived this finished offer off their own dashboard. */
  hiddenByDonor: boolean;
  /**
   * Which side of the transaction the caller is on, computed server-side from
   * participation. Null/ADMIN means "not a participant" — never fall back to DONOR.
   */
  viewerRole: "DONOR" | "DONEE" | "ADMIN" | null;
  requestId: number;
  requestTitle: string;
  requestCategory: string;
  requestQuantity: number;
  requestCity: string;
  requestUrgency: string;
  itemDetails: OfferItemDetails | null;
  media: OfferMediaItem[];
  reservationType: "PRIMARY" | "BACKUP" | null;
  donorName: string;
  doneeName: string;
  donorPhone: string | null;
  doneePhone: string | null;
  donorAllowsDoneeCall: boolean;
  // Full AI screening detail — only populated on admin endpoints (adminGetAllOffers /
  // adminGetOfferById / adminActionOffer / adminRetryOfferScreening); null elsewhere.
  assessment: OfferAssessmentDetails | null;
  /**
   * What the donor promised to buy, on a WILL_PURCHASE (Flow B) offer.
   *
   * Null on every other flow, and null on a Flow B offer whose donor has not
   * reached the purchase-plan step yet — so a reader must handle null even when
   * `flowType === "WILL_PURCHASE"`.
   */
  purchaseCommitment: PurchaseCommitmentDetails | null;
  /**
   * How many the donee confirmed receiving at the handover; null until they have.
   * This is what counts toward the request — `itemDetails.quantity` is only what
   * was offered — so anything listing deliveries beside a total must use it.
   */
  receivedQuantity: number | null;
  /** ISO timestamp when the 48-hour issue reporting window closes, or null if not yet dual-confirmed. */
  windowExpiresAt?: string | null;
  redonationNotice?: RedonationNotice | null;
  /** A closed purchase's delivery for both histories; null for other flows. */
  deliverySummary?: DeliverySummary | null;
};

/** Where a post-delivery issue stands. */
export type IssueStatus = "OPEN" | "AWAITING_DONEE_INFO" | "PACKAGE_FOUND" | "DONOR_REDONATING" | "REPLACEMENT_IN_PROGRESS"
  | "LATE_ARRIVAL_REPORTED" | "RESOLVED" | "CLOSED"
  /** Admin-only label; participants receive CLOSED. */
  | "DISPUTED";
export type ReturnPickupStatus = "NOT_NEEDED" | "SCHEDULED" | "PICKED_UP";
export type DeliveryOutcome = "ALL" | "PARTIAL" | "DAMAGED" | "NOT_ARRIVED";
export type DeliverySummary = {
  pledged: number | null;
  received: number | null;
  /** Units that didn't arrive and went to an issue (partial delivery). */
  shortfall: number | null;
  /** Units that arrived later through a replacement or redelivery. */
  redelivered: number | null;
  issueStatus: IssueStatus | null;
  outcome: DeliveryOutcome | null;
  /** A damage report: read as "usable items received · reported damaged". */
  damageReport?: boolean;
  arrived?: number | null;
  minorDamage?: number | null;
  unusable?: number | null;
  missing?: number | null;
  returnPickupStatus?: ReturnPickupStatus | null;
  /** "Nothing arrived" still open as such (not turned into partial or damage). */
  nonDelivery?: boolean;
  /** The donor can download the non-delivery confirmation our team generated. */
  confirmationAvailable?: boolean;
  /** The recipient can still report that the package arrived after the issue closed. */
  lateArrivalOpen?: boolean;
  arrivedAfterClosure?: boolean;
};

/**
 * A donor's Flow B purchase promise, as the server sends it.
 *
 * `purchaseTimeline` is the BAND the wizard wrote (`WITHIN_3_DAYS` /
 * `WITHIN_7_DAYS` / `WITHIN_14_DAYS`), not a date — the real deadline is
 * computed at donee acceptance and does not exist yet. Render it as a duration
 * ("within 7 days"), never as a deadline. `purchaseTimelineLabel()` in
 * `offerModel.ts` does that translation.
 */
export type PurchaseCommitmentDetails = {
  id: number;
  itemName: string;
  proposedBrand: string | null;
  proposedModel: string | null;
  /** Serialized from a BigDecimal, so it arrives as a number. */
  estimatedCost: number | null;
  purchaseTimeline: string;
  purchaseStatus: PurchaseStatus | null;
  intendedStore: string | null;
  notes: string | null;
  createdAt: string;
  /** Null on legacy commitments made before the 2026-10 rebuild. */
  fulfilmentMethod: PurchaseFulfilmentMethod | null;
  productUrl: string | null;
  /** Set at donee acceptance; null before. */
  purchaseDeadline: string | null;
  acceptedAt: string | null;
  /** Buy and hand over: where the donor buys. Null for direct delivery and older offers. */
  purchaseChannel?: PurchaseChannel | null;
  /** What was actually bought, once recorded. The price is never sent here (the donee sees this). */
  actualItemName?: string | null;
  actualBrand?: string | null;
  actualModel?: string | null;
  purchasedQuantity?: number | null;
  purchasedOn?: string | null;
  purchaseNotes?: string | null;
};

export type PurchaseFulfilmentMethod = "BUY_AND_HAND_OVER" | "DIRECT_DELIVERY";
export type PurchaseChannel = "ONLINE" | "OFFLINE";

export type PurchaseStatus =
  | "INTENT_DECLARED" | "READY_TO_BUY" | "ORDER_PLACED" | "PROOF_UPLOADED" | "READY_FOR_HANDOVER"
  | "SHIPPED" | "AWAITING_RECEIPT" | "PARTIALLY_RECEIVED" | "RECEIPT_CONFIRMED" | "ISSUE_RAISED"
  | "CANCELLED" | "EXPIRED" | "DELIVERED";

/**
 * GET /api/v1/offers/{id}/purchase — role-filtered on the server. `address` is
 * only present for the donee, an admin, or the donor after consent;
 * `orderReference` never reaches the donee. Evidence URLs expire in 10 minutes.
 */
export type PurchaseView = {
  offerId: number;
  offerStatus?: string | null;
  method: PurchaseFulfilmentMethod | null;
  status: PurchaseStatus | null;
  readyToBuy: boolean;
  acceptedAt: string | null;
  deadline: string | null;
  acceptedQuantity: number | null;
  orderedAt: string | null;
  orderedQuantity: number | null;
  receivedQuantity: number | null;
  expectedDeliveryAt: string | null;
  trackingUrl: string | null;
  trackingReference: string | null;
  address: {
    address: string; contactName: string | null; contactPhone: string | null;
    /** Optional map pin the recipient dropped; null when they skipped it. */
    latitude: number | null; longitude: number | null;
    consentVersion: string; consentedAt: string;
  } | null;
  retailer: string | null;
  orderReference: string | null;
  evidence: {
    id: number; type: PurchaseProofType; url: string; uploadedAt: string;
    screeningAvailable: boolean | null; prohibited: boolean | null;
    /** Who uploaded it; the recipient never receives order confirmations or receipts. */
    uploadedByRole: "DONOR" | "DONEE";
  }[];
  extensionRequestedUntil: string | null;
  extensionDecidedAt: string | null;
  issueWindowExpiresAt: string | null;
  version: number | null;
  /** Set while a reported delivery waits for the recipient; cleared once they respond. */
  deliveryReportedAt: string | null;
  deliveryReminderSentAt: string | null;
  /** The recipient didn't respond in time and support is reviewing the delivery. */
  deliveryEscalatedAt: string | null;
  receivedCondition: string | null;
  /** Support recorded receipt from the evidence (the recipient didn't respond). */
  receiptRecordedBySupport: boolean;
  issues: PurchaseIssueView[];
  /** Why our team sent the item photo back; the donor (and admins) only. Cleared by a new upload. */
  proofRejectionReason?: string | null;
  /** The plan and what was actually bought, side by side. */
  details?: PurchaseDetailsView | null;
  /** The recipient's answer to "what arrived?". */
  deliveryOutcome?: DeliveryOutcome | null;
  /** Last time the donor said the order shows delivered (one nudge per 24 hours). */
  deliveredNoticeAt?: string | null;
  /** The most the recipient can confirm: min(ordered, what the request still needs). */
  receivableMax?: number | null;
  /** Set once the purchase is closed for both sides. */
  completedAt?: string | null;
  /** The recipient's damage videos; playbackUrl only once screened and approved. */
  damageVideos?: { id: number; status: OfferVideoStatusName; playbackUrl: string | null }[];
  /** The recipient may add damage photos or video now (reporting, or asked for more). */
  evidenceOpen?: boolean;
  /** "Not received yet" soft state (48 hours) and when we asked again. */
  notReceivedYetAt?: string | null;
  notReceivedPromptSentAt?: string | null;
  /** The donor's delivery proof is in, so "Confirm nothing arrived" is available. */
  nothingArrivedConfirmable?: boolean;
  /** No proof, 3 days past the latest expected date: "Not arrived — no update from donor". */
  noUpdateOptionOpen?: boolean;
  /** The recipient may report items that arrived after the issue closed. */
  lateArrivalOpen?: boolean;
};

/**
 * Planned vs actually bought. `actualPrice`, `reviewOutcome` and `reviewedAt`
 * reach the donor and our team only (null for the recipient).
 */
export type PurchaseDetailsView = {
  channel: PurchaseChannel | null;
  plannedItem: string | null; plannedBrand: string | null; plannedModel: string | null;
  estimatedCost: number | null; productUrl: string | null; intendedStore: string | null;
  planNotes: string | null; purchaseTimeline: string | null;
  actualItemName: string | null; actualBrand: string | null; actualModel: string | null;
  actualPrice: number | null; purchasedQuantity: number | null; purchasedOn: string | null;
  purchaseNotes: string | null;
  /** APPROVED, INFO_REQUIRED or REJECTED — our team's last decision on the evidence. */
  reviewOutcome: "APPROVED" | "INFO_REQUIRED" | "REJECTED" | null;
  reviewedAt: string | null;
};

export type PurchaseIssueView = {
  id: number; type: string; description: string; affectedQuantity: number | null;
  reportedByRole: "DONOR" | "DONEE"; createdAt: string;
  response: string | null; respondedAt: string | null;
  resolution: string | null; resolvedAt: string | null;
  /** Support's open question; each side gets only the one put to it (support sees all). */
  infoRequest?: string | null; infoAudience?: PurchaseInfoAudience | null; infoRequestedAt?: string | null;
  /** Each side's answer; a participant sees only their own. */
  infoReplyDonor?: string | null; infoReplyDonee?: string | null; infoRepliedAt?: string | null;
  status?: IssueStatus | null; shortfallQuantity?: number | null; redeliveredQuantity?: number | null;
  /** Damage breakdown; good = arrived - minorDamage - unusable. */
  arrivedQuantity?: number | null; minorDamageQuantity?: number | null; unusableQuantity?: number | null;
  missingQuantity?: number | null; reclassifiedQuantity?: number | null; damageVerified?: boolean;
  returnPickupStatus?: ReturnPickupStatus | null;
  /** The pickup details; the recipient and our team only. */
  returnPickupNote?: string | null;
  declaredAt?: string | null; nonDelivery?: boolean;
  /** Donor and our team only: the non-delivery confirmation is ready to download. */
  confirmationGeneratedAt?: string | null;
  lateArrivalQuantity?: number | null; lateArrivalCondition?: "GOOD" | "DAMAGED" | null; lateArrivalReportedAt?: string | null;
};
export type PurchaseInfoAudience = "DONOR" | "DONEE" | "BOTH";

/** Donor uploads ITEM_PHOTO..DELIVERY_PROOF; the recipient uploads RECEIVED_PHOTO and ISSUE_EVIDENCE. */
export type PurchaseProofType = "ITEM_PHOTO" | "ORDER_CONFIRMATION" | "RECEIPT" | "DELIVERY_PROOF" | "RECEIVED_PHOTO" | "ISSUE_EVIDENCE" | "DAMAGE_PHOTO";
export type PurchaseReceiptCondition = "GOOD" | "PARTIAL" | "DAMAGED" | "WRONG_ITEM";
export type PurchaseIssueType = "ITEM_NOT_RECEIVED" | "ITEM_DAMAGED" | "WRONG_ITEM" | "QUANTITY_MISMATCH" | "OTHER";
export const PURCHASE_CONSENT_VERSION = "purchase-delivery-v1";

export type OfferAssessmentDetails = {
  modelVersion: string | null;
  eligibilityResult: string | null;
  fraudRisk: string | null;
  categoryMatch: boolean;
  quantityMatch: boolean;
  conditionMatch: boolean;
  distanceWithinRange: boolean;
  specMatchNotes: string | null;
  safetyWarnings: string | null;
  missingInfoFlags: string | null;
  recommendation: string | null;
  evidenceNotes: string | null;
  detectedLabels: string | null;
  moderationLabels: string | null;
  createdAt: string;
};

export type CompatibilityCheck = {
  indicator: CompatibilityIndicator;
  categoryMatch: boolean;
  quantityMatch: boolean;
  conditionOk: boolean;
  explanation: string;
};

export type HandoverConfirmationSummary = {
  otpVerified: boolean;
  donorConfirmedQty: number | null;
  donorConfirmedAt: string | null;
  doneeConfirmedQty: number | null;
  doneeConfirmedAt: string | null;
  doneeConditionRating: string | null;
};

export type HandoverRecord = {
  id: number;
  offerId: number;
  method: OfferHandoverMethod | null;
  scheduledDateTime: string | null;
  locationAddress: string | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  transportArrangedBy: string | null;
  transportCostBornBy: string | null;
  rescheduleCount: number;
  atRisk: boolean;
  courierName: string | null;
  trackingNumber: string | null;
  createdAt: string;
  /** Where a courier delivers; null from a backend that predates it. */
  delivery: DeliveryAddress | null;
  confirmation: HandoverConfirmationSummary | null;
};

/**
 * A courier delivery's destination, supplied by the recipient for one handover.
 * `needed` is true when the handover method sends the item to them; a
 * `requestedAt` later than `submittedAt` means the donor asked them to check it.
 */
export type DeliveryAddress = {
  needed: boolean;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  contactName: string | null;
  contactPhone: string | null;
  requestedAt: string | null;
  submittedAt: string | null;
};

export type DeliveryAddressInput = {
  address: string;
  latitude?: number;
  longitude?: number;
  contactName: string;
  contactPhone: string;
};

/** A pre-fill from the recipient's own profile — every field may be missing. */
export type DeliveryAddressSuggestion = {
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  contactName: string | null;
  contactPhone: string | null;
};

export function requestOfferDeliveryAddress(offerId: number) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/delivery-address/request`, { method: "POST" });
}

export function submitOfferDeliveryAddress(offerId: number, data: DeliveryAddressInput) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/delivery-address`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function getOfferDeliveryAddressSuggestion(offerId: number) {
  return request<DeliveryAddressSuggestion>(`/api/v1/offers/${offerId}/handover/delivery-address/suggestion`);
}

export function requestMatchDeliveryAddress(matchId: number) {
  return request<ItemMatch>(`/api/v1/matches/${matchId}/handover/delivery-address/request`, { method: "POST" });
}

export function submitMatchDeliveryAddress(matchId: number, data: DeliveryAddressInput) {
  return request<ItemMatch>(`/api/v1/matches/${matchId}/handover/delivery-address`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function getMatchDeliveryAddressSuggestion(matchId: number) {
  return request<DeliveryAddressSuggestion>(`/api/v1/matches/${matchId}/handover/delivery-address/suggestion`);
}

export function updateMatchCourier(matchId: number, data: { courierName: string; trackingNumber?: string }) {
  return request<ItemMatch>(`/api/v1/matches/${matchId}/handover/courier`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function updateOfferCourier(offerId: number, data: { courierName: string; trackingNumber?: string }) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/courier`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export type Certificate = {
  id: number;
  offerId: number | null;
  matchId: number | null;
  certificateNumber: string;
  donorName: string;
  category: string;
  /** NGO drive certificates: the item condition, separate from the category. */
  condition?: string | null;
  /** NGO drive certificates only: the receiving NGO's name. */
  ngoName?: string | null;
  /** NGO drive certificates only: the drive's title. */
  driveTitle?: string | null;
  /** NGO drive certificates: the item given ("Blankets"). */
  itemName?: string | null;
  /** Drive certificates only: readable unit, e.g. "pieces". */
  quantityUnit?: string | null;
  quantityDelivered: number;
  handoverDate: string;
  qrCodeUrl: string | null;
  pdfUrl: string | null;
  issuedAt: string;
  /**
   * Which kind of donation this certificate is for.
   *
   * Money donations carry their certificate number on the donation row rather
   * than in `donation_certificates`, so the public verify endpoint looks in both
   * places and reports which it found.
   *
   * Optional because certificates issued before this field existed do not carry
   * it — absent means in-kind.
   */
  type?: "IN_KIND" | "MONEY";
};

export type ChatMessage = {
  id: number;
  threadId: number;
  senderId: number;
  senderName: string;
  /** Only for admins and on your own messages: a donor's email never reaches the donee. */
  senderEmail: string | null;
  /** DONOR / DONEE / ADMIN, for labels without contact details. */
  senderRole?: "DONOR" | "DONEE" | "ADMIN";
  mine?: boolean;
  content: string;
  /** SYSTEM and DELIVERY_UPDATE are posted by the platform (e.g. "Donor marked as delivered"). */
  messageType: "TEXT" | "SYSTEM" | "QUESTION" | "ADMIN_NOTE" | "DELIVERY_UPDATE";
  recipientTarget: "DONOR" | "DONEE" | "BOTH" | null;
  readAt: string | null;
  sentAt: string;
};

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Stage 1: Anonymized request
// ─────────────────────────────────────────────────────────────────────────────

export function getAnonymizedRequest(requestId: number) {
  return request<AnonymizedRequest>(`/api/v1/item-requests/${requestId}/anonymized`);
}

/**
 * How far the donor is from a request (offer wizard step 1). Whole km, whether
 * it is inside the matching radius, the request's area as words, and the area's
 * centre to ~1 km. Never the donee's exact location.
 */
export type DonorDistanceCheck = {
  located: boolean;
  distanceKm: number | null;
  radiusKm: number;
  withinRadius: boolean;
  area: string | null;
  approxLatitude: number | null;
  approxLongitude: number | null;
};

export function checkDonorDistance(requestId: number, lat: number, lng: number) {
  return request<DonorDistanceCheck>(`/api/v1/item-requests/${requestId}/distance-check?lat=${lat}&lng=${lng}`);
}

export function getQuantityAllocation(requestId: number) {
  return request<QuantityAllocation>(`/api/v1/item-requests/${requestId}/quantity-allocation`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Stage 2–3: Offer creation
// ─────────────────────────────────────────────────────────────────────────────

export function getOfferAvailability(requestId: number) {
  return request<{ blocked: boolean }>(`/api/v1/offers/availability?requestId=${requestId}`);
}

export function createOfferDraft(requestId: number, flowType: DonorFlowType) {
  return request<DonationOffer>(
    `/api/v1/offers/draft?requestId=${requestId}&flowType=${flowType}`,
    { method: "POST" },
  );
}

export function updateOfferItemDetails(offerId: number, data: Partial<OfferItemDetails> & {
  knownDefects?: string; specNotes?: string; courierArrangement?: string;
}) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/item-details`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function uploadOfferMedia(offerId: number, files: File[]) {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  return fetch(`${BASE_URL}/api/v1/offers/${offerId}/media`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) {
      // A 413 never reaches a handler — nginx answers it with an empty body and
      // no CORS header, which the browser surfaces as a CORS error. Without this
      // branch the .json() below finds nothing and the donor is told "Upload
      // failed" about a request the server never received.
      if (res.status === 413) {
        throw new Error("Those photos are too large to upload. Please choose fewer, or smaller ones.");
      }
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.message ?? "Upload failed");
    }
    return res.json() as Promise<DonationOffer>;
  });
}

// ── On-the-spot handover photos (2026-10-08) ─────────────────────────────────
// After the recipient enters the code, either side takes a photo of the handover;
// one is required before either can confirm. Up to three per handover.

export type HandoverProofPhoto = {
  id: number;
  /** Short-lived presigned URL; null if it could not be issued. */
  url: string | null;
  uploaderRole: "DONOR" | "DONEE";
  uploaderName: string | null;
  device: string | null;
  takenAt: string;
};

export type HandoverProofContext = "OFFER" | "MATCH";

const proofPath = (type: HandoverProofContext, id: number) =>
  `/api/v1/${type === "OFFER" ? "offers" : "matches"}/${id}/handover/proof-photos`;

export function getHandoverProofs(type: HandoverProofContext, id: number) {
  return request<HandoverProofPhoto[]>(proofPath(type, id));
}

/** Removes the viewer's own photo; the server refuses once either side has confirmed. */
export function removeHandoverProof(type: HandoverProofContext, id: number, photoId: number) {
  return request<HandoverProofPhoto[]>(`${proofPath(type, id)}/${photoId}`, { method: "DELETE" });
}

export function uploadHandoverProof(type: HandoverProofContext, id: number, file: File, device: string) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("device", device);
  return fetch(`${BASE_URL}${proofPath(type, id)}`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) {
      if (res.status === 413) throw new Error("That photo is too large to upload. Please try again.");
      const body = await res.json().catch(() => ({}));
      throw new Error(body?.message ?? "Couldn't upload the handover photo.");
    }
    return res.json() as Promise<HandoverProofPhoto[]>;
  });
}

/** Admin Handover photo log: one row per handover that has a photo. */
export type HandoverProofLogEntry = {
  type: HandoverProofContext;
  id: number;
  itemTitle: string | null;
  requestTitle: string | null;
  donorName: string | null;
  doneeName: string | null;
  city: string | null;
  status: string | null;
  photoCount: number;
  thumbUrl: string | null;
  lastPhotoAt: string;
};

export function getHandoverProofLog(limit = 300) {
  return request<HandoverProofLogEntry[]>(`/api/v1/admin/handover-proofs?limit=${limit}`);
}

/** Everything about one donation, in sections (shape varies by type). */
export function getHandoverProofRecord(type: HandoverProofContext, id: number) {
  return request<Record<string, unknown>>(`/api/v1/admin/handover-proofs/${type}/${id}`);
}

export function deleteOfferMedia(offerId: number, mediaId: number) {
  return request<void>(`/api/v1/offers/${offerId}/media/${mediaId}`, { method: "DELETE" });
}

export function checkOfferCompatibility(offerId: number) {
  return request<CompatibilityCheck>(`/api/v1/offers/${offerId}/check-compatibility`, {
    method: "POST",
  });
}

export function submitOffer(offerId: number, declarationsAccepted: boolean) {
  return request<DonationOffer>(
    `/api/v1/offers/${offerId}/submit?declarationsAccepted=${declarationsAccepted}`,
    { method: "POST" },
  );
}

// ── Optional item video ───────────────────────────────────────────────────────
// Separate from the photo path on the server too: photos are synchronous
// multipart through the API, video is a presigned direct-to-S3 upload followed
// by asynchronous screening.

/** Mirrors `MediaProcessingStatus`. Everything after MODERATING_AUDIO is terminal. */
export type OfferVideoStatusName =
  | "UPLOADING"
  | "QUARANTINED"
  | "VALIDATING"
  | "TRANSCODING"
  | "MALWARE_SCANNING"
  | "MODERATING_VISUAL"
  | "MODERATING_AUDIO"
  | "REVIEW_REQUIRED"
  | "APPROVED"
  | "REJECTED"
  | "FAILED";

/** The four states screening can come to rest in. QUARANTINED is deliberately
 *  NOT one of them: it is the pipeline entry state ("bytes confirmed, nothing
 *  has read them yet") and is what finalize returns on every successful upload.
 *  Listing it here stopped the client polling the moment an upload succeeded, so
 *  it never learned the outcome — and the status line rendered that same state
 *  as a refusal, reporting every accepted video to the donor as rejected.
 *  REVIEW_REQUIRED is a normal outcome here, not a failure — a human looks at
 *  it next. */
export const OFFER_VIDEO_TERMINAL: readonly OfferVideoStatusName[] = [
  "REVIEW_REQUIRED", "APPROVED", "REJECTED", "FAILED",
];

export type OfferVideoCapability = {
  /** False when the deployment has no ffmpeg, or video is switched off. */
  available: boolean;
  maxBytes: number;
  maxSeconds: number;
  /**
   * Limits the browser pre-check reads before uploading. Optional so an older
   * server that does not send them skips those checks rather than having a guess
   * imposed on it — the server enforces all of this regardless, and the client
   * check is a courtesy, never the gate.
   */
  allowedContainers?: string[];
  maxWidth?: number;
  maxHeight?: number;
};

export type OfferVideoSlot = {
  mediaId: number;
  /** Presigned S3 URL. PUT the bytes here directly — NOT through `request`. */
  uploadUrl: string;
  contentType: string;
  maxBytes: number;
  expiresAt: string;
};

export type OfferVideoStatus = {
  mediaId: number;
  status: OfferVideoStatusName;
  moderationCode: string | null;
  durationMs: number | null;
  playbackUrl: string | null;
  available: boolean;
};

/** Ask before offering the control at all: the limits and the ffmpeg check are
 *  the server's, so the copy a donor reads cannot drift from the rule enforced. */
export function getOfferVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/offers/video/capability");
}

/**
 * @param contentType what the bytes will be PUT as. Omit for MP4 — the server
 *   defaults to it, so an older caller keeps working. A browser recording must
 *   pass its own type: Chrome and Firefox produce WebM, and the type is signed
 *   into the presigned PUT, so a wrong one makes S3 refuse the upload.
 */
export function createOfferVideoSlot(
  offerId: number,
  contentLength: number,
  contentType?: string,
) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(
    `/api/v1/offers/${offerId}/video/slot?contentLength=${contentLength}${type}`,
    { method: "POST" },
  );
}

export function finalizeOfferVideo(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(
    `/api/v1/offers/${offerId}/video/${mediaId}/finalize`,
    { method: "POST" },
  );
}

export function getOfferVideoStatus(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/offers/${offerId}/video/${mediaId}`);
}

/** Short-lived, and only ever issued for approved video. */
export function getOfferVideoPlayback(offerId: number, mediaId: number) {
  return request<{ url: string }>(`/api/v1/offers/${offerId}/video/${mediaId}/playback`);
}

export function deleteOfferVideo(offerId: number, mediaId: number) {
  return request<void>(`/api/v1/offers/${offerId}/video/${mediaId}`, { method: "DELETE" });
}

// ── Item video on an NGO drive offer: same contract as the donation-offer video above ──

export function getNgoDriveOfferVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/drive-offers/video/capability");
}

export function createNgoDriveOfferVideoSlot(offerId: number, contentLength: number, contentType?: string) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(
    `/api/v1/drive-offers/${offerId}/video/slot?contentLength=${contentLength}${type}`,
    { method: "POST" },
  );
}

export function finalizeNgoDriveOfferVideo(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/drive-offers/${offerId}/video/${mediaId}/finalize`, { method: "POST" });
}

export function getNgoDriveOfferVideoStatus(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/drive-offers/${offerId}/video/${mediaId}`);
}

export function getNgoDriveOfferVideoPlayback(offerId: number, mediaId: number) {
  return request<{ url: string }>(`/api/v1/drive-offers/${offerId}/video/${mediaId}/playback`);
}

export function deleteNgoDriveOfferVideo(offerId: number, mediaId: number) {
  return request<void>(`/api/v1/drive-offers/${offerId}/video/${mediaId}`, { method: "DELETE" });
}

/**
 * PUT the bytes straight at S3 using the presigned URL.
 *
 * <p>Deliberately bare `fetch`, not `request`: the presigned URL already carries
 * its own authorisation in the query string, and attaching our Authorization
 * header would make S3 reject the signature. It is also a different origin —
 * allowed by the CSP's `connect-src https://*.amazonaws.com`.
 */
// ── Item-listing video ────────────────────────────────────────────────────────
// Same six shapes as the offer routes, under the listing controller prefix.
// Kept as their own functions rather than a parameterised path builder: the two
// resources are independent, and a shared builder would make a change to one
// silently change the other.

export function getListingVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/items/video/capability");
}

/** @see createOfferVideoSlot — same contract, same optional contentType. */
export function createListingVideoSlot(
  listingId: number,
  contentLength: number,
  contentType?: string,
) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(
    `/api/v1/items/${listingId}/video/slot?contentLength=${contentLength}${type}`,
    { method: "POST" },
  );
}

export function finalizeListingVideo(listingId: number, mediaId: number) {
  return request<OfferVideoStatus>(
    `/api/v1/items/${listingId}/video/${mediaId}/finalize`,
    { method: "POST" },
  );
}

export function getListingVideoStatus(listingId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/items/${listingId}/video/${mediaId}`);
}

export function getListingVideoPlayback(listingId: number, mediaId: number) {
  return request<{ url: string }>(`/api/v1/items/${listingId}/video/${mediaId}/playback`);
}

export function deleteListingVideo(listingId: number, mediaId: number) {
  return request<void>(`/api/v1/items/${listingId}/video/${mediaId}`, { method: "DELETE" });
}

/** Waits before each repeat attempt of a video PUT. Length = number of retries. */
export const VIDEO_UPLOAD_RETRY_DELAYS_MS = [2000, 5000, 10000];

/** Thrown by a video PUT: `retryable` is a dropped connection, a timeout or a 5xx. */
class VideoUploadError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
    this.name = "VideoUploadError";
  }
}

/**
 * One PUT of the bytes, by XHR rather than fetch: fetch reports no upload
 * progress, and on a slow mobile link a 60 s clip can take minutes, so a
 * spinner with no number reads as a hang.
 *
 * <p>No overall timeout on purpose: a slow upload that keeps sending is fine.
 * A stalled one (no bytes for 60 s) is aborted and counts as retryable.
 */
function putVideoOnce(slot: OfferVideoSlot, file: Blob, onProgress?: (fraction: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const STALL_MS = 60_000;
    const armStall = () => {
      clearTimeout(stallTimer);
      stallTimer = setTimeout(() => xhr.abort(), STALL_MS);
    };
    xhr.open("PUT", slot.uploadUrl);
    xhr.setRequestHeader("Content-Type", slot.contentType);
    xhr.upload.onprogress = e => {
      armStall();
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      clearTimeout(stallTimer);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new VideoUploadError(`Video upload failed (${xhr.status})`, xhr.status >= 500));
    };
    const fail = () => {
      clearTimeout(stallTimer);
      reject(new VideoUploadError("The connection dropped while uploading the video.", true));
    };
    xhr.onerror = fail;
    xhr.onabort = fail;
    armStall();
    xhr.send(file);
  });
}

/**
 * PUTs the video to its presigned URL, retrying a dropped connection.
 *
 * <p>Repeating the PUT is safe: it overwrites the same S3 key, and nothing is
 * finalized until it succeeds. A 4xx (expired URL, wrong type) is not retried.
 * While the browser says it is offline, the next attempt waits for it to come
 * back instead of burning a retry on a request that cannot leave the device.
 */
export async function uploadOfferVideoBytes(
  slot: OfferVideoSlot,
  file: Blob,
  onProgress?: (fraction: number) => void,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      await putVideoOnce(slot, file, onProgress);
      onProgress?.(1);
      return;
    } catch (err) {
      const retryable = err instanceof VideoUploadError && err.retryable;
      if (!retryable || attempt >= VIDEO_UPLOAD_RETRY_DELAYS_MS.length) {
        throw retryable
          ? new Error("We couldn't upload the video on this connection. Please try again when the signal is better.")
          : err;
      }
      await waitForOnline();
      await new Promise(r => setTimeout(r, VIDEO_UPLOAD_RETRY_DELAYS_MS[attempt]));
      onProgress?.(0);
    }
  }
}

/** Resolves at once when online (or outside a browser); otherwise when the `online` event fires. */
function waitForOnline(): Promise<void> {
  if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve();
  return new Promise(resolve => window.addEventListener("online", () => resolve(), { once: true }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Donor read/manage
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @param includeArchived only for an explicit "Archived" filter. The default list
 *   never silently reinstates an offer the donor removed from their dashboard.
 */
export function getMyDonationOffers(includeArchived = false) {
  return request<DonationOffer[]>(
    `/api/v1/offers/mine${includeArchived ? "?includeArchived=true" : ""}`,
    { silent401: true },
  );
}

/**
 * Remove a closed offer from the donor's dashboard. A soft hide: the record, its
 * status, rejection reason, AI assessments, history and audit trail all stay, and
 * admins, support and the donee are unaffected. Reversible via {@link unhideOffer}.
 */

export function dismissOfferRedonation(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/dismiss-redonation`, { method: "POST" });
}

export function hideOffer(offerId: number) {
  return request<CancellationOption>(`/api/v1/offers/${offerId}/hide`, { method: "POST" });
}

export function unhideOffer(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/unhide`, { method: "POST" });
}

export function getDonationOffer(offerId: number) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}`);
}

export function reconfirmOfferAvailability(offerId: number) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/reconfirm`, { method: "POST" });
}

export function withdrawOffer(offerId: number, reason?: string) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/withdraw`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Donee review (Stage 6)
// ─────────────────────────────────────────────────────────────────────────────

export function getOffersForMyRequests() {
  return request<DonationOffer[]>("/api/v1/offers/for-my-requests", { silent401: true });
}

export function doneeReviewOffer(
  offerId: number,
  action: "ACCEPT" | "DECLINE" | "ASK_QUESTION" | "REPORT" | "REQUEST_INFO",
  declineReason?: string,
  message?: string,
) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/donee-review`, {
    method: "POST",
    body: JSON.stringify({ action, declineReason, message }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Flow B (purchase intent)
// ─────────────────────────────────────────────────────────────────────────────

export function saveFlowBCommitment(offerId: number, data: {
  itemName: string; proposedBrand?: string; proposedModel?: string;
  estimatedCost?: number; purchaseTimeline: string; intendedStore?: string; notes?: string;
  fulfilmentMethod: PurchaseFulfilmentMethod; productUrl?: string;
}) {
  return request<object>(`/api/v1/offers/${offerId}/flow-b/commitment`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ── Purchase lifecycle (2026-10 rebuild) ────────────────────────────────────
// Participant actions on /api/v1/offers/{id}/purchase; the server checks the
// actor, method and stage on every call, so the UI only decides what to show.

/** "Fill from link": suggestions read from a product page. Nothing is saved. */
export type ProductLinkPreview = {
  found: boolean; productName: string | null; brand: string | null; model: string | null;
  priceInr: number | null; retailer: string | null; source: "page" | "ai" | "page+ai" | "none";
};

export function previewProductLink(url: string) {
  return request<ProductLinkPreview>(`/api/v1/purchase/product-preview`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}

export function getPurchase(offerId: number) {
  return request<PurchaseView>(`/api/v1/offers/${offerId}/purchase`);
}

export function sharePurchaseAddress(offerId: number, address: {
  address: string; contactName?: string; contactPhone?: string; latitude?: number; longitude?: number;
}) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/delivery-address`, {
    method: "POST",
    body: JSON.stringify({ address, consent: true, consentVersion: PURCHASE_CONSENT_VERSION }),
  });
}

export function revokePurchaseAddress(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/delivery-address`, { method: "DELETE" });
}

/** `expectedDeliveryAt` is a local ISO date-time without zone (Java LocalDateTime). */
export function recordPurchaseOrder(offerId: number, data: {
  idempotencyKey: string; retailer: string; reference?: string; quantity: number;
  expectedDeliveryAt: string; prepaid: true;
  trackingUrl?: string; trackingReference?: string;
  /** Buy and hand over: what was actually bought (required there). */
  itemName?: string; brand?: string; model?: string; actualPrice?: number;
  purchasedQuantity?: number; purchasedOn?: string; notes?: string;
}) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/order`, { method: "POST", body: JSON.stringify(data) });
}

export function updatePurchaseShipment(offerId: number, data: {
  trackingUrl?: string; reference?: string; expectedDeliveryAt: string; deliveredByRetailer: boolean;
}) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/shipment`, { method: "PATCH", body: JSON.stringify(data) });
}

/**
 * `cumulativeQuantity` counts good units received so far. For DAMAGED/WRONG_ITEM it
 * may stay at the earlier count (0 if nothing usable came) and `affectedQuantity`
 * covers the problem. `note` is required when closing the remainder.
 */
export function confirmPurchaseReceipt(offerId: number, data: {
  cumulativeQuantity: number; condition: PurchaseReceiptCondition; closeRemainder: boolean;
  affectedQuantity?: number; note?: string;
  /** Damage report: 1..pledged arrived; minor + unusable is 1..arrived; note required. */
  arrivedQuantity?: number; minorDamageQuantity?: number; unusableQuantity?: number;
}) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/receipt`, { method: "POST", body: JSON.stringify(data) });
}

/** "It shows Delivered on my end": tells the recipient to confirm what arrived. */
export function notifyPurchaseDelivered(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/delivered-notice`, { method: "POST" });
}

/** The donor's delivery-date update; `expectedOn` is a yyyy-mm-dd date. */
export function updatePurchaseDeliveryDate(offerId: number, data: { kind: "DELAYED" | "EARLY"; expectedOn: string; message: string }) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/delivery-date`, { method: "POST", body: JSON.stringify(data) });
}

/**
 * "Nothing arrived", after the checklist. NOT_YET is the 48-hour soft state; CONFIRM
 * (donor proof in) and NO_UPDATE (no proof, 3 days past the expected date) are final.
 */
export function reportPurchaseNotReceived(offerId: number, data: {
  checkedNeighbours: boolean; checkedFamily: boolean; checkedTracking: boolean;
  mode: "NOT_YET" | "CONFIRM" | "NO_UPDATE"; declaration: boolean; note?: string;
}) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/not-received`, { method: "POST", body: JSON.stringify(data) });
}

/** Items that arrived after the issue closed; damaged ones need DAMAGE_PHOTO uploads first. */
export function reportPurchaseLateArrival(offerId: number, data: { quantity: number; condition: "GOOD" | "DAMAGED"; note?: string }) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/late-arrival`, { method: "POST", body: JSON.stringify(data) });
}

/** Downloads the non-delivery confirmation PDF (donor or admin), with the session cookie. */
export async function downloadNonDeliveryConfirmation(offerId: number) {
  const res = await fetch(`${BASE_URL}/api/v1/offers/${offerId}/purchase/non-delivery-confirmation`, { credentials: "include" });
  if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.message ?? "Download failed"); }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = `non-delivery-confirmation-${offerId}.pdf`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function confirmPurchaseNoIssue(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/confirm-no-issue`, { method: "POST" });
}

export function reportPurchaseIssue(offerId: number, data: { type: PurchaseIssueType; description: string; affectedQuantity?: number }) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/issues`, { method: "POST", body: JSON.stringify(data) });
}

/** The participant who didn't report the open issue gives their side (once). */
export function respondToPurchaseIssue(offerId: number, message: string) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/issues/response`, { method: "POST", body: JSON.stringify({ message }) });
}

/** Recipient evidence: a photo of what arrived, or evidence for a reported problem. Stored privately. */
export function uploadPurchaseRecipientEvidence(offerId: number, proofType: "RECEIVED_PHOTO" | "ISSUE_EVIDENCE" | "DAMAGE_PHOTO", file: File, notes?: string) {
  const formData = new FormData();
  formData.append("proofType", proofType);
  formData.append("file", file);
  if (notes) formData.append("notes", notes);
  return fetch(`${BASE_URL}/api/v1/offers/${offerId}/purchase/evidence`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.message ?? "Upload failed"); }
  });
}

export function requestPurchaseExtension(offerId: number, data: { requestedUntil: string; reason: string }) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/extension`, { method: "POST", body: JSON.stringify(data) });
}

export function decidePurchaseExtension(offerId: number, data: { approve: boolean; reason: string }) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/extension/decision`, { method: "POST", body: JSON.stringify(data) });
}

export function adminGetPurchase(offerId: number) {
  return request<PurchaseView>(`/api/v1/admin/offers/${offerId}/purchase`);
}

/** `attention` lists only purchases waiting on an admin: problems, escalated deliveries, photos to review. */
export function adminListPurchases(page = 0, attention = false) {
  return request<PurchaseView[]>(`/api/v1/admin/offers/purchases?page=${page}${attention ? "&attention=true" : ""}`);
}

/** What a buy-and-hand-over donor bought, corrected; `resubmit` sends it back to our team. */
export type PurchaseDetailsInput = {
  itemName: string; brand?: string; model?: string; actualPrice: number; purchasedQuantity: number;
  quantity: number; retailer: string; purchasedOn: string; notes?: string; resubmit: boolean;
};

export function updatePurchaseDetails(offerId: number, data: PurchaseDetailsInput) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/details`, { method: "PUT", body: JSON.stringify(data) });
}

/** APPROVE opens the handover; REQUEST_INFO asks the donor to add or correct details; REJECT asks for new evidence. */
export function adminReviewPurchaseProof(offerId: number, data: { action: "APPROVE" | "REQUEST_INFO" | "REJECT"; reason: string }) {
  return request<void>(`/api/v1/admin/offers/${offerId}/purchase/proof-review`, { method: "POST", body: JSON.stringify(data) });
}

/**
 * Support's decision on an open purchase problem. `finalQuantity` (closing, direct
 * delivery only) replaces the recipient's count; 0 cancels the donation.
 * `expectedBy` resets the delivery date on a retry; REQUEST_INFO asks `audience`.
 */
export type PurchaseResolution =
  | { action: "RETRY_DELIVERY" | "REQUEST_REMAINING_DONOR"; reason: string; expectedBy?: string }
  | { action: "CANCEL_REMAINDER" | "CLOSED_NO_ACTION"; reason: string; finalQuantity?: number }
  | { action: "REQUEST_INFO"; reason: string; audience: PurchaseInfoAudience }
  // Partial delivery: the purchase already closed; only its issue is decided here.
  | { action: "DONOR_REDONATE" | "CLOSE_REDONATION"; reason: string }
  | { action: "REDELIVERED"; reason: string; additionalQuantity: number; pickupStatus?: ReturnPickupStatus; pickupNote?: string }
  | { action: "CLOSE_UNREACHABLE"; reason: string; finalQuantity: number }
  // Damage: review first (verify or reclassify), optionally mark a replacement on its way.
  | { action: "VERIFY_DAMAGE" | "REPLACEMENT_IN_PROGRESS"; reason: string }
  | { action: "RECLASSIFY"; reason: string; additionalQuantity: number }
  // Nothing arrived.
  | { action: "PACKAGE_FOUND"; reason: string; additionalQuantity: number; minorDamageQuantity?: number; unusableQuantity?: number }
  | { action: "CLOSE_DISPUTED" | "LATE_ARRIVAL_DISMISS"; reason: string }
  | { action: "LATE_ARRIVAL_CONFIRM"; reason: string; additionalQuantity: number };

/** Our team generates the non-delivery confirmation the donor downloads from their history. */
export function adminGenerateNonDeliveryConfirmation(offerId: number, reason: string) {
  return request<void>(`/api/v1/admin/offers/${offerId}/purchase/non-delivery-confirmation`, { method: "POST", body: JSON.stringify({ reason }) });
}

/** The seller's return pickup of damaged items; `note` is what the recipient is told. */
export function adminUpdateReturnPickup(offerId: number, data: { status: ReturnPickupStatus; note: string }) {
  return request<void>(`/api/v1/admin/offers/${offerId}/purchase/return-pickup`, { method: "POST", body: JSON.stringify(data) });
}

// ── Damage video on a purchase: same six routes as every other video owner ──
export function getDamageVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/purchase/damage-video/capability");
}
export function createDamageVideoSlot(offerId: number, contentLength: number, contentType?: string) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(`/api/v1/offers/${offerId}/purchase/damage-video/slot?contentLength=${contentLength}${type}`, { method: "POST" });
}
export function finalizeDamageVideo(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/offers/${offerId}/purchase/damage-video/${mediaId}/finalize`, { method: "POST" });
}
export function getDamageVideoStatus(offerId: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/offers/${offerId}/purchase/damage-video/${mediaId}`);
}
export function getDamageVideoPlayback(offerId: number, mediaId: number) {
  return request<{ url: string }>(`/api/v1/offers/${offerId}/purchase/damage-video/${mediaId}/playback`);
}
export function deleteDamageVideo(offerId: number, mediaId: number) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/damage-video/${mediaId}`, { method: "DELETE" });
}

/** What a resolution did: units counted (REDELIVERED) and whether the cap cut them. */
export type PurchaseResolutionResult = { applied: number | null; capped: boolean; message: string | null } | null;

export function replyToPurchaseInfoRequest(offerId: number, message: string) {
  return request<void>(`/api/v1/offers/${offerId}/purchase/issues/info-reply`, { method: "POST", body: JSON.stringify({ message }) });
}

export function adminResolvePurchaseIssue(offerId: number, data: PurchaseResolution) {
  return request<PurchaseResolutionResult>(`/api/v1/admin/offers/${offerId}/purchase/resolve-issue`, { method: "POST", body: JSON.stringify(data) });
}

// ── Admin Issues section (read-only) ──────────────────────────────────────
// Every problem report and support case in one list. Keys: pdi-<id> (offer or
// purchase problem), doi-<id> (drive offer problem), case-<id> (match handover
// problem, purchase follow-up, or support case).

export type AdminIssueSource = "OFFER_HANDOVER" | "PURCHASE" | "PURCHASE_FOLLOW_UP" | "MATCH_HANDOVER" | "DRIVE_OFFER" | "SUPPORT";
export type AdminIssuePerson = { userId: number | null; name: string | null; email: string | null; role: string | null };
export type AdminIssueSummary = {
  key: string; source: AdminIssueSource; title: string | null; issueType: string | null; description: string | null;
  reportedBy: AdminIssuePerson | null; against: AdminIssuePerson | null; open: boolean;
  caseNumber: string | null; caseStatus: string | null; casePriority: string | null;
  entityType: string | null; entityId: number | null;
  createdAt: string | null; resolvedAt: string | null; lastActivityAt: string | null;
  issueStatus?: IssueStatus | null;
  /** Admin-only repeat-claim flags: "DONEE_REPEAT_CLAIMS", "DONOR_REPEAT_ISSUES". */
  flags?: string[];
};
export type AdminIssuePage = {
  items: AdminIssueSummary[]; total: number; page: number; size: number;
  openCount: number; openBySource: Partial<Record<AdminIssueSource, number>>;
};
export type AdminIssueDetail = {
  summary: AdminIssueSummary;
  affectedQuantity: number | null; response: string | null; respondedAt: string | null;
  resolution: string | null; windowExpiresAt: string | null;
  sections: { title: string; facts: { label: string; value: string }[] }[];
  /** Private files come as 10-minute links; `url` is null when one couldn't be made. */
  evidence: { label: string; url: string | null; uploadedBy: string | null; uploadedAt: string | null }[];
  supportCase: {
    id: number; caseNumber: string; subject: string | null; description: string | null; category: string | null;
    status: string | null; priority: string | null; assignedTo: string | null; dueAt: string | null;
    resolvedAt: string | null; resolutionSummary: string | null; linkedRecords: string[];
  } | null;
  timeline: { at: string | null; kind: "ISSUE" | "STATUS" | "CASE"; actor: string | null; text: string; internal: boolean }[];
  requestedQuantity?: number | null;
  sentQuantity?: number | null;
  receivedQuantity?: number | null;
  missingQuantity?: number | null;
  adminDecision?: string | null;
  donorNotificationStatus?: string | null;
  requestId?: number | null;
  /** Purchase issues only: everything needed to resolve it on one screen. */
  purchase?: AdminPurchaseCase | null;
};
/** Contact details reach admins only, through this type. */
export type AdminIssueParty = { role: "DONOR" | "DONEE"; userId: number | null; name: string | null; email: string | null; phone: string | null; city: string | null };
export type AdminIssueLink = { kind: "REQUEST" | "PRODUCT" | "TRACKING" | "ORDER_PROOF" | "DELIVERY_PROOF" | "EVIDENCE"; label: string; url: string };
export type AdminChatLine = { at: string | null; senderRole: "DONOR" | "DONEE" | "ADMIN"; senderName: string | null; type: string; text: string };
export type AdminPurchaseCase = {
  offerId: number; requestId: number | null; requestTitle: string | null;
  issueStatus: IssueStatus; deliveryOutcome: DeliveryOutcome | null; partialDelivery: boolean;
  requested: number; pledged: number | null; received: number | null; shortfall: number | null; redelivered: number | null;
  stillNeededOnRequest: number; openOnRequest: number;
  /** The most a "remaining items delivered" resolution can still count. */
  redeliveryCap: number;
  expectedDeliveryAt: string | null;
  donor: AdminIssueParty | null; donee: AdminIssueParty | null;
  links: AdminIssueLink[];
  deliveryUpdates: AdminChatLine[];
  chat: AdminChatLine[];
  steps: { at: string | null; actor: string; action: string; note: string | null }[];
  /** Damage reports only. */
  damage?: AdminDamageCase | null;
  /** "Nothing arrived" reports (and late arrivals) only. */
  nonDelivery?: AdminNonDeliveryCase | null;
  /** Admin-only, information only: never blocks anyone. */
  donorFlag?: AdminRepeatFlag | null;
  doneeFlag?: AdminRepeatFlag | null;
};
export type AdminRepeatFlag = { flagged: boolean; count: number; keys: string[]; reason: string | null };
export type AdminNonDeliveryCase = {
  checkedNeighbours: boolean; checkedFamily: boolean; checkedTracking: boolean;
  declaredAt: string | null; declarationNote: string | null; deliveryProofSubmitted: boolean; notReceivedYetAt: string | null;
  /** Still a "nothing arrived" case (not turned into partial or damage by "package found"). */
  stillNothingArrived: boolean;
  confirmationGeneratedAt: string | null; confirmationGeneratedBy: string | null;
  lateArrivalQuantity: number | null; lateArrivalCondition: "GOOD" | "DAMAGED" | null; lateArrivalNote: string | null; lateArrivalReportedAt: string | null;
};
export type AdminGalleryItem = { kind: "PHOTO" | "VIDEO"; label: string; url: string | null; status: string | null; uploadedAt: string | null };
export type AdminDamageCase = {
  arrived: number; good: number; minorDamage: number; unusable: number; missing: number; reclassified: number;
  verifiedAt: string | null; verifiedBy: string | null;
  returnPickupStatus: ReturnPickupStatus | null; returnPickupNote: string | null;
  infoRequest: string | null; infoReply: string | null;
  gallery: AdminGalleryItem[];
};

export function adminListIssues(params: { status?: "open" | "resolved" | "all"; source?: AdminIssueSource | ""; q?: string; page?: number; size?: number } = {}) {
  const qs = new URLSearchParams({ status: params.status ?? "open", page: String(params.page ?? 0), size: String(params.size ?? 25) });
  if (params.source) qs.set("source", params.source);
  if (params.q?.trim()) qs.set("q", params.q.trim());
  return request<AdminIssuePage>(`/api/v1/admin/issues?${qs.toString()}`);
}

export function adminGetIssue(key: string) {
  return request<AdminIssueDetail>(`/api/v1/admin/issues/${encodeURIComponent(key)}`);
}

/** Evidence-based fallback after escalation; the reason (≥20 chars) goes to the audit log. */
export function adminPurchaseFallbackReceipt(offerId: number, data: { quantity: number; reason: string }) {
  return request<void>(`/api/v1/admin/offers/${offerId}/purchase/fallback-receipt`, { method: "POST", body: JSON.stringify(data) });
}

export function adminProcessPurchaseDeadlines(offerId: number) {
  return request<void>(`/api/v1/admin/offers/${offerId}/purchase/process-deadlines`, { method: "POST" });
}

export interface ExtractedProofData {
  retailer?: string | null;
  orderNumber?: string | null;
  expectedDeliveryDate?: string | null;
  quantity?: number | null;
  totalAmountInr?: number | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  isDelivered?: boolean | null;
}

export interface FlowBProofUploadResponse {
  id: number;
  proofType: PurchaseProofType;
  proofUrl?: string;
  trackingNumber?: string;
  notes?: string;
  uploadedAt: string;
  extracted?: ExtractedProofData;
}

export function uploadFlowBProof(offerId: number, proofType: PurchaseProofType, file: File,
                                   trackingNumber?: string, notes?: string,
                                   extra?: { retailer?: string; orderNumber?: string; expectedDeliveryDate?: string; trackingUrl?: string }): Promise<FlowBProofUploadResponse> {
  const formData = new FormData();
  formData.append("proofType", proofType);
  if (file) formData.append("file", file);
  if (trackingNumber) formData.append("trackingNumber", trackingNumber);
  if (notes) formData.append("notes", notes);
  if (extra?.retailer) formData.append("retailer", extra.retailer);
  if (extra?.orderNumber) formData.append("orderNumber", extra.orderNumber);
  if (extra?.expectedDeliveryDate) formData.append("expectedDeliveryDate", extra.expectedDeliveryDate);
  if (extra?.trackingUrl) formData.append("trackingUrl", extra.trackingUrl);
  return fetch(`${BASE_URL}/api/v1/offers/${offerId}/flow-b/proof`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.message ?? "Upload failed"); }
    return res.json() as Promise<FlowBProofUploadResponse>;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Handover (Stages 9–11)
// ─────────────────────────────────────────────────────────────────────────────

export function getHandover(offerId: number) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover`);
}

export function scheduleHandover(offerId: number, data: {
  method: OfferHandoverMethod; scheduledDateTime: string; locationAddress?: string;
  locationLatitude?: number; locationLongitude?: number;
  transportArrangedBy?: string; transportCostBornBy?: string;
  packagingResponsibility?: string; courierName?: string; trackingNumber?: string;
}) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function rescheduleHandover(offerId: number, data: {
  scheduledDateTime: string; locationAddress?: string;
  locationLatitude?: number; locationLongitude?: number;
  rescheduleReason?: string;
}) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/reschedule`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function generateHandoverOtp(offerId: number) {
  return request<{ otp: string }>(`/api/v1/offers/${offerId}/handover/otp`, { method: "POST" });
}

export function confirmHandoverDonor(offerId: number, quantityHandedOver: number, verificationMethod?: string) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/confirm-donor`, {
    method: "POST",
    body: JSON.stringify({ quantityHandedOver, verificationMethod }),
  });
}

/** Step 2 of an offer handover: the recipient enters the donor's code (unlocks both confirmations). */
export function verifyHandoverOtp(offerId: number, otp: string) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/verify-otp`, {
    method: "POST",
    body: JSON.stringify({ otp }),
  });
}

export function confirmHandoverDonee(offerId: number, data: {
  otp?: string; quantityReceived: number;
  conditionRating?: string; conditionNotes?: string; verificationMethod?: string;
}) {
  return request<HandoverRecord>(`/api/v1/offers/${offerId}/handover/confirm-donee`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function reportPostDeliveryIssue(offerId: number, data: {
  issueType: string; description: string; windowCategory: string; evidenceUrls?: string[];
}) {
  return request<object>(`/api/v1/offers/${offerId}/handover/issues`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function reportNgoDriveOfferIssue(offerId: number, data: {
  issueType: string; description: string; windowCategory: string; evidenceUrls?: string[];
}) {
  return request<object>(`/api/v1/drive-offers/${offerId}/report-issue`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function reportMatchIssue(matchId: number, data: {
  issueType: string; description: string; windowCategory: string; evidenceUrls?: string[];
}) {
  return request<object>(`/api/v1/matches/${matchId}/handover/issues`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function confirmNoIssue(offerId: number) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/handover/confirm-no-issue`, { method: "POST" });
}

export type ReporterIssue = {
  id: number; issueType: string; description: string;
  resolvedAt: string | null; resolution: string | null; canWithdraw: boolean;
};
export function getMyReportedIssues(offerId: number) {
  return request<ReporterIssue[]>(`/api/v1/offers/${offerId}/handover/issues/mine`);
}
export function withdrawReportedIssue(offerId: number, issueId: number, reason: string | null, details: string) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/handover/issues/${issueId}/withdraw`, {
    method: "POST", body: JSON.stringify({ reason, details }),
  });
}

// ── Match cancellation ───────────────────────────────────────────────────────
// The policy has answered forMatch() since it was written; until now nothing
// executed its answer, so a match participant had no exit from any committed
// status. Same shape as the offer endpoints so the hub can use one code path.

export function getMatchCancellationOptions(matchId: number) {
  return request<CancellationOption>(`/api/v1/matches/${matchId}/cancellation-options`);
}

export function cancelMatch(matchId: number, reason: CancellationReason | null, details?: string) {
  return request<CancellationOption>(`/api/v1/matches/${matchId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason, details: details ?? null }),
  });
}

export function hideMatch(matchId: number) {
  return request<CancellationOption>(`/api/v1/matches/${matchId}/hide`, { method: "POST" });
}

export function unhideMatch(matchId: number) {
  return request<void>(`/api/v1/matches/${matchId}/unhide`, { method: "POST" });
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Certificate (Stage 12)
// ─────────────────────────────────────────────────────────────────────────────

export function getOfferCertificate(offerId: number) {
  return request<Certificate>(`/api/v1/offers/${offerId}/certificate`);
}

export function getMatchCertificate(matchId: number) {
  return request<Certificate>(`/api/v1/matches/${matchId}/certificate`);
}

export function verifyCertificate(certNumber: string) {
  return request<Certificate>(`/api/v1/certificates/${certNumber}/verify`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Chat
// ─────────────────────────────────────────────────────────────────────────────

export function getChatMessages(offerId: number) {
  return request<ChatMessage[]>(`/api/v1/offers/${offerId}/chat/messages`);
}

export function getChatMessagesSince(offerId: number, since: string) {
  return request<ChatMessage[]>(
    `/api/v1/offers/${offerId}/chat/messages/since?since=${encodeURIComponent(since)}`,
  );
}

export function sendChatMessage(
  offerId: number,
  content: string,
  messageType = "TEXT",
  recipientTarget?: "DONOR" | "DONEE" | "BOTH",
) {
  return request<ChatMessage>(`/api/v1/offers/${offerId}/chat/messages`, {
    method: "POST",
    body: JSON.stringify({ content, messageType, ...(recipientTarget ? { recipientTarget } : {}) }),
  });
}

export function setDoneeCallPermission(offerId: number, allowed: boolean) {
  return request<DonationOffer>(`/api/v1/offers/${offerId}/donee-call-permission?allowed=${allowed}`, { method: "POST" });
}

export function markChatMessagesRead(offerId: number) {
  return request<void>(`/api/v1/offers/${offerId}/chat/messages/read`, { method: "POST" });
}

export function getChatUnreadCount(offerId: number) {
  return request<{ count: number }>(`/api/v1/offers/${offerId}/chat/messages/unread-count`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Donor Flow 2 — Admin
// ─────────────────────────────────────────────────────────────────────────────

export function adminGetAllOffers(status?: string, opts?: AdminListOptions) {
  return request<DonationOffer[]>(`/api/v1/admin/offers${adminListQuery(status, opts)}`);
}

export function adminActionOffer(offerId: number, action: string, reason?: string, backupOfferId?: number) {
  return request<DonationOffer>(`/api/v1/admin/offers/${offerId}/action`, {
    method: "POST",
    body: JSON.stringify({ action, reason, backupOfferId }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin — User Journey (full per-user lifecycle timeline)
// ─────────────────────────────────────────────────────────────────────────────

export type UserSearchHit = {
  id: number;
  fullName: string;
  email: string;
  role: string | null;
  city: string | null;
  registeredAt: string | null;
};

export type JourneyEvent = {
  at: string;
  category: string;
  type: string;
  title: string;
  detail: string | null;
  entityType: string | null;
  entityId: number | null;
  actor: string | null;
};

export type UserJourney = {
  user: {
    id: number;
    fullName: string;
    email: string;
    phone: string | null;
    role: string | null;
    city: string | null;
    registeredAt: string | null;
    active: boolean;
    suspended: boolean;
    suspensionReason: string | null;
    suspendedUntil: string | null;
  };
  stats: Record<string, number>;
  events: JourneyEvent[];
};

export function adminSearchUsers(q: string) {
  return request<UserSearchHit[]>(`/api/v1/admin/users/search?q=${encodeURIComponent(q)}`);
}

export function adminGetUserJourney(userId: number) {
  return request<UserJourney>(`/api/v1/admin/users/${userId}/journey`);
}

export type StatusHistoryEntry = {
  id: number;
  entityType: string;
  entityId: number;
  fromStatus: string | null;
  toStatus: string;
  changedByEmail: string;
  note: string | null;
  changedAt: string;
};

export function adminGetOfferHistory(offerId: number) {
  return request<StatusHistoryEntry[]>(`/api/v1/admin/offers/${offerId}/history`);
}

export function adminGetOfferById(offerId: number) {
  return request<DonationOffer>(`/api/v1/admin/offers/${offerId}`);
}

export function adminRetryOfferScreening(offerId: number) {
  return request<DonationOffer>(`/api/v1/admin/offers/${offerId}/retry-screening`, { method: "POST" });
}

export function updateMatchFulfilmentStatus(id: number, status: string, note?: string) {
  return request<ItemMatch>(`/api/v1/matches/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, note: note ?? null }),
  });
}

export function confirmReceiptMatch(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}/confirm-receipt`, { method: "POST" });
}

export function analyzeItemImage(image: File): Promise<{ description: string }> {
  const formData = new FormData();
  formData.append("image", image);
  return fetch(`${BASE_URL}/api/v1/matches/analyze-image`, {
    method: "POST",
    credentials: "include",
    body: formData,
  }).then(async (res) => {
    if (!res.ok) throw new Error("Image analysis failed");
    return res.json() as Promise<{ description: string }>;
  });
}

/** A saved bell notification (V36). `id` matches the live stream's "n-<id>". */
export type SavedNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  read: boolean;
};

export function getMyNotifications() {
  return request<SavedNotification[]>("/api/v1/notifications", { silent401: true });
}

export function markNotificationRead(id: string) {
  return request<{ read: boolean }>(`/api/v1/notifications/${id.replace(/^n-/, "")}/read`, { method: "POST" });
}

export function markAllNotificationsRead() {
  return request<{ updated: number }>("/api/v1/notifications/read-all", { method: "POST" });
}

export function getMyMatches() {
  return request<ItemMatch[]>("/api/v1/matches/mine", { silent401: true });
}

export function getMatch(id: number) {
  return request<ItemMatch>(`/api/v1/matches/${id}`);
}

export function adminGetMatches(status?: string, opts?: AdminListOptions) {
  return request<ItemMatch[]>(`/api/v1/admin/matches${adminListQuery(status, opts)}`);
}

export function adminApproveMatch(id: number) {
  return request<ItemMatch>(`/api/v1/admin/matches/${id}/approve`, { method: "PATCH" });
}

export function adminRejectMatch(id: number, reason: string) {
  return request<ItemMatch>(`/api/v1/admin/matches/${id}/reject`, {
    method: "PATCH",
    body: JSON.stringify({ reason }),
  });
}


export function adminGetMatchHistory(id: number) {
  return request<StatusHistoryEntry[]>(`/api/v1/admin/matches/${id}/history`);
}

// ── User profile ──────────────────────────────────────────────────────────────

export function getMyProfile() {
  return request<UserProfile>("/api/v1/users/me");
}

export function updateLocation(latitude: number, longitude: number) {
  return request<UserProfile>("/api/v1/users/location", {
    method: "PUT",
    body: JSON.stringify({ latitude, longitude }),
  });
}

// ── Admin Donations ───────────────────────────────────────────────────────────

/** Which flow the donation came through — a campaign page, or the general Sahas trust page. */
export type DonationSource = "CAMPAIGN" | "TRUST";
/** Whether the donor had an account. GUEST only occurs with `source: "TRUST"` — campaign donations require login. */
export type DonorMode = "LOGGED_IN" | "GUEST";

export type AdminDonation = {
  id: number;
  donorName: string;
  donorEmail: string;
  campaignId: number;
  campaignTitle: string;
  amount: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  status: "INITIATED" | "COMPLETED" | "FAILED";
  createdAt: string;
  updatedAt: string;
  source: DonationSource;
  donorMode: DonorMode;
  /** Set only when `donorMode` is GUEST — there's no user row to read a name/email from. */
  guestName: string | null;
  guestEmail: string | null;
};

export type DonationStats = {
  totalTransactions: number;
  completedTransactions: number;
  failedTransactions: number;
  initiatedTransactions: number;
  uniqueDonors: number;
  totalCollected: number;
};

export function adminGetAllDonations() {
  return request<AdminDonation[]>("/api/v1/admin/donations");
}

/** Admin documents queue (2026-10-30): fundraiser donations whose documents need a person. */
export type DocumentsQueueRow = {
  id: number; fundraiser: string | null; donorName: string | null; donorEmail: string | null;
  amount: number; createdAt: string; documentsStatus: DocumentsStatus; attempts: number | null;
  capturedAtUtc: string | null; captureTimeSource: "WEBHOOK_EVENT" | "ADMIN_RECONCILED" | "LEGACY_PAYMENT_CREATED_AT" | null;
  captureObservedAtUtc: string | null; captureTimeConflict: string | null;
  certificateNumber: string | null; razorpayOrderId: string | null; razorpayPaymentId: string | null;
  /** PAN review: declared vs read off the photo by the server. */
  panDeclared: string | null; panRead: string | null; panNameRead: string | null;
  panScreenStatus: "MATCH" | "MISMATCH" | "UNREADABLE" | "ERROR" | null;
};

/** Decide a held PAN: approve → 80G receipt; otherwise certificate only. Reason required; audited; queues only. */
export function adminReviewPan(id: number, approve: boolean, reason: string) {
  return request<void>(`/api/v1/admin/donations/${id}/pan-review`, { method: "POST", body: JSON.stringify({ approve, reason }) });
}

export function adminDocumentsQueue(statuses?: DocumentsStatus[]) {
  const q = statuses?.length ? `?${statuses.map((s) => `status=${s}`).join("&")}` : "";
  return request<DocumentsQueueRow[]>(`/api/v1/admin/donations/documents${q}`);
}

/** delivered=true only for UNCERTAIN; false queues another attempt. Reason required; audited. */
export function adminReconcileDocuments(id: number, delivered: boolean, reason: string) {
  return request<void>(`/api/v1/admin/donations/${id}/documents/reconcile?delivered=${delivered}&reason=${encodeURIComponent(reason)}`, { method: "POST" });
}

/** Capture time from an authoritative provider record; capturedAt is ISO with an offset. Audited; queues only. */
export function adminReconcileCaptureTime(id: number, body: { capturedAt: string; reason: string; evidenceRef: string }) {
  return request<void>(`/api/v1/admin/donations/${id}/capture-time`, { method: "POST", body: JSON.stringify(body) });
}

export function adminGetDonationStats() {
  return request<DonationStats>("/api/v1/admin/donations/stats");
}

// ── Super Admin — full DB control ───────────────────────────────────────────────

export type SuperAdminEntity =
  | "users" | "campaigns" | "donations" | "item-requests" | "item-listings" | "matches"
  | "ngo-applications" | "ngo-profiles" | "ngo-drives" | "ngo-drive-offers" | "ngo-activities" | "ngo-profile-changes";

export type SuperAdminRow = Record<string, unknown>;

/** One day in an Overview trend series (zero-filled by the backend). */
export type SaTrendPoint = { date: string; value: number };

/**
 * Overview insights (2026-11-20). Every figure is a whole-table total; a figure
 * the backend could not compute arrives as null and must show as "unavailable",
 * never as 0.
 */
export type SuperAdminInsights = {
  generatedAt: string;
  attention: { openCases: number | null; overdueCases: number | null; openDisputes: number | null; requestsOnHold: number | null };
  adminQueues: {
    requests: number | null; listings: number | null; offers: number | null; matches: number | null;
    ngoApplications: number | null; fundraisingApplications: number | null;
  };
  activity: Record<"yesterday" | "last7Days" | "last30Days" | "overall", {
    signups: number | null; signupsByRole: Record<string, number> | null; requests: number | null; listings: number | null;
    certificatesIssued: number | null; moneyDonations: number | null; moneyReceived: number | null;
  }>;
  trends: {
    days: number;
    signups: SaTrendPoint[] | null; requests: SaTrendPoint[] | null; listings: SaTrendPoint[] | null;
    certificates: SaTrendPoint[] | null; moneyReceived: SaTrendPoint[] | null;
  };
  stuck: { matchesAtRisk: number | null; offersAtRisk: number | null; offersStuckInScreening: number | null; requestsPastVerificationDeadline: number | null };
  trust: {
    fraudFlags30d: number | null; usersSuspended: number | null; activeRestrictions: number | null;
    aiDecisionsReviewed30d: number | null; aiDecisionsOverruled30d: number | null;
  };
  mail: { sent7d: number | null; delivered7d: number | null; bounced7d: number | null; suppressedTotal: number | null };
};

export type SuperAdminOverview = {
  counts: Record<string, number>;
  roleBreakdown: Record<string, number>;
  /** Left out for staff without the Money permission. */
  totalRaised?: number;
  /** Absent on a backend older than 2026-11-20. */
  insights?: SuperAdminInsights;
};

export type SqlResult = {
  type?: "read" | "write";
  columns?: string[];
  rows?: Record<string, unknown>[];
  rowCount?: number;
  affectedRows?: number;
  error?: string;
};

export function superAdminOverview() {
  return request<SuperAdminOverview>("/api/v1/super-admin/overview");
}

export function superAdminList(entity: SuperAdminEntity, q?: string) {
  const qs = q ? `?q=${encodeURIComponent(q)}` : "";
  return request<SuperAdminRow[]>(`/api/v1/super-admin/${entity}${qs}`);
}

export function superAdminUpdate(entity: SuperAdminEntity, id: number, body: Record<string, unknown>) {
  return request<SuperAdminRow>(`/api/v1/super-admin/${entity}/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export type SuperAdminCascadeResult = { deleted: Record<string, number>; total: number };

export function superAdminDelete(entity: SuperAdminEntity, id: number, cascade = false) {
  return request<SuperAdminCascadeResult | undefined>(
    `/api/v1/super-admin/${entity}/${id}${cascade ? "?cascade=true" : ""}`,
    { method: "DELETE" }
  );
}

export function superAdminCreateUser(body: Record<string, unknown>) {
  return request<SuperAdminRow>("/api/v1/super-admin/users", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminRunSql(query: string) {
  return request<SqlResult>("/api/v1/super-admin/sql", {
    method: "POST",
    body: JSON.stringify({ query }),
  });
}

export type PostDeliveryIssue = {
  id: number;
  offerId: number | null;
  itemTitle: string | null;
  donorName: string | null;
  doneeName: string | null;
  reportedByName: string | null;
  reportedByIsDonor: boolean;
  issueType: string | null;
  description: string | null;
  windowCategory: string | null;
  windowExpiresAt: string | null;
  evidenceUrls: string[];
  adminResolution: string | null;
  resolvedAt: string | null;
  createdAt: string;
  /** A purchase delivery problem: resolved with redelivery or closing the remainder, never a bare note. */
  purchase: boolean;
  affectedQuantity: number | null;
  counterpartyResponse: string | null;
};

export function superAdminListDisputes(status: "open" | "resolved" | "all") {
  return request<PostDeliveryIssue[]>(`/api/v1/super-admin/disputes?status=${status}`);
}

export function superAdminResolveDispute(id: number, resolution: string) {
  return request<PostDeliveryIssue>(`/api/v1/super-admin/disputes/${id}/resolve`, {
    method: "POST",
    body: JSON.stringify({ resolution }),
  });
}

// ── Admin permissions (super-admin grants/revokes per ADMIN) ────────────────

export type AdminCapabilityMap = Record<string, boolean>;

export type AdminAccount = {
  id: number;
  fullName: string;
  email: string;
  role: string;
  active: boolean;
  permissions: AdminCapabilityMap;
  /** Per capability: NONE, VIEW (open and read only) or EDIT. */
  levels?: AdminLevelMap;
};

export type AdminAccessLevel = "NONE" | "VIEW" | "EDIT";
export type AdminLevelMap = Record<string, AdminAccessLevel>;

/** The signed-in admin's own level per capability (super admins: all EDIT). */
export function adminGetMyLevels() {
  return request<AdminLevelMap>("/api/v1/admin/self/levels");
}

/** User Access: set some capabilities to NONE, VIEW or EDIT; returns the full level map. */
export function superAdminSetAdminLevels(adminId: number, changes: AdminLevelMap) {
  return request<AdminLevelMap>(`/api/v1/super-admin/admins/${adminId}/levels`, {
    method: "PUT",
    body: JSON.stringify(changes),
  });
}

/** The signed-in admin's own effective permissions — used to hide tabs they
 * don't have access to rather than just 403ing when clicked. */
export function adminGetMyPermissions() {
  return request<AdminCapabilityMap>("/api/v1/admin/self/permissions");
}

export function superAdminListAdmins() {
  return request<AdminAccount[]>("/api/v1/super-admin/admins");
}

export function superAdminGetAdminPermissions(adminId: number) {
  return request<AdminCapabilityMap>(`/api/v1/super-admin/admins/${adminId}/permissions`);
}

export function superAdminSetAdminPermissions(adminId: number, changes: AdminCapabilityMap) {
  return request<AdminCapabilityMap>(`/api/v1/super-admin/admins/${adminId}/permissions`, {
    method: "PUT",
    body: JSON.stringify(changes),
  });
}

/** User Access: create a staff login (an ADMIN that starts with no access). */
export function superAdminCreateStaff(body: { fullName: string; email: string; phone: string; password: string }) {
  return request<AdminAccount>("/api/v1/super-admin/admins", { method: "POST", body: JSON.stringify(body) });
}

export function superAdminResetStaffPassword(adminId: number, password: string) {
  return request<void>(`/api/v1/super-admin/admins/${adminId}/password`, { method: "POST", body: JSON.stringify({ password }) });
}

export function superAdminSetStaffActive(adminId: number, active: boolean) {
  return request<void>(`/api/v1/super-admin/admins/${adminId}/${active ? "enable" : "disable"}`, { method: "POST" });
}

// ── Calling CRM ──────────────────────────────────────────────────────────────

export type CrmRole = "DONOR" | "DONEE" | "NGO_PARTNER";

export type CrmCallPurpose = "SUPPORT" | "ONBOARDING" | "FUNDRAISING" | "REGISTRATION";

export type CrmContact = {
  userId: number;
  fullName: string;
  role: CrmRole;
  city: string | null;
  phone: string | null;
  email: string | null;
  registeredAt: string;
  hasRequest: boolean;
  ownerUserId: number | null;
  ownerName: string | null;
  assignedCallerId: number | null;
  assignedCallerName: string | null;
  doNotCall: boolean;
  doNotCallReason: string | null;
  identityReview: boolean;
  lastCallOutcome: string | null;
  lastCallAt: string | null;
  lastCallerName: string | null;
  nextFollowUpAt: string | null;
  source: "whatsapp" | "website";
};

export type CrmLead = {
  key: string; cameAt: string; name: string | null; phone: string | null; email: string | null; city: string | null;
  source: CrmContact["source"]; role: CrmRole | null; kind: "ACCOUNT" | "GUEST" | "CHAT";
  hasRequest: boolean; doNotCall: boolean; nextFollowUpAt: string | null;
  lastCallOutcome: string | null; lastCallAt: string | null; assignedCallerName: string | null; stage: string;
};

export type CrmLeadPage = {
  items: CrmLead[]; page: number; totalPages: number;
  counts: { total: number; donors: number; donees: number; ngos: number; guests: number; chats: number };
  bySource: Record<string, number>;
};

export function crmListLeads(filters: { type: string; source: string; search: string; stage: string; page: number;
  from?: string; to?: string }) {
  const params = new URLSearchParams({ type: filters.type, source: filters.source, search: filters.search,
    stage: filters.stage, page: String(filters.page) });
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  return request<CrmLeadPage>(`/api/v1/admin/crm/leads?${params}`);
}

export type CrmStaff = { id: number; fullName: string };

export function crmListContacts(filters: {
  role: CrmRole | null; name: string; noRequest: boolean; unassigned: boolean; page: number;
  source?: string; newest?: boolean; size?: number; callerId?: number; dueOnly?: boolean; joinedDays?: number;
}) {
  const params = new URLSearchParams({
    name: filters.name,
    noRequest: String(filters.noRequest),
    unassigned: String(filters.unassigned),
    page: String(filters.page),
  });
  if (filters.role) params.set("role", filters.role);
  if (filters.source) params.set("source", filters.source);
  if (filters.newest) params.set("newest", "true");
  if (filters.size) params.set("size", String(filters.size));
  if (filters.callerId) params.set("callerId", String(filters.callerId));
  if (filters.dueOnly) params.set("dueOnly", "true");
  if (filters.joinedDays) params.set("joinedDays", String(filters.joinedDays));
  return request<SaPage<CrmContact>>(`/api/v1/admin/crm/contacts?${params}`);
}

export type CrmCallOutcome = "CONNECTED" | "NO_ANSWER" | "BUSY" | "SWITCHED_OFF" | "WRONG_NUMBER" | "CALLBACK";

export type CrmActivity = {
  id: number;
  kind: "CALL" | "NOTE" | "CHANGE" | "ACCESS";
  outcome: CrmCallOutcome | null;
  purpose: CrmCallPurpose | null;
  notes: string | null;
  callerName: string | null;
  actorEmail: string;
  occurredAt: string;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
};

export type CrmFollowup = {
  id: number;
  userId: number;
  contactName: string | null;
  dueAt: string;
  note: string | null;
  createdBy: string;
};

export type CrmReport = {
  days: number;
  rows: { caller: string; calls: number; outcomes: Record<string, number> }[];
  openFollowups: number;
  overdueFollowups: number;
  callsToday: number;
};

export type CrmCaller = { id: number; name: string };

export function crmCallers() {
  return request<CrmCaller[]>("/api/v1/admin/crm/callers");
}

export function crmAddCaller(name: string) {
  return request<CrmCaller>("/api/v1/admin/crm/callers/manage", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function crmRemoveCaller(id: number) {
  return request<void>(`/api/v1/admin/crm/callers/${id}/remove`, { method: "POST" });
}

export function crmHistory(userId: number) {
  return request<SaPage<CrmActivity>>(`/api/v1/admin/crm/contacts/${userId}/activities`);
}

export function crmLogCall(userId: number, call: {
  clientRequestId: string; outcome: CrmCallOutcome; purpose: CrmCallPurpose; callerId: number; notes: string; followUpAt: string | null;
}) {
  return request<CrmActivity>(`/api/v1/admin/crm/contacts/${userId}/calls`, {
    method: "POST",
    body: JSON.stringify(call),
  });
}

export function crmAddNote(userId: number, body: string) {
  return request<CrmActivity>(`/api/v1/admin/crm/contacts/${userId}/notes`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function crmSaveFollowup(userId: number, dueAt: string) {
  return request<void>(`/api/v1/admin/crm/contacts/${userId}/followups`, {
    method: "POST",
    body: JSON.stringify({ dueAt }),
  });
}

export function crmFollowups() {
  return request<CrmFollowup[]>("/api/v1/admin/crm/followups");
}

export function crmCloseFollowup(id: number, action: "done" | "cancel") {
  return request<void>(`/api/v1/admin/crm/followups/${id}/${action}`, { method: "POST" });
}

export function crmGiving(userId: number) {
  return request<{ total: number; count: number }>(`/api/v1/admin/crm/contacts/${userId}/giving`);
}

/** The WhatsApp inbox thread; the server allows it only for staff with WhatsApp access. */
export function crmWhatsAppThread(phone: string) {
  return request<{ messages: { id: number; direction: "IN" | "OUT"; type: string; body: string | null; at: string }[] }>(
    `/api/v1/admin/whatsapp/conversations/${phone}`);
}

export function crmReport(team: boolean) {
  return request<CrmReport>(`/api/v1/admin/crm/reports/${team ? "team" : "mine"}`);
}

export function crmListStaff() {
  return request<CrmStaff[]>("/api/v1/admin/crm/staff");
}

export function crmRevealPhone(userId: number, purpose: CrmCallPurpose) {
  return request<{ phone: string }>(`/api/v1/admin/crm/contacts/${userId}/reveal-phone`, {
    method: "POST",
    body: JSON.stringify({ purpose }),
  });
}

export function crmSetDoNotCall(userId: number, reason: string) {
  return request<void>(`/api/v1/admin/crm/contacts/${userId}/do-not-call`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function crmClearDoNotCall(userId: number, reason: string) {
  return request<void>(`/api/v1/admin/crm/contacts/${userId}/do-not-call/clear`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function crmAssignContact(userId: number, ownerUserId: number | null) {
  return request<void>(`/api/v1/admin/crm/contacts/${userId}/assign`, {
    method: "PUT",
    body: JSON.stringify({ ownerUserId }),
  });
}

// ── Admin user suspend/ban ───────────────────────────────────────────────────

export function adminSuspendUser(userId: number, reason: string, until?: string | null) {
  return request<void>(`/api/v1/admin/users/${userId}/suspend`, {
    method: "POST",
    body: JSON.stringify({ reason, until: until ?? null }),
  });
}

export function adminUnsuspendUser(userId: number) {
  return request<void>(`/api/v1/admin/users/${userId}/unsuspend`, { method: "POST" });
}

// ── Super-admin audit log ───────────────────────────────────────────────────

export type AuditLogEntry = {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string | null;
  entityId: number | null;
  detail: string | null;
  createdAt: string;
};

export type AuditLogPage = {
  content: AuditLogEntry[];
  totalPages: number;
  totalElements: number;
  number: number;
};

export function superAdminAuditLog(page = 0, size = 25, filters?: { actorEmail?: string; entityType?: string; action?: string }) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (filters?.actorEmail) params.set("actorEmail", filters.actorEmail);
  if (filters?.entityType) params.set("entityType", filters.entityType);
  if (filters?.action) params.set("action", filters.action);
  return request<AuditLogPage>(`/api/v1/super-admin/audit-log?${params.toString()}`);
}

// ── Super Admin console — Phase 2 read surface ────────────────────────────────
// Directory, global search and User 360. All of it is read-only and masked at
// source; there is no unmasked variant to request. Actions on an account arrive
// in Phases 4–5.

/** The envelope every Phase 2 list endpoint returns (backend `PageResponse<T>`). */
export type SaPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
};

export type SaSearchType = "USER" | "REQUEST" | "LISTING" | "OFFER" | "MATCH" | "CERTIFICATE";

export type SaSearchHit = {
  type: SaSearchType;
  id: number;
  title: string;
  subtitle: string | null;
  status: string | null;
  at: string | null;
};

export type SaSearchGroup = {
  type: SaSearchType;
  totalMatches: number;
  hits: SaSearchHit[];
};

export type SaSearchResponse = { query: string; groups: SaSearchGroup[] };

export function superAdminSearch(q: string, types?: SaSearchType[], limit = 5) {
  const params = new URLSearchParams({ q, limit: String(limit) });
  // Repeated `types` params rather than a comma list — Spring binds a Set<String>
  // from repeats, and a comma list would arrive as one bogus member.
  types?.forEach((t) => params.append("types", t));
  return request<SaSearchResponse>(`/api/v1/super-admin/search?${params.toString()}`);
}

/** Users table, WhatsApp column. Must match WhatsAppUserColumn on the backend. */
export type SaWhatsAppInfo = {
  numberVerified: boolean;
  /** The number was verified once, then changed to one nobody proved. Missing on an older backend. */
  numberChanged?: boolean;
  /** Set when the WhatsApp bot made the account. */
  accountMade: "DONOR" | "DONEE" | null;
  usesWhatsApp: boolean;
  lastMessageAt: string | null;
  /** The step they are on, in words; null when nothing is open. */
  step: string | null;
  /** Null when no code is known. */
  otp: "ENTERED" | "RECEIVED" | "SENT" | "FAILED" | null;
  otpAt: string | null;
};

export type SaUserSummary = {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  city: string | null;
  active: boolean;
  suspended: boolean;
  registeredAt: string | null;
  /** The WhatsApp bot created this account. */
  whatsapp?: boolean;
  whatsappInfo?: SaWhatsAppInfo | null;
};

export type SaAccountState = {
  active: boolean;
  suspended: boolean;
  suspensionReason: string | null;
  suspendedUntil: string | null;
  suspendedAt: string | null;
  suspendedByEmail: string | null;
  failedLoginAttempts: number;
  lockoutUntil: string | null;
  tokenVersion: number;
};

export type SaUserProfile = {
  id: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  city: string | null;
  registeredAt: string | null;
  accountState: SaAccountState;
  counts: Record<string, number>;
  /** Whether a PAN / PAN photo exists to reveal. Absent from older backends. */
  panOnFile?: boolean;
  panPhotoOnFile?: boolean;
  /** Proven with a WhatsApp code, or marked by the team. */
  phoneVerified?: boolean;
};

export type SaRecordType = "REQUEST" | "LISTING" | "OFFER" | "OFFER_RECEIVED" | "MATCH"
  | "NGO_DRIVE" | "NGO_ACTIVITY" | "NGO_PROFILE_CHANGE" | "NGO_DRIVE_OFFER";

export type SaRecordSummary = {
  type: string;
  id: number;
  title: string;
  status: string | null;
  detail: string | null;
  at: string | null;
};

/** Same shape as the admin journey event — deliberately generic. */
export type SaTimelineEvent = {
  at: string;
  category: string;
  type: string;
  title: string;
  detail: string | null;
  entityType: string | null;
  entityId: number | null;
  actor: string | null;
};

export type SaTimelinePage = {
  events: SaPage<SaTimelineEvent>;
  /** Every category this user's history contains, not just the filtered ones. */
  availableCategories: string[];
};

export type SaDirectoryFilters = {
  q?: string;
  role?: string;
  suspended?: boolean;
  active?: boolean;
  /** Inclusive, `yyyy-MM-dd`, matched against `registeredAt`. */
  registeredFrom?: string;
  registeredTo?: string;
  /** "Signed up via": WHATSAPP or WEBSITE; empty = both. */
  source?: "WHATSAPP" | "WEBSITE";
};

/**
 * NOTE the path: `/directory`, not `/users`. The generic entity console owns
 * `GET /super-admin/{entity}` and a literal `/users` would win that mapping —
 * see SuperAdminUserController for the full reasoning. Do not "tidy" this.
 */
export function superAdminDirectory(filters: SaDirectoryFilters = {}, page = 0, size = 25) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (filters.q) params.set("q", filters.q);
  if (filters.role) params.set("role", filters.role);
  if (filters.suspended !== undefined) params.set("suspended", String(filters.suspended));
  if (filters.active !== undefined) params.set("active", String(filters.active));
  if (filters.registeredFrom) params.set("registeredFrom", filters.registeredFrom);
  if (filters.registeredTo) params.set("registeredTo", filters.registeredTo);
  if (filters.source) params.set("source", filters.source);
  return request<SaPage<SaUserSummary>>(`/api/v1/super-admin/directory?${params.toString()}`);
}

export function superAdminUserProfile(id: number) {
  return request<SaUserProfile>(`/api/v1/super-admin/users/${id}/profile`);
}

/** For someone without WhatsApp who contacted support. */
export function superAdminVerifyPhone(id: number) {
  return request<{ message: string }>(`/api/v1/super-admin/users/${id}/verify-phone`, { method: "POST" });
}

/** One file a user has anywhere on the site (12-08). `url` is ready to open. */
export type SaUserFile = {
  group: string;
  label: string;
  kind: "image" | "video" | "pdf" | "file";
  url: string;
  thumbUrl: string | null;
  at: string | null;
  source: string | null;
  sourceType: string | null;
  sourceId: number | null;
};

export type SaDetailSection = { title: string; fields: { label: string; value: string }[] };

export function superAdminUserFiles(id: number) {
  return request<SaUserFile[]>(`/api/v1/super-admin/users/${id}/files`);
}

export function superAdminUserDetails(id: number) {
  return request<SaDetailSection[]>(`/api/v1/super-admin/users/${id}/details`);
}

export function superAdminUserRecords(id: number, type: SaRecordType, page = 0, size = 25) {
  const params = new URLSearchParams({ type, page: String(page), size: String(size) });
  return request<SaPage<SaRecordSummary>>(`/api/v1/super-admin/users/${id}/records?${params.toString()}`);
}

export function superAdminUserTimeline(
  id: number,
  opts: { categories?: string[]; from?: string; to?: string; page?: number; size?: number } = {}
) {
  const params = new URLSearchParams({
    page: String(opts.page ?? 0),
    size: String(opts.size ?? 50),
  });
  opts.categories?.forEach((c) => params.append("categories", c));
  if (opts.from) params.set("from", opts.from);
  if (opts.to) params.set("to", opts.to);
  return request<SaTimelinePage>(`/api/v1/super-admin/users/${id}/timeline?${params.toString()}`);
}

// ── Super Admin console — Phase 3: support cases ──────────────────────────────
// Disputes are a category of case as of this phase: raising a post-delivery
// issue auto-opens one, so the disputes queue is a filter over this queue rather
// than a second place to look.

export type SaCaseStatus =
  | "NEW" | "IN_PROGRESS" | "WAITING_ON_USER" | "WAITING_ON_INTERNAL"
  | "RESOLVED" | "CLOSED" | "MERGED" | "REJECTED";

export type SaCasePriority = "URGENT" | "HIGH" | "NORMAL" | "LOW";

export type SaCaseVisibility = "INTERNAL" | "USER";

export type SaCaseSummary = {
  id: number;
  caseNumber: string;
  subject: string;
  category: string;
  priority: SaCasePriority;
  status: SaCaseStatus;
  subjectUserName: string | null;
  subjectUserId: number | null;
  assignedAdminEmail: string | null;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
};

export type SaCaseEvent = {
  id: number;
  eventType: string;
  visibility: SaCaseVisibility;
  actor: string;
  body: string | null;
  previousValue: string | null;
  newValue: string | null;
  createdAt: string;
};

export type SaCaseLink = {
  id: number;
  entityType: string;
  entityId: number;
  note: string | null;
  createdAt: string;
};

export type SaInformationItem = {
  id: number;
  itemType: string;
  label: string;
  docType: string | null;
  required: boolean;
  response: string | null;
  answered: boolean;
  respondedAt: string | null;
};

export type SaInformationRequest = {
  id: number;
  caseId: number | null;
  targetUserId: number;
  instructions: string;
  status: string;
  dueAt: string | null;
  holdWorkflow: boolean;
  overdue: boolean;
  createdByEmail: string;
  reviewNote: string | null;
  createdAt: string;
  items: SaInformationItem[];
};

export type SaCaseDetail = {
  summary: SaCaseSummary;
  description: string | null;
  resolutionSummary: string | null;
  resolvedAt: string | null;
  resolvedByEmail: string | null;
  mergedIntoCaseId: number | null;
  systemOpened: boolean;
  waitingOnUserMinutes: number;
  events: SaCaseEvent[];
  links: SaCaseLink[];
  informationRequests: SaInformationRequest[];
  // Only these moves are legal from the current status. Drive the UI off this
  // rather than offering every status and taking a 409 back.
  allowedNextStatuses: SaCaseStatus[];
};

export type SaCaseMeta = {
  categories: { name: string; label: string; defaultSlaHours: number }[];
  statuses: SaCaseStatus[];
  priorities: SaCasePriority[];
  linkableTypes: string[];
};

export type SaCaseFilters = {
  q?: string;
  status?: SaCaseStatus;
  category?: string;
  priority?: SaCasePriority;
  assignedAdminId?: number;
  subjectUserId?: number;
  unassigned?: boolean;
};

export function superAdminCaseQueue(filters: SaCaseFilters = {}, page = 0, size = 25) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.assignedAdminId) params.set("assignedAdminId", String(filters.assignedAdminId));
  if (filters.subjectUserId) params.set("subjectUserId", String(filters.subjectUserId));
  if (filters.unassigned) params.set("unassigned", "true");
  return request<SaPage<SaCaseSummary>>(`/api/v1/super-admin/cases?${params.toString()}`);
}

export function superAdminCaseMeta() {
  return request<SaCaseMeta>("/api/v1/super-admin/cases/meta");
}

export function superAdminCase(id: number) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}`);
}

export function superAdminCreateCase(body: {
  subject: string; description?: string; category: string;
  priority?: SaCasePriority; subjectUserId?: number; reportedByUserId?: number;
}) {
  return request<SaCaseDetail>("/api/v1/super-admin/cases", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminCaseStatus(id: number, status: SaCaseStatus, reason?: string) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, reason }),
  });
}

export function superAdminCasePriority(id: number, priority: SaCasePriority) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/priority`, {
    method: "PATCH",
    body: JSON.stringify({ priority }),
  });
}

export function superAdminCaseAssign(id: number, adminUserId: number | null) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/assignee`, {
    method: "PATCH",
    body: JSON.stringify({ adminUserId }),
  });
}

// Visibility is never defaulted here, matching the backend. An internal note
// reaching the user it is about is the worst failure this screen can have.
export function superAdminCaseMessage(id: number, body: string, visibility: SaCaseVisibility) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ body, visibility }),
  });
}

export function superAdminCaseLink(id: number, entityType: string, entityId: number, note?: string) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/links`, {
    method: "POST",
    body: JSON.stringify({ entityType, entityId, note }),
  });
}

export function superAdminCaseMerge(id: number, targetCaseId: number) {
  return request<SaCaseDetail>(`/api/v1/super-admin/cases/${id}/merge`, {
    method: "POST",
    body: JSON.stringify({ targetCaseId }),
  });
}

// ── Phase 4: account restrictions ───────────────────────────────────────────

export type SaRestrictionType =
  | "CHAT_SEND" | "CALL_REQUEST" | "REQUEST_CREATE" | "LISTING_CREATE"
  | "OFFER_MAKE" | "PHOTO_UPLOAD" | "CAMPAIGN_CREATE" | "MONEY_DONATE";

export type SaRestrictionScope =
  | "PLATFORM" | "REQUEST" | "LISTING" | "OFFER" | "MATCH" | "USER";

export type SaRestriction = {
  id: number;
  userId: number;
  type: SaRestrictionType;
  scopeType: SaRestrictionScope;
  scopeId: number | null;
  status: "ACTIVE" | "REVOKED";
  /**
   * Computed, not stored. A row keeps status ACTIVE after its expiry passes —
   * expiry is read from the timestamp rather than swept by a job — so render
   * this, not status, or an expired restriction will look live.
   */
  inForce: boolean;
  reason: string;
  internalNote: string | null;
  startsAt: string;
  expiresAt: string | null;
  createdBy: string;
  revokedBy: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  caseId: number | null;
  createdAt: string;
};

export type SaRestrictionMeta = {
  types: { name: SaRestrictionType; label: string; blocks: string }[];
  scopes: SaRestrictionScope[];
};

export function superAdminRestrictionMeta() {
  return request<SaRestrictionMeta>("/api/v1/super-admin/restrictions/meta");
}

export function superAdminRestrictions(userId: number) {
  return request<SaRestriction[]>(`/api/v1/super-admin/users/${userId}/restrictions`);
}

export function superAdminApplyRestriction(userId: number, body: {
  type: SaRestrictionType;
  scopeType?: SaRestrictionScope;
  scopeId?: number;
  reason: string;
  internalNote?: string;
  expiresAt?: string;
  caseId?: number;
}) {
  return request<SaRestriction>(`/api/v1/super-admin/users/${userId}/restrictions`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** A reason is required, which is why lifting takes a body rather than a bare DELETE. */
export function superAdminRevokeRestriction(restrictionId: number, reason: string) {
  return request<SaRestriction>(`/api/v1/super-admin/restrictions/${restrictionId}`, {
    method: "DELETE",
    body: JSON.stringify({ reason }),
  });
}

export function superAdminRequestInformation(body: {
  targetUserId: number; caseId?: number; contextType?: string; contextId?: number;
  instructions: string; dueAt?: string; holdWorkflow?: boolean;
  items: { label: string; itemType: string; docType?: string; required?: boolean }[];
}) {
  return request<SaInformationRequest>("/api/v1/super-admin/cases/information-requests", {
    method: "POST",
    body: JSON.stringify({ holdWorkflow: false, ...body }),
  });
}

export function superAdminReviewInformation(requestId: number, accept: boolean, note?: string) {
  return request<SaInformationRequest>(
    `/api/v1/super-admin/cases/information-requests/${requestId}/review`,
    { method: "POST", body: JSON.stringify({ accept, note }) }
  );
}

export type SaUserNote = {
  id: number;
  authorEmail: string;
  body: string;
  pinned: boolean;
  createdAt: string;
};

export function superAdminUserNotes(userId: number, page = 0, size = 25) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  return request<SaPage<SaUserNote>>(
    `/api/v1/super-admin/cases/users/${userId}/notes?${params.toString()}`
  );
}

export function superAdminAddUserNote(userId: number, body: string, pinned = false) {
  return request<SaUserNote>(`/api/v1/super-admin/cases/users/${userId}/notes`, {
    method: "POST",
    body: JSON.stringify({ body, pinned }),
  });
}

// ── User-facing: what the platform is waiting on from you ─────────────────────
// Deliberately no case id, staff identity or internal note in these types. The
// shape itself is the guarantee, matching UserTask on the backend.

export type MyTaskItem = {
  id: number;
  itemType: string;
  label: string;
  docType: string | null;
  required: boolean;
  response: string | null;
  answered: boolean;
};

export type MyTask = {
  requestId: number;
  instructions: string;
  status: string;
  dueAt: string | null;
  overdue: boolean;
  createdAt: string;
  items: MyTaskItem[];
};

export function myTasks() {
  return request<MyTask[]>("/api/v1/me/tasks");
}

export function myTaskCount() {
  return request<{ outstanding: number }>("/api/v1/me/tasks/count");
}

// Item id to answer. Items left out are untouched rather than cleared, so a long
// task can be answered across several sittings.
export function respondToTask(requestId: number, answers: Record<number, string>) {
  return request<MyTask>(`/api/v1/me/tasks/${requestId}/respond`, {
    method: "POST",
    body: JSON.stringify({ answers }),
  });
}

/**
 * Uploads a photo for a PHOTO/DOCUMENT item and returns its URL, which is then
 * sent as that item's answer through respondToTask.
 *
 * Raw fetch rather than request(), which sets a JSON content type — the browser
 * has to set the multipart boundary itself.
 *
 * The backend scopes this to the request's target user and 404s otherwise, so a
 * failure here is genuinely "not yours or not open", never a silent success.
 */
export async function uploadTaskAttachment(requestId: number, file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}/api/v1/me/tasks/${requestId}/upload`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });
  if (!res.ok) {
    // 413 is refused by the servlet container before the handler runs, so there
    // is no JSON body to read a message out of.
    if (res.status === 413) throw new Error("That photo is too large — please use one under 10MB.");
    let msg = "Upload failed — please try again.";
    try {
      const body = await res.json();
      if (body?.message) msg = body.message;
    } catch { /* non-JSON error body; keep the default */ }
    throw new Error(msg);
  }
  const data = await res.json();
  return data.url as string;
}

// ── Phase 5: interventions (staff cancellation) ──────────────────────────────

/**
 * What staff may do to a record, as decided by CancellationPolicy.
 *
 * Mirrors the backend's CancellationOption. The important property is that this
 * is not advisory: the execute endpoint consults the same policy, so `allowed:
 * false` means the POST would be refused for the stated reason. The console must
 * not offer an action the preview says is unavailable.
 */
export type SaCancellationOutcome =
  | "DELETE"      // never visible to anyone — removed outright
  | "WITHDRAW"    // out of circulation before a counterpart committed
  | "CANCEL"      // backing out after a counterpart committed; cascades and notifies
  | "HIDE"        // already terminal; clears the owner's dashboard, keeps the record
  | "DISPUTE"     // past the point of no return — the honest route is Report an issue
  | "OVERRIDE"    // staff acting past the boundary a donor or donee is stopped at
  | "NONE";       // no exit exists for this actor in this state

export type SaCancellationOption = {
  allowed: boolean;
  outcome: SaCancellationOutcome;
  /** Contextual — "Withdraw offer", never a generic "Cancel". Null when not allowed. */
  actionLabel: string | null;
  requiresReason: boolean;
  /** A counterpart has already committed time or an item to this. */
  late: boolean;
  /** Counterpart-impact copy. Null when nobody else is involved yet. */
  warning: string | null;
  /** Why not, when `allowed` is false. Written to be shown as-is. */
  blockedReason: string | null;
  /**
   * Derived server-side from `isMutating()`, not a stored field: true when the
   * outcome changes something rather than merely describing it. The backend uses
   * it to decide whether to build `consequences` at all, so an empty list on a
   * `mutating: true` option is a real "nothing else follows" — the distinction
   * the consequences renderer depends on.
   */
  mutating: boolean;
};

export type SaConsequenceKind =
  | "STATUS_CHANGE"
  | "ITEM_RELEASED"
  | "REQUEST_REOPENED"
  | "BACKUP_PROMOTED"
  | "WAITLIST_NOTIFIED"
  | "NOTIFICATION"
  | "FRAUD_FLAG"
  | "CONFIRMATION_ERASED"
  | "CERTIFICATE_AFFECTED";

export type SaCancellationConsequence = {
  kind: SaConsequenceKind;
  description: string;
};

/**
 * @property consequences empty means "nothing else would follow", never "we could
 * not work it out" — the backend builds this list only for mutating outcomes and
 * returns an empty one otherwise. Render it as a statement, not as a failure.
 */
export type SaCancellationPreview = {
  entityType: string;
  entityId: number;
  currentStatus: string;
  option: SaCancellationOption;
  consequences: SaCancellationConsequence[];
};

export type SaCancellationReason =
  | "ITEM_NO_LONGER_AVAILABLE"
  | "CANNOT_ARRANGE_HANDOVER"
  | "SCHEDULING_PROBLEM"
  | "OTHER_PARTY_UNRESPONSIVE"
  | "SAFETY_CONCERN"
  | "CREATED_BY_MISTAKE"
  | "OTHER";

/** Labels copied from CancellationReason so the console reads as the app does. */
export const SA_CANCELLATION_REASONS: { value: SaCancellationReason; label: string }[] = [
  { value: "ITEM_NO_LONGER_AVAILABLE", label: "The item is no longer available" },
  { value: "CANNOT_ARRANGE_HANDOVER",  label: "Unable to arrange handover" },
  { value: "SCHEDULING_PROBLEM",       label: "Scheduling problem" },
  { value: "OTHER_PARTY_UNRESPONSIVE", label: "The other party is unresponsive" },
  { value: "SAFETY_CONCERN",           label: "Safety concern" },
  { value: "CREATED_BY_MISTAKE",       label: "Created by mistake" },
  { value: "OTHER",                    label: "Other" },
];

/**
 * Mirrors CancellationReason.requiresDetails(). Duplicated deliberately so the
 * submit button can be disabled before the request rather than after a 400 —
 * the server still enforces it, and this is the friendlier half of the same rule.
 * SAFETY_CONCERN because a safety report nobody can read is not actionable, and
 * OTHER because it is definitionally uninformative.
 */
export function saReasonRequiresDetails(reason: SaCancellationReason): boolean {
  return reason === "SAFETY_CONCERN" || reason === "OTHER";
}

/**
 * The two record types staff can currently act on. These are path segments, and
 * they sit at `/{entity}/{id}/…` — deeper than the generic console's
 * `/super-admin/{entity}` mapping, which is why they cannot hijack it. Anything
 * added here must keep that shape.
 */
export type SaInterventionEntity = "offers" | "matches";

export function superAdminCancellationPreview(entity: SaInterventionEntity, id: number) {
  return request<SaCancellationPreview>(
    `/api/v1/super-admin/${entity}/${id}/cancellation-preview`
  );
}

export function superAdminCancel(
  entity: SaInterventionEntity,
  id: number,
  body: { reason: SaCancellationReason; details?: string }
) {
  return request<SaCancellationOption>(`/api/v1/super-admin/${entity}/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// ── Phase 5B-2: named domain actions ─────────────────────────────────────────

/**
 * The five named actions. §8 of the rebuild plan requires interventions to be
 * expressed this way rather than as status writes, so there is deliberately no
 * "set status" call anywhere in this file for these record types.
 */
export type SaInterventionType = "HOLD" | "RESUME" | "REQUEST_INFO" | "REASSESS" | "REPUBLISH";

/**
 * One action and whether it can be taken right now.
 *
 * Unavailable actions are returned too, carrying `blockedReason` — "why can't I
 * do this" is the question, and an action that vanishes from the list answers it
 * with a blank space. Render the reason; never hide the row.
 */
export type SaInterventionAction = {
  type: SaInterventionType;
  available: boolean;
  /** Contextual — "Pause this listing", never a generic "Hold". Null when blocked. */
  label: string | null;
  /** Free text is mandatory, not optional. The owner reads it. */
  requiresText: boolean;
  /** Why not, when `available` is false. Written to be shown as-is. */
  blockedReason: string | null;
  /** Counterpart impact worth reading before acting. Null when nobody else is affected. */
  warning: string | null;
};

/** Record types the named actions apply to. Path segments. */
export type SaActionEntity = "requests" | "listings" | "offers";

export function superAdminActions(entity: SaActionEntity, id: number) {
  return request<SaInterventionAction[]>(`/api/v1/super-admin/${entity}/${id}/actions`);
}

/** All three mutating actions answer with the refreshed action list, not a bare 200. */
export function superAdminHold(entity: SaActionEntity, id: number, reason: string) {
  return request<SaInterventionAction[]>(`/api/v1/super-admin/${entity}/${id}/hold`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function superAdminResume(entity: SaActionEntity, id: number, reason?: string) {
  return request<SaInterventionAction[]>(`/api/v1/super-admin/${entity}/${id}/resume`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function superAdminReassess(entity: SaActionEntity, id: number) {
  return request<SaInterventionAction[]>(`/api/v1/super-admin/${entity}/${id}/reassess`, {
    method: "POST",
  });
}

/**
 * No `targetUserId`: who to ask follows from the record, and the server derives
 * it. Letting the console name someone would allow a request about one person's
 * listing to be sent to another.
 */
export function superAdminRequestInfoFor(
  entity: SaActionEntity,
  id: number,
  body: {
    instructions: string;
    dueAt?: string;
    holdWorkflow?: boolean;
    caseId?: number;
    items: { label?: string; itemType: string; docType?: string; required?: boolean }[];
  }
) {
  return request<{ informationRequestId: number }>(
    `/api/v1/super-admin/${entity}/${id}/request-info`,
    { method: "POST", body: JSON.stringify({ holdWorkflow: false, ...body }) }
  );
}

// ── Phase 5B-2: match state machine view ─────────────────────────────────────

/**
 * @property partlyConfirmed the state with **no status of its own** — exactly one
 * side has confirmed the handover. It is the most confusing thing to meet in
 * support, because the match still reads as in-progress while one party believes
 * it is finished, and it is why staff cancelling here get OVERRIDE.
 */
export type SaHandoverState = {
  donorConfirmed: boolean;
  donorConfirmedAt: string | null;
  doneeConfirmed: boolean;
  doneeConfirmedAt: string | null;
  partlyConfirmed: boolean;
  bothConfirmed: boolean;
};

export type SaMatchParticipant = { userId: number; name: string; email: string };

export type SaTransitionRecord = {
  fromStatus: string;
  toStatus: string;
  changedBy: string | null;
  note: string | null;
  at: string;
};

/**
 * @property stuckSince when the current status began. **Null means unknown, not
 * "just changed"** — nothing has been recorded — and staff must be able to tell
 * those apart before chasing someone about a delay.
 */
export type SaMatchState = {
  matchId: number;
  status: string;
  terminal: boolean;
  handover: SaHandoverState;
  stuckSince: string | null;
  donor: SaMatchParticipant | null;
  donee: SaMatchParticipant | null;
  cancellation: SaCancellationOption;
  history: SaTransitionRecord[];
};

export function superAdminMatchState(id: number) {
  return request<SaMatchState>(`/api/v1/super-admin/matches/${id}/state`);
}

// ── Phase 6: communications ──────────────────────────────────────────────────

export type SaCommunicationChannel = "EMAIL";
export type SaCommunicationStatus = "QUEUED" | "SENT" | "FAILED";

export type SaCommunicationTemplate = {
  name: string;
  /** Null for FREE_TEXT, where the composer supplies its own. */
  subject: string | null;
  placeholders: string[];
  freeText: boolean;
};

/**
 * Exactly what would be sent.
 *
 * Produced by the same compose step the send uses, so what an agent approved is
 * what leaves — a preview rendered in the browser would be a second
 * implementation of the message, and two implementations drift.
 *
 * @property recipient masked. Revealing it in full is a separate, separately
 * audited capability, and the composer does not need it in order to send.
 * @property warnings non-blocking. Staff legitimately quote a phone number back
 * to the person it belongs to; pasting someone else's in is the leak, and this
 * is the moment to notice.
 */
export type SaCommunicationPreview = {
  targetUserId: number;
  recipientName: string;
  recipient: string;
  channel: SaCommunicationChannel;
  template: string;
  subject: string;
  body: string;
  warnings: string[];
  sendable: boolean;
  blockedReason: string | null;
};

export type SaCommunication = {
  id: number;
  targetUserId: number;
  recipient: string | null;
  channel: SaCommunicationChannel;
  template: string | null;
  subject: string | null;
  body: string | null;
  status: SaCommunicationStatus;
  providerMessageId: string | null;
  failureReason: string | null;
  caseId: number | null;
  sentByEmail: string;
  sentAt: string;
};

export type SaComposeRequest = {
  targetUserId: number;
  channel: SaCommunicationChannel;
  template: string;
  subject?: string;
  body?: string;
  values?: Record<string, string>;
  caseId?: number;
};

export function superAdminCommunicationTemplates() {
  return request<SaCommunicationTemplate[]>("/api/v1/super-admin/communications/templates");
}

export function superAdminCommunicationPreview(body: SaComposeRequest) {
  return request<SaCommunicationPreview>("/api/v1/super-admin/communications/preview", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminCommunicationSend(body: SaComposeRequest) {
  return request<SaCommunication>("/api/v1/super-admin/communications/send", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminCommunicationLog(params: {
  userId?: number; caseId?: number; page?: number; size?: number;
} = {}) {
  const q = new URLSearchParams();
  if (params.userId != null) q.set("userId", String(params.userId));
  if (params.caseId != null) q.set("caseId", String(params.caseId));
  q.set("page", String(params.page ?? 0));
  q.set("size", String(params.size ?? 25));
  return request<SaPage<SaCommunication>>(`/api/v1/super-admin/communications?${q}`);
}

// ── Phase 7: governance ──────────────────────────────────────────────────────

export type SaRevealField = "EMAIL" | "PHONE" | "PAN" | "PAN_PHOTO";

/**
 * One occasion on which somebody read a private detail in full.
 *
 * Note there is no value here, only which field was read. Recording the value
 * alongside the fact of reading it would make the trail a second copy of the
 * data it exists to protect.
 */
export type SaRevealLogEntry = {
  id: number;
  actorEmail: string;
  actorRole: string | null;
  /** Null for a guest-donation reveal — see `targetDonationId` instead. */
  targetUserId: number | null;
  /** Set instead of `targetUserId` when this was a guest PAN reveal. */
  targetDonationId: number | null;
  field: SaRevealField;
  justification: string | null;
  caseId: number | null;
  revealedAt: string;
};

export type SaPermissionHistoryEntry = {
  id: number;
  adminId: number;
  capability: string;
  granted: boolean;
  changedBy: string;
  reason: string | null;
  changedAt: string;
};

/**
 * The justification is sent with the request, not collected afterwards. That
 * ordering is the control: a field that must be filled before the value appears
 * makes the reader state a purpose.
 */
export function superAdminReveal(body: {
  targetUserId: number;
  field: SaRevealField;
  justification: string;
  caseId?: number;
}) {
  return request<{ field: string; value: string }>("/api/v1/super-admin/governance/reveal", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * PAN reveal for a guest trust donation — guests have no user row for
 * `superAdminReveal`'s `targetUserId` to key on. Only valid where the
 * donation's `donorMode` is GUEST; a logged-in donor's donation must go
 * through `superAdminReveal` instead. An empty `value` means no PAN /
 * PAN photo is on file for that donation, not an error.
 */
export function superAdminRevealDonation(body: {
  donationId: number;
  field: Extract<SaRevealField, "PAN" | "PAN_PHOTO">;
  justification: string;
  caseId?: number;
}) {
  return request<{ field: string; value: string }>("/api/v1/super-admin/governance/reveal-donation", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminRevealLog(params: {
  userId?: number; donationId?: number; actor?: string; page?: number; size?: number;
} = {}) {
  const q = new URLSearchParams();
  if (params.userId != null) q.set("userId", String(params.userId));
  if (params.donationId != null) q.set("donationId", String(params.donationId));
  if (params.actor) q.set("actor", params.actor);
  q.set("page", String(params.page ?? 0));
  q.set("size", String(params.size ?? 25));
  return request<SaPage<SaRevealLogEntry>>(`/api/v1/super-admin/governance/reveals?${q}`);
}

export function superAdminPermissionHistory(adminId: number, page = 0, size = 25) {
  return request<SaPage<SaPermissionHistoryEntry>>(
    `/api/v1/super-admin/admins/${adminId}/history?page=${page}&size=${size}`
  );
}

/**
 * The audit trail as CSV.
 *
 * Returns the text rather than triggering a download here: the caller decides
 * what to do with it, and a download started from library code is invisible to
 * whoever is reading the component.
 */
export async function superAdminAuditExport(filters: {
  actorEmail?: string; entityType?: string; action?: string;
} = {}): Promise<string> {
  const q = new URLSearchParams();
  if (filters.actorEmail) q.set("actorEmail", filters.actorEmail);
  if (filters.entityType) q.set("entityType", filters.entityType);
  if (filters.action) q.set("action", filters.action);

  // Not routed through `request`: that helper parses every successful body as
  // JSON, and this one is CSV. Kept to a plain fetch rather than generalising
  // `request` around a content type used by exactly one endpoint.
  const res = await fetch(`${BASE_URL}/api/v1/super-admin/audit-log/export?${q}`, {
    credentials: "include",
  });
  if (!res.ok) {
    throw new Error(
      res.status === 403
        ? "You don't have permission to export the audit log."
        : `The export failed (${res.status}).`
    );
  }
  return res.text();
}

// ── Phase 8: operations ──────────────────────────────────────────────────────

/**
 * UNKNOWN is not a synonym for OK. It means the check could not determine an
 * answer — render it differently, because a health screen showing green because
 * the check itself failed is worse than one showing nothing.
 */
export type SaCheckState = "OK" | "DEGRADED" | "FAILED" | "UNKNOWN";

export type SaHealthCheck = { name: string; state: SaCheckState; detail: string };

export type SaHealthReport = {
  at: string;
  checks: SaHealthCheck[];
  configuration: Record<string, string>;
  /** Null when Flyway has never run in this environment. */
  schemaVersion: string | null;
};

export type SaPlatformConfig = {
  id: number;
  configKey: string;
  configValue: string | null;
  updatedBy: string | null;
  reason: string | null;
  updatedAt: string;
};

export function superAdminHealth() {
  return request<SaHealthReport>("/api/v1/super-admin/operations/health");
}

export function superAdminConfig() {
  return request<SaPlatformConfig[]>("/api/v1/super-admin/operations/config");
}

/** The reason is mandatory server-side — a setting that changed for no recorded
 *  reason is one nobody dares change back. */
export function superAdminSetConfig(key: string, value: string, reason: string) {
  return request<SaPlatformConfig>("/api/v1/super-admin/operations/config", {
    method: "PUT",
    body: JSON.stringify({ key, value, reason }),
  });
}

// ── NGO Application Draft (Wizard Resume) ─────────────────────────────────────

export interface UploadedFileDto {
  documentId?: number | null;
  photoId?: number | null;
  name: string;
  key?: string | null;
  url?: string | null;
  size?: number | null;
  mimeType?: string | null;
  demo?: boolean;
}

/** One authorized representative card (step 3). `emailVerified` is filled by the server. */
export interface NgoRepresentativeDto {
  fullName?: string | null;
  designation?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
  panNumber?: string | null;
  idProof?: UploadedFileDto | null;
  emailVerified?: boolean | null;
}

export interface NgoDraftDto {
  currentStep?: string;
  organizationName?: string;
  legalStructure?: string;
  panNumber?: string;
  registrationNumber?: string;
  registeredOfficeAddress?: string;
  organizationPhone?: string;
  /** What the NGO does, how, and its causes (100-2000 characters). */
  aboutUs?: string;
  yearOfEstablishment?: string;
  representativeName?: string;
  designation?: string;
  mobileNumber?: string;
  officialEmail?: string;
  confirmationChecked?: boolean;
  authorizationLetter?: UploadedFileDto | null;
  representatives?: NgoRepresentativeDto[];
  documents?: Record<string, UploadedFileDto | null>;
  logo?: UploadedFileDto | null;
  officePhoto?: UploadedFileDto | null;
  coverPhoto?: UploadedFileDto | null;
  activityPhotos?: (UploadedFileDto | null)[];
  updatedAt?: string | null;
}

/** Shown for every refused NGO document upload (wrong type or too large). */
export const NGO_DOCUMENT_RULE = "Upload a PDF, JPG or PNG up to 10 MB";
/** Shown for every refused NGO photo upload. */
export const NGO_PHOTO_RULE = "Upload a JPG, PNG or WebP photo up to 10 MB";

/** The PAN letter checks for the PAN typed in step 1 (warnings only). */
export function checkNgoPanLetters(data: { panNumber: string; legalStructure: string; organizationName: string }) {
  return request<PanCheckResult>("/api/v1/ngo-registration/pan-letter-check", { method: "POST", body: JSON.stringify(data) });
}

/** Sends a 6-digit code to a representative's email. `verified` is true when it was already verified. */
export function sendNgoRepresentativeEmailCode(email: string, name: string) {
  return request<{ sent: boolean; verified: boolean }>("/api/v1/ngo-registration/representative-email/send", {
    method: "POST", body: JSON.stringify({ email, name }),
  });
}

export function verifyNgoRepresentativeEmailCode(email: string, code: string) {
  return request<{ verified: boolean }>("/api/v1/ngo-registration/representative-email/verify", {
    method: "POST", body: JSON.stringify({ email, code }),
  });
}

/**
 * Retrieves the currently authenticated NGO's wizard draft.
 * Returns null if no draft exists yet (HTTP 204 or 404).
 */
export async function getNgoDraft(): Promise<NgoDraftDto | null> {
  const result = await request<NgoDraftDto | undefined>(
    "/api/v1/ngo-registration/draft",
    { method: "GET" }
  );
  return result ?? null;
}

/**
 * Saves or updates the currently authenticated NGO's wizard draft.
 */
export function saveNgoDraft(draft: Partial<NgoDraftDto>): Promise<NgoDraftDto> {
  return request<NgoDraftDto>("/api/v1/ngo-registration/draft", {
    method: "PATCH",
    body: JSON.stringify(draft),
  });
}

// ── Mailing list ─────────────────────────────────────────────────────────────

/**
 * Ask to join the mailing list.
 *
 * <p>Always resolves the same way — new address, already pending, already
 * confirmed, rate limited — because the endpoint deliberately does not say. Any
 * difference would let an unauthenticated caller test whether an address is on
 * the list. So the UI can only ever say "check your email", and that is correct
 * rather than evasive: an email really is on its way in every case that matters.
 *
 * <p>Nothing is sent to the address until it is confirmed from that email.
 */
export type SubscribeAudience = "DONOR" | "CORPORATE";

export function subscribe(input: {
  email: string;
  audience: SubscribeAudience;
  /** Which magnet or page produced this signup, for attribution. */
  source: string;
  locale: string;
  /** The exact wording shown beside the checkbox, stored as consent evidence. */
  consentText: string;
}) {
  return request<{ status: string }>("/api/v1/subscribers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}


// ── NGO Registration ───────────────────────────────────────────────────────────

export interface NgoSubmitResponse {
  /** Canonical application ID, e.g. "CK-NGO-2026-A1B2C3D4". Issued by the backend. */
  applicationId: string;
  status: string;
  officialEmail: string;
  submittedAt: string;
}

export interface NgoStatusResponse {
  applicationId: string;
  organizationName: string;
  status: string;
  submittedAt: string;
  verifiedAt: string | null;
  updatedAt: string | null;
  rejectionReason: string | null;
  needsInformationDetails: string | null;
}

export interface NgoDocumentUploadResult {
  documentId: number;
  applicationId?: string | null;
  documentType: string;
  fileName?: string;
  s3Key: string;
  fileUrl?: string | null;
  uploadedAt: string;
}

export interface NgoPhotoUploadResult {
  photoId: number;
  applicationId?: string | null;
  photoType: string;
  s3Url: string;
  s3Key: string;
  fileName?: string;
  uploadedAt: string;
}

/**
 * Step 2: Upload a legal document (PDF, PNG, JPG).
 * Validates, scans, and stores under ngo-documents/ prefix in draft state.
 */
export async function uploadNgoDocument(file: File, documentType: string, category?: string): Promise<NgoDocumentUploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("documentType", documentType);
  if (category) fd.append("category", category);

  const res = await fetch(`${BASE_URL}/api/v1/ngo-registration/documents/upload`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });

  if (!res.ok) {
    let message = "Document upload failed. Please check the file and try again.";
    try {
      const body = await res.json();
      if (typeof body?.message === "string" && body.message) message = body.message;
    } catch {}
    // Wrong type or too large: always the same plain rule.
    if (res.status === 413 || res.status === 415) message = NGO_DOCUMENT_RULE;
    throw new Error(message);
  }

  return (await res.json()) as NgoDocumentUploadResult;
}

/**
 * Step 4: Upload an organization photo (Logo, Office, Activity).
 * Validates, sanitizes, moderates, and stores under ngo-photos/ prefix in draft state.
 */
export async function uploadNgoPhoto(file: File, photoType: string): Promise<NgoPhotoUploadResult> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("photoType", photoType);

  const res = await fetch(`${BASE_URL}/api/v1/ngo-registration/photos/upload`, {
    method: "POST",
    body: fd,
    credentials: "include",
  });

  if (!res.ok) {
    let message = res.status === 413 || res.status === 415 ? NGO_PHOTO_RULE : "Photo upload failed. Please check the image and try again.";
    try {
      const body = await res.json();
      if (typeof body?.message === "string" && body.message) message = body.message;
    } catch {}
    throw new Error(message);
  }

  return (await res.json()) as NgoPhotoUploadResult;
}

/**
 * Step 5: Submit the NGO registration application.
 * Returns the canonical backend-issued applicationId and current status.
 * This endpoint is public (no JWT required).
 */
export function submitNgoApplication(payload: {
  organizationName: string;
  legalStructure: string;
  panNumber: string;
  registrationNumber: string;
  registeredOfficeAddress: string;
  organizationPhone?: string;
  aboutUs?: string;
  yearOfEstablishment: string;
  representativeName: string;
  designation: string;
  mobileNumber: string;
  officialEmail: string;
  confirmationChecked: boolean;
  authorizationLetter: UploadedFileDto | null;
  representatives: NgoRepresentativeDto[];
  documents: Record<string, UploadedFileDto | null>;
  logo: UploadedFileDto | null;
  officePhoto: UploadedFileDto | null;
  coverPhoto?: UploadedFileDto | null;
  activityPhotos: (UploadedFileDto | null)[];
}) {
  return request<NgoSubmitResponse>("/api/v1/ngo-registration/submit", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function verifyNgoOtp(applicationId: string, otp: string) {
  const res = await fetch(`${BASE_URL}/api/v1/ngo-registration/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ applicationId, otp }),
    credentials: "include",
  });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(errorBody?.message || "Verification failed");
  }
  return res.json() as Promise<{ message: string }>;
}

/**
 * Step 6: Resend the OTP. Enforces a 60-second cooldown server-side.
 */
export async function resendNgoOtp(applicationId: string) {
  const res = await fetch(`${BASE_URL}/api/v1/ngo-registration/resend-otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ applicationId }),
    credentials: "include",
  });
  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(errorBody?.message || "Failed to resend OTP");
  }
  return res.json() as Promise<{ message: string }>;
}

export type NgoApplicationStatusResponse = {
  applicationId: string;
  organizationName: string;
  /** "Trust", "Society" or "Section 8 Company". */
  legalStructure?: string | null;
  /** Signed link to the logo, for /profile's About card. */
  logoUrl?: string | null;
  organizationPhone?: string | null;
  /** About us; null on applications from before it existed. */
  aboutUs?: string | null;
  yearOfEstablishment?: string | null;
  /** The first authorized representative (shown as founder / trustee). */
  founderName?: string | null;
  founderDesignation?: string | null;
  /** The public page address, once approved. */
  publicSlug?: string | null;
  mobileNumber?: string | null;
  status: string;
  submittedAt: string | null;
  verifiedAt: string | null;
  updatedAt: string | null;
  rejectionReason: string | null;
  needsInformationDetails: string | null;
  /** Per-item correction request (NEEDS_INFORMATION): wizard field key and the reviewer's note. */
  correctionItems?: NgoCorrectionItem[];
  /** Correction round number (1 = first request). */
  correctionRound?: number | null;
  /** True once the NGO resubmitted after a correction request. */
  resubmitted?: boolean | null;
  /** The reviewer's overall message for the current correction round. */
  overallNote?: string | null;
  correctionHistory?: NgoCorrectionRound[] | null;
};

/** One "Request corrections" round and what the NGO changed in reply. */
export type NgoCorrectionRound = {
  roundNumber: number; overallNote?: string | null; flaggedItems?: NgoCorrectionItem[] | null;
  status?: string | null; createdAt?: string | null; resubmittedAt?: string | null;
  previousValues?: Record<string, string> | null; newValues?: Record<string, string> | null;
};

/** A wizard field or file a reviewer asked to fix, e.g. "registrationNumber" or "documents.trust-deed". */
export type NgoCorrectionItem = { field: string; note: string };

/**
 * Retrieves the currently authenticated NGO's application status.
 * Returns null if no application exists yet (HTTP 204 or 404).
 */
export async function getMyNgoApplication(): Promise<NgoApplicationStatusResponse | null> {
  const result = await request<NgoApplicationStatusResponse | undefined>(
    "/api/v1/ngo-registration/my-application",
    { method: "GET" }
  );
  return result ?? null;
}

/**
 * Poll current status of an NGO application.
 */
export function getNgoApplicationStatus(applicationId: string) {
  return request<NgoApplicationStatusResponse>(`/api/v1/ngo-registration/${applicationId}/status`);
}





export type DoneeNeedProfile = {
  details: RequestVerification;
  documents: VerificationDocument[];
  complete: boolean;
  missing: string[];
  /** Set by a save whose re-check found the name or gender contradicting the ID. */
  documentWarning?: string | null;
};
export function getDoneeNeedProfile() { return request<DoneeNeedProfile>("/api/v1/users/me/need-profile"); }
export function saveDoneeNeedProfile(details: Partial<RequestVerification>) {
  return request<DoneeNeedProfile>("/api/v1/users/me/need-profile", { method: "PUT", body: JSON.stringify(details) });
}
export function deleteNeedProfileDocument(id: number) { return request<void>(`/api/v1/users/me/need-profile/documents/${id}`, {method: "DELETE"}); }
export async function uploadNeedProfileDocument(docType: VerificationDocumentType, file: File): Promise<VerificationDocument> {
  const body = new FormData(); body.append("docType",docType); body.append("file",file);
  const res = await fetch(`${BASE_URL}/api/v1/users/me/need-profile/documents`, {method: "POST", body, credentials: "include"});
  if (!res.ok) {
    // Refused upstream of the app, so there is no body and no screening code to
    // read — see uploadListingPhoto. Named here rather than falling through to
    // the generic sentence, which would blame the document's contents.
    if (res.status === 413) {
      throw new Error("That document is too large to upload. Please use a smaller photo.");
    }
    const error = await res.json().catch(() => ({}));
    const screeningMessages: Record<string,string> = {
      NO_FACE: "We couldn't clearly see your face. Take a well-lit photo with your face visible.",
      FACE_NOT_CLEAR: "Your face is obscured or unclear. Face the camera and try again in good light.",
      SCREENING_UNAVAILABLE: "AI couldn't check your photo right now. Please try again; your saved photo has not changed.",
      INVALID_IMAGE: "We couldn't read this photo. Please take another photo or choose a clear JPG, PNG or WebP.",
      PROHIBITED_CONTENT: "This photo did not pass the content check. Please use a clear photo of yourself.",
    };
    throw new Error(screeningMessages[error.code] || error.detail || error.message || "Could not upload this document. Use a JPG, PNG or WebP photo under 10 MB (8 MB for your photo).");
  }
  return res.json();
}

// NGO staff review uses the same server capability as request review.
export type NgoReviewApplication = NgoApplicationStatusResponse & {
  id: number; userId: number | null; legalStructure: string; registrationNumber: string;
  registeredOfficeAddress: string; organizationPhone?: string | null; yearOfEstablishment: string; representativeName: string;
  designation: string; mobileNumber: string; officialEmail: string; reviewedAt: string | null;
  aiScreeningVerdict: string | null; aiScreeningNotes: string | null;
  /** The organization PAN typed in step 1 (null on applications from before the current wizard). */
  panNumber?: string | null;
};
export type NgoReviewRepresentative = {
  position: number; fullName: string; designation: string; mobileNumber: string; email: string;
  emailVerified: boolean; emailVerifiedAt: string | null; panNumber: string | null;
  panValidFormat: boolean | null; panPersonal: boolean | null;
  idProofFileId: number | null; idProofField: string;
};
export type NgoReviewFile = {
  id: number; kind: "document" | "photo"; type: string; name: string;
  ownershipRecorded: boolean; moderationVerdict: string | null;
  /** Wizard key of this file (e.g. "documents.trust-deed", "logo"), used to flag it for correction. */
  field?: string; mimeType?: string | null;
};
export type NgoReviewDetail = {
  application: NgoReviewApplication; files: NgoReviewFile[]; submissions: NgoReviewApplication[];
  decisions: { id: number; fromStatus: string; toStatus: string; changedByEmail: string; note: string; changedAt: string }[];
  current: boolean;
  corrections?: { summary: string; items: NgoCorrectionItem[] } | null;
  /** The PAN check box for the PAN typed in step 1 (null for older applications). */
  panCheck?: {
    check: PanCheckResult; organizationNameSource: string | null;
    dateOfFormationSource: string | null; panNumberSource: string | null;
  } | null;
  /** False for applications submitted before the current wizard (no representatives). */
  wizardV2?: boolean;
  representatives?: NgoReviewRepresentative[];
  /** Wizard keys ("documents.x") the current wizard requires / offers as optional. */
  requiredDocuments?: string[];
  optionalDocuments?: string[];
  /** Every correction round, oldest first (absent on older servers). */
  correctionHistory?: NgoCorrectionRound[] | null;
  resubmitted?: boolean | null; correctionRound?: number | null;
  previouslyFlaggedItems?: (NgoCorrectionItem & { label?: string })[] | null; previousOverallNote?: string | null;
  /** The NGO's past activity, reviewed with the application (approval makes it live). */
  pastActivities?: NgoActivity[] | null;
};
/** {@code q}: optional search (org name, reference, email, phone, PAN, registration no., representative). */
export function adminGetNgoApplications(status: string, page = 0, q = "") {
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set("status", status);
  const query = q.trim().slice(0, 100);
  if (query) params.set("q", query);
  return request<{ content: NgoReviewApplication[]; totalPages: number; totalElements: number }>(
    `/api/v1/admin/ngo-applications?${params}`);
}
export function adminGetNgoApplication(id: string) {
  return request<NgoReviewDetail>(`/api/v1/admin/ngo-applications/${encodeURIComponent(id)}`);
}
export function adminDecideNgoApplication(id: string, status: "APPROVED" | "REJECTED" | "NEEDS_INFORMATION", reason: string,
  items?: NgoCorrectionItem[]) {
  return request<NgoReviewApplication>(`/api/v1/admin/ngo-applications/${encodeURIComponent(id)}/decision`, {
    method: "PATCH", body: JSON.stringify(items && items.length ? { status, reason, items } : { status, reason }),
  });
}
export function adminGetNgoEvidenceLink(id: string, file: NgoReviewFile) {
  return request<{ url: string }>(`/api/v1/admin/ngo-applications/${encodeURIComponent(id)}/files/${file.kind}/${file.id}`);
}

export type NgoHandover = {
  /** DRIVE_OFFER: a donor offer to one of the NGO's drives; requestId is then the drive id. */
  kind: "MATCH" | "OFFER" | "DRIVE_OFFER"; id: number; requestId: number | null; title: string; status: string;
  quantity: number; scheduledAt: string | null; received: boolean; dualConfirmed: boolean;
  photoDue: boolean; href: string;
};
export type NgoOverview = {
  activeRequests: number; itemsPledged: number; dropoffsToConfirm: number; photosDue: number;
  photosDueRequestName: string; verifiedDeliveries: number; handovers: NgoHandover[];
  /** One drive at a time: false while an earlier drive is not finished (proof approved). */
  canStartDrive?: boolean; blockingDriveTitle?: string; blockingDriveStatus?: string;
  /** Drives waiting for distribution proof. proofDueAt is UTC without a zone. */
  proofDueDrives?: { id: number; title: string; quantityReceived: number; proofDueAt?: string | null }[];
  /** This NGO's own drives whose distribution proof an admin approved; photoUrls are signed for reading. */
  successStories?: NgoSuccessStory[];
};
export type NgoSuccessStory = {
  id: number; title: string; photoUrls: string[]; peopleReached?: number | null; quantityDistributed?: number | null;
  distributedOn?: string | null; location?: string | null; note?: string | null;
  /** The drive's unit (e.g. KITS); the card reads "<qty> <unit> distributed". */
  unit?: string | null;
};
export function getNgoOverview() {
  // Activity events must not reuse totals cached before the handover changed.
  getCacheMap.delete("/api/v1/ngo/overview");
  return request<NgoOverview>("/api/v1/ngo/overview");
}
export async function uploadNgoHandoverProof(kind: NgoHandover["kind"], id: number, file: File) {
  const body = new FormData(); body.append("file", file);
  const response = await fetch(`${BASE_URL}/api/v1/ngo/handovers/${kind}/${id}/proof`, { method: "POST", body, credentials: "include" });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message || "We could not save the photo. Please try again.");
  }
  invalidateRequestCache();
  return response.json() as Promise<{ message: string }>;
}

// ── NGO Drives ──────────────────────────────────────────────────────────────

export type DrivePhotoItem = {
  url: string;
  storageKey?: string;
  /** A short-lived link the browser can show (the bucket is private); never sent back as the url. */
  previewUrl?: string;
};

/** Category-specific drive fields: Clothing sizing or Furniture dimensions. */
export type DriveCategoryDetails = {
  /** Clothing, free text. */
  sizesNeeded?: string;
  clothesFor?: string;
  sizes?: string[];
  fits?: string[];
  /** Older single choice; read only. */
  fit?: string;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  weightKg?: number;
  material?: string;
  needsAssembly?: boolean;
};

export type CreateNgoDrivePayload = {
  driveType: "ITEMS";
  title: string;
  tagline?: string;
  category: string;
  itemName: string;
  quantity: number;
  unit: "PIECES" | "SETS" | "PAIRS" | "KG" | "BOXES" | "PACKETS";
  condition: "NEW_ONLY" | "NEW_OR_GENTLY_USED" | "SEALED_ONLY" | "USED_WORKING" | "ANY_USABLE";
  mustBeWorking?: boolean;
  requireClean?: boolean;
  details: string;
  photos?: DrivePhotoItem[];
  referencePhotoUrl?: string;
  whoFor?: string;
  whyNow?: string;
  whatChanges?: string;
  /** Full drop-off address of the NGO (10-300 chars). */
  dropOffAddress?: string;
  description?: string;
  locationArea: string;
  locationCity: string;
  urgency: "NORMAL" | "HIGH" | "CRITICAL";
  /** Legacy single group; the wizard sends beneficiaryGroups. */
  beneficiaryGroup?: string;
  beneficiaryGroups: string[];
  beneficiaryCount: number;
  beneficiaryDescription: string;
  categoryDetails?: DriveCategoryDetails;
  neededBy: string;          // ISO date YYYY-MM-DD
  availableDays: ("MON"|"TUE"|"WED"|"THU"|"FRI"|"SAT"|"SUN")[];
  availableFrom: string;     // "HH:mm"
  availableTo: string;       // "HH:mm"
  handoverMode: "DROP_OFF" | "PICKUP" | "BOTH";
  changemakerName: string;
  changemakerRole: string;
  changemakerPhotoUrl?: string;
  changemakerPhotoKey?: string;
  changemakerWhy: string;
  contactName: string;
  contactPhone: string;
  /** Handover contacts, first = primary (up to 5); contactName/contactPhone carry the primary too. */
  handoverContacts?: DriveHandoverContact[];
  altContact?: string;
  pastWorkUrl?: string;
  declarations: {
    accurate: boolean;
    usedOnlyForBeneficiaries: boolean;
    proofWithin48h: boolean;
    facesWithConsent: boolean;
    notDuplicate: boolean;
    falseInfoConsequences: boolean;
    contactConsent: boolean;
  };
};

export async function createNgoDrive(payload: CreateNgoDrivePayload): Promise<{ id: number }> {
  return await request<{ id: number }>("/api/v1/ngo-drives", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type NgoDrivePhotoItem = {
  id?: number;
  url: string;
  storageKey?: string;
  sortOrder?: number;
};

export type NgoDrive = {
  id: number;
  /** NGO's own drive page: offers counted for the donor count (one donor can have several). */
  offerCount?: number | null;
  ngoUser: { id: number; fullName: string };
  title: string;
  tagline?: string | null;
  category: string;
  itemName: string;
  quantityNeeded: number;
  quantityPledged: number;
  quantityReceived: number;
  unit: string;
  itemCondition: string;
  mustBeWorking?: boolean;
  requireClean?: boolean;
  description: string;
  whoFor?: string | null;
  whyNow?: string | null;
  whatChanges?: string | null;
  locationArea?: string | null;
  locationCity?: string | null;
  locationCountry?: string | null;
  locationState?: string | null;
  locationPincode?: string | null;
  /** Full drop-off address; older drives omit it (use driveDropOffAddress). */
  dropOffAddress?: string | null;
  dropOffAddressDisplay?: string | null;
  locationLatitude?: number | null;
  locationLongitude?: number | null;
  /** Pickup available within this distance (km); null on older drives. */
  /** Optional distribution-proof details (sent with the proof). */
  /** When collection completed (proof dates can't be before it). */
  collectionCompletedAt?: string | null;
  proofDistributedOn?: string | null;
  proofLocation?: string | null;
  proofQuantityDistributed?: number | null;
  proofNote?: string | null;
  proofConsentConfirmed?: boolean | null;
  pickupRadiusKm?: number | null;
  urgency: string;
  /** Display label of the groups ("Children, Women"). */
  beneficiaryGroup: string;
  beneficiaryGroups?: string[];
  categoryDetails?: DriveCategoryDetails | null;
  beneficiaryCount: number;
  beneficiaryDescription?: string | null;
  neededBy: string; // ISO Date
  availableDays: string;
  availableFrom: string; // "HH:mm"
  availableTo: string;   // "HH:mm"
  handoverMode?: string;
  changemakerName?: string | null;
  changemakerRole?: string | null;
  changemakerPhotoUrl?: string | null;
  changemakerPhotoKey?: string | null;
  changemakerWhy?: string | null;
  contactName: string;
  contactPhone: string;
  /** Handover contacts, first = primary; older drives: their single contact. */
  handoverContacts?: DriveHandoverContact[] | null;
  altContact?: string | null;
  pastWorkUrl?: string | null;
  status: string;
  adminReason?: string;
  details?: string | null;
  referencePhotoUrl?: string | null;
  referencePhotoKey?: string | null;
  /** The separate drive cover photo, when the drive has one. */
  coverPhotoUrl?: string | null;
  photos?: NgoDrivePhotoItem[];
  createdAt: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  liveAt?: string;
  proofDueAt?: string | null;
  distributionProofSubmittedAt?: string | null;
  beneficiariesReached?: number | null;
  donorCount?: number;
  driveType?: string;
  taxBenefit?: boolean;
};

export type PublicNgoTrackRecord = {
  completedDrives: number;
  itemsReceived: number;
  drivesWithApprovedProof: number;
};

export type PublicNgoInfo = {
  organizationName: string;
  city?: string | null;
  legalStructure?: string | null;
  registrationNumber?: string | null;
  yearOfEstablishment?: string | null;
  registeredOfficeAddress?: string | null;
  verifiedAt?: string | null;
  website?: string | null;
  trackRecord?: PublicNgoTrackRecord | null;
  aboutUs?: string | null;
  /** The first authorized representative, shown as founder / trustee. */
  founderName?: string | null;
  founderDesignation?: string | null;
  /** The public page address, /ngos/{slug}. */
  slug?: string | null;
  /** Drop-off details for donors (optional; older servers omit them). */
  dropOffAddress?: string | null;
  handoverContactName?: string | null;
  handoverContactPhone?: string | null;
  availableDays?: string | string[] | null;
  availableHours?: string | null;
  /** Approved past activities, newest first. */
  activities?: PublicNgoActivity[] | null;
  pastActivities?: PublicNgoActivity[] | null;
};

/** The public NGO page, /ngos/{slug}. Name + designation only for representatives. */
export type PublicNgoProfile = {
  slug: string;
  organizationName: string;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  photoUrls?: string[];
  verifiedAt?: string | null;
  city?: string | null;
  state?: string | null;
  yearOfEstablishment?: string | null;
  aboutUs?: string | null;
  legalStructure?: string | null;
  registrationNumber?: string | null;
  registeredOfficeAddress?: string | null;
  website?: string | null;
  /** Up to 3 https links (the old website as the single link when none were added). */
  links?: string[] | null;
  organizationPhone?: string | null;
  officialEmail?: string | null;
  representatives?: { fullName: string; designation?: string | null }[];
  /** Registration certificate, 12A, 80G: short-lived links. */
  documents?: { label: string; url: string }[];
  trackRecord?: PublicNgoTrackRecord | null;
  activities?: PublicNgoActivity[];
  pastActivities?: PublicNgoActivity[] | null;
  liveDrives?: PublicNgoDrive[];
};

/** A 10-minute link to one of the signed-in NGO's own uploaded files (review step preview). */
export function getNgoFileLink(kind: "document" | "photo", id: number) {
  return request<{ url: string }>(`/api/v1/ngo-registration/files/${kind}/${id}/link`);
}

/**
 * A preview of one of the NGO's own uploads as a blob: URL. The file comes through the
 * API instead of a presigned S3 link, so the preview does not depend on the bucket's
 * region, CORS or the site's CSP for the bucket host. The caller may revoke it.
 */
export async function getNgoFilePreviewUrl(kind: "document" | "photo", id: number): Promise<string> {
  const response = await fetch(`${BASE_URL}/api/v1/ngo-registration/files/${kind}/${id}/content`, {
    credentials: "include",
  });
  if (!response.ok) throw new ApiError(response.status, "This file can't be shown right now.", null);
  return URL.createObjectURL(await response.blob());
}

/** One handover contact of a drive (phone +91XXXXXXXXXX). */
export type DriveHandoverContact = { name: string; phone: string | null; email?: string | null };

// ── The NGO editing its own public page ───────────────────────────────────────

/** Verified fields: a change waits for an admin. Cosmetic fields save at once. */
export type NgoProfileVerifiedField = "organizationName" | "panNumber" | "registrationNumber" | "officialEmail" | "registeredOfficeAddress" | "representatives";
/** A representative in a change request: added/replaced people carry every wizard detail; name/role edits only those two. */
export type NgoProfileRepresentative = {
  fullName: string; designation?: string | null; mobileNumber?: string | null; email?: string | null;
  panNumber?: string | null; idProofDocumentId?: number | null;
};
export type NgoProfileChangeRequest = {
  id: number; field: NgoProfileVerifiedField; oldValue?: string | null; newValue: string; reason?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED"; adminReason?: string | null; createdAt: string; decidedAt?: string | null;
};
export type NgoProfileManage = {
  slug: string; organizationName: string; panNumber?: string | null; registrationNumber?: string | null; officialEmail?: string | null;
  aboutUs?: string | null; organizationPhone?: string | null; registeredOfficeAddress?: string | null; links: string[];
  representatives: NgoProfileRepresentative[];
  photos: { id: number; type: "LOGO" | "COVER" | "OFFICE_PHOTO" | "ACTIVITY_PHOTO"; url: string }[];
  requests: NgoProfileChangeRequest[];
};
export function getMyNgoProfileManage() {
  return request<NgoProfileManage>("/api/v1/ngo/profile/manage");
}
export function updateNgoProfileCosmetic(body: { aboutUs?: string; organizationPhone?: string; registeredOfficeAddress?: string; links?: string[] }) {
  return request<NgoProfileManage>("/api/v1/ngo/profile/cosmetic", { method: "PUT", body: JSON.stringify(body) });
}
export async function uploadNgoProfilePhoto(type: "cover" | "logo" | "office_photo", file: File): Promise<NgoProfileManage> {
  const body = new FormData(); body.append("file", file);
  const res = await fetch(`${BASE_URL}/api/v1/ngo/profile/photos?type=${type}`, {
    method: "POST", body, credentials: "include",
  });
  if (!res.ok) {
    const r = await res.json().catch(() => null);
    throw new ApiError(res.status, r?.fieldErrors?.[0]?.message || r?.detail || "We couldn't upload the photo. Please try again.", r);
  }
  invalidateRequestCache();
  return (await res.json()) as NgoProfileManage;
}
export function removeNgoProfilePhoto(id: number) {
  return request<NgoProfileManage>(`/api/v1/ngo/profile/photos/${id}`, { method: "DELETE" });
}
/** A live document on /profile; a replacement waits for review (pendingRequestId). expiresAt is set only when known. */
export type NgoProfileDocument = {
  id: number; type: string; category?: string | null; fileName?: string | null; mimeType?: string | null; uploadedAt?: string | null;
  url?: string | null; expiresAt?: string | null; pendingRequestId?: number | null; pendingFileName?: string | null;
};
export function getMyNgoProfileDocuments() {
  return request<NgoProfileDocument[]>("/api/v1/ngo/profile/documents");
}
export function requestNgoProfileChange(field: NgoProfileVerifiedField | `documents.${string}`, newValue: string, reason?: string) {
  return request<NgoProfileChangeRequest>("/api/v1/ngo/profile/change-requests", { method: "POST", body: JSON.stringify({ field, newValue, reason }) });
}
export type AdminNgoProfileChange = {
  request: NgoProfileChangeRequest; ngoUserId: number; organizationName: string; slug?: string | null;
  /** Signed previews of the ID proofs in the old and new representatives (document id → link). */
  idProofUrls?: Record<string, string> | null;
  /** Admin who approved or refused it. */
  decidedBy?: string | null;
};
/** How many profile changes wait for review (the admin sidebar badge). */
export function adminGetNgoProfileChangesCount() {
  return request<{ pending: number }>("/api/v1/admin/ngo-profile-changes/count");
}
export function adminGetNgoProfileChanges(status = "PENDING", q = "") {
  const qs = new URLSearchParams({ status, ...(q.trim() ? { q: q.trim() } : {}) });
  return request<AdminNgoProfileChange[]>(`/api/v1/admin/ngo-profile-changes?${qs}`);
}
export function adminApproveNgoProfileChange(id: number) {
  return request<NgoProfileChangeRequest>(`/api/v1/admin/ngo-profile-changes/${id}/approve`, { method: "POST" });
}
export function adminRejectNgoProfileChange(id: number, reason: string) {
  return request<NgoProfileChangeRequest>(`/api/v1/admin/ngo-profile-changes/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
}

export function getPublicNgo(slug: string) {
  return request<PublicNgoProfile>(`/api/v1/ngos/${encodeURIComponent(slug)}`);
}

export function getPublicNgoSlugs() {
  return request<{ slugs: string[] }>("/api/v1/ngos");
}

/** An approved NGO edits its About us (100-2000 characters, or empty to clear). */
export function updateNgoAboutUs(aboutUs: string) {
  return request<{ aboutUs?: string }>("/api/v1/ngo/about-us", { method: "PUT", body: JSON.stringify({ aboutUs }) });
}

export type NgoActivityStatus = "PENDING" | "APPROVED" | "REJECTED";
export type NgoActivityMedia = { id: number; mediaType: "IMAGE" | "VIDEO"; url: string | null; status: string };
export type NgoActivity = {
  id: number; title: string; activityDate: string; description?: string | null; consentGiven?: boolean;
  status: NgoActivityStatus; rejectionReason?: string | null; sortOrder: number; media: NgoActivityMedia[];
};
export type NgoActivityInput = { title: string; activityDate: string; description?: string; consentGiven?: boolean };

export function getMyNgoActivities() {
  return request<NgoActivity[]>("/api/v1/ngo/activities");
}
export function createNgoActivity(body: NgoActivityInput) {
  return request<NgoActivity>("/api/v1/ngo/activities", { method: "POST", body: JSON.stringify(body) });
}
export function updateNgoActivity(id: number, body: NgoActivityInput) {
  return request<NgoActivity>(`/api/v1/ngo/activities/${id}`, { method: "PUT", body: JSON.stringify(body) });
}
export function deleteNgoActivity(id: number) {
  return request<void>(`/api/v1/ngo/activities/${id}`, { method: "DELETE" });
}
export function reorderNgoActivities(ids: number[]) {
  return request<NgoActivity[]>("/api/v1/ngo/activities/order", { method: "PUT", body: JSON.stringify({ ids }) });
}
export async function uploadNgoActivityPhoto(id: number, file: File): Promise<NgoActivity> {
  const form = new FormData();
  form.append("file", file);
  // Native fetch: request() would set a JSON content type.
  const res = await fetch(`${BASE_URL}/api/v1/ngo/activities/${id}/photos`, { method: "POST", body: form, credentials: "include" });
  if (!res.ok) {
    let message = res.statusText;
    try { const b = await res.json(); message = b?.fieldErrors?.[0]?.message || b?.detail || message; } catch { /* keep statusText */ }
    throw new Error(message || "Upload failed");
  }
  invalidateRequestCache();
  return res.json();
}
export function dismissNgoActivityEditNote(id: number) {
  return request<NgoActivity>(`/api/v1/ngo/activities/${id}/edit-note`, { method: "DELETE" });
}
export function removeNgoActivityMedia(id: number, mediaId: number) {
  return request<NgoActivity>(`/api/v1/ngo/activities/${id}/media/${mediaId}`, { method: "DELETE" });
}
export function getNgoActivityVideoCapability() {
  return request<OfferVideoCapability>("/api/v1/ngo/activities/video/capability");
}
export function createNgoActivityVideoSlot(id: number, contentLength: number, contentType?: string) {
  const type = contentType ? `&contentType=${encodeURIComponent(contentType)}` : "";
  return request<OfferVideoSlot>(`/api/v1/ngo/activities/${id}/video/slot?contentLength=${contentLength}${type}`, { method: "POST" });
}
export function finalizeNgoActivityVideo(id: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/ngo/activities/${id}/video/${mediaId}/finalize`, { method: "POST" });
}
export function getNgoActivityVideoStatus(id: number, mediaId: number) {
  return request<OfferVideoStatus>(`/api/v1/ngo/activities/${id}/video/${mediaId}`);
}
export function deleteNgoActivityVideo(id: number, mediaId: number) {
  return request<void>(`/api/v1/ngo/activities/${id}/video/${mediaId}`, { method: "DELETE" });
}

export type AdminNgoActivity = { applicationUnderReview?: boolean; editOfLive?: boolean; resubmitted?: boolean; decidedBy?: string | null; decidedAt?: string | null; activity: NgoActivity; ngoUserId: number; organizationName?: string | null };
export function getPendingNgoActivities(status = "PENDING") {
  return request<AdminNgoActivity[]>(`/api/v1/admin/ngo-activities?status=${encodeURIComponent(status)}`);
}
export function approveNgoActivity(id: number) {
  return request<NgoActivity>(`/api/v1/admin/ngo-activities/${id}/approve`, { method: "PATCH" });
}
export function rejectNgoActivity(id: number, reason: string) {
  return request<NgoActivity>(`/api/v1/admin/ngo-activities/${id}/reject`, { method: "PATCH", body: JSON.stringify({ reason }) });
}

/** A LIVE drive as the public sees it (GET /api/v1/drives). */
export type PublicNgoDrive = {
  id: number;
  title: string;
  tagline?: string | null;
  category: string;
  itemName: string;
  quantityNeeded: number;
  unit: string;
  condition?: string;
  /** Donor item conditions the drive accepts (server rule); empty or missing means any. */
  acceptedConditions?: string[];
  /** Plain-language rule, e.g. "Accepts: Unused, Like New". */
  conditionRule?: string | null;
  details?: string;
  referencePhotoUrl?: string | null;
  photoUrls?: string[] | null;
  description?: string;
  whoFor?: string | null;
  whyNow?: string | null;
  whatChanges?: string | null;
  mustBeWorking?: boolean | null;
  requireClean?: boolean | null;
  locationArea?: string | null;
  locationCity?: string | null;
  /** Pickup available within this distance (km); null on older drives. */
  pickupRadiusKm?: number | null;
  /** The drive's drop-off point (what donors go to). Falls back to the registered office when absent. */
  dropOffAddress?: string | null;
  urgency?: string | null;
  beneficiaryGroup?: string;
  beneficiaryGroups?: string[];
  categoryDetails?: DriveCategoryDetails | null;
  beneficiaryCount?: number;
  beneficiaryDescription?: string | null;
  neededBy?: string | null;
  availableDays?: string[];
  availableFrom?: string;
  availableTo?: string;
  handoverMode?: string | null;
  changemakerName?: string | null;
  changemakerRole?: string | null;
  changemakerPhotoUrl?: string | null;
  changemakerWhy?: string | null;
  pastWorkUrl?: string | null;
  quantityPledged: number;
  quantityReceived: number;
  stillNeeded?: number;
  status: string;
  ngoOrganizationName?: string | null;
  ngoCity?: string | null;
  verified?: boolean;
  ngo?: PublicNgoInfo | null;
  /** Distinct donors whose offers the NGO accepted (or later). */
  donorCount?: number;
  driveType?: string;
  taxBenefit?: boolean;
  /** The drive's own cover photo. When present (even null) it replaces referencePhotoUrl on cards. */
  coverPhotoUrl?: string | null;
  /** The drive's pin, when the server shares it (used for the pickup-radius check). */
  latitude?: number | null;
  longitude?: number | null;
  locationLatitude?: number | null;
  locationLongitude?: number | null;
  /** Approved NGO past activities, newest first (detail endpoint). */
  pastActivities?: PublicNgoActivity[] | null;
};

/** One approved NGO past activity, as the public drive / NGO pages show it. */
export type PublicNgoActivity = {
  id: number;
  title: string;
  activityDate?: string | null;
  description?: string | null;
  status?: string | null;
  coverPhotoUrl?: string | null;
  media?: { mediaType?: string | null; url?: string | null }[] | null;
};

// ── Admin: NGO drives, drive offers, distribution proofs ────────────────────

export type AdminDriveStatusFilter = "PENDING_REVIEW" | "CHANGES_REQUESTED" | "LIVE" | "FULLY_PLEDGED"
  | "COLLECTION_COMPLETE" | "PROOF_SUBMITTED" | "FULFILLED" | "CLOSED" | "CANCELLED" | "REJECTED";

export function adminGetNgoDrives(status: AdminDriveStatusFilter = "PENDING_REVIEW") {
  return request<NgoDrive[]>(`/api/v1/admin/ngo-drives?status=${status}`);
}
export function adminGetNgoDrive(id: number) {
  return request<NgoDrive>(`/api/v1/admin/ngo-drives/${id}`);
}
export function adminGetNgoDriveNgo(id: number) {
  return request<{ ngoUserId: number; ngoName: string; applicationId?: string; applicationStatus?: string }>(
    `/api/v1/admin/ngo-drives/${id}/ngo`);
}
export function adminApproveNgoDrive(id: number) {
  return request<NgoDrive>(`/api/v1/admin/ngo-drives/${id}/approve`, { method: "PATCH" });
}
export function adminRequestNgoDriveChanges(id: number, reason: string) {
  return request<NgoDrive>(`/api/v1/admin/ngo-drives/${id}/request-changes`, { method: "PATCH", body: JSON.stringify({ reason }) });
}
export function adminRejectNgoDrive(id: number, reason: string) {
  return request<NgoDrive>(`/api/v1/admin/ngo-drives/${id}/reject`, { method: "PATCH", body: JSON.stringify({ reason }) });
}
export type AdminProofDrive = NgoDrive & {
  proofDecision?: "APPROVED" | "REJECTED" | null; proofDecidedBy?: string | null; proofDecidedAt?: string | null; proofDecisionReason?: string | null;
  distributionProofUrls?: string | null; distributionProofSubmittedAt?: string | null; beneficiariesReached?: number | null;
  proofDistributedOn?: string | null; proofLocation?: string | null; proofQuantityDistributed?: number | null;
  proofNote?: string | null; proofConsentConfirmed?: boolean | null; proofFacesBlurred?: boolean | null;
  /** Signed photo links, when the server sends them as a list. */
  proofPhotoUrls?: string[] | null;
  collectionStartedAt?: string | null; collectionCompletedAt?: string | null; liveAt?: string | null;
  proofRejectionReason?: string | null; previousRejectionReason?: string | null; previousProofRejectionReason?: string | null;
  ngoName?: string | null;
  donors?: NgoDriveReportDonor[] | null;
  proofDonors?: Partial<NgoDriveReportDonor>[] | null;
};
export function adminGetNgoDriveProofs(status = "PENDING") {
  return request<AdminProofDrive[]>(`/api/v1/admin/ngo-drives/proofs?status=${encodeURIComponent(status)}`);
}
export function adminApproveNgoDriveProof(id: number) {
  return request<void>(`/api/v1/admin/ngo-drives/${id}/proof/approve`, { method: "PATCH" });
}
export function adminRejectNgoDriveProof(id: number, reason: string) {
  return request<void>(`/api/v1/admin/ngo-drives/${id}/proof/reject`, { method: "PATCH", body: JSON.stringify({ reason }) });
}
export type AdminPendingDriveOffer = {
  id: number; status: string; submittedAt?: string | null; matchScore?: number | null;
  compatibilityIndicator?: string | null; driveId: number; driveTitle: string; driveItemName?: string;
  driveUnit?: string; ngoName?: string; donorName?: string; donorCity?: string | null;
  quantity?: number; condition?: string; approximateAge?: string; knownDefects?: string;
  notesForNgo?: string; handoverMethod?: string;
  sizeSpec?: string | null; ageRange?: string | null; confirmedWorking?: boolean | null; confirmedClean?: boolean | null;
};
export function adminGetPendingNgoDriveOffers() {
  return request<AdminPendingDriveOffer[]>("/api/v1/admin/ngo-drive-offers/pending");
}
/** Filter groups the backend accepts (AdminNgoDriveOfferController.FILTERS). */
export type AdminDriveOfferFilter = "PENDING" | "APPROVED" | "IN_HANDOVER" | "COMPLETED" | "REJECTED" | "CANCELLED";
export function adminGetNgoDriveOffers(status: AdminDriveOfferFilter = "PENDING") {
  return request<AdminPendingDriveOffer[]>(`/api/v1/admin/ngo-drive-offers?status=${status}`);
}
export type AdminDriveOfferDetail = AdminPendingDriveOffer & {
  rejectionReason?: string | null; ngoDeclineReason?: string | null; photos: string[];
  handover?: {
    method: string | null; scheduledAt: string | null; atRisk: boolean; rescheduleCount: number;
    donorConfirmedAt?: string | null; ngoConfirmedAt?: string | null; otpVerified?: boolean;
  };
};
export function adminGetNgoDriveOffer(id: number) {
  return request<AdminDriveOfferDetail>(`/api/v1/admin/ngo-drive-offers/${id}`);
}
export function adminApproveNgoDriveOffer(id: number) {
  return request<unknown>(`/api/v1/admin/ngo-drive-offers/${id}/approve`, { method: "PATCH" });
}
export function adminRejectNgoDriveOffer(id: number, reason: string) {
  return request<unknown>(`/api/v1/admin/ngo-drive-offers/${id}/reject`, { method: "PATCH", body: JSON.stringify({ reason }) });
}

/** LIVE drives only; the backend filters by status itself and accepts just `category`. */
export async function getNgoDrives(category?: string): Promise<PublicNgoDrive[]> {
  const query = category ? `?category=${encodeURIComponent(category)}` : "";
  return await request<PublicNgoDrive[]>(`/api/v1/drives${query}`, { silent401: true, ignoreWrites: true });
}

/** Edits a drive in PENDING_REVIEW or CHANGES_REQUESTED; the backend puts it back to PENDING_REVIEW. */
export async function updateNgoDrive(id: number, payload: CreateNgoDrivePayload): Promise<NgoDrive> {
  return await request<NgoDrive>(`/api/v1/ngo-drives/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Uploads a drive's reference photo and returns its URL (never a data URL). */
/** Uploads a drive wizard photo: url is stored with the drive, previewUrl is for showing it now. */
export async function uploadNgoDriveReferencePhoto(file: File): Promise<{ url: string; previewUrl: string }> {
  const body = new FormData(); body.append("file", file);
  const response = await fetch(`${BASE_URL}/api/v1/ngo-drives/uploads/reference-photo`, {
    method: "POST", body, credentials: "include",
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new ApiError(response.status, result?.fieldErrors?.[0]?.message || result?.detail || "We could not upload the photo. Please try again.", result);
  }
  const { url, previewUrl } = await response.json() as { url: string; previewUrl?: string };
  return { url, previewUrl: previewUrl || url };
}

/** The wizard removed or replaced a photo: the server deletes it unless a drive still uses it. */
export async function deleteUnusedNgoDrivePhoto(url: string): Promise<void> {
  await request(`/api/v1/ngo-drives/uploads/reference-photo?url=${encodeURIComponent(url)}`, { method: "DELETE" });
}

/** The NGO's server-side drive wizard draft, or null when there is none. */
/** Fresh preview links, by plain url, for this NGO's own drive uploads. */
export function getNgoDrivePhotoPreviews(urls: string[]) {
  return request<Record<string, string>>("/api/v1/ngo-drives/uploads/previews", { method: "POST", body: JSON.stringify({ urls }) });
}

export async function getNgoDriveDraft(): Promise<{ payload: Record<string, unknown>; updatedAt: string } | null> {
  const r = await request<{ payload: Record<string, unknown>; updatedAt: string } | undefined>("/api/v1/ngo-drives/draft");
  return r && r.payload ? r : null;
}

export async function saveNgoDriveDraft(payload: Record<string, unknown>): Promise<void> {
  await request("/api/v1/ngo-drives/draft", { method: "PUT", body: JSON.stringify({ payload }) });
}

export async function deleteNgoDriveDraft(): Promise<void> {
  await request("/api/v1/ngo-drives/draft", { method: "DELETE" });
}

export async function getNgoDrive(id: number): Promise<PublicNgoDrive> {
  return await request<PublicNgoDrive>(`/api/v1/drives/${id}`);
}

export async function cancelNgoDrive(driveId: number): Promise<void> {
  await request(`/api/v1/ngo-drives/${driveId}/cancel`, { method: "POST" });
}

export async function getMyNgoDrives(): Promise<NgoDrive[]> {
  return await request<NgoDrive[]>("/api/v1/ngo-drives/mine");
}

export async function getNgoDriveDetail(id: number): Promise<NgoDrive> {
  return await request<NgoDrive>(`/api/v1/ngo-drives/${id}`);
}

export type NgoDriveOfferResponse = {
  id: number;
  /** UTC instant when the post-handover issue window closes (backend-computed; 3 days). Absent on older servers. */
  issueWindowEndsAt?: string | null;
  driveId: number;
  donorDisplayName: string;
  status: string;
  quantity?: number;
  /** Set when the NGO accepted part of the offer: what the donor first offered. */
  offeredQuantity?: number | null;
  condition?: string;
  approximateAge?: string;
  sizeSpec?: string | null;
  ageRange?: string | null;
  confirmedWorking?: boolean | null;
  confirmedClean?: boolean | null;
  knownDefects?: string;
  notesForNgo?: string;
  handoverMethod?: string;
  pickupCity?: string;
  pickupLocality?: string;
  pickupPincode?: string;
  /** Where the items are (step 1). The NGO sees only city, locality and distance. */
  donorCity?: string | null;
  donorLocality?: string | null;
  donorPincode?: string | null;
  donorLatitude?: number | null;
  donorLongitude?: number | null;
  /** Distance to the drive in km; null when the drive has no pickup radius. */
  distanceKm?: number | null;
  /** True when the items are outside the NGO's pickup radius: drop-off only. */
  dropOffOnly?: boolean | null;
  driveLocationArea?: string | null;
  /** The drive's full drop-off address (optional; older servers/drives omit it). */
  driveDropOffAddress?: string | null;
  dropOffAddress?: string | null;
  dropOffAddressDisplay?: string | null;
  driveLocationPincode?: string | null;
  driveNeededBy?: string | null;
  driveLocationCity?: string | null;
  pickupRadiusKm?: number | null;
  rejectionReason?: string;
  ngoDeclineReason?: string;
  /** Photos the NGO took of the items it received at the handover. */
  receiptPhotos?: string[];
  /** The donor's handover photos, taken before showing the code. */
  handoverPhotos?: string[];
  /** Once the NGO received the items: when, and how many. */
  receivedAt?: string | null;
  receivedQuantity?: number | null;
  submittedAt?: string;
  driveTitle: string;
  ngoName: string;
  driveQuantityNeeded: number;
  driveQuantityReceived: number;
  driveQuantityPledged: number;
  media?: Array<{
    id: number;
    mediaUrl: string;
    mediaType: string;
    status: string;
    sortOrder: number;
    /** VIDEO only: short-lived URL to the screened copy, once approved. */
    playbackUrl?: string | null;
    durationMs?: number | null;
  }>;
  driveStatus?: string;
  driveItemName?: string;
  driveUnit?: string;
  /** The NGO's handover window: MON..SUN and HH:mm. */
  driveAvailableDays?: string[];
  driveAvailableFrom?: string | null;
  driveAvailableTo?: string | null;
  /** Shared once the NGO has accepted the offer. */
  handoverDetails?: {
    organizationName: string;
    registeredOfficeAddress?: string | null;
    dropOffAddress?: string | null;
    dropOffAddressDisplay?: string | null;
    contactName?: string | null;
    contactPhone?: string | null;
    /** Every handover contact, first = primary; phones are null until the NGO allows calls. */
    contacts?: DriveHandoverContact[] | null;
    availableDays?: string | null;
    availableHours?: string | null;
  };
  ngoAllowsDonorCall?: boolean | null;
  /** The donor lets the assigned pickup person see their phone. */
  donorAllowsVolunteerCall?: boolean | null;
  /** Who collects this pickup; phone only when the NGO allows calls. */
  assignedPerson?: { name: string; role?: string | null; phone?: string | null } | null;
  /** Issued once the handover completes. */
  certificateIssued?: boolean | null;
  certificateNumber?: string | null;
  certificateIssuedAt?: string | null;
  /** The drive's pin (for the pickup-radius check). */
  driveLocationLatitude?: number | null;
  driveLocationLongitude?: number | null;
  /** Distribution proof on the offer itself, once approved (photo links freshly signed). */
  proofPublished?: boolean | null;
  proofQuantityDistributed?: number | null;
  proofDistributedOn?: string | null;
  proofLocation?: string | null;
  proofNote?: string | null;
  proofPhotoUrls?: string[] | null;
  /** Distribution proof, once the admin approved it (optional fields). */
  driveBeneficiariesReached?: number | null;
  driveBeneficiaryGroup?: string | null;
};

export type DriveOfferLocation = {
  country: string; state: string; city: string; locality: string; pincode: string;
  latitude: number; longitude: number;
};

/** Saves where the items are; the server works out the distance and the pickup rule. */
export async function saveNgoDriveOfferLocation(offerId: number, loc: DriveOfferLocation): Promise<NgoDriveOfferResponse> {
  return request<NgoDriveOfferResponse>(`/api/v1/drive-offers/${offerId}/location`, { method: "PUT", body: JSON.stringify(loc) });
}

/** The donor's drive offers the NGO has accepted, not yet completed (Matches tab, NGO segment). */
export function getMyAcceptedNgoDriveOffers() {
  return request<NgoDriveOfferResponse[]>("/api/v1/drive-offers/mine/accepted");
}

/** Chat between a drive offer's donor and the drive's NGO; same message shape as the match chat. */
export const driveOfferChat = {
  messages: (offerId: number) => request<ChatMessage[]>(`/api/v1/drive-offers/${offerId}/chat/messages`),
  since: (offerId: number, since: string) =>
    request<ChatMessage[]>(`/api/v1/drive-offers/${offerId}/chat/messages/since?since=${encodeURIComponent(since)}`),
  send: (offerId: number, content: string) =>
    request<ChatMessage>(`/api/v1/drive-offers/${offerId}/chat/messages`, { method: "POST", body: JSON.stringify({ content }) }),
  markRead: (offerId: number) => request<void>(`/api/v1/drive-offers/${offerId}/chat/messages/read`, { method: "POST" }),
  unreadCount: (offerId: number) => request<{ count: number }>(`/api/v1/drive-offers/${offerId}/chat/messages/unread-count`),
};

export async function createNgoDriveOfferDraft(driveId: number): Promise<{ id: number }> {
  return await request<{ id: number }>(`/api/v1/drives/${driveId}/offers/draft`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function uploadNgoDriveOfferMedia(offerId: number, formData: FormData): Promise<any> {
  // Native fetch because request() sets Content-Type: application/json. Auth is the
  // session cookie, like every other upload (the old ck_token header no longer exists).
  const res = await fetch(`${BASE_URL}/api/v1/drive-offers/${offerId}/media`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(errorBody || res.statusText);
  }
  return await res.json();
}

export async function deleteNgoDriveOfferMedia(offerId: number, mediaId: number): Promise<void> {
  await request(`/api/v1/drive-offers/${offerId}/media/${mediaId}`, { method: "DELETE" });
}

export async function updateNgoDriveOfferItem(offerId: number, data: Partial<NgoDriveOfferResponse>): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/drive-offers/${offerId}/item-details`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function submitNgoDriveOffer(offerId: number): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/drive-offers/${offerId}/submit`, {
    method: "POST",
    body: JSON.stringify({ declarationsAccepted: true }),
  });
}

export async function cancelNgoDriveOffer(offerId: number, reason: string): Promise<void> {
  await request(`/api/v1/drive-offers/${offerId}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function getMyNgoDriveOffers(): Promise<NgoDriveOfferResponse[]> {
  return await request<NgoDriveOfferResponse[]>("/api/v1/drive-offers/mine");
}

export async function getNgoDriveOffer(offerId: number): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/drive-offers/${offerId}`);
}

export async function getNgoDriveOffersForNgo(driveId: number, status?: string): Promise<NgoDriveOfferResponse[]> {
  const query = status ? `?status=${status}` : "";
  return await request<NgoDriveOfferResponse[]>(`/api/v1/ngo-drives/${driveId}/offers${query}`);
}

export async function reviewNgoDriveOffer(driveId: number, offerId: number, decision: "ACCEPT" | "DECLINE", reason?: string, acceptedQuantity?: number): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/review`, {
    method: "POST",
    // acceptedQuantity: accept only part of the offer; the rest goes back to the drive.
    body: JSON.stringify({ decision, reason, ...(acceptedQuantity != null ? { acceptedQuantity: String(acceptedQuantity) } : {}) }),
  });
}

/** Accept or decline several offers on one drive at once (all or nothing). */
export async function reviewNgoDriveOffersBulk(driveId: number, offerIds: number[], decision: "ACCEPT" | "DECLINE", reason?: string): Promise<NgoDriveOfferResponse[]> {
  return await request<NgoDriveOfferResponse[]>(`/api/v1/ngo-drives/${driveId}/offers/review-bulk`, {
    method: "POST",
    body: JSON.stringify({ offerIds, decision, reason }),
  });
}

export async function releaseNgoDriveOffer(driveId: number, offerId: number, reason?: string): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/release`, {
    method: "POST",
    ...(reason ? { body: JSON.stringify({ reason }) } : {}),
  });
}

export async function setNgoDriveOfferCallPermission(driveId: number, offerId: number, allowed: boolean): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/call-permission?allowed=${allowed}`, {
    method: "POST",
  });
}

export type NgoDriveOfferHandoverRecordResponse = {
  id: number;
  /** The drive's drop-off address (stored, else locality + city + PIN). */
  dropOffAddress?: string | null;
  dropOffAddressDisplay?: string | null;
  offerId: number;
  method: string | null;
  scheduledDateTime: string | null;
  locationAddress: string | null;
  locationLatitude: number | null;
  locationLongitude: number | null;
  transportArrangedBy: string | null;
  transportCostBornBy: string | null;
  packagingResponsibility: string | null;
  courierName: string | null;
  rescheduleCount: number;
  lastRescheduledAt: string | null;
  rescheduleReason: string | null;
  atRisk: boolean;
  confirmation: {
    /** A volunteer's name, or "the NGO". */
    codeConfirmedBy?: string | null;
    photoAddedBy?: string | null;
    deliveryOtp: string | null;
    otpVerified: boolean;
    otpVerifiedAt: string | null;
    donorConfirmedQty: number | null;
    donorConfirmedAt: string | null;
    ngoConfirmedQty: number | null;
    ngoConfirmedAt: string | null;
  } | null;
};

/**
 * Drive handover times are Indian wall-clock times (the form sends no zone and the
 * backend checks them against the NGO's IST hours), but the JSON comes back tagged as
 * UTC like every other timestamp. Re-tag them as +05:30 so they display as picked
 * (11:00 was showing as 4:30 pm).
 */
export function istWallTime(v: string | null | undefined): string | null {
  if (!v) return v ?? null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:[zZ]|[+-]00:?00)?$/.exec(v.trim());
  return m ? `${m[1]}+05:30` : v;
}
function withIstSchedule<T extends { scheduledDateTime?: string | null } | null | undefined>(r: T): T {
  if (r && typeof r === "object" && "scheduledDateTime" in r) {
    return { ...r, scheduledDateTime: istWallTime(r.scheduledDateTime) } as T;
  }
  return r;
}

export async function scheduleNgoDriveOfferHandover(offerId: number, data: any): Promise<NgoDriveOfferHandoverRecordResponse> {
  return withIstSchedule(await request<NgoDriveOfferHandoverRecordResponse>(`/api/v1/drive-offers/${offerId}/schedule-handover`, {
    method: "POST",
    body: JSON.stringify(data),
  }));
}
export async function rescheduleNgoDriveOfferHandover(offerId: number, data: any): Promise<NgoDriveOfferHandoverRecordResponse> {
  return withIstSchedule(await request<NgoDriveOfferHandoverRecordResponse>(`/api/v1/drive-offers/${offerId}/reschedule-handover`, {
    method: "POST",
    body: JSON.stringify(data),
  }));
}
/** The same code for 30 minutes; `renew` asks for a new one. Needs a donor handover photo first. */
export async function generateNgoDriveOfferHandoverOtp(offerId: number, renew = false): Promise<{ otp: string }> {
  return await request<{ otp: string }>(`/api/v1/drive-offers/${offerId}/generate-otp${renew ? "?renew=true" : ""}`, {
    method: "POST",
  });
}

/**
 * Handover photo uploads: retried twice on a network error or a server error (5xx), never on a
 * refusal (4xx: wrong state, too many photos). The first upload after a quiet spell could fail on
 * a busy server and the photo had to be retaken; a short retry usually goes through.
 */
async function postHandoverPhotos(url: string, files: File[], headers: Record<string, string> = {}, credentials: RequestCredentials = "include"): Promise<Response> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 900 * attempt));
    const formData = new FormData();
    files.forEach((f) => formData.append("files", f));
    try {
      const res = await fetch(url, { method: "POST", body: formData, credentials, headers });
      if (res.ok || res.status < 500) return res;
      lastError = new ApiError(res.status, "The server was busy. Please try again.");
    } catch (e) {
      lastError = e; // network drop / timeout
    }
  }
  throw lastError instanceof ApiError ? lastError : new ApiError(0, "We couldn't reach the server. Check your connection and try again.");
}

/** A refusal's message from the server (JSON detail / field errors / plain text), or the fallback. */
async function photoError(res: Response, fallback: string): Promise<ApiError> {
  const raw = await res.text().catch(() => "");
  let msg = "";
  try {
    const body = JSON.parse(raw) as { detail?: string; message?: string; fieldErrors?: { message?: string }[] };
    msg = body.fieldErrors?.map((f) => f.message).filter(Boolean).join(" ") || body.detail || body.message || "";
  } catch { msg = raw && raw.length < 300 && !raw.trimStart().startsWith("<") ? raw : ""; }
  return new ApiError(res.status, msg || fallback);
}

/** The donor's handover photos (1 to 5), taken before showing the code. */
export async function uploadNgoDriveHandoverPhotos(offerId: number, files: File[]): Promise<string[]> {
  const res = await postHandoverPhotos(`${BASE_URL}/api/v1/drive-offers/${offerId}/handover-photos`, files);
  if (!res.ok) throw await photoError(res, "We couldn't upload that photo.");
  return await res.json();
}
export async function confirmNgoDriveOfferHandoverDonor(offerId: number, data: any): Promise<NgoDriveOfferHandoverRecordResponse> {
  return withIstSchedule(await request<NgoDriveOfferHandoverRecordResponse>(`/api/v1/drive-offers/${offerId}/confirm-handover`, {
    method: "POST",
    body: JSON.stringify(data),
  }));
}
export async function confirmNgoDriveOfferHandoverNgo(driveId: number, offerId: number, data: any): Promise<NgoDriveOfferHandoverRecordResponse> {
  return withIstSchedule(await request<NgoDriveOfferHandoverRecordResponse>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/confirm-handover`, {
    method: "POST",
    body: JSON.stringify(data),
  }));
}


export async function closeNgoDrive(driveId: number, data: { reason: string }): Promise<void> {
  return await request<void>(`/api/v1/ngo-drives/${driveId}/close`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
export type DistributionProofDetails = {
  distributedOn?: string; location?: string; quantityDistributed?: number; note?: string; consentConfirmed?: boolean;
};

export async function uploadDistributionProof(driveId: number, files: File[], beneficiariesReached: number, details: DistributionProofDetails = {}): Promise<void> {
  const formData = new FormData();
  files.forEach((f) => formData.append("files", f));
  formData.append("beneficiariesReached", String(beneficiariesReached));
  // Optional details: only what the NGO filled in.
  Object.entries(details).forEach(([k, v]) => { if (v !== undefined && v !== "") formData.append(k, String(v)); });
  const res = await fetch(`${BASE_URL}/api/v1/ngo-drives/${driveId}/distribution-proof`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });
  if (!res.ok) throw new Error((await res.text().catch(() => "")) || "Upload failed");
}

/** The planned handover of a drive offer (donor or the drive's NGO); null until the donor plans it. */
export async function getNgoDriveOfferHandover(offerId: number): Promise<NgoDriveOfferHandoverRecordResponse | null> {
  const record = await request<NgoDriveOfferHandoverRecordResponse | undefined>(`/api/v1/drive-offers/${offerId}/handover`);
  return withIstSchedule(record ?? null);
}

/** One offer to the NGO's own drive (the donor-only /drive-offers/{id} refuses the NGO). */
export async function getNgoDriveOfferForNgo(driveId: number, offerId: number): Promise<NgoDriveOfferResponse> {
  return await request<NgoDriveOfferResponse>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}`);
}

/** Photos the NGO takes of the items it received; needed before it confirms the handover. */
export async function uploadNgoDriveReceiptPhotos(driveId: number, offerId: number, files: File[]): Promise<string[]> {
  const res = await postHandoverPhotos(`${BASE_URL}/api/v1/ngo-drives/${driveId}/offers/${offerId}/receipt-photos`, files);
  if (!res.ok) throw await photoError(res, "We couldn't upload those photos.");
  return await res.json();
}


export function getNgoDriveOfferCertificate(offerId: number) {
  return request<Certificate>(`/api/v1/drive-offers/${offerId}/certificate`);
}

/** Downloads the server-rendered drive certificate PDF (donor only) as a file. */
export async function downloadNgoDriveOfferCertificatePdf(offerId: number, certificateNumber?: string) {
  const res = await fetch(`${BASE_URL}/api/v1/drive-offers/${offerId}/certificate/pdf`, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, "Couldn't download the certificate", {});
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `CauseKind-Certificate-${certificateNumber ?? offerId}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export type NgoDriveProofResponse = {
  id: number;
  driveId: number;
  uploadedAt: string;
  media: { mediaUrl: string; mediaType: string }[];
  quantityDistributed: number;
  /** People reached at the distribution, as reported with the proof (null on older proofs). */
  beneficiariesReached?: number | null;
  ngoStatement: string | null;
  status: string;
  /** Proof details (null on older proofs). */
  distributedOn?: string | null;
  location?: string | null;
  ngoName?: string | null;
  itemName?: string | null;
  beneficiaryGroup?: string | null;
};

/** The NGO's own report for one of its drives: the proof plus the donors whose items were received (owner only). */
export type NgoDriveReportDonor = {
  offerId: number; donorName: string; quantity: number | null; offeredAt: string | null; receivedAt: string | null;
  handoverMethod: string | null; handoverPhotos: string[];
};
export type NgoDriveReport = {
  driveId: number; title: string; status: string; quantityNeeded: number; quantityReceived: number; unit: string | null;
  itemName: string | null; beneficiaryCount: number | null; beneficiaryGroup: string | null;
  proof: NgoDriveProofResponse | null; donors: NgoDriveReportDonor[]; totalDonors: number; totalReceived: number;
};
export async function getNgoDriveReport(driveId: number): Promise<NgoDriveReport> {
  return await request<NgoDriveReport>(`/api/v1/ngo-drives/${driveId}/report`);
}

export async function getNgoDriveProof(driveId: number): Promise<NgoDriveProofResponse> {
  return await request<NgoDriveProofResponse>(`/api/v1/drives/${driveId}/proof`);
}

// ── Fundraising applications (Phase A, 2026-10-16) ──────────────────────────
// Backend: FundraisingApplicationController / AdminFundraisingApplicationController.
// Every call 404s while the backend's fundraising.enabled is false.

export type FundraisingStatus =
  | "DRAFT" | "SUBMITTED" | "IN_REVIEW" | "INFORMATION_REQUESTED" | "RESUBMITTED"
  | "APPROVED" | "NOT_APPROVED" | "WITHDRAWN" | "EXPIRED";
export type FundraisingCategory = "MEDICAL" | "EDUCATION" | "EMERGENCY_HOUSEHOLD" | "OTHER";
export type FundraisingEvidenceType =
  | "ORGANISER_ID" | "ADDRESS_PROOF" | "MEDICAL_REPORT" | "TREATMENT_ESTIMATE" | "ENROLMENT_PROOF"
  | "FEE_STATEMENT" | "EVENT_EVIDENCE" | "CONSENT" | "RELATIONSHIP_PROOF" | "COST_PROOF"
  | "STUDENT_ID" | "MARKSHEET" | "NEED_PROOF" | "INSTITUTION_LETTER" | "OTHER";
/**
 * One document requirement from the server (FundraisingEvidenceRules): met by any one of anyOf.
 * MISSING: needed now. NEXT_SUBMISSION: needed before resubmitting (sent under the old rule).
 * HISTORICAL: closed application, shown for reference.
 */
export type FundraisingEvidenceRequirement = {
  key: string; anyOf: FundraisingEvidenceType[]; state: "MET" | "MISSING" | "NEXT_SUBMISSION" | "HISTORICAL";
};
export type FundraisingScope = "THIS_NEED" | "ACCOUNT";

export type FundraisingCostItem = {
  expense: string; amount: number | null; reference: string | null;
  /** The COST_PROOF document attached to this row (applications only). */
  evidenceId?: number | null;
};
export type FundraisingEvidence = {
  id: number; type: FundraisingEvidenceType; fileName: string | null; fromProfile: boolean;
  superseded: boolean; uploadedAt: string; viewUrl: string | null;
};
export type FundraisingInfoRequest = {
  id: number; section: string; question: string; response: string | null; askedAt: string; respondedAt: string | null;
};
export type FundraisingApplication = {
  id: number; reference: string; version: number; status: FundraisingStatus; category: FundraisingCategory | null;
  forSelf: boolean; beneficiaryLegalName: string | null; beneficiaryDisplayName: string | null;
  beneficiaryAgeRange: string | null; relationship: string | null; authorityExplanation: string | null;
  whatHappened: string | null; urgency: string | null; requestedAmount: number | null; insuranceAmount: number | null;
  ownContribution: number | null; grantsAmount: number | null; otherFundraisingAmount: number | null;
  amountDifferenceReason: string | null; linkedItemRequestId: number | null;
  costItems: FundraisingCostItem[]; totalCosts: number; outstandingGap: number;
  declaredAccurate: boolean; declaredAuthority: boolean; declaredUseOfFunds: boolean; declaredVerificationConsent: boolean;
  evidence: FundraisingEvidence[]; infoRequests: FundraisingInfoRequest[];
  decisionScope: FundraisingScope | null; decisionConditions: string | null; decisionReason: string | null;
  resubmissionAllowed: boolean | null; decidedAt: string | null; submittedAt: string | null;
  createdAt: string; updatedAt: string; missing: string[];
  /** Bank details for the payout; the account number comes back masked (last four only). */
  payout: FundraisingPayout;
  /** Document requirements for this category and "for someone else" answer, in order. */
  requiredEvidence: FundraisingEvidenceRequirement[];
};
export type FundraisingPayout = { holderName: string | null; accountLast4: string | null; ifsc: string | null; bankBranch: string | null; upi: string | null };
export type FundraisingSave = Partial<Omit<FundraisingApplication,
  "id" | "reference" | "version" | "status" | "totalCosts" | "outstandingGap" | "evidence" | "infoRequests" |
  "decisionScope" | "decisionConditions" | "decisionReason" | "resubmissionAllowed" | "decidedAt" | "submittedAt" |
  "createdAt" | "updatedAt" | "missing" | "payout" | "requiredEvidence">> & {
  payoutHolderName?: string; payoutAccountNumber?: string; payoutIfsc?: string; payoutBankBranch?: string; payoutUpi?: string;
  /** Amount fields to empty (a null amount alone means "unchanged" on the server). */
  clear?: string[];
};
export type FundraisingAdminApplication = {
  application: FundraisingApplication; applicantId: number; applicantName: string; applicantEmail: string;
  internalNote: string | null; decidedBy: string | null;
  /** The fundraiser page written inside this application (single form, 2026-10-27); approving approves it too. */
  pageCampaignId: number | null;
};
export type FundraisingQueueRow = {
  id: number; reference: string; applicantName: string; forSelf: boolean; category: FundraisingCategory | null;
  requestedAmount: number | null; submittedAt: string | null; status: FundraisingStatus; openQuestions: number;
};

const FR = "/api/v1/fundraising/applications";
const FR_ADMIN = "/api/v1/admin/fundraising/applications";

export const fundraising = {
  categories: () => request<FundraisingCategory[]>(`${FR}/categories`),
  mine: () => request<FundraisingApplication[]>(FR),
  create: () => request<FundraisingApplication>(FR, { method: "POST" }),
  get: (id: number) => request<FundraisingApplication>(`${FR}/${id}`),
  save: (id: number, body: FundraisingSave) =>
    request<FundraisingApplication>(`${FR}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  submit: (id: number) => request<FundraisingApplication>(`${FR}/${id}/submit`, { method: "POST" }),
  withdraw: (id: number) => request<FundraisingApplication>(`${FR}/${id}/withdraw`, { method: "POST" }),
  answer: (id: number, requestId: number, response: string) =>
    request<FundraisingApplication>(`${FR}/${id}/info-requests/${requestId}`, { method: "PUT", body: JSON.stringify({ response }) }),
  resubmit: (id: number) => request<FundraisingApplication>(`${FR}/${id}/resubmit`, { method: "POST" }),
  removeEvidence: (id: number, evidenceId: number) =>
    request<FundraisingApplication>(`${FR}/${id}/evidence/${evidenceId}`, { method: "DELETE" }),
  useProfileDocument: (id: number, profileDocumentId: number, type: FundraisingEvidenceType) =>
    request<FundraisingApplication>(`${FR}/${id}/evidence/from-profile/${profileDocumentId}?type=${type}`, { method: "POST" }),
  /** Multipart, so it bypasses request() (which forces a JSON content type). */
  async uploadEvidence(id: number, type: FundraisingEvidenceType, file: File, replacesId?: number) {
    const fd = new FormData();
    fd.append("type", type);
    fd.append("file", file);
    if (replacesId != null) fd.append("replacesId", String(replacesId));
    const res = await fetch(`${BASE_URL}${FR}/${id}/evidence`, { method: "POST", credentials: "include", body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(res.status, body?.message ?? "Upload failed. The file is still on your device — try again.", body);
    }
    invalidateRequestCache();
    return (await res.json()) as FundraisingApplication;
  },
  admin: {
    queue: (status?: FundraisingStatus) => request<FundraisingQueueRow[]>(status ? `${FR_ADMIN}?status=${status}` : FR_ADMIN),
    get: (id: number) => request<FundraisingAdminApplication>(`${FR_ADMIN}/${id}`),
    /** Full account number; every call is audited on the server. */
    revealPayoutAccount: (id: number) => request<{ accountNumber: string }>(`${FR_ADMIN}/${id}/payout-account`),
    startReview: (id: number) => request<FundraisingAdminApplication>(`${FR_ADMIN}/${id}/start-review`, { method: "POST" }),
    requestInformation: (id: number, body: { expectedVersion: number; questions: { section: string; question: string }[]; internalNote?: string }) =>
      request<FundraisingAdminApplication>(`${FR_ADMIN}/${id}/request-information`, { method: "POST", body: JSON.stringify(body) }),
    approve: (id: number, body: { expectedVersion: number; scope: FundraisingScope; conditions?: string; reason: string; internalNote?: string }) =>
      request<FundraisingAdminApplication>(`${FR_ADMIN}/${id}/approve`, { method: "POST", body: JSON.stringify(body) }),
    notApprove: (id: number, body: { expectedVersion: number; reason: string; internalNote: string; resubmissionAllowed: boolean }) =>
      request<FundraisingAdminApplication>(`${FR_ADMIN}/${id}/not-approve`, { method: "POST", body: JSON.stringify(body) }),
  },
};

// ── Fundraising campaigns (Phase B, 2026-10-17) ─────────────────────────────
// Backend: FundraisingCampaignController / AdminFundraisingCampaignController.

export type CampaignFlowStatus =
  | "DRAFT" | "PUBLICATION_REVIEW" | "CHANGES_REQUESTED" | "PUBLICATION_DECLINED"
  | "APPROVED_SETUP_INCOMPLETE" | "APPROVED" | "CANCELLED" | "PENDING_APPROVAL" | "REJECTED" | "COLLECTIONS_CLOSED" | "PAUSED" | "OUTCOME_REPORTING";
export type NameVisibility = "FULL" | "FIRST_NAME" | "HIDDEN";
export type LocationVisibility = "CITY" | "STATE" | "HIDDEN";
export type CampaignCostRow = { expense: string; amount: number | null; reference: string | null; approvedAmount: number | null; changed: boolean };
export type FundraisingCampaign = {
  id: number; version: number; status: CampaignFlowStatus; applicationId: number | null; applicationReference: string | null;
  category: FundraisingCategory | null; title: string | null; story: string | null; beneficiaryDisplayName: string | null;
  organiserName: string; city: string | null; state: string | null;
  coverUrl: string | null; coverAltText: string | null; coverConsent: boolean;
  targetAmount: number | null; approvedTarget: number | null; endDate: string | null;
  costItems: CampaignCostRow[]; totalCosts: number; otherHelp: number; remainingGap: number;
  changeReason: string | null; hasMaterialChanges: boolean;
  beneficiaryNameVisibility: NameVisibility | null; organiserNameVisibility: NameVisibility | null;
  locationVisibility: LocationVisibility | null;
  /** Chosen under the current disclosure version — drives the "Show to donors" boxes. */
  publicEvidenceIds: number[];
  /** Chosen before versioned consent (2026-10-30); never public, never shown as checked. */
  legacyPublicEvidenceIds: number[];
  /** When each current-version selection was consented to. */
  publicEvidenceConsents: { evidenceId: number; consentedAt: string | null; disclosureVersion: string }[];
  disclosureVersion: string;
  selectableEvidence: { evidenceId: number; type: string; fileName: string | null }[];
  reviewerMessage: string | null; submittedAt: string | null; decidedAt: string | null;
  paymentSetupComplete: boolean; missing: string[]; createdAt: string; updatedAt: string;
};
export type FundraisingCampaignSave = {
  title?: string; story?: string; beneficiaryDisplayName?: string; coverAltText?: string; coverConsent?: boolean;
  targetAmount?: number | null; endDate?: string | null; costItems?: FundraisingCostItem[]; changeReason?: string;
  beneficiaryNameVisibility?: NameVisibility; organiserNameVisibility?: NameVisibility;
  locationVisibility?: LocationVisibility; publicEvidenceIds?: number[];
  /** Required with a non-empty publicEvidenceIds: the disclosure version the organiser saw. */
  acknowledgedDisclosureVersion?: string;
};
export type FundraisingAdminCampaign = {
  campaign: FundraisingCampaign; applicantName: string; applicantEmail: string; internalNote: string | null; decidedBy: string | null;
  /** The donee's bank details from the application (masked), or null when none were given. */
  payout: FundraisingPayout | null; applicationId: number | null;
};
export type FundraisingCampaignQueueRow = {
  id: number; title: string | null; organiserName: string; category: FundraisingCategory | null;
  targetAmount: number | null; submittedAt: string | null; status: CampaignFlowStatus; hasMaterialChanges: boolean;
};

const FC = "/api/v1/fundraising/campaigns";
const FC_ADMIN = "/api/v1/admin/fundraising/campaigns";

export const fundraisingCampaigns = {
  mine: () => request<FundraisingCampaign[]>(FC),
  fromApplication: (applicationId: number) => request<FundraisingCampaign>(`${FC}/from-application/${applicationId}`, { method: "POST" }),
  get: (id: number) => request<FundraisingCampaign>(`${FC}/${id}`),
  save: (id: number, body: FundraisingCampaignSave) => request<FundraisingCampaign>(`${FC}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  submit: (id: number) => request<FundraisingCampaign>(`${FC}/${id}/submit`, { method: "POST" }),
  cancel: (id: number) => request<FundraisingCampaign>(`${FC}/${id}/cancel`, { method: "POST" }),
  /** One-time opt-in for older applications: show non-private documents to donors. */
  showDocuments: (id: number, acknowledgedDisclosureVersion: string) =>
    request<FundraisingCampaign>(`${FC}/${id}/show-documents`, { method: "POST", body: JSON.stringify({ acknowledgedDisclosureVersion }) }),
  async uploadCover(id: number, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE_URL}${FC}/${id}/cover`, { method: "POST", credentials: "include", body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(res.status, body?.message ?? "Upload failed. The photo is still on your device — try again.", body);
    }
    invalidateRequestCache();
    return (await res.json()) as FundraisingCampaign;
  },
  /** A photo to place in the story (a line `![description](url)`); returns its public link. */
  async uploadStoryPhoto(id: number, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE_URL}${FC}/${id}/story-photo`, { method: "POST", credentials: "include", body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(res.status, body?.message ?? body?.detail ?? "The photo didn't upload. Try again.", body);
    }
    return (await res.json()) as { url: string };
  },
  admin: {
    queue: (status?: CampaignFlowStatus) => request<FundraisingCampaignQueueRow[]>(status ? `${FC_ADMIN}?status=${status}` : FC_ADMIN),
    get: (id: number) => request<FundraisingAdminCampaign>(`${FC_ADMIN}/${id}`),
    requestChanges: (id: number, body: { expectedVersion: number; message: string; internalNote?: string }) =>
      request<FundraisingAdminCampaign>(`${FC_ADMIN}/${id}/request-changes`, { method: "POST", body: JSON.stringify(body) }),
    approve: (id: number, body: { expectedVersion: number; message?: string; internalNote: string }) =>
      request<FundraisingAdminCampaign>(`${FC_ADMIN}/${id}/approve`, { method: "POST", body: JSON.stringify(body) }),
    decline: (id: number, body: { expectedVersion: number; reason: string; internalNote: string }) =>
      request<FundraisingAdminCampaign>(`${FC_ADMIN}/${id}/decline`, { method: "POST", body: JSON.stringify(body) }),
  },
};

// ── Fundraisers: public pages and donations (Phase C1, 2026-10-19) ──────────

export type FundraiserCard = {
  id: number; title: string | null; coverUrl: string | null; coverAltText: string | null; category: FundraisingCategory | null;
  organiser: string | null; location: string | null; raised: number; target: number | null; endDate: string | null; donationCount: number;
};
export type FundraiserDetail = {
  card: FundraiserCard; story: string | null; beneficiary: string | null;
  costs: { expense: string; amount: number | null }[]; totalCosts: number; otherHelp: number;
  acceptingDonations: boolean; platformFeePercent: number; supporters: { name: string; at: string; amount: number | null }[]; // biggest donation first (leaderboard, 2026-11-26)
  status: CampaignFlowStatus; updates: FundraiserUpdate[]; pauseNotice: string | null;
  outcome: { moneyUsed: string | null; currentSituation: string | null; publishedAt: string | null; evidence: { label: string; explanation: string | null; url: string | null }[] } | null;
  /** Every current document except identity and family ones; links are signed and expire after ~10 minutes. */
  documents: { type: FundraisingEvidenceType; fileName: string | null; url: string }[];
  /** Show the 80G section on the donate page (switch on and the Trust's 80G details configured). */
  taxReceiptOffered?: boolean;
  /** Most a donor can give now (target minus confirmed total); 0 = target reached; null = no target. */
  remaining?: number | null;
};

/** Fundraiser donation: the donor's PAN photo for an 80G receipt, before checkout. A guest proves the donation with its token. */
export function uploadDonationPanPhoto(donationId: number, file: File, guestToken?: string) {
  const fd = new FormData();
  fd.append("file", file);
  if (guestToken) fd.append("uploadToken", guestToken);
  const path = guestToken ? `trust/${donationId}` : `${donationId}`;
  return fetch(`${BASE_URL}/api/v1/donations/${path}/pan-photo`, { method: "POST", credentials: "include", body: fd })
    .then(async (res) => {
      // 409 with "already uploaded" means a retry after a successful upload: fine.
      if (res.ok) return;
      // Keep the server's reason (file type, size, sign-in…) so the donor sees why.
      const body = await res.json().catch(() => null);
      throw new ApiError(res.status, body?.detail || body?.message || body?.fieldErrors?.[0]?.message || "The PAN photo didn't upload.", body);
    });
}

export type TopDonor = { name: string; total: number; donations: number };

/**
 * Combined checkout (2026-12-19): several donations already started (campaigns and fundraisers)
 * paid with ONE Razorpay order. Each item carries its token: a campaign donation's panUploadToken,
 * a guest fundraiser gift's guestToken, or none for a signed-in donor's own fundraiser gift.
 */
export type BasketOrder = { razorpayOrderId: string; amountInPaise: number; currency: string; razorpayKeyId: string; donationIds: number[] };
export const combinedCheckout = (items: { donationId: number; token?: string | null }[]) =>
  request<BasketOrder>("/api/v1/donations/basket-checkout", { method: "POST", body: JSON.stringify({ items }) });

export const fundraisers = {
  live: (category?: FundraisingCategory) =>
    request<FundraiserCard[]>(`/api/v1/fundraising/public/campaigns${category ? `?category=${category}` : ""}`, { silent401: true })
      .then(listOrFail)
      .then(cards => typeof window !== "undefined" && window.location.hostname === stagingHost
        ? cards.map(card => stagingCard(card, stagingHost)) : cards),
  detail: (id: number) => request<FundraiserDetail>(`/api/v1/fundraising/public/campaigns/${id}`, { silent401: true })
    .then(detail => typeof window === "undefined" ? detail : stagingDetail(detail, window.location.hostname)),
  /** Home "Community giving" card (2026-12-09): donors by total given across fundraisers, CauseKind campaigns and direct Trust donations, biggest first. */
  topDonors: (limit = 5) => request<TopDonor[]>(`/api/v1/fundraising/public/campaigns/top-donors?limit=${limit}`, { silent401: true }),
  /** Donor-only: asks Razorpay directly when the webhook is late (or never comes, e.g. localhost). */
  checkDonation: (donationId: number, guestToken?: string | null) => guestToken
    ? request<Donation>(`/api/v1/donations/guest/${donationId}/check`, { method: "POST", headers: { "X-Donation-Token": guestToken }, silent401: true })
    : request<Donation>(`/api/v1/donations/${donationId}/check`, { method: "POST" }),
  /** Same Razorpay order endpoint as legacy campaigns, plus "Hide my name". */
  donate: (campaignId: number, amount: number, anonymous: boolean, tax?: { panNumber?: string; address?: string; wants80g: boolean; mobileNumber: string }, tipAmount = 0) =>
    request<FundraiserDonationStart>("/api/v1/donations", { method: "POST", body: JSON.stringify({ campaignId, amount, anonymous, tipAmount, ...(tax ?? {}), utm: adTags() }) }),
  /** The same donation without an account: the name and email come from the form, and the reply carries its token. */
  donateAsGuest: (campaignId: number, amount: number, anonymous: boolean, guest: { fullName: string; email: string; mobileNumber: string; whatsappUpdates?: boolean }, tax?: { panNumber?: string; address?: string; wants80g: boolean; mobileNumber: string }, tipAmount = 0) =>
    request<FundraiserDonationStart>("/api/v1/donations/guest", { method: "POST", silent401: true, body: JSON.stringify({ campaignId, amount, anonymous, tipAmount, ...guest, ...(tax ?? {}), utm: adTags() }) }),
  /** Fixes the donation's documents on the server and returns the payment details. Idempotent: same order every time. */
  checkout: (donationId: number, guestToken?: string | null) => guestToken
    ? request<DonationOrder>(`/api/v1/donations/guest/${donationId}/checkout`, { method: "POST", headers: { "X-Donation-Token": guestToken }, silent401: true })
    : request<DonationOrder>(`/api/v1/donations/${donationId}/checkout`, { method: "POST" }),
  setPayoutReady: (id: number, expectedVersion: number, ready: boolean) =>
    request<FundraisingAdminCampaign>(`/api/v1/admin/fundraising/campaigns/${id}/payout-ready`, { method: "POST", body: JSON.stringify({ expectedVersion, ready }) }),
};

// ── Fundraiser management: overview, donations, updates, page changes, closure (Phase C2, 2026-10-19) ──

export type ReviewItemStatus = "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "DECLINED";
export type FundraiserOverview = {
  campaignId: number; status: CampaignFlowStatus; title: string | null; confirmedTotal: number; target: number | null;
  confirmedCount: number; pendingCount: number; endDate: string | null; itemsInReview: number; acceptingDonations: boolean;
};
/** Organiser-safe: the donor's public name or "Anonymous" — never contact or payment details. */
export type FundraiserDonationRow = { id: number; name: string; amount: number; at: string; status: "INITIATED" | "COMPLETED" | "FAILED" };
export type FundraiserUpdate = {
  id: number; version: number | null; campaignId: number; title: string | null; body: string | null; status: ReviewItemStatus;
  reviewerMessage: string | null; submittedAt: string | null; decidedAt: string | null; createdAt: string;
};
export type FundraiserRevision = {
  id: number; version: number; campaignId: number; title: string | null; story: string | null; targetAmount: number | null;
  endDate: string | null; changeReason: string | null; material: boolean; status: ReviewItemStatus; reviewerMessage: string | null;
  submittedAt: string | null; decidedAt: string | null; createdAt: string;
  currentTitle: string | null; currentStory: string | null; currentTarget: number | null; currentEndDate: string | null; raised: number;
};
export type FundraiserClosure = {
  id: number; version: number; campaignId: number; reason: string; status: ReviewItemStatus;
  reviewerMessage: string | null; decidedAt: string | null; createdAt: string;
};
export type FundraiserRevisionInput = {
  title?: string | null; story?: string | null; targetAmount?: number | null; endDate?: string | null;
  changeReason?: string | null; expectedVersion?: number;
};
export type ReviewItemKind = "UPDATE" | "REVISION" | "CLOSURE" | "OUTCOME";
export type ReviewItemRow = {
  kind: ReviewItemKind; id: number; campaignId: number; campaignTitle: string | null; organiser: string;
  material: boolean; submittedAt: string | null;
};

const FM = (id: number) => `/api/v1/fundraising/campaigns/${id}`;
const FRI_ADMIN = "/api/v1/admin/fundraising/review-items";
const REVIEW_PATH: Record<ReviewItemKind, string> = { UPDATE: "updates", REVISION: "revisions", CLOSURE: "closures", OUTCOME: "outcomes" };

export const fundraisingManage = {
  overview: (id: number) => request<FundraiserOverview>(`${FM(id)}/overview`),
  donations: (id: number) => request<FundraiserDonationRow[]>(`${FM(id)}/donations`),
  updates: (id: number) => request<FundraiserUpdate[]>(`${FM(id)}/updates`),
  createUpdate: (id: number, body: { title: string; body: string }) =>
    request<FundraiserUpdate>(`${FM(id)}/updates`, { method: "POST", body: JSON.stringify(body) }),
  saveUpdate: (id: number, updateId: number, body: { title: string; body: string; expectedVersion?: number | null }) =>
    request<FundraiserUpdate>(`${FM(id)}/updates/${updateId}`, { method: "PUT", body: JSON.stringify(body) }),
  submitUpdate: (id: number, updateId: number) => request<FundraiserUpdate>(`${FM(id)}/updates/${updateId}/submit`, { method: "POST" }),
  deleteUpdate: (id: number, updateId: number) => request<void>(`${FM(id)}/updates/${updateId}`, { method: "DELETE" }),
  revisions: (id: number) => request<FundraiserRevision[]>(`${FM(id)}/revisions`),
  createRevision: (id: number, body: FundraiserRevisionInput) =>
    request<FundraiserRevision>(`${FM(id)}/revisions`, { method: "POST", body: JSON.stringify(body) }),
  saveRevision: (id: number, revisionId: number, body: FundraiserRevisionInput) =>
    request<FundraiserRevision>(`${FM(id)}/revisions/${revisionId}`, { method: "PUT", body: JSON.stringify(body) }),
  submitRevision: (id: number, revisionId: number) => request<FundraiserRevision>(`${FM(id)}/revisions/${revisionId}/submit`, { method: "POST" }),
  deleteRevision: (id: number, revisionId: number) => request<void>(`${FM(id)}/revisions/${revisionId}`, { method: "DELETE" }),
  closures: (id: number) => request<FundraiserClosure[]>(`${FM(id)}/closures`),
  requestClosure: (id: number, reason: string) =>
    request<FundraiserClosure>(`${FM(id)}/closures`, { method: "POST", body: JSON.stringify({ reason }) }),
  admin: {
    queue: () => request<ReviewItemRow[]>(FRI_ADMIN),
    update: (id: number) => request<FundraiserUpdate>(`${FRI_ADMIN}/updates/${id}`),
    revision: (id: number) => request<FundraiserRevision>(`${FRI_ADMIN}/revisions/${id}`),
    closure: (id: number) => request<FundraiserClosure>(`${FRI_ADMIN}/closures/${id}`),
    decide: (kind: ReviewItemKind, id: number, decision: "APPROVED" | "CHANGES_REQUESTED" | "DECLINED", body: { expectedVersion: number | null; message?: string }) =>
      request<unknown>(`${FRI_ADMIN}/${REVIEW_PATH[kind]}/${id}/${decision}`, { method: "POST", body: JSON.stringify(body) }),
  },
};

// ── Admin donor details for one fundraiser (2026-10-19). Every view and export is audit-logged. ──

export type AdminDonorRow = {
  id: number; name: string | null; email: string | null; phone: string | null; anonymous: boolean; amount: number;
  feePercent: number; fee: number; net: number; status: "INITIATED" | "COMPLETED" | "FAILED"; at: string;
  razorpayOrderId: string | null; razorpayPaymentId: string | null;
};
export type AdminDonorReport = {
  campaignId: number; title: string | null;
  summary: { confirmedCount: number; gross: number; fee: number; netToTransfer: number };
  rows: AdminDonorRow[];
};

export const fundraisingDonors = {
  report: (campaignId: number) => request<AdminDonorReport>(`/api/v1/admin/fundraising/campaigns/${campaignId}/donations`),
  /** Downloads the CSV through the browser; the export itself is audit-logged server-side. */
  async downloadCsv(campaignId: number) {
    const res = await fetch(`${BASE_URL}/api/v1/admin/fundraising/campaigns/${campaignId}/donations.csv`, { credentials: "include", cache: "no-store" });
    if (!res.ok) throw new ApiError(res.status, "Couldn't export donations", {});
    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `fundraiser-${campaignId}-donations.csv`;
    link.click();
    URL.revokeObjectURL(url);
  },
};

// ── Fundraiser reports, organiser inquiries, pause/restore (Phase C3, 2026-10-19) ──

export type FundraisingReportReason = "UNTRUE" | "PRIVACY" | "DUPLICATE" | "OTHER";
export type FundraisingReportStatus = "RECEIVED" | "UNDER_INVESTIGATION" | "RESPONSE_REQUESTED" | "DISMISSED" | "ACTION_TAKEN";
/** Reporter view: status is only "Received" | "Under investigation" | "Closed". */
export type MyFundraisingReport = { id: number; reference: string; campaignId: number; campaignTitle: string | null; status: string; createdAt: string };
export type InquiryQuestion = { id: number; position: number; question: string; answer: string | null; hasEvidence: boolean; evidenceFileName: string | null };
export type CampaignInquiry = {
  id: number; version: number; status: "OPEN" | "ANSWERED" | "WITHDRAWN"; deadline: string | null; requestedBy: string | null;
  questions: InquiryQuestion[]; answeredAt: string | null; createdAt: string;
};
export type OrganiserInquiryView = {
  campaignStatus: CampaignFlowStatus; pauseNotice: string | null; pauseActions: string | null; pausedAt: string | null;
  inquiry: CampaignInquiry | null;
};
export type ReportCaseRow = {
  campaignId: number; title: string | null; organiser: string; campaignStatus: CampaignFlowStatus; openReports: number;
  totalReports: number; responseRequested: boolean; responseReceived: boolean; latestAt: string;
};
export type AdminFundraisingReport = {
  id: number; reference: string; reason: FundraisingReportReason; details: string; reporterName: string | null; reporterEmail: string | null;
  hasEvidence: boolean; evidenceFileName: string | null; status: FundraisingReportStatus; adminNote: string | null;
  decidedBy: string | null; decidedAt: string | null; createdAt: string;
};
export type ReportCase = {
  campaignId: number; campaignVersion: number; title: string | null; organiser: string; campaignStatus: CampaignFlowStatus;
  confirmed: number; pauseNotice: string | null; pauseActions: string | null; pauseReason: string | null; pausedBy: string | null;
  pausedAt: string | null; reports: AdminFundraisingReport[]; inquiries: CampaignInquiry[];
};

const FRP = "/api/v1/fundraising";
const FRP_ADMIN = "/api/v1/admin/fundraising/reports";

async function multipart<T>(path: string, fd: FormData, fallback: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body?.message ?? fallback, body);
  }
  invalidateRequestCache();
  return (await res.json()) as T;
}

export const fundraisingReports = {
  report(campaignId: number, reason: FundraisingReportReason, details: string, file?: File | null) {
    const fd = new FormData();
    fd.append("campaignId", String(campaignId));
    fd.append("reason", reason);
    fd.append("details", details);
    if (file) fd.append("file", file);
    return multipart<MyFundraisingReport>(`${FRP}/reports`, fd, "Your report wasn't sent. What you wrote is still here — try again.");
  },
  mine: () => request<MyFundraisingReport[]>(`${FRP}/reports/mine`),
  inquiry: (campaignId: number) => request<OrganiserInquiryView>(`${FRP}/campaigns/${campaignId}/inquiry`),
  saveAnswers: (campaignId: number, answers: { questionId: number; answer: string }[]) =>
    request<OrganiserInquiryView>(`${FRP}/campaigns/${campaignId}/inquiry/answers`, { method: "PUT", body: JSON.stringify({ answers }) }),
  uploadEvidence(campaignId: number, questionId: number, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    return multipart<OrganiserInquiryView>(`${FRP}/campaigns/${campaignId}/inquiry/questions/${questionId}/evidence`, fd, "Upload failed — try again.");
  },
  removeEvidence: (campaignId: number, questionId: number) =>
    request<OrganiserInquiryView>(`${FRP}/campaigns/${campaignId}/inquiry/questions/${questionId}/evidence`, { method: "DELETE" }),
  submitAnswers: (campaignId: number) => request<OrganiserInquiryView>(`${FRP}/campaigns/${campaignId}/inquiry/submit`, { method: "POST" }),
  admin: {
    cases: (open = true) => request<ReportCaseRow[]>(`${FRP_ADMIN}?open=${open}`),
    get: (campaignId: number) => request<ReportCase>(`${FRP_ADMIN}/campaigns/${campaignId}`),
    reportEvidence: (reportId: number) => request<{ url: string }>(`${FRP_ADMIN}/${reportId}/evidence`),
    answerEvidence: (campaignId: number, questionId: number) => request<{ url: string }>(`${FRP_ADMIN}/campaigns/${campaignId}/questions/${questionId}/evidence`),
    dismiss: (reportId: number, expectedVersion: number | null, reason: string) =>
      request<ReportCase>(`${FRP_ADMIN}/${reportId}/dismiss`, { method: "POST", body: JSON.stringify({ expectedVersion, reason }) }),
    requestResponse: (campaignId: number, questions: string[], deadline: string | null) =>
      request<ReportCase>(`${FRP_ADMIN}/campaigns/${campaignId}/request-response`, { method: "POST", body: JSON.stringify({ questions, deadline }) }),
    pause: (campaignId: number, body: { expectedVersion: number; publicNotice: string; organiserActions: string; internalReason: string }) =>
      request<ReportCase>(`${FRP_ADMIN}/campaigns/${campaignId}/pause`, { method: "POST", body: JSON.stringify(body) }),
    restore: (campaignId: number, body: { expectedVersion: number; internalReason: string; message: string }) =>
      request<ReportCase>(`${FRP_ADMIN}/campaigns/${campaignId}/restore`, { method: "POST", body: JSON.stringify(body) }),
    closeCollections: (campaignId: number, body: { expectedVersion: number; internalReason: string; message: string }) =>
      request<ReportCase>(`${FRP_ADMIN}/campaigns/${campaignId}/close-collections`, { method: "POST", body: JSON.stringify(body) }),
  },
};

// ── Fundraiser outcome reports and end of collections (Phase C4, 2026-10-19) ──

export type OutcomeEvidence = { id: number; label: string; fileName: string | null; hasFile: boolean; explanation: string | null; publicVisible: boolean };
export type FundraiserOutcome = {
  id: number; version: number; campaignId: number; campaignTitle: string | null; moneyUsed: string | null; currentSituation: string | null;
  status: ReviewItemStatus; reviewerMessage: string | null; evidence: OutcomeEvidence[];
  submittedAt: string | null; decidedAt: string | null; createdAt: string;
  confirmed: number; target: number | null; closedOn: string | null;
};

const FO = (id: number) => `/api/v1/fundraising/campaigns/${id}/outcome`;

export const fundraisingOutcomes = {
  /** Undefined when no outcome has been started. */
  current: (campaignId: number) => request<FundraiserOutcome | undefined>(FO(campaignId)),
  start: (campaignId: number) => request<FundraiserOutcome>(FO(campaignId), { method: "POST" }),
  save: (campaignId: number, id: number, body: { moneyUsed: string; currentSituation: string; expectedVersion: number }) =>
    request<FundraiserOutcome>(`${FO(campaignId)}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  async addEvidence(campaignId: number, id: number, label: string, explanation: string, publicVisible: boolean, file?: File | null) {
    const fd = new FormData();
    fd.append("label", label);
    if (explanation) fd.append("explanation", explanation);
    fd.append("publicVisible", String(publicVisible));
    if (file) fd.append("file", file);
    const res = await fetch(`${BASE_URL}${FO(campaignId)}/${id}/evidence`, { method: "POST", credentials: "include", body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new ApiError(res.status, body?.message ?? "Couldn't add that — try again.", body);
    }
    invalidateRequestCache();
    return (await res.json()) as FundraiserOutcome;
  },
  removeEvidence: (campaignId: number, id: number, evidenceId: number) =>
    request<FundraiserOutcome>(`${FO(campaignId)}/${id}/evidence/${evidenceId}`, { method: "DELETE" }),
  submit: (campaignId: number, id: number) => request<FundraiserOutcome>(`${FO(campaignId)}/${id}/submit`, { method: "POST" }),
  admin: {
    get: (id: number) => request<FundraiserOutcome>(`/api/v1/admin/fundraising/review-items/outcomes/${id}`),
    evidence: (id: number, evidenceId: number) => request<{ url: string }>(`/api/v1/admin/fundraising/review-items/outcomes/${id}/evidence/${evidenceId}`),
    closeNow: (campaignId: number, reason: string) =>
      request<FundraisingAdminCampaign>(`/api/v1/admin/fundraising/campaigns/${campaignId}/close-now`, { method: "POST", body: JSON.stringify({ reason }) }),
  },
};

// ── Super-admin Fundraisers control centre (2026-10-26) ─────────────────────
// Backend: SuperAdminFundraisingController. Review decisions stay on the admin
// clients above (fundraising.admin, fundraisingCampaigns.admin, fundraisingReports.admin,
// fundraisingManage.admin). Every write here needs a reason and is audit-logged.

export type SaFrActivity = {
  id: number; actorEmail: string | null; action: string; entityType: string | null; entityId: number | null;
  detail: string | null; reason: string | null; at: string;
};
export type SaFrOverview = {
  totalRaised: number; platformFees: number; feePercent: number; successfulDonations: number; uniqueDonors: number;
  liveCampaigns: number; endingThisWeek: number; campaignsByStatus: Partial<Record<CampaignFlowStatus, number>>;
  applicationsToReview: number; campaignsAwaitingPublication: number; pausedCampaigns: number; openReportCases: number;
  recentActivity: SaFrActivity[];
};
export type SaFrCampaignRow = {
  id: number; title: string | null; doneeName: string | null; category: string | null; city: string | null; status: CampaignFlowStatus;
  raised: number | null; target: number | null; donors: number; endDate: string | null; hidden: boolean; featured: boolean;
  acceptingDonations: boolean; payoutReady: boolean; applicationId: number | null; createdAt: string | null; deleted: boolean;
};
export type SaFrCostLine = { expense: string; amount: number | null };
export type SaFrCampaignDetail = {
  admin: FundraisingAdminCampaign; version: number; applicationId: number | null; doneeName: string | null; doneeEmail: string | null;
  hidden: boolean; featured: boolean; acceptingDonations: boolean; payoutReady: boolean;
  money: { gross: number; fees: number; net: number; donations: number; donors: number };
  costItems: SaFrCostLine[]; activity: SaFrActivity[]; deletedAt: string | null; deletedBy: string | null;
};
export type SaFrCampaignEdit = {
  expectedVersion: number; title?: string; description?: string; category?: string; city?: string; state?: string;
  targetAmount?: number; endDate?: string; costItems?: SaFrCostLine[]; reason: string; details?: string; notifyDonee?: boolean;
};
export type SaFrFlags = {
  expectedVersion: number; hidden?: boolean; featured?: boolean; acceptingDonations?: boolean;
  reason: string; details?: string; notifyDonee?: boolean;
};
export type SaFrApplicationRow = {
  id: number; applicantName: string | null; applicantEmail: string | null; category: FundraisingCategory | null;
  requestedAmount: number | null; status: FundraisingStatus; submittedAt: string | null; createdAt: string | null; campaignId: number | null;
  deleted: boolean;
};
export type SaFrDonationRow = {
  id: number; createdAt: string | null; donorName: string | null; donorEmail: string | null; donorMode: string | null; anonymous: boolean;
  campaignId: number; campaignTitle: string | null; amount: number | null; fee: number | null; net: number | null;
  status: "INITIATED" | "COMPLETED" | "FAILED"; razorpayOrderId: string | null; razorpayPaymentId: string | null; receiptNumber: string | null;
};
export type SaFrDonationPage = {
  rows: SaFrDonationRow[]; total: number;
  totals: { successfulAmount: number; successfulCount: number; pendingAmount: number; pendingCount: number; failedCount: number; fees: number };
};
export type SaFrDonationFilter = {
  q?: string; status?: string; campaignId?: number; donorMode?: string; from?: string; to?: string; page?: number; size?: number;
};
export type SaFrSetting = { key: string; value: string; updatedBy: string | null; updatedAt: string | null };

const SA_FR = "/api/v1/super-admin/fundraising";
const qs = (o: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

// Backend: SuperAdminMoneyController. cause + platformFee is the donation; platformSupport is on top of it.
export type SaMoneyKind = "FUNDRAISER" | "MONTHLY_PLEDGE" | "SAHAS" | "TRUST" | "QR" | "CAMPAIGN" | "SUPPORT_ONLY";
export type SaMoneyRow = {
  id: string; at: string | null; kind: SaMoneyKind; campaignId: number | null; towards: string | null;
  donorName: string | null; donorEmail: string | null; anonymous: boolean;
  cause: number; platformFee: number; platformSupport: number; paid: number; paymentId: string | null;
  adSource: string | null; adCampaign: string | null; adContent: string | null; donorPhone?: string | null;
  status?: SaPaymentStatus; donorMode?: "GUEST" | "LOGGED_IN"; donorId?: number | null; adMedium?: string | null;
  checkoutStartedAt?: string | null; hasPan?: boolean; wants80g?: boolean;
};
export type SaPaymentStatus = "INITIATED" | "COMPLETED" | "FAILED";
/** Carries the PAN: the server logs every read of one. */
export type SaPaymentDetail = {
  payment: SaMoneyRow; orderId: string | null; currency: string | null; paymentMethod: string | null;
  bankReference: string | null; address: string | null; panNumber: string | null; panPhotoUrl: string | null;
  capturedAt: string | null; updatedAt: string | null; documentsStatus: string | null; receiptNumber: string | null;
  certificateNumber: string | null; receiptSentAt: string | null; receiptEmail: string | null;
  panScreenStatus: string | null; panReviewDecision: string | null;
};
export const superAdminMoney = {
  rows: () => request<SaMoneyRow[]>("/api/v1/super-admin/money"),
  transactions: () => request<SaMoneyRow[]>("/api/v1/super-admin/money/transactions"),
  detail: (rowId: string) => request<SaPaymentDetail>(`/api/v1/super-admin/money/transactions/${rowId}`),
};

export const superAdminFundraising = {
  overview: () => request<SaFrOverview>(`${SA_FR}/overview`),
  campaigns: (f: { q?: string; status?: string; category?: string; flag?: string; sort?: string } = {}) =>
    request<SaFrCampaignRow[]>(`${SA_FR}/campaigns${qs(f)}`),
  campaign: (id: number) => request<SaFrCampaignDetail>(`${SA_FR}/campaigns/${id}`),
  edit: (id: number, body: SaFrCampaignEdit) =>
    request<SaFrCampaignDetail>(`${SA_FR}/campaigns/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  flags: (id: number, body: SaFrFlags) =>
    request<SaFrCampaignDetail>(`${SA_FR}/campaigns/${id}/flags`, { method: "POST", body: JSON.stringify(body) }),
  message: (id: number, message: string) =>
    request<void>(`${SA_FR}/campaigns/${id}/message`, { method: "POST", body: JSON.stringify({ message }) }),
  applications: (f: { q?: string; status?: string; deleted?: boolean } = {}) =>
    request<SaFrApplicationRow[]>(`${SA_FR}/applications${qs({ ...f, deleted: f.deleted ? "true" : undefined })}`),
  deleteCampaign: (id: number, body: { reason: string; details?: string; notifyUser?: boolean }) =>
    request<SaFrCampaignDetail>(`${SA_FR}/campaigns/${id}/delete`, { method: "POST", body: JSON.stringify(body) }),
  restoreCampaign: (id: number, body: { reason: string; details?: string }) =>
    request<SaFrCampaignDetail>(`${SA_FR}/campaigns/${id}/restore`, { method: "POST", body: JSON.stringify(body) }),
  deleteApplication: (id: number, body: { reason: string; details?: string; notifyUser?: boolean }) =>
    request<number[]>(`${SA_FR}/applications/${id}/delete`, { method: "POST", body: JSON.stringify(body) }),
  restoreApplication: (id: number, body: { reason: string; details?: string }) =>
    request<number[]>(`${SA_FR}/applications/${id}/restore`, { method: "POST", body: JSON.stringify(body) }),
  overrideApplication: (id: number, body: { status: FundraisingStatus; reason: string; details?: string; notifyApplicant?: boolean }) =>
    request<void>(`${SA_FR}/applications/${id}/status`, { method: "POST", body: JSON.stringify(body) }),
  donations: (f: SaFrDonationFilter = {}) => request<SaFrDonationPage>(`${SA_FR}/donations${qs(f)}`),
  donationsCsvUrl: (f: SaFrDonationFilter = {}) => `${BASE_URL}${SA_FR}/donations.csv${qs({ ...f, page: undefined, size: undefined })}`,
  settings: () => request<SaFrSetting[]>(`${SA_FR}/settings`),
  saveSettings: (values: Record<string, string>, reason: string) =>
    request<SaFrSetting[]>(`${SA_FR}/settings`, { method: "PUT", body: JSON.stringify({ values, reason }) }),
};

/** The person an NGO assigned to a drive pickup. */
export type VolunteerAssignment = {
  id: number; name: string; phone: string; email: string; role?: string | null;
  status: "ACTIVE" | "REVOKED" | "COMPLETED"; emailStatus: "PENDING" | "SENT" | "FAILED"; expiresAt: string;
};
export type VolunteerAssignOptions = { canAssign: boolean; assignment: VolunteerAssignment | null; contacts: DriveHandoverContact[] };
export type VolunteerAssignRequest = { contactIndex: number; email?: string } | { newPerson: DriveHandoverContact };

export async function getVolunteerAssignOptions(driveId: number, offerId: number): Promise<VolunteerAssignOptions> {
  return await request<VolunteerAssignOptions>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/volunteer`);
}

export async function assignVolunteer(driveId: number, offerId: number, body: VolunteerAssignRequest): Promise<VolunteerAssignment> {
  return await request<VolunteerAssignment>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/volunteer`, { method: "POST", body: JSON.stringify(body) });
}

/** Issues a new link (the old one stops working) and emails it; the link comes back for "Copy link". */
export async function resendVolunteerLink(driveId: number, offerId: number): Promise<{ assignment: VolunteerAssignment; link: string }> {
  return await request<{ assignment: VolunteerAssignment; link: string }>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/volunteer/resend-link`, { method: "POST" });
}

export async function unassignVolunteer(driveId: number, offerId: number): Promise<void> {
  await request<void>(`/api/v1/ngo-drives/${driveId}/offers/${offerId}/volunteer`, { method: "DELETE" });
}

/** One pickup, as its assigned volunteer sees it. */
export type VolunteerHandoverView = {
  volunteerName: string; ngoName: string; driveTitle: string; donorFirstName: string; donorPhone: string | null;
  itemName: string; quantity: number; donorNotes: string | null; pickupAt: string; address: string; directionsUrl: string;
  codeConfirmed: boolean; codeConfirmedByNgo: boolean; confirmedQuantity: number; photoAdded: boolean;
  completed: boolean; photoUrls: string[]; linkExpiresAt: string;
};
export type VolunteerChatMessage = { id: number; mine: boolean; senderName: string; content: string; sentAt: string };

/**
 * The volunteer page has no login: its token goes in a header, and no cookie, cache or
 * session-refresh logic from request() applies (a 401 here means a dead link, not a lost session).
 */
async function volunteerRequest<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}/api/v1/volunteer-handover${path}`, {
    ...init, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { ...(init.body instanceof FormData || !init.body ? {} : { "Content-Type": "application/json" }), ...init.headers, "X-Handover-Token": token },
  });
  const raw = await res.text();
  let body: Record<string, unknown> = {};
  try { body = raw ? JSON.parse(raw) as Record<string, unknown> : {}; } catch { /* not JSON */ }
  if (!res.ok) {
    const fields = Array.isArray(body.fieldErrors) ? (body.fieldErrors as { message?: string }[]).map((e) => e?.message).filter(Boolean).join(" ") : "";
    throw new ApiError(res.status, String(fields || body.detail || "Something went wrong. Please try again."), body);
  }
  return body as T;
}

export const volunteerHandover = {
  details: (token: string) => volunteerRequest<VolunteerHandoverView>(token, ""),
  confirmCode: (token: string, otp: string, quantity: number) =>
    volunteerRequest<VolunteerHandoverView>(token, "/confirm-code", { method: "POST", body: JSON.stringify({ otp, quantity }) }),
  addPhoto: async (token: string, file: File) => {
    const res = await postHandoverPhotos(`${BASE_URL}/api/v1/volunteer-handover/photo`, [file], { "X-Handover-Token": token }, "omit");
    if (!res.ok) {
      const raw = await res.text().catch(() => "");
      let body: Record<string, unknown> = {};
      try { body = raw ? JSON.parse(raw) as Record<string, unknown> : {}; } catch { /* not JSON */ }
      const fields = Array.isArray(body.fieldErrors) ? (body.fieldErrors as { message?: string }[]).map((e) => e?.message).filter(Boolean).join(" ") : "";
      throw new ApiError(res.status, String(fields || body.detail || "We couldn't upload that photo."), body);
    }
  },
  chat: async (token: string) => {
    const res = await fetch(`${BASE_URL}/api/v1/volunteer-handover/chat`, { credentials: "omit", cache: "no-store", headers: { "X-Handover-Token": token } });
    if (!res.ok) throw new ApiError(res.status, "We couldn't load the chat.", {});
    return await res.json() as VolunteerChatMessage[];
  },
  sendChat: (token: string, content: string) =>
    volunteerRequest<VolunteerChatMessage>(token, "/chat", { method: "POST", body: JSON.stringify({ content }) }),
};

export async function setVolunteerCallPermission(offerId: number, allowed: boolean): Promise<void> {
  await request<void>(`/api/v1/drive-offers/${offerId}/volunteer-call-permission`, { method: "PUT", body: JSON.stringify({ allowed }) });
}

// ── Sahas campaigns (Phase D1, 2026-11-03) ──
// Public: GET /api/v1/sahas/campaigns[/{slug}[/items/{driveId}]], 404 while the backend's sahas.enabled is off.
// Items only for now; money fields stay unused until phase C3.

export type SahasPhase = "UPCOMING" | "OPEN" | "PAUSED" | "CLOSED";
export type SahasCampaignCard = {
  slug: string; title: string; summary: string | null; city: string | null; state: string | null;
  imageUrl: string | null; coverAltText: string | null; collectsItems: boolean; collectsMoney: boolean;
  targetAmount: number | null; amountRaised: number | null; startDate: string | null; endDate: string | null;
  phase: SahasPhase; featured: boolean; description: string | null; moneyOpen: boolean;
  /** When set, a donation must be a whole multiple of this (one kit, one blanket). Null or missing: any amount. */
  donationUnitAmount?: number | null;
  /** The smallest gift accepted. Null or missing: the usual ₹1. Also turns the page's amounts list into buttons. */
  minDonationAmount?: number | null;
};
/** One item line. `driveId` is what the donor give flow takes; contacts are never public. */
export type SahasItemLine = {
  driveId: number; itemName: string; unit: string | null; itemCondition: string | null; details: string | null;
  quantityNeeded: number; quantityPledged: number; quantityReceived: number; quantityLeft: number;
  handoverMode: "DROP_OFF" | "PICKUP" | "BOTH" | null; dropOffAddress: string | null; availableDays: string | null;
  pickupRadiusKm: number | null; locationCity: string | null;
};
export type SahasUpdate = { id: number; version: number | null; title: string; body: string; publishedAt: string | null; correctedAt: string | null };
export type SahasOutcomeLine = { driveId: number; itemName: string; received: number; distributed: number | null };
/** Public copy has no admin identities or version; the admin copy has both. */
export type SahasOutcome = {
  id: number; version: number | null; status: "DRAFT" | "APPROVED"; summary: string | null; leftoverNote: string | null;
  submittedBy: string | null; submittedAt: string | null; approvedBy: string | null; approvedAt: string | null; lines: SahasOutcomeLine[];
};
export type SahasCampaignDetail = {
  card: SahasCampaignCard; description: string | null; category: string | null; updatedAt: string;
  items: SahasItemLine[]; updates: SahasUpdate[]; outcome: SahasOutcome | null; moneyOpen: boolean; campaignId: number;
  /** Admin-edited page sections; older servers omit them. An empty section is not shown. */
  page?: SahasPageContent | null;
  /** Confirmed donations; null when the list is off. A null name is an anonymous donor. */
  donors?: { count: number; top: SahasPublicDonor[]; recent: SahasPublicDonor[] } | null;
};
export type SahasPublicDonor = { name: string | null; amount: number };
export type SahasPageStat = { value: string | null; label: string | null };
export type SahasPageMedia = { file: string | null; url: string | null; caption: string | null; altText: string | null };
export type SahasPageLink = { title: string | null; text: string | null; linkLabel: string | null; linkHref: string | null };
export type SahasPageContent = {
  heroBadge: string | null; heroStats: SahasPageStat[] | null; showDonors: boolean | null;
  proofEyebrow: string | null; proofTitle: string | null; proofIntro: string | null; stats: SahasPageStat[] | null;
  gallery: SahasPageMedia[] | null; videosTitle: string | null; videos: SahasPageMedia[] | null;
  helpTitle: string | null; tiers: { amount: string | null; text: string | null }[] | null; helpNote: string | null;
  trustTitle: string | null; trustSubtitle: string | null; trust: SahasPageLink[] | null; trustClosing: string | null;
  moreTitle: string | null; moreSubtitle: string | null; showFundraisers: boolean | null; moreCards: SahasPageLink[] | null;
  shareTitle: string | null; shareSubtitle: string | null; shareText: string | null;
  faqTitle: string | null; faqs: { question: string | null; answer: string | null }[] | null;
  /** The donate page's amount cards, in order; empty or missing keeps the usual amounts. */
  amounts?: number[] | null;
};
export type SahasDonationInput = {
  amount: number; fullName?: string; email?: string; mobileNumber?: string; anonymous?: boolean; panNumber: string; tipAmount?: number; address: string; wants80g: boolean; utm?: { source: string; medium: string; campaign: string; content: string };
  /** The "updates on WhatsApp" box; sent for guests only. */
  whatsappUpdates?: boolean;
};
export type SahasDonationRow = {
  id: number; donor: string; anonymous: boolean; amount: number; platformFee: number | null; status: string;
  documentsStatus: string | null; createdAt: string; childMessage?: string | null;
};

export const sahasCampaigns = {
  /** Paused campaigns are left out everywhere (hub, home, blog), so a pause takes a campaign off the site. */
  live: () => request<SahasCampaignCard[]>("/api/v1/sahas/campaigns", { silent401: true }).then((r) => (r ?? []).filter((c) => c.phase !== "PAUSED")),
  detail: (slug: string) => request<SahasCampaignDetail>(`/api/v1/sahas/campaigns/${encodeURIComponent(slug)}`, { silent401: true }),
  /** The item line in the public drive shape, so the existing give wizard works unchanged. */
  item: (slug: string, driveId: number) =>
    request<PublicNgoDrive>(`/api/v1/sahas/campaigns/${encodeURIComponent(slug)}/items/${driveId}`, { silent401: true }),
  /** Guests allowed. The returned panUploadToken proves this browser started the donation. */
  donate: (campaignId: number, body: SahasDonationInput) =>
    request<DonationOrder>(`/api/v1/sahas/campaigns/${campaignId}/donations`, { method: "POST", body: JSON.stringify(body), silent401: true }),
  donationCheckout: (id: number, token: string) =>
    request<DonationOrder>(`/api/v1/sahas/campaigns/donations/${id}/checkout`, { method: "POST", body: JSON.stringify({ token }), silent401: true }),
  donationStatus: (id: number, token: string) =>
    request<{ donationId: number; status: string; amount: number; documentsStatus: string | null; certificateReady: boolean; receiptReady: boolean; receiptOwed: boolean; certificateLinkToken: string | null; receiptLinkToken: string | null }>(`/api/v1/sahas/campaigns/donations/${id}/status`, { method: "POST", body: JSON.stringify({ token }), silent401: true }),
  /** The donor's note to the children, once, after the payment is confirmed. */
  donationMessage: (id: number, token: string, message: string) =>
    request<void>(`/api/v1/sahas/campaigns/donations/${id}/message`, { method: "POST", body: JSON.stringify({ token, message }), silent401: true }),
  /** A plain link, because in-app browsers ignore downloads made from page memory. The token opens this one document, briefly. */
  donationFileUrl: (id: number, kind: "certificate" | "receipt", linkToken: string) =>
    `${BASE_URL}/api/v1/sahas/campaigns/donations/${id}/file/${kind}?t=${encodeURIComponent(linkToken)}`,
};

// ── Contact form (home page, 2026-12-10) ─────────────────────────────────────
export type ContactTopic = "GENERAL" | "GIVE_ITEMS" | "REQUEST_ITEMS" | "HANDOVER" | "SAHAS" | "MONTHLY" | "FUNDRAISERS" | "PAYMENTS" | "NGO" | "VOLUNTEER" | "ACCOUNT" | "OTHER";
export const contactForm = {
  send: (body: { name: string; email: string; phone?: string; topic: ContactTopic; message: string; website?: string }) =>
    request<void>("/api/v1/contact", { method: "POST", body: JSON.stringify(body), silent401: true }),
};

// ── Monthly giving (autopay, 2026-12-10) ─────────────────────────────────────
export type MonthlyGiftInput = {
  amount: number; fullName?: string; email?: string; mobileNumber?: string;
  anonymous?: boolean; panNumber?: string; address?: string; wants80g?: boolean;
  /** Optional monthly support for CauseKind, charged on top and kept out of the campaign (V165). */
  tipAmount?: number;
  /** The "updates on WhatsApp" box; sent for guests only. */
  whatsappUpdates?: boolean;
};
export type MonthlyGiftStart = { giftId: number; subscriptionId: string; razorpayKeyId: string; amount: number; manageToken: string };
export type MonthlyGiftStatus = "CREATED" | "ACTIVE" | "PAUSED" | "CANCELLED" | "COMPLETED";
export type MonthlyGiftView = {
  id: number; campaignId: number; campaignTitle: string; amount: number; status: MonthlyGiftStatus;
  chargesCount: number; totalGiven: number; nextChargeAt: string | null; createdAt: string;
  endedAt: string | null; endReason: string | null;
};
/** One received month. `support` went to CauseKind on top. A link token is null until that document is ready. */
export type MonthlyPayment = {
  donationId: number; paidAt: string; amount: number; support: number | null; receiptOwed: boolean;
  certificateLinkToken: string | null; receiptLinkToken: string | null;
};
export type MonthlyGiftAdminRow = {
  id: number; donor: string; email: string; guest: boolean; campaignId: number; campaignTitle: string;
  amount: number; status: MonthlyGiftStatus; chargesCount: number; totalGiven: number;
  subscriptionId: string | null; createdAt: string;
};
const tokenHeader = (token?: string | null): Record<string, string> => (token ? { "X-Manage-Token": token } : {});
export const monthlyGifts = {
  start: (campaignId: number, body: MonthlyGiftInput) =>
    request<MonthlyGiftStart>(`/api/v1/sahas/campaigns/${campaignId}/monthly`, { method: "POST", body: JSON.stringify({ ...body, utm: adTags() }), silent401: true }),
  mine: () => request<MonthlyGiftView[]>("/api/v1/monthly-gifts/mine"),
  view: (id: number, token: string) =>
    request<MonthlyGiftView>(`/api/v1/monthly-gifts/${id}`, { headers: tokenHeader(token), silent401: true }),
  act: (id: number, action: "pause" | "resume" | "cancel", token?: string | null) =>
    request<MonthlyGiftView>(`/api/v1/monthly-gifts/${id}/${action}`, { method: "POST", headers: tokenHeader(token), silent401: !!token }),
  payments: (id: number, token?: string | null) =>
    request<MonthlyPayment[]>(`/api/v1/monthly-gifts/${id}/payments`, { headers: tokenHeader(token), silent401: !!token }),
  adminList: (status = "", page = 0) =>
    request<{ content: MonthlyGiftAdminRow[]; totalElements: number }>(
      `/api/v1/super-admin/monthly-gifts?page=${page}&size=50${status ? `&status=${status}` : ""}`),
};

// ── Monthly missions (2026-12-24): the causes donors pledge to. Not CauseKind Campaigns. ──
/** `file` is only sent to admins, who send it back when saving. `url` is a signed link that runs out. */
export type MissionMedia = { file: string | null; url: string | null; video: boolean; alt: string | null };
export type MissionContent = {
  headline: string | null; message: string | null; whoFor: string | null; whyMonthly: string | null;
  /** Any part of a row can be empty: nothing in the admin form is compulsory. */
  amounts: number[]; prices: { amount: number | null; text: string | null }[];
  facts: { figure: string | null; text: string | null; source: string | null; href: string | null }[];
  gallery: MissionMedia[]; faqs: { question: string | null; answer: string | null }[];
};
export type MissionUpdate = {
  id: number; version: number; title: string; note: string; delivered: boolean; media: MissionMedia[];
  publishedAt: string | null; correctedAt: string | null;
};
export type MonthlyMission = {
  slug: string; campaignId: number; name: string; open: boolean; imageUrl: string | null; imageAlt: string | null;
  content: MissionContent; raised: number; monthlyDonors: number; updates: MissionUpdate[];
};
export const monthlyMissions = {
  list: () => request<MonthlyMission[]>("/api/v1/monthly-missions", { silent401: true }).then(listOrFail),
  pledge: (slug: string, body: MonthlyGiftInput) =>
    request<MonthlyGiftStart>(`/api/v1/monthly-missions/${encodeURIComponent(slug)}/pledges`, { method: "POST", body: JSON.stringify({ ...body, utm: adTags() }), silent401: true }),
};

export type MissionStatus = "DRAFT" | "LIVE" | "PAUSED" | "CLOSED";
export type MissionAdminRow = {
  id: number; slug: string; name: string; status: MissionStatus; activePledges: number; monthlyTotal: number; raised: number; updatedAt: string;
};
export type MissionAdminDetail = {
  id: number; version: number; status: MissionStatus; slug: string; slugFixed: boolean; name: string; sortOrder: number;
  imageUrl: string | null; imageAlt: string | null; photoConsent: boolean; content: MissionContent; raised: number;
  activePledges: number; monthlyTotal: number;
  /** Pledges that closing would stop: active, paused by the donor, or waiting for approval. */
  openPledges: number;
  /** What still blocks going live. */
  missing: string[]; updates: MissionUpdate[];
};
export type MissionInput = {
  name: string; slug: string; sortOrder?: number; imageAlt?: string | null; photoConsent?: boolean; content?: Partial<MissionContent>; version?: number;
};
export type MissionUpdateInput = { title: string; note: string; delivered: boolean; media: MissionMedia[]; consent: boolean; version?: number };

const MA = "/api/v1/admin/monthly-missions";
async function missionUpload<T>(path: string, file: File): Promise<T> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}${MA}${path}`, { method: "POST", credentials: "include", body: fd });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.fieldErrors?.[0]?.message || body?.detail || "The file didn't upload. Try again.", body);
  return body as T;
}
/** Every change sends the mission's current version; a stale one is refused (409). Needs CAMPAIGNS. */
export const missionAdmin = {
  list: () => request<MissionAdminRow[]>(MA),
  get: (id: number) => request<MissionAdminDetail>(`${MA}/${id}`),
  create: (body: MissionInput) => request<MissionAdminDetail>(MA, { method: "POST", body: JSON.stringify(body) }),
  update: (id: number, body: MissionInput) => request<MissionAdminDetail>(`${MA}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  move: (id: number, to: "live" | "pause" | "close", version: number) =>
    request<MissionAdminDetail>(`${MA}/${id}/${to}`, { method: "POST", body: JSON.stringify({ version }) }),
  uploadCover: (id: number, version: number, file: File) => missionUpload<MissionAdminDetail>(`/${id}/cover?version=${version}`, file),
  uploadMedia: (id: number, file: File) => missionUpload<MissionMedia>(`/${id}/media`, file),
  postUpdate: (id: number, body: MissionUpdateInput) => request<MissionUpdate>(`${MA}/${id}/updates`, { method: "POST", body: JSON.stringify(body) }),
  correctUpdate: (id: number, updateId: number, body: MissionUpdateInput) =>
    request<MissionUpdate>(`${MA}/${id}/updates/${updateId}`, { method: "PUT", body: JSON.stringify(body) }),
  removeUpdate: (id: number, updateId: number, version: number) =>
    request<void>(`${MA}/${id}/updates/${updateId}?version=${version}`, { method: "DELETE" }),
};

// ── Sahas campaigns admin (Phase D2, 2026-11-03): /api/v1/admin/sahas-campaigns ──
// Every mutation sends the campaign's current version; a stale one is refused (409).
// Offers endpoints need OFFER_REVIEW, the rest CAMPAIGNS.

export type SahasAdminRow = {
  id: number; slug: string | null; title: string | null; status: string; phase: SahasPhase;
  collectsItems: boolean; collectsMoney: boolean; targetAmount: number | null; amountRaised: number | null;
  endDate: string | null; featured: boolean; publishAt: string | null; updatedAt: string;
};
export type SahasAdminDetail = {
  id: number; version: number; status: string; slug: string | null; title: string | null; summary: string | null;
  description: string | null; category: string | null; city: string | null; state: string | null; imageUrl: string | null;
  coverAltText: string | null; coverConsent: boolean | null; collectsItems: boolean; collectsMoney: boolean;
  targetAmount: number | null; amountRaised: number | null; startDate: string | null; endDate: string | null;
  featured: boolean; hidden: boolean; publishAt: string | null; pauseReason: string | null; missingForPublish: string[];
  donationUnitAmount?: number | null;
  minDonationAmount?: number | null;
};
export type SahasUpsert = Partial<{
  title: string; slug: string; summary: string; description: string; category: string; city: string; state: string;
  imageUrl: string; coverAltText: string; coverConsent: boolean; collectsItems: boolean; collectsMoney: boolean;
  targetAmount: number; startDate: string; endDate: string; featured: boolean;
  /** A rupee amount switches the multiples rule on; 0 switches it off. */
  donationUnitAmount: number;
  /** A rupee amount sets the smallest gift; 0 clears it. */
  minDonationAmount: number;
}> & { version?: number };
export type SahasLineInput = Partial<{
  itemName: string; category: string; quantityNeeded: number; unit: string; itemCondition: string; details: string;
  handoverMode: "DROP_OFF" | "PICKUP" | "BOTH"; dropOffAddress: string; availableDays: string; pickupRadiusKm: number;
  locationCity: string; locationLatitude: number; locationLongitude: number; contactName: string; contactPhone: string;
}>;
export type SahasAdminLine = {
  id: number; itemName: string; category: string | null; quantityNeeded: number; quantityPledged: number; quantityReceived: number;
  unit: string | null; itemCondition: string | null; details: string | null; handoverMode: "DROP_OFF" | "PICKUP" | "BOTH" | null;
  dropOffAddress: string | null; availableDays: string | null; pickupRadiusKm: number | null; locationCity: string | null;
  locationLatitude: number | null; locationLongitude: number | null; contactName: string | null; contactPhone: string | null;
  status: string; missing: string[];
};

const SA = "/api/v1/admin/sahas-campaigns";
export const sahasAdmin = {
  list: () => request<SahasAdminRow[]>(SA),
  get: (id: number) => request<SahasAdminDetail>(`${SA}/${id}`),
  create: (body: SahasUpsert) => request<SahasAdminDetail>(SA, { method: "POST", body: JSON.stringify(body) }),
  update: (id: number, body: SahasUpsert) => request<SahasAdminDetail>(`${SA}/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  publish: (id: number, version: number, publishAt: string | null, note: string | null) =>
    request<SahasAdminDetail>(`${SA}/${id}/publish`, { method: "POST", body: JSON.stringify({ version, publishAt, note }) }),
  transition: (id: number, action: "pause" | "resume" | "close" | "cancel", version: number, reason: string | null) =>
    request<SahasAdminDetail>(`${SA}/${id}/${action}`, { method: "POST", body: JSON.stringify({ version, reason }) }),
  page: (id: number) => request<{ version: number; content: SahasPageContent | null }>(`${SA}/${id}/page`),
  savePage: (id: number, version: number, content: SahasPageContent) =>
    request<{ version: number; content: SahasPageContent | null }>(`${SA}/${id}/page`, { method: "PUT", body: JSON.stringify({ version, content }) }),
  uploadPageMedia: async (id: number, file: File): Promise<SahasPageMedia> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE_URL}${SA}/${id}/page/media`, { method: "POST", credentials: "include", body: fd });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.message ?? "Upload failed. Try again.");
    return body as SahasPageMedia;
  },
  uploadCover: async (id: number, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${BASE_URL}${SA}/${id}/cover`, { method: "POST", credentials: "include", body: fd });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, body?.detail || body?.message || "The photo didn't upload.", body);
    return body as SahasAdminDetail;
  },
  items: (id: number) => request<SahasAdminLine[]>(`${SA}/${id}/items`),
  addItem: (id: number, body: SahasLineInput) => request<SahasAdminLine>(`${SA}/${id}/items`, { method: "POST", body: JSON.stringify(body) }),
  updateItem: (id: number, lineId: number, body: SahasLineInput) =>
    request<SahasAdminLine>(`${SA}/${id}/items/${lineId}`, { method: "PUT", body: JSON.stringify(body) }),
  removeItem: (id: number, lineId: number) => request<void>(`${SA}/${id}/items/${lineId}`, { method: "DELETE" }),
  offers: (id: number, status?: string) => request<NgoDriveOfferResponse[]>(`${SA}/${id}/offers${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  review: (id: number, offerId: number, decision: "ACCEPT" | "DECLINE" | "ASK_TO_DROP_OFF", reason?: string, acceptedQuantity?: number) =>
    request<NgoDriveOfferResponse>(`${SA}/${id}/offers/${offerId}/review`, { method: "POST", body: JSON.stringify({ decision, reason, acceptedQuantity }) }),
  handover: (id: number, offerId: number, otp: string, quantity?: number) =>
    request<unknown>(`${SA}/${id}/offers/${offerId}/handover`, { method: "POST", body: JSON.stringify({ otp, quantity }) }),
  donations: (id: number) => request<SahasDonationRow[]>(`${SA}/${id}/donations`),
  updates: (id: number) => request<SahasUpdate[]>(`${SA}/${id}/updates`),
  postUpdate: (id: number, title: string, body: string) =>
    request<SahasUpdate>(`${SA}/${id}/updates`, { method: "POST", body: JSON.stringify({ title, body }) }),
  correctUpdate: (id: number, updateId: number, version: number, title: string, body: string) =>
    request<SahasUpdate>(`${SA}/${id}/updates/${updateId}`, { method: "PUT", body: JSON.stringify({ title, body, version }) }),
  outcome: (id: number) => request<SahasOutcome | null>(`${SA}/${id}/outcome`),
  saveOutcome: (id: number, body: { summary?: string; leftoverNote?: string; distributed?: Record<number, number | null>; version?: number | null }) =>
    request<SahasOutcome>(`${SA}/${id}/outcome`, { method: "PUT", body: JSON.stringify(body) }),
  approveOutcome: (id: number, version: number) =>
    request<SahasOutcome>(`${SA}/${id}/outcome/approve`, { method: "POST", body: JSON.stringify({ version }) }),
};

/** Assign a contact to a caller name (null clears it). Any CRM staff member may do this; it is logged. */
export function crmAssignCaller(userId: number, callerId: number | null) {
  return request<void>(`/api/v1/admin/crm/contacts/${userId}/caller`, {
    method: "PUT",
    body: JSON.stringify({ callerId }),
  });
}

// ── Super admin: CRM staff logins ───────────────────────────────────────────

export type CrmStaffAccount = { id: number; fullName: string; loginId: string; phone: string; active: boolean };

export function superAdminCrmStaff() {
  return request<CrmStaffAccount[]>("/api/v1/super-admin/crm-staff");
}

export function superAdminCreateCrmStaff(data: { fullName: string; loginId: string; phone: string; password: string }) {
  return request<CrmStaffAccount>("/api/v1/super-admin/crm-staff", { method: "POST", body: JSON.stringify(data) });
}

export function superAdminResetCrmStaffPassword(id: number, password: string) {
  return request<void>(`/api/v1/super-admin/crm-staff/${id}/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export function superAdminSetCrmStaffActive(id: number, active: boolean) {
  return request<void>(`/api/v1/super-admin/crm-staff/${id}/${active ? "enable" : "disable"}`, { method: "POST" });
}

// ---------------------------------------------------------------------------
// Super Admin Mail Center (/api/v1/super-admin/mail-center)
// ---------------------------------------------------------------------------

export type McStatus = "DRAFT" | "SCHEDULED" | "SENDING" | "PAUSED" | "SENT" | "FAILED" | "CANCELLED";

export interface McCampaign {
  id: number;
  name: string;
  subject: string;
  preheader: string | null;
  html: string;
  text: string | null;
  segments: string;
  dailyLimit: number | null;
  /** Random pause between mails, seconds; null = server default. */
  gapMinSec?: number | null;
  gapMaxSec?: number | null;
  /** Daily sending window, IST "HH:mm"; null = any hour. */
  windowStart?: string | null;
  windowEnd?: string | null;
  status: McStatus;
  scheduledAt: string | null;
  pauseReason: string | null;
  createdBy: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  identityId?: number | null;
  /** More Mail IDs that send in turn with the main one, comma-separated ids ("2,3"); null = just the main one. */
  extraIdentityIds?: string | null;
  tracking?: boolean | null;
  /** true = sent as plain text only (no HTML part, no logo). */
  plainText?: boolean | null;
  copiedFromId?: number | null;
}

export interface McTemplate {
  id: number;
  name: string;
  subject: string;
  preheader: string | null;
  html: string;
  text: string | null;
  updatedAt: string;
}

export interface McCampaignInput {
  name: string;
  subject: string;
  preheader?: string;
  html: string;
  text?: string;
  segments: string[];
  dailyLimit?: number | null;
  gapMinSec?: number | null;
  gapMaxSec?: number | null;
  windowStart?: string | null;
  windowEnd?: string | null;
  /** Mail ID to send from; null = default marketing sender (Phase 3a). */
  identityId?: number | null;
  /** More Mail IDs to send from in turn (at most 4 besides the main one). */
  extraIdentityIds?: number[];
  /** false = personal mode: no open/click tracking. */
  tracking?: boolean;
  /** true = send as plain text only, so it reads like a personal mail. */
  plainText?: boolean;
}

export interface McAudience {
  id: number;
  name: string;
  consentBasis: string;
  columns: string | null;
  memberCount: number;
  createdBy: string | null;
  createdAt: string;
  /** Phase 2 directory fields (absent on the create response). */
  description?: string | null;
  tags?: string[] | string | null;
  origin?: string | null;
  sourceNote?: string | null;
  updatedAt?: string | null;
  campaignCount?: number;
  lastUsedAt?: string | null;
}

export interface McMemberRow {
  email: string;
  name?: string;
  extra?: Record<string, string>;
}

export interface McReport {
  campaign: McCampaign;
  total: number;
  pending: number;
  sending: number;
  sent: number;
  failed: number;
  sentLast24h: number;
  dailyCap: number;
  delivered: number;
  bounced: number;
  complained: number;
  opened: number;
  clicked: number;
  /** Phase 3c: interrupted sends that may or may not have gone out. */
  uncertain?: number;
}

export interface McOverview {
  sent30d: number;
  delivered30d: number;
  opened30d: number;
  clicked30d: number;
  sent7d: number;
  bouncePct7d: number;
  complaintPct7d: number;
  bouncePausePct: number;
  complaintPausePct: number;
  sentLast24h: number;
  dailyCap: number;
  scheduled: number;
  sending: number;
  paused: number;
}

export interface McSuppression {
  email: string;
  suppressed: boolean;
  reason?: string;
  source?: string;
  since?: string;
  optedOut: boolean;
}

export interface McVariableCheck {
  unknown: string[];
  available: string[];
  sample: Record<string, string>;
  subject: string;
  /** People on the list after every exclusion. */
  recipients: number;
  /** List columns used in the message that some people have no value for. */
  missing: { variable: string; count: number; examples: string[] }[];
}

const MC = "/api/v1/super-admin/mail-center";
const mcPost = <T,>(path: string, body?: unknown) =>
  request<T>(`${MC}${path}`, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export const mcSegments = () => request<{ segments: string[]; variables: string[] }>(`${MC}/segments`);
export const mcEstimate = (segments: string[]) => mcPost<{ recipients: number }>("/audiences/estimate", { segments });

export const mcCampaigns = () => request<McCampaign[]>(`${MC}/campaigns`);
export const mcCreateCampaign = (b: McCampaignInput) => mcPost<McCampaign>("/campaigns", b);
export const mcUpdateCampaign = (id: number, b: McCampaignInput) =>
  request<McCampaign>(`${MC}/campaigns/${id}`, { method: "PUT", body: JSON.stringify(b) });
export const mcDeleteCampaign = (id: number) => request<void>(`${MC}/campaigns/${id}`, { method: "DELETE" });
export const mcVariableCheck = (id: number) => mcPost<McVariableCheck>(`/campaigns/${id}/variable-check`);
export const mcPreview = (id: number) => mcPost<{ subject: string; html: string; to: string }>(`/campaigns/${id}/preview`);
export const mcSendTest = (id: number, email: string) => mcPost<void>(`/campaigns/${id}/test`, { email });
export const mcSendNow = (id: number, acceptMissing = false) =>
  mcPost<McCampaign>(`/campaigns/${id}/send${acceptMissing ? "?acceptMissing=true" : ""}`);
export const mcSchedule = (id: number, at: string, acceptMissing = false) =>
  mcPost<McCampaign>(`/campaigns/${id}/schedule`, { at, acceptMissing });
export const mcPause = (id: number) => mcPost<McCampaign>(`/campaigns/${id}/pause`);
export const mcResume = (id: number) => mcPost<McCampaign>(`/campaigns/${id}/resume`);
export const mcCancel = (id: number) => mcPost<McCampaign>(`/campaigns/${id}/cancel`);
export const mcReport = (id: number) => request<McReport>(`${MC}/campaigns/${id}/report`);

export const mcOverview = () => request<McOverview>(`${MC}/overview`);
export const mcSuppressionLookup = (email: string) =>
  request<McSuppression>(`${MC}/suppression?email=${encodeURIComponent(email)}`);
export const mcSuppress = (email: string, note: string) => mcPost<McSuppression>("/suppression", { email, note });
export const mcUnsuppress = (email: string) =>
  request<McSuppression>(`${MC}/suppression?email=${encodeURIComponent(email)}`, { method: "DELETE" });

export const mcAudiences = () => request<McAudience[]>(`${MC}/audiences`);
export const mcCreateAudience = (name: string, consentBasis: string, columns: string[],
  extra: { description?: string; tags?: string[]; origin?: "UPLOAD" | "PASTE" | "MANUAL" } = {}) =>
  mcPost<McAudience>("/audiences", { name, consentBasis, columns, ...extra });
export interface McUpsertResult {
  added: number; updated: number; unchanged: number; invalid: number; repeatedInFile: number; total: number; columns: string;
}
export const mcAddMembers = (id: number, rows: McMemberRow[]) => mcPost<McUpsertResult>(`/audiences/${id}/members`, { rows });
export const mcDeleteAudience = (id: number) => request<void>(`${MC}/audiences/${id}`, { method: "DELETE" });

export const mcTemplates = () => request<McTemplate[]>(`${MC}/templates`);
export const mcSaveTemplate = (id: number | null, b: Omit<McCampaignInput, "segments"> & { name: string }) =>
  id == null
    ? mcPost<McTemplate>("/templates", b)
    : request<McTemplate>(`${MC}/templates/${id}`, { method: "PUT", body: JSON.stringify(b) });
export const mcDeleteTemplate = (id: number) => request<void>(`${MC}/templates/${id}`, { method: "DELETE" });

// ---- Mail Center image library (Phase 1c)
export interface McAsset {
  id: number;
  url: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdBy: string | null;
  createdAt: string;
}
export const mcAssets = () => request<McAsset[]>(`${MC}/assets`);
/** One file per request: the backend's multipart request cap is 12 MB. */
export async function mcUploadAsset(file: File): Promise<McAsset> {
  const fd = new FormData();
  fd.append("files", file);
  const res = await fetch(`${BASE_URL}${MC}/assets`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) throw new Error(await errorMessage(res, `Couldn't upload ${file.name}.`));
  invalidateRequestCache();
  const saved = (await res.json()) as McAsset[];
  return saved[0];
}
export const mcAssetUsage = (id: number) => request<{ usedIn: string[] }>(`${MC}/assets/${id}/usage`);
export const mcDeleteAsset = (id: number) => request<void>(`${MC}/assets/${id}`, { method: "DELETE" });

// ---- Mail Center per-person report (Phase 1d)
export interface McRecipient {
  id: number;
  email: string;
  name: string | null;
  status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "UNCERTAIN";
  error: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  bouncedAt: string | null;
  bounceType: string | null;
  complainedAt: string | null;
  openedAt: string | null;
  clickedAt: string | null;
}
export const mcRecipients = (id: number, status: string | null, page: number, size = 50) =>
  request<McRecipient[]>(`${MC}/campaigns/${id}/recipients?page=${page}&size=${size}${status ? `&status=${status}` : ""}`);

// ---- Mail Center campaign attachments (Phase 1e)
export interface McAttachment {
  id: number;
  campaignId: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}
export const mcAttachments = (campaignId: number) => request<McAttachment[]>(`${MC}/campaigns/${campaignId}/attachments`);
export async function mcAddAttachment(campaignId: number, file: File): Promise<McAttachment> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}${MC}/campaigns/${campaignId}/attachments`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) throw new Error(await errorMessage(res, `Couldn't attach ${file.name}.`));
  invalidateRequestCache();
  return (await res.json()) as McAttachment;
}
export const mcRemoveAttachment = (campaignId: number, id: number) =>
  request<void>(`${MC}/campaigns/${campaignId}/attachments/${id}`, { method: "DELETE" });

// ---- Mail Center saved lists, Phase 2
export interface McAudienceDetail extends McAudience {
  campaigns: { id: number; name: string; status: McStatus; startedAt: string | null; finishedAt: string | null }[];
}
export interface McMember {
  id: number;
  email: string;
  name: string | null;
  values: Record<string, string>;
  createdAt: string | null;
  /** Why this person is never mailed (donee / unsubscribed / blocked), or null. */
  blocked: string | null;
}
export const tagsOfAudience = (a: McAudience): string[] =>
  Array.isArray(a.tags) ? a.tags : a.tags ? a.tags.split(",").filter(Boolean) : [];
export const mcAudience = (id: number) => request<McAudienceDetail>(`${MC}/audiences/${id}`);
export const mcUpdateAudience = (id: number, b: { name?: string; description?: string; tags?: string[] }) =>
  request<McAudience>(`${MC}/audiences/${id}`, { method: "PATCH", body: JSON.stringify(b) });
export const mcMembers = (id: number, q: string, page: number, size = 50) =>
  request<{ rows: McMember[]; total: number; page: number; size: number }>(
    `${MC}/audiences/${id}/members?q=${encodeURIComponent(q)}&page=${page}&size=${size}`);
export const mcSavePerson = (audienceId: number, memberId: number | null, b: { email: string; name?: string; values?: Record<string, string> }) =>
  memberId == null
    ? mcPost<McMember>(`/audiences/${audienceId}/people`, b)
    : request<McMember>(`${MC}/audiences/${audienceId}/people/${memberId}`, { method: "PUT", body: JSON.stringify(b) });
export const mcRemovePerson = (audienceId: number, memberId: number) =>
  request<void>(`${MC}/audiences/${audienceId}/people/${memberId}`, { method: "DELETE" });
export const mcColumnImpact = (audienceId: number, column: string) =>
  request<{ column: string; usedIn: string[] }>(`${MC}/audiences/${audienceId}/columns/${encodeURIComponent(column)}/impact`);
export const mcRenameColumn = (audienceId: number, column: string, to: string) =>
  mcPost<McAudience>(`/audiences/${audienceId}/columns/${encodeURIComponent(column)}/rename`, { to });
export const mcDeleteColumn = (audienceId: number, column: string) =>
  request<McAudience>(`${MC}/audiences/${audienceId}/columns/${encodeURIComponent(column)}`, { method: "DELETE" });
/** Downloads the CSV through the authenticated session (a plain link would lose the cookie on some setups). */
export async function mcExportAudience(audienceId: number, fileName: string) {
  const res = await fetch(`${BASE_URL}${MC}/audiences/${audienceId}/export`, { credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "Couldn't export the list."));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
}
export const mcSnapshot = (b: { segments: string[]; name: string; consentBasis: string; tags?: string[] }) =>
  mcPost<{ audience: McAudience; result: McUpsertResult }>("/audiences/snapshot", b);
export type McCohort = "EVERYONE" | "DELIVERED" | "OPENED" | "NOT_OPENED" | "CLICKED" | "BOUNCED" | "FAILED";
export const mcSaveCohort = (campaignId: number, b: { cohort: McCohort; audienceId?: number; name?: string; consentBasis?: string }) =>
  mcPost<{ audience: McAudience; result: McUpsertResult }>(`/campaigns/${campaignId}/cohort`, b);
export const mcAudiencesFiltered = (q: string, tag: string) =>
  request<McAudience[]>(`${MC}/audiences?q=${encodeURIComponent(q.trim())}&tag=${encodeURIComponent(tag)}`);

// ---- Mail Center Mail IDs + campaign sender (Phase 3a)
export interface McMailId {
  id: number;
  address: string;
  displayName: string;
  department: string | null;
  status: "ACTIVE" | "SUSPENDED";
  dailySendLimit: number;
  dailyRecipientLimit: number;
  receiveReady: boolean;
  createdBy: string | null;
  createdAt: string;
  sentLast24h?: number;
  broadcastTotal?: number;
  campaignCount?: number;
  lastSentAt?: string | null;
}
export interface McMailIdSetup {
  identityDomain: string | null;
  identityDomainConfigured: boolean;
  untrackedModeConfigured: boolean;
  receivingConfigured: boolean;
}
export const mcMailIds = () => request<{ setup: McMailIdSetup; identities: McMailId[] }>(`${MC}/mail-ids`);
export const mcCreateMailId = (b: { localPart: string; displayName: string; department?: string; dailySendLimit?: number; dailyRecipientLimit?: number }) =>
  mcPost<McMailId>("/mail-ids", b);
export const mcUpdateMailId = (id: number, b: { displayName?: string; department?: string; dailySendLimit?: number; dailyRecipientLimit?: number }) =>
  request<McMailId>(`${MC}/mail-ids/${id}`, { method: "PATCH", body: JSON.stringify(b) });
export const mcSetMailIdActive = (id: number, active: boolean) => mcPost<McMailId>(`/mail-ids/${id}/${active ? "reactivate" : "suspend"}`);
export const mcDeleteMailId = (id: number) => request<void>(`${MC}/mail-ids/${id}`, { method: "DELETE" });
export const mcCopyCampaign = (id: number) => mcPost<McCampaign>(`/campaigns/${id}/copy`);

// ---- Mail Center batch plans (Phase 3b)
export type McPlanUnit = "DAYS" | "WEEKS" | "MONTHS";
export interface McPlanInput {
  mode: "ROUNDS" | "DATES";
  sizes?: number[]; growth?: number | null; maxSize?: number | null; stopAfter?: number | null;
  firstAt?: string; every?: number; unit?: McPlanUnit;
  phases?: { from: string; to: string | null; perSend: number; every: number; unit: McPlanUnit }[];
  sendTime?: string;
}
export interface McPlanPreview {
  audience: number; planned: number; excludedByCap: number; notReached: number; finishesAt: string | null;
  rounds: { round: number; at: string; size: number; cumulative: number }[];
  warnings: string[];
}
export interface McPlanView {
  mode: "ROUNDS" | "DATES"; settings: McPlanInput; campaignStatus: McStatus;
  planned: number; excludedByCap: number; notReached: number; sent: number; remaining: number;
  rounds: { round: number; scheduledAt: string; target: number; sent: number; failed: number; waiting: number;
    state: "WAITING" | "SENDING" | "DONE" | "PAUSED" | "CANCELLED" }[];
  createdAt: string; createdBy: string | null;
}
export const mcPreviewPlan = (id: number, b: McPlanInput) => mcPost<McPlanPreview>(`/campaigns/${id}/plan/preview`, b);
export const mcSchedulePlan = (id: number, b: McPlanInput, acceptMissing = false) =>
  mcPost<McPlanView>(`/campaigns/${id}/plan${acceptMissing ? "?acceptMissing=true" : ""}`, b);
/** Resolves null when the campaign has no plan (404). */
export async function mcPlan(id: number): Promise<McPlanView | null> {
  const res = await fetch(`${BASE_URL}${MC}/campaigns/${id}/plan`, { credentials: "include" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(await errorMessage(res, "Couldn't load the plan."));
  return (await res.json()) as McPlanView;
}

// ---- Mail Center uncertain sends (Phase 3c)
export const mcResolveUncertain = (campaignId: number, action: "MARK_SENT" | "MARK_FAILED" | "RETRY") =>
  mcPost<{ resolved: number; action: string }>(`/campaigns/${campaignId}/uncertain/resolve`, { action });

// ---- Mail Center inbox (Phase 4b)
export type McFolder = "INBOX" | "STARRED" | "SENT" | "ALL" | "TRASH";
export type McInboxAction = "STAR" | "UNSTAR" | "ARCHIVE" | "UNARCHIVE" | "TRASH" | "RESTORE" | "READ" | "UNREAD";
export interface McMailbox {
  id: number; address: string; displayName: string; status: string; receiveReady: boolean; unread: number;
  gmailSyncedAt: string | null; gmailBackfillDone: boolean; gmailSyncError: string | null;
}
export interface McThreadRow {
  id: number; identityId: number; mailbox: string | null; subject: string;
  fromName: string | null; fromAddress: string | null; snippet: string | null;
  lastMessageAt: string; messageCount: number; unread: number;
  starred: boolean; archived: boolean; trashed: boolean; automated: boolean;
  campaignId: number | null; campaignName: string | null;
  /** THREAD = a conversation; CAMPAIGN = one bulk campaign (Sent folder only, id is the campaign id). */
  kind: "THREAD" | "CAMPAIGN";
  /** GMAIL = copied from Gmail; WEBSITE = sent/received by the Mail Center; BULK = a campaign. */
  source: "GMAIL" | "WEBSITE" | "BULK";
  recipients?: number;
}
export interface McThreadMessage {
  id: number; direction: "IN" | "OUT"; fromName: string | null; fromAddress: string | null;
  to: string[]; cc: string[]; subject: string | null; sentAt: string | null; receivedAt: string;
  html: string | null; text: string | null; automated: boolean; read: boolean; skippedParts: number | null;
  source: "GMAIL" | "WEBSITE";
  attachments: { id: number; fileName: string; contentType: string; sizeBytes: number }[];
}
export interface McThread {
  id: number; identityId: number; mailbox: string | null; subject: string;
  starred: boolean; archived: boolean; trashed: boolean; automated: boolean;
  campaignId: number | null; campaignName: string | null; messages: McThreadMessage[];
}
export const mcMailboxes = () => request<{ mailboxes: McMailbox[]; unreadTotal: number; gmailSync: boolean }>(`${MC}/inbox/mailboxes`);
export const mcGmailSyncNow = () => mcPost<{ configured: boolean; started: boolean }>("/inbox/gmail-sync");
export const mcThreads = (p: { mailbox?: number | null; folder: McFolder; q: string; before?: string; beforeId?: number; size?: number }) => {
  const qs = new URLSearchParams({ folder: p.folder, q: p.q, size: String(p.size ?? 30) });
  if (p.mailbox != null) qs.set("mailbox", String(p.mailbox));
  if (p.before) qs.set("before", p.before);
  if (p.beforeId != null) qs.set("beforeId", String(p.beforeId));
  return request<{ rows: McThreadRow[]; hasMore: boolean }>(`${MC}/inbox/threads?${qs}`);
};
export const mcThread = (id: number) => request<McThread>(`${MC}/inbox/threads/${id}`);
export const mcInboxAction = (ids: number[], action: McInboxAction) =>
  mcPost<{ updated: number }>("/inbox/threads/actions", { ids, action });
export async function mcDownloadInboxAttachment(id: number, fileName: string) {
  const res = await fetch(`${BASE_URL}${MC}/inbox/attachments/${id}`, { credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "Couldn't download the file."));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = fileName; a.click();
  URL.revokeObjectURL(url);
}

// ---- Mail Center 1:1 compose (Phase 4c)
export type McComposeMode = "NEW" | "REPLY" | "REPLY_ALL" | "FORWARD";
export interface McDraft {
  id: number; version: number; identityId: number; mailbox: string | null; mode: McComposeMode;
  threadId: number | null; sourceMessageId: number | null;
  to: string; cc: string; bcc: string; subject: string; body: string; quoted: string | null;
  files: { id: number; fileName: string; sizeBytes: number }[];
  updatedAt: string; updatedBy: string | null;
}
export const mcDrafts = (mailbox: number | null) =>
  request<McDraft[]>(`${MC}/inbox/drafts${mailbox != null ? `?mailbox=${mailbox}` : ""}`);
export const mcCreateDraft = (b: { identityId?: number | null; mode: McComposeMode; sourceMessageId?: number }) =>
  mcPost<McDraft>("/inbox/drafts", b);
export const mcSaveDraft = (id: number, b: { version: number; identityId?: number; to: string; cc: string; bcc: string; subject: string; body: string }) =>
  request<McDraft>(`${MC}/inbox/drafts/${id}`, { method: "PUT", body: JSON.stringify(b) });
export const mcDeleteDraft = (id: number) => request<void>(`${MC}/inbox/drafts/${id}`, { method: "DELETE" });
export async function mcAddDraftFile(id: number, file: File) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}${MC}/inbox/drafts/${id}/files`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) throw new Error(await errorMessage(res, `Couldn't attach ${file.name}.`));
  invalidateRequestCache();
  return (await res.json()) as { id: number; fileName: string; sizeBytes: number };
}
export const mcRemoveDraftFile = (id: number, fileId: number) =>
  request<void>(`${MC}/inbox/drafts/${id}/files/${fileId}`, { method: "DELETE" });
export const mcSendDraft = (id: number, version: number) =>
  mcPost<{ threadId: number; messageId: number }>(`/inbox/drafts/${id}/send`, { version });

// ---- Mail Center marketing follow-up + AI (Phase 5)
export type McIntent = "POSITIVE" | "NEGATIVE" | "AUTOMATED" | "UNCLEAR";
export type McFollowCohort = "ALL" | "REPLIED" | "POSITIVE" | "NEGATIVE" | "AUTOMATED" | "OPENED" | "CLICKED" | "NOT_OPENED";
export interface McAiStatus { configured: boolean; model: string; dailyCap: number; usedToday: number }
export interface McFollowCards {
  sent: number; opened: number; clicked: number; replied: number; positive: number; negative: number; automated: number;
  ai: McAiStatus;
}
export interface McFollowPerson {
  recipientId: number; email: string; name: string | null; campaignId: number; campaignName: string | null; round: number | null;
  status: string; sentAt: string | null; openedAt: string | null; clickedAt: string | null;
  threadId: number | null; lastReplyAt: string | null; intent: McIntent | null; intentSource: "AI" | "HUMAN" | null;
  summary: string | null; optOutSuggested: boolean; draftReady: boolean; unsubscribed: boolean;
}
export interface McCtaTarget { kind: string; title: string; url: string }
const mcQs = (o: Record<string, string | number | null | undefined>) =>
  Object.entries(o).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
export const mcFollowCards = (campaign: number | null) => request<McFollowCards>(`${MC}/follow-up/cards?${mcQs({ campaign })}`);
export const mcFollowPeople = (p: { campaign: number | null; cohort: McFollowCohort; q: string; page: number; size?: number }) =>
  request<{ rows: McFollowPerson[]; total: number; page: number }>(`${MC}/follow-up/people?${mcQs({ ...p, size: p.size ?? 50 })}`);
export const mcFollowCampaigns = () => request<{ id: number; name: string; status: string }[]>(`${MC}/follow-up/campaigns`);
export const mcSetIntent = (threadId: number, intent: McIntent) =>
  mcPost<{ intent: McIntent; intentSource: string }>(`/follow-up/threads/${threadId}/intent`, { intent });
export const mcClassify = (threadId: number) =>
  mcPost<{ intent: McIntent; intentSource: string; summary: string | null; optOutSuggested: boolean }>(`/follow-up/threads/${threadId}/classify`);
export const mcAiDraft = (threadId: number, b: { brief: string; useFacts: boolean; ctaUrl: string }) =>
  mcPost<McDraft>(`/follow-up/threads/${threadId}/ai-draft`, b);
export const mcFollowUnsubscribe = (recipientId: number) => mcPost<void>(`/follow-up/people/${recipientId}/unsubscribe`);
export const mcAiFacts = () => request<{ facts: string; updatedBy: string; updatedAt: string }>(`${MC}/ai/facts`);
export const mcSaveAiFacts = (facts: string) =>
  request<{ facts: string; updatedBy: string; updatedAt: string }>(`${MC}/ai/facts`, { method: "PUT", body: JSON.stringify({ facts }) });
export const mcCtaTargets = () => request<McCtaTarget[]>(`${MC}/cta-targets`);

// ---- Mail Center automations (Phase 6)
export interface McRuleInput {
  title: string; segments: string[]; tagLabel?: string; repeatType: "MONTHLY" | "YEARLY"; dayOfMonth?: number | null;
  yearlyDates?: string; offsets: string; sendTime: string; identityId?: number | null;
  subject: string; preheader?: string; html: string; text?: string; ctaUrl?: string;
}
export interface McRule extends McRuleInput {
  id: number; active: boolean; ruleVersion: number; createdBy: string | null; updatedAt: string | null;
  nextSendAt?: string | null; nextDueDate?: string | null; dispatchCount?: number;
}
export interface McRulePreview { upcoming: { dueDate: string; daysBefore: number; sendAt: string }[]; audience: number | null; note: string }
export interface McRuleDispatch {
  id: number; ruleId: number; ruleTitle: string | null; ruleVersion: number; dueDate: string; daysBefore: number;
  plannedAt: string; status: "QUEUED" | "SKIPPED" | "MISSED" | "FAILED"; recipients: number | null; campaignId: number | null; error: string | null;
}
export const mcRules = () => request<McRule[]>(`${MC}/rules`);
export const mcSaveRule = (id: number | null, b: McRuleInput) =>
  id == null ? mcPost<McRule>("/rules", b) : request<McRule>(`${MC}/rules/${id}`, { method: "PUT", body: JSON.stringify(b) });
export const mcSetRuleActive = (id: number, active: boolean) => mcPost<McRule>(`/rules/${id}/${active ? "activate" : "deactivate"}`);
export const mcDuplicateRule = (id: number) => mcPost<McRule>(`/rules/${id}/duplicate`);
export const mcDeleteRule = (id: number) => request<void>(`${MC}/rules/${id}`, { method: "DELETE" });
export const mcPreviewRule = (b: McRuleInput) => mcPost<McRulePreview>("/rules/preview", b);
export const mcRuleHistory = (rule: number | null, page: number) =>
  request<{ rows: McRuleDispatch[]; total: number; page: number }>(`${MC}/rules/history?page=${page}${rule != null ? `&rule=${rule}` : ""}`);

// ---- Mail Center insights (Phase 7)
export interface McInsightsOverview {
  setup: { trackingConfigured: boolean; lastDeliveryEventAt: string; receivingConfigured: boolean; untrackedModeConfigured: boolean };
  unread: number; receivedWeek: number; sentWeek: number;
  last30: { sent: number; delivered: number | null; bounced: number | null; opened: number | null; clicked: number | null; replied: number; campaigns: number };
  days: { day: string; broadcast: number; sent: number; received: number }[];
  lists: { count: number; people: number }; rules: { active: number; total: number }; mailIds: { active: number; total: number };
  scheduled: { id: number; name: string; at: string }[];
  attention: { kind: string; text: string; campaignId?: number }[];
}
export interface McReportRow {
  id: number; name: string; subject: string; status: McStatus; sender: string; audience: string; tracking: boolean;
  recipients: number; sent: number; failed: number; delivered: number; bounced: number; opened: number; clicked: number; replied: number;
  startedAt: string | null; scheduledAt: string | null;
}
export interface McReportsData {
  rows: McReportRow[]; trackingConfigured: boolean;
  totals: { campaigns: number; sent: number; delivered: number | null; bounced: number | null; opened: number | null; clicked: number | null; replied: number };
}
export interface McActivityRow {
  at: string; type: "RECEIVED" | "SENT" | "BROADCAST"; mailbox: string | null; from: string | null; to: string | null;
  subject: string | null; threadId?: number; campaignId?: number; status: string;
}
export interface McSystemData {
  sentToday: number; failedToday: number; skippedToday: number;
  todayByCategory: { category: string; sent: number; failed: number; failurePct: number }[];
  trend: { day: string; sent: number; failed: number }[];
  loggingSince: string; queue: string; checkedAt: string;
}
export interface McSystemLogRow { id: number; mailType: string; category: string; recipient: string | null; subject: string | null; status: string; error: string | null; createdAt: string }
export const mcInsightsOverview = () => request<McInsightsOverview>(`${MC}/insights/overview`);
export const mcInsightsReports = (status: string) => request<McReportsData>(`${MC}/insights/reports${status ? `?status=${status}` : ""}`);
export const mcActivity = (p: { type: string; mailbox: number | null; q: string; before?: string }) => {
  const s = new URLSearchParams({ type: p.type, q: p.q });
  if (p.mailbox != null) s.set("mailbox", String(p.mailbox));
  if (p.before) s.set("before", p.before);
  return request<{ rows: McActivityRow[]; hasMore: boolean; note: string }>(`${MC}/insights/activity?${s}`);
};
export const mcSystem = () => request<McSystemData>(`${MC}/system`);
export const mcSystemLog = (p: { category: string; status: string; q: string; page: number }) =>
  request<{ rows: McSystemLogRow[]; total: number; page: number }>(`${MC}/system/log?${new URLSearchParams({ ...p, page: String(p.page) })}`);
export const mcTestTransport = (email: string) => mcPost<{ sentTo: string }>("/system/test-transport", { email });
export const mcProcessDue = () => mcPost<{ started: boolean }>("/system/process-due");

// ---------------------------------------------------------------------------
// WhatsApp admin (/whatsapp-admin): /api/v1/admin/whatsapp and its staff logins
// ---------------------------------------------------------------------------

/** Spring page; newer Spring sends totals under `page`. */
export type WhatsAppPage<T> = {
  content: T[];
  totalElements?: number;
  totalPages?: number;
  page?: { totalElements: number; totalPages: number; number: number; size: number };
};
export const whatsAppTotal = (p: WhatsAppPage<unknown>) => p.page?.totalElements ?? p.totalElements ?? p.content.length;
export const whatsAppPages = (p: WhatsAppPage<unknown>) => p.page?.totalPages ?? p.totalPages ?? 1;

const WA = "/api/v1/admin/whatsapp";
const waQuery = (p: Record<string, string | number | boolean | undefined>) =>
  new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)])).toString();

export type WhatsAppStaffAccount = { id: number; fullName: string; loginId: string; phone: string; active: boolean };
export const superAdminWhatsAppStaff = () => request<WhatsAppStaffAccount[]>("/api/v1/super-admin/whatsapp-staff");
export const superAdminCreateWhatsAppStaff = (data: { fullName: string; loginId: string; phone: string; password: string }) =>
  request<WhatsAppStaffAccount>("/api/v1/super-admin/whatsapp-staff", { method: "POST", body: JSON.stringify(data) });
export const superAdminResetWhatsAppStaffPassword = (id: number, password: string) =>
  request<void>(`/api/v1/super-admin/whatsapp-staff/${id}/password`, { method: "POST", body: JSON.stringify({ password }) });
export const superAdminSetWhatsAppStaffActive = (id: number, active: boolean) =>
  request<void>(`/api/v1/super-admin/whatsapp-staff/${id}/${active ? "enable" : "disable"}`, { method: "POST" });

export type WhatsAppHealth = {
  enabled: boolean; sendingReady: boolean; apiVersion: string; phoneNumberSet: boolean; webhookSecretSet: boolean;
  flowsMode: string; donorFlowSet: boolean; itemFlowSet: boolean; allowlistSize: number; paymentsEnabled: boolean;
  lastIncomingAt: string | null;
};
export type WhatsAppOverview = {
  incomingToday: number; outgoingToday: number; failedLast7Days: number; waitingToSend: number; newItemDonations: number;
  openSupportRequests: number; optedIn: number; optedOut: number; health: WhatsAppHealth;
};
export const waOverview = () => request<WhatsAppOverview>(`${WA}/overview`);

/** The Reports tab's insights. `problem`: why Meta's part is missing; `cost` is in rupees. */
export type WhatsAppAnalytics = {
  from: string; to: string; freeUsed: number | null; freeLimit: number; asOf: string; problem: string | null;
  traffic: { date: string; sent: number; delivered: number; received: number }[];
  priced: { date: string; category: string; freeService: number; freeEntry: number; paid: number; cost: number }[];
  templates: { date: string; name: string; delivered: number; read: number }[];
};
export const waAnalytics = (from: string, to: string) => request<WhatsAppAnalytics>(`${WA}/analytics?${new URLSearchParams({ from, to })}`);

export type WhatsAppTemplateStats = {
  name: string; paramCount: number; queued: number; sent: number; delivered: number; read: number; failed: number; skipped: number;
};
export const waTemplates = () => request<WhatsAppTemplateStats[]>(`${WA}/templates`);
export type WhatsAppMetaTemplate = {
  id: string | null; name: string; language: string; category: string; status: string; rejectedReason: string | null;
  header: string | null; body: string | null; footer: string | null; buttons: string[]; usedByCode: boolean;
  buttonDetails: { type: string; text: string; url?: string | null; phone?: string | null }[]; bodyExamples: string[];
};
export type WhatsAppTemplateDraft = {
  name: string; category: string; language: string; header: string; body: string; bodyExamples: string[]; footer: string; headerImageKey: string;
  buttons: { type: string; text: string; url?: string; phone?: string }[];
};
/** Every template on our WhatsApp Business Account at Meta (live). */
export const waMetaTemplates = () => request<WhatsAppMetaTemplate[]>(`${WA}/templates/meta`);
export const waCreateTemplate = (draft: WhatsAppTemplateDraft) =>
  request<{ status: string }>(`${WA}/templates/meta`, { method: "POST", body: JSON.stringify(draft) });
/** Changes the text of an existing template and sends it back to Meta for review. */
export const waEditTemplate = (id: string, draft: WhatsAppTemplateDraft) =>
  request<{ status: string }>(`${WA}/templates/meta/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(draft) });
export const waDeleteTemplate = (name: string) =>
  request<void>(`${WA}/templates/meta/${encodeURIComponent(name)}`, { method: "DELETE" });
/** QUEUED: through the outbox (a template our bot sends). SENT: straight to Meta (any other approved template). */
export const waTestSend = (body: { template: string; language: string; phone: string; params: string[]; headerImageKey: string }) =>
  request<{ status: string; outboxKey: string | null }>(`${WA}/templates/test-send`, { method: "POST", body: JSON.stringify(body) });

export type WhatsAppCampaign = {
  id: number; name: string; templateName: string; language: string; audience: string; status: string; params: string[];
  dailyLimit: number; gapSeconds: number; windowStart: string; windowEnd: string; scheduledAt: string | null;
  testSentAt: string | null; approvedBy: string | null; pauseReason: string | null; hasImage: boolean; createdAt: string; finishedAt: string | null;
  total: number; queued: number; sent: number; delivered: number; read: number; failed: number; skipped: number;
  /** For the "Donors of one cause" audience: the cause's title. */
  causeTitle: string | null;
};
export type WhatsAppCampaignDraft = {
  name: string; templateName: string; language: string; audience: string; customPhones: string; params: string[];
  dailyLimit: number; gapSeconds: number; windowStart: string; windowEnd: string; headerImageKey: string;
};
export type WhatsAppCampaignDetail = {
  campaign: WhatsAppCampaign;
  recipients: { phoneMasked: string; name?: string | null; status: string; deliveryStatus: string | null; error: string | null; sentAt: string | null }[];
  /** Only for a draft that uses names: who would get it now, and how many of them get the backup word. */
  reach?: number | null; nameless?: number | null;
};
/** Keeps a JPG/PNG (up to 5 MB), MP4 video or PDF (up to 10 MB) for a campaign or a template sample. Returns its storage key. */
export async function waUploadCampaignImage(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${BASE_URL}${WA}/campaigns/image`, { method: "POST", credentials: "include", body: fd });
  if (!res.ok) throw new Error(await errorMessage(res, "Could not upload the file."));
  return ((await res.json()) as { key: string }).key;
}
/** One-time: opt in everyone who wrote to the bot and has no saved choice. STOP is never undone. */
export const waConsentCatchUp = () => request<{ optedIn: number }>(`${WA}/consents/catch-up`, { method: "POST" });
/** Website users who could be opted in; `unverified` is the part of `canAdd` that never entered a WhatsApp code. */
export type WhatsAppWebsiteOptInPreview = {
  canAdd: number; unverified: number; alreadyOptedIn: number; optedOut: number; noUsableNumber: number };
export const waWebsiteOptInPreview = () => request<WhatsAppWebsiteOptInPreview>(`${WA}/consents/website-users`);
/** Opts them in. The note says where and when they agreed and is kept in the audit log. STOP is never undone. */
export const waWebsiteOptIn = (note: string) =>
  request<{ optedIn: number }>(`${WA}/consents/website-users`, { method: "POST", body: JSON.stringify({ note }) });
/** A cause with donors: ref is "FUND:12" (CauseKind campaign or fundraiser) or "DRIVE:7" (NGO drive). */
export type WhatsAppCause = { ref: string; kind: string; title: string; status: string; donations: number };
export const waCampaignCauses = () => request<WhatsAppCause[]>(`${WA}/campaigns/causes`);
export const waCampaigns = () => request<WhatsAppCampaign[]>(`${WA}/campaigns`);
export const waCampaignAudiences = () => request<{ donors: number; donees: number; ngos: number; all: number }>(`${WA}/campaigns/audiences`);
export const waCampaignDetail = (id: number) => request<WhatsAppCampaignDetail>(`${WA}/campaigns/${id}`);
export type WhatsAppPersonKind = "DONOR" | "DONEE" | "NGO" | "REPRESENTATIVE" | "TEAM" | "GUEST";
/** `greeting` null = the backup word. TYPED: an account whose number was never verified. WHATSAPP: the name in their own profile.
 *  `kind` GUEST = no account; an older backend sends no kind. */
export type WhatsAppCampaignPerson = {
  kind?: WhatsAppPersonKind | null; donated?: boolean;
  phone: string; name: string | null; nameFrom: "OURS" | "TYPED" | "WHATSAPP" | null; greeting: string | null; leftOut: string | null };
export const waCampaignPeople = (audience: string, customPhones: string) =>
  request<WhatsAppCampaignPerson[]>(`${WA}/campaigns/people`, { method: "POST", body: JSON.stringify({ audience, customPhones }) });
export const waSavedCampaignPeople = (id: number) => request<WhatsAppCampaignPerson[]>(`${WA}/campaigns/${id}/people`);
export const waCreateCampaign = (draft: WhatsAppCampaignDraft) =>
  request<WhatsAppCampaign>(`${WA}/campaigns`, { method: "POST", body: JSON.stringify(draft) });
export const waTestCampaign = (id: number, phone: string) =>
  request<WhatsAppCampaign>(`${WA}/campaigns/${id}/test`, { method: "POST", body: JSON.stringify({ phone }) });
export const waApproveCampaign = (id: number, scheduledAt: string | null) =>
  request<{ campaign: WhatsAppCampaign; queued: number; excluded: number }>(`${WA}/campaigns/${id}/approve`, { method: "POST", body: JSON.stringify({ scheduledAt }) });
export const waCampaignAction = (id: number, action: "pause" | "resume" | "cancel") =>
  request<WhatsAppCampaign>(`${WA}/campaigns/${id}/${action}`, { method: "POST" });
export const waDeleteCampaign = (id: number) => request<void>(`${WA}/campaigns/${id}`, { method: "DELETE" });

export type WhatsAppConsentRow = {
  id: number; phoneMasked: string; phone: string; userId: number | null; status: string; source: string;
  optedInAt: string | null; optedOutAt: string | null; updatedAt: string;
  /** "~ " in front: only the name in their WhatsApp profile. Missing while the backend is older. */
  name?: string | null;
};
export const waConsents = (p: { status?: string; q?: string; page?: number }) =>
  request<WhatsAppPage<WhatsAppConsentRow>>(`${WA}/consents?${waQuery({ ...p, size: 50 })}`);

export type WhatsAppConversationRow = {
  accountId?: number | null;
  accountRole?: string | null;
  phone: string; phoneMasked: string; name: string | null; lastMessage: string | null; lastDirection: "IN" | "OUT";
  lastAt: string; waiting: boolean; windowOpen: boolean; openSupport: boolean; archived: boolean; takenOverBy: string | null;
  /** Delivery of the last message we sent: sent, delivered, read or failed[:code]. */
  lastStatus?: string | null;
  lastTemplate?: WhatsAppSentTemplateInfo | null;
};
/** A template we sent and the values it was filled with; null values were not kept (a login code, a refused message). */
export type WhatsAppSentTemplateInfo = { name: string; params: string[] | null;
  /** The campaign's own picture, video or PDF: short-lived signed link. Missing for a test send and while the backend is older. */
  mediaUrl?: string | null; mediaKind?: "IMAGE" | "VIDEO" | "DOCUMENT" | null };
/** What a message we sent lets the person tap: reply buttons, a list, a link button or a form button. */
export type WhatsAppChatOptions = {
  kind: "buttons" | "list" | "link" | "form"; label?: string | null;
  options?: { title: string; description?: string | null }[] | null;
};
export type WhatsAppChatLine = { id: number; direction: "IN" | "OUT"; type: string; body: string | null; at: string; photoUrl?: string | null;
  /** A video sent on WhatsApp: short-lived signed link for the Inbox player. */
  videoUrl?: string | null;
  /** Delivery of an outgoing message: sent, delivered, read or failed[:code]. */
  status?: string | null;
  options?: WhatsAppChatOptions | null;
  template?: WhatsAppSentTemplateInfo | null;
  /** A voice note or audio file: short-lived signed link. */
  audioUrl?: string | null;
  /** Id of the message this reacts or replies to; 0 when it is no longer in this chat. */
  replyTo?: number | null };
export type WhatsAppThread = {
  phone: string; name: string | null; windowOpen: boolean; windowClosesAt: string | null; openSupportId: number | null;
  accountId: number | null; accountRole: string | null; messages: WhatsAppChatLine[];
  archived: boolean; takenOverBy: string | null; takenOverAt: string | null; email: string | null; city: string | null;
};
export const waConversations = (p: { q?: string; waiting?: boolean; archived?: boolean; page?: number }) =>
  request<WhatsAppPage<WhatsAppConversationRow>>(`${WA}/conversations?${waQuery({ ...p, size: 30 })}`);
export const waThread = (phone: string) => request<WhatsAppThread>(`${WA}/conversations/${encodeURIComponent(phone)}`);
export const waReply = (phone: string, text: string) =>
  request<{ status: string }>(`${WA}/reply`, { method: "POST", body: JSON.stringify({ phone, text }) });
export const waCloseSupport = (id: number) => request<unknown>(`${WA}/support-requests/${id}/close`, { method: "POST" });

/* Chat actions at the top of each Inbox chat. */
const waChat = (phone: string) => `${WA}/conversations/${encodeURIComponent(phone)}`;
export const waArchiveChat = (phone: string, on: boolean) =>
  request<unknown>(`${waChat(phone)}/archive`, { method: "POST", body: JSON.stringify({ on }) });
export const waTakeOverChat = (phone: string, on: boolean) =>
  request<unknown>(`${waChat(phone)}/take-over`, { method: "POST", body: JSON.stringify({ on }) });
export const waDeleteChat = (phone: string) => request<void>(waChat(phone), { method: "DELETE" });
/** New things per tab since it was last opened: {tab: epoch ms} in, {tab: count} out. */
export const waBadges = (seen: Record<string, string>) =>
  request<Record<string, number>>(`${WA}/badges?${new URLSearchParams(seen)}`);
/** The newest message anyone sent us; `from` is set only when it is newer than `after`. */
export const waLatestIncoming = (after: number) =>
  request<{ id: number; from: string | null }>(`${WA}/latest-incoming?after=${after}`);
export const waRemoveRegistration = (phone: string) =>
  request<void>(`${WA}/registrations/person/${encodeURIComponent(phone)}`, { method: "DELETE" });
/** Super admin: delete an account WhatsApp created (refused when it has donation records). */
export const waRemoveAccount = (userId: number) =>
  request<void>(`${WA}/registrations/account/${userId}`, { method: "DELETE" });
export const waOpenMatch = (phone: string) => request<{ open: boolean }>(`${waChat(phone)}/open-match`);
export const WA_REPORT_REASONS: [string, string][] = [
  ["SPAM", "Spam or repeated messages"], ["ABUSIVE", "Abusive or rude language"], ["FAKE_REQUEST", "Fake request for help"],
  ["FRAUD", "Fraud or asking for money"], ["OTHER", "Something else"],
];
export const waReportChat = (phone: string, reason: string, note: string) =>
  request<unknown>(`${waChat(phone)}/report`, { method: "POST", body: JSON.stringify({ reason, note }) });
export const waSendChatTemplate = (phone: string, template: string, params: string[]) =>
  request<{ status: string }>(`${waChat(phone)}/template`, { method: "POST", body: JSON.stringify({ template, params }) });
/** Photo, video or document; WhatsApp allows it only within 24 hours of the person's last message. */
export async function waSendChatAttachment(phone: string, file: File, caption: string): Promise<void> {
  const fd = new FormData();
  fd.append("file", file);
  if (caption.trim()) fd.append("caption", caption.trim());
  invalidateRequestCache();
  const res = await fetch(`${BASE_URL}${waChat(phone)}/attachment`, { method: "POST", body: fd, credentials: "include" });
  if (!res.ok) throw new Error(await errorMessage(res, "Could not send the file."));
}

export type WhatsAppReportRow = {
  id: number; phone: string; phoneMasked: string; contactName: string | null; reason: string; note: string | null;
  status: "OPEN" | "REVIEWED"; reportedBy: string; createdAt: string; reviewedAt: string | null; reviewedBy: string | null;
};
export const waReports = (p: { status?: string; page?: number }) =>
  request<WhatsAppPage<WhatsAppReportRow>>(`${WA}/reports?${waQuery({ ...p, size: 30 })}`);
export const waReviewReport = (id: number) => request<WhatsAppReportRow>(`${WA}/reports/${id}/review`, { method: "POST" });

export type WhatsAppItemSummary = {
  id: number; phoneMasked: string; donorName: string; itemName: string; quantity: number; condition: string;
  handoverChoice: string; status: string; createdAt: string; source?: WhatsAppMatchSource;
};
export type WhatsAppItemDetail = {
  id: number; phone: string | null; userId: number | null; donorName: string; donorEmail: string; donorCity: string | null;
  source?: WhatsAppMatchSource; itemName: string; condition: string; description: string | null; quantity: number; handoverChoice: string; status: string;
  adminNote: string | null; handledBy: string | null; createdAt: string; updatedAt: string; closedAt: string | null;
  photoUrls: string[]; windowOpen: boolean; windowClosesAt: string | null;
};
export const waItems = (p: { status?: string; q?: string; source?: string; choice?: string; page?: number }) =>
  request<WhatsAppPage<WhatsAppItemSummary>>(`${WA}/item-donations?${waQuery({ ...p, size: 20 })}`);
export const waItem = (id: number) => request<WhatsAppItemDetail>(`${WA}/item-donations/${id}`);
export const waUpdateItem = (id: number, body: { status?: string; adminNote?: string }) =>
  request<{ item: WhatsAppItemDetail; donorNotification: string }>(`${WA}/item-donations/${id}`, { method: "PATCH", body: JSON.stringify(body) });

export type WhatsAppStockItem = {
  id: number; itemName: string; condition: string | null; quantity: number; available: number;
  donorName: string | null; donorCity: string | null; handoverChoice: string | null; status: string; updatedAt: string | null;
  source?: WhatsAppMatchSource;
};
export type WhatsAppOpenRequest = {
  id: number; title: string; category: string | null; quantity: number; remaining: number; urgency: string | null;
  city: string | null; doneeName: string | null; status: string; verified: boolean; createdAt: string | null;
  doneeUserId: number | null; doneePhone: string | null; reason: string | null;
  doneePaysCourier?: boolean | null; source?: WhatsAppMatchSource;
};
/** Where the item was given, or the request was made. */
export type WhatsAppMatchSource = "WHATSAPP" | "WEBSITE";
export type WhatsAppMatchType = "INVENTORY" | "DIRECT";
export type WhatsAppMatch = {
  id: number; matchType: WhatsAppMatchType; itemDonationId: number; itemName: string | null; donorName: string | null;
  donorPhone: string | null; requestId: number; requestTitle: string | null; doneeName: string | null; doneePhone: string | null;
  quantity: number; status: string; handover: "COURIER" | "DROPOFF" | null; courierPaidBy: "DONOR" | "DONEE" | null;
  distanceKm: number | null; dropoffAt: string | null; replyDeadline: string | null;
  deliveryAddress: string | null; courierName: string | null; trackingNumber: string | null; receivedPhotoUrl: string | null;
  cancelReason: string | null; certificateNumber: string | null; assignedBy: string; createdAt: string; updatedAt: string; shippedAt: string | null;
  deliveredAt: string | null; messageSent: boolean;
  doneePaysCourier?: boolean | null; donorOffersCourier?: boolean | null; doneeSource?: WhatsAppMatchSource;
  donorSource?: WhatsAppMatchSource;
};
const WA_MATCH = `${WA}/matching`;
export const waMatchStock = (type: WhatsAppMatchType) => request<WhatsAppStockItem[]>(`${WA_MATCH}/stock?type=${type}`);
export const waMatchRequests = () => request<WhatsAppOpenRequest[]>(`${WA_MATCH}/requests`);
export const waApproveRequest = (id: number) =>
  request<void>(`${WA_MATCH}/requests/${id}/approve`, { method: "POST" });
export const waRejectRequest = (id: number, reason: string) =>
  request<void>(`${WA_MATCH}/requests/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
export const waMatches = () => request<WhatsAppMatch[]>(`${WA_MATCH}/matches`);
export const waAssignMatch = (body: { itemDonationId: number; requestId: number; quantity: number }) =>
  request<WhatsAppMatch>(`${WA_MATCH}/matches`, { method: "POST", body: JSON.stringify(body) });
export const waShipMatch = (id: number, body: { courierName: string; trackingNumber: string }) =>
  request<WhatsAppMatch>(`${WA_MATCH}/matches/${id}/ship`, { method: "POST", body: JSON.stringify(body) });
export const waDropoffMatch = (id: number, at: string) =>
  request<WhatsAppMatch>(`${WA_MATCH}/matches/${id}/dropoff`, { method: "POST", body: JSON.stringify({ at }) });
export const waCancelMatch = (id: number, reason: string) =>
  request<WhatsAppMatch>(`${WA_MATCH}/matches/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });

export type WhatsAppMessageRow = {
  id: number; phoneMasked: string; kind: string; templateName: string | null; status: string; attempts: number;
  deliveryStatus: string | null; error: string | null; createdAt: string; updatedAt: string;
};
export type WhatsAppMessageDetail = WhatsAppMessageRow & {
  phone: string; idempotencyKey: string; params: string | null; body: string | null; nextAttemptAt: string | null; wamid: string | null;
};
export const waMessages = (p: { status?: string; page?: number }) =>
  request<WhatsAppPage<WhatsAppMessageRow>>(`${WA}/messages?${waQuery({ ...p, size: 50 })}`);
export const waMessage = (id: number) => request<WhatsAppMessageDetail>(`${WA}/messages/${id}`);
export const waRetry = (id: number) => request<WhatsAppMessageRow>(`${WA}/messages/${id}/retry`, { method: "POST" });
// ── Super Admin: blocked emails and email domains (no new signups) ───────────

export interface SaSignupBlock {
  id: number;
  pattern: string;
  kind: "EMAIL" | "DOMAIN";
  reason: string | null;
  createdBy: string | null;
  createdAt: string | null;
}

export function superAdminSignupBlocks() {
  return request<SaSignupBlock[]>("/api/v1/super-admin/signup-blocks");
}

export function superAdminAddSignupBlock(body: { pattern: string; reason?: string }) {
  return request<SaSignupBlock>("/api/v1/super-admin/signup-blocks", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function superAdminRemoveSignupBlock(id: number) {
  return request<void>(`/api/v1/super-admin/signup-blocks/${id}`, { method: "DELETE" });
}


// ── NGO registration progress (admin + super admin) ──────────────────────────

/** Where an NGO account is: signed up, on a wizard step, or its application status. */
export type NgoRegistrationStage =
  | "REGISTERED" | "IN_WIZARD" | "PENDING_VERIFICATION" | "UNDER_REVIEW"
  | "NEEDS_INFORMATION" | "APPROVED" | "REJECTED";

export type NgoRegistrationRow = {
  id: number;
  userId: number;
  organizationName: string | null;
  fullName: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  active: boolean | null;
  stage: NgoRegistrationStage;
  /** Ready-to-show text, e.g. "Step 3/6 – Representative" or "Under review". */
  progress: string;
  /** Wizard step 1–6 while in the wizard (or fixing a NEEDS_INFORMATION application). */
  step: number | null;
  stepKey: string | null;
  applicationId: string | null;
  applicationRowId: number | null;
  signedUpAt: string | null;
  submittedAt: string | null;
  lastActivityAt: string | null;
};

export type NgoRegistrationList = {
  rows: NgoRegistrationRow[];
  counts: Record<NgoRegistrationStage, number>;
  steps: Record<string, string>;
};

/** `scope` picks the console: "admin" (/api/v1/admin) or "super-admin". Same data. */
export function getNgoRegistrations(scope: "admin" | "super-admin", stage?: string, q?: string) {
  const qs = new URLSearchParams();
  if (stage) qs.set("stage", stage);
  if (q) qs.set("q", q);
  const tail = qs.toString() ? `?${qs}` : "";
  return request<NgoRegistrationList>(`/api/v1/${scope}/ngo-registrations${tail}`);
}

export function getNgoRegistration(scope: "admin" | "super-admin", userId: number) {
  return request<NgoRegistrationRow>(`/api/v1/${scope}/ngo-registrations/${userId}`);
}

// ── All NGOs (admin + super admin) ──────────────────────────────────────────

export type NgoDirectoryRow = NgoRegistrationRow & {
  legalStructure: string | null;
  /** Required wizard documents uploaded / required on the latest application (null before a submission). */
  documentsUploaded: number | null;
  documentsRequired: number | null;
  documentsMissing: string[];
  drivesLive: number;
  drivesTotal: number;
  driveTitles: string[];
  pendingActivities: number;
  pendingProfileChanges: number;
  pendingDrives: number;
  pendingTotal: number;
  driveDraft: NgoDriveDraftProgress | null;
};

/** The drive the NGO is creating right now (wizard step of 4, from the saved draft). */
export type NgoDriveDraftProgress = {
  step: number | null; steps: number; stepKey: string | null;
  progress: string; title: string | null; updatedAt: string | null;
};

type Row = Record<string, unknown>;
export type NgoDetail = {
  progress: NgoRegistrationRow;
  account: Row | null;
  profile: Row | null;
  draft: Row | null;
  submissions: Row[];
  latestApplicationId: string | null;
  documents: { uploaded: number | null; required: number | null; missing: string[] };
  timeline: { label: string; at: string; applicationId: string | null }[];
  drives: Row[];
  driveOffers: Row[];
  activities: Row[];
  profileChanges: Row[];
  driveDraft: NgoDriveDraftProgress | null;
};

export function getNgoDirectory(scope: "admin" | "super-admin") {
  return request<NgoDirectoryRow[]>(`/api/v1/${scope}/ngo-registrations/directory`);
}

export function getNgoDetail(scope: "admin" | "super-admin", userId: number) {
  return request<NgoDetail>(`/api/v1/${scope}/ngo-registrations/${userId}/detail`);
}

// ── CRM → WhatsApp "Talk to a human" requests (with their call log, V160) ──

export const WA_CALL_OUTCOMES: { value: string; label: string }[] = [
  { value: "CONNECTED", label: "Connected" },
  { value: "NOT_PICKED_UP", label: "Not picked up" },
  { value: "BUSY", label: "Busy" },
  { value: "SWITCHED_OFF", label: "Switched off" },
  { value: "WRONG_NUMBER", label: "Wrong number" },
  { value: "CALLBACK", label: "Call back later" },
];

export type WhatsAppSupportCall = {
  id: number; outcome: string; query: string | null; resolution: string | null; actorEmail: string; at: string;
};
export type WhatsAppCrmRequest = {
  id: number; phone: string; name: string | null; email: string | null; city: string | null;
  lastMessage: string | null; status: "OPEN" | "CLOSED"; createdAt: string; closedAt: string | null; closedBy: string | null;
  calls: WhatsAppSupportCall[];
  /** Set while open when they asked for a person once more. */
  askedAgainAt?: string | null;
};
/** How many people wait for a call, and when someone last asked or asked again (milliseconds, 0 = nobody). */
export type WhatsAppHumanSummary = { open: number; latestAt: number };
export type WhatsAppCrmPage = { content: WhatsAppCrmRequest[]; page: number; totalPages: number; totalElements: number };

export function crmWhatsAppRequests(status: "OPEN" | "CLOSED" | "ALL", page: number) {
  return request<WhatsAppCrmPage>(`/api/v1/admin/crm/whatsapp/requests?status=${status}&page=${page}`);
}

export function crmWhatsAppSummary() {
  return request<WhatsAppHumanSummary>("/api/v1/admin/crm/whatsapp/requests/summary");
}

export function crmWhatsAppLogCall(id: number, body: { outcome: string; query: string; resolution: string; markDone: boolean }) {
  return request<WhatsAppCrmRequest>(`/api/v1/admin/crm/whatsapp/requests/${id}/calls`, { method: "POST", body: JSON.stringify(body) });
}

export function crmWhatsAppClose(id: number) {
  return request<void>(`/api/v1/admin/crm/whatsapp/requests/${id}/close`, { method: "POST" });
}

/** WhatsApp admin: the same requests and calls as a read-only report (phones masked). */
export type WhatsAppRegistrationRow = {
  type: "DONOR" | "DONEE"; name: string | null; phone: string | null; email: string | null; city: string | null;
  userId: number | null; status: string; statusLabel: string; currentStep: string | null;
  registeredAt: string | null; lastActiveAt: string | null;
};
export type WhatsAppRegistrationPage = {
  content: WhatsAppRegistrationRow[]; page: number; totalPages: number; totalElements: number; counts: Record<string, number>;
};
export type WhatsAppFundraiserRow = {
  id: number; reference: string; status: string | null; applicantName: string | null; phone: string | null;
  email: string | null; category: string | null; forSelf: boolean; beneficiaryName: string | null;
  relationship: string | null; whatHappened: string | null; amount: number | null; urgency: string | null;
  createdAt: string | null; progress: string | null;
};
/** Donee account check (2026-12-09). notice: SENT, WINDOW_CLOSED, NO_PHONE or FAILED. */
export const waVerifyDonee = (userId: number) =>
  request<{ notice: string }>(`${WA}/registrations/donees/${userId}/verify`, { method: "POST" });
/** `again`: uploads the bot should ask for again (VIDEO, ID, ADDRESS, SELFIE). */
export const waRejectDonee = (userId: number, reason: string, again: string[] = []) =>
  request<{ notice: string }>(`${WA}/registrations/donees/${userId}/reject`, { method: "POST", body: JSON.stringify({ reason, again }) });
export const waFundraisers = () => request<WhatsAppFundraiserRow[]>(`/api/v1/admin/whatsapp/fundraisers`);

export function waRegistrations(type: "ALL" | "DONOR" | "DONEE", status: string, q: string, page: number) {
  const p = new URLSearchParams({ type, status, page: String(page) });
  if (q.trim()) p.set("q", q.trim());
  return request<WhatsAppRegistrationPage>(`/api/v1/admin/whatsapp/registrations?${p.toString()}`);
}

export type WhatsAppUpload = {
  group: string; label: string; kind: "image" | "video" | "file"; url: string | null; at: string | null;
  aiVerified: boolean | null; aiConfidence: number | null; aiNote: string | null;
};
export function waRegistrationUploads(phone: string | null, userId: number | null) {
  const p = new URLSearchParams();
  if (phone) p.set("phone", phone);
  if (userId != null) p.set("userId", String(userId));
  return request<WhatsAppUpload[]>(`/api/v1/admin/whatsapp/registrations/uploads?${p.toString()}`);
}

export function waSupportSummary() {
  return request<WhatsAppHumanSummary>("/api/v1/admin/whatsapp/support-summary");
}

export function waSupportReport(status: "OPEN" | "CLOSED" | "ALL", page: number) {
  return request<WhatsAppCrmPage>(`/api/v1/admin/whatsapp/support-report?status=${status}&page=${page}`);
}

/**
 * The shared staff-session client (cookie auth, cache, retries, error mapping) for feature
 * modules that keep their own endpoint list, such as features/website-assessment.
 */
export { request as apiRequest, BASE_URL as API_BASE_URL };
