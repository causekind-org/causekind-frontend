import type { StatusTone } from "@/components/staff/primitives";
import type { Mode, Option, Options } from "./types";

/** Every label comes from the server's option lists, so the website never hard-codes taxonomies. */
export function labelOf(list: Option[] | undefined, value: string | null | undefined): string {
  if (!value) return "—";
  return list?.find(o => o.value === value)?.label ?? value.replace(/_/g, " ").toLowerCase().replace(/^\w/, c => c.toUpperCase());
}

export function categoryLabel(options: Options | null, value: string | null | undefined): string {
  return labelOf(options?.categories, value);
}

/** The mode's own words: QA testing talks about bugs, UI/UX testing about issues. */
export function unit(mode: Mode, plural = false, capital = false): string {
  const word = mode === "QA" ? (plural ? "bugs" : "bug") : (plural ? "issues" : "issue");
  return capital ? word[0].toUpperCase() + word.slice(1) : word;
}

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const DATE_TIME = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : DATE.format(d);
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : `${DATE_TIME.format(d)} IST`;
}

/** "in 3 days", "2 hours ago": for expiry, where the distance matters more than the date. */
export function relative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "—";
  const diff = new Date(iso).getTime() - now;
  if (Number.isNaN(diff)) return "—";
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86_400_000, "day"], [3_600_000, "hour"], [60_000, "minute"]];
  for (const [ms, name] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const text = `${n} ${name}${n === 1 ? "" : "s"}`;
      return diff >= 0 ? `in ${text}` : `${text} ago`;
    }
  }
  return diff >= 0 ? "in under a minute" : "just now";
}

export const STATE_TONE: Record<string, StatusTone> = {
  INVITED: "neutral", IN_PROGRESS: "info", SUBMITTED: "waiting", REVIEWED: "success", EXPIRED: "neutral", CANCELLED: "danger",
};
export const VERDICT_TONE: Record<string, StatusTone> = {
  PENDING: "waiting", VALID: "success", INVALID: "danger", DUPLICATE: "neutral", NEEDS_INFO: "info",
};
export const FIX_TONE: Record<string, StatusTone> = {
  NOT_SOLVED: "danger", IN_PROGRESS: "info", SOLVED: "success", WONT_FIX: "neutral",
};
export const SEVERITY_TONE: Record<string, StatusTone> = {
  CRITICAL: "danger", HIGH: "danger", MEDIUM: "waiting", LOW: "info", TRIVIAL: "neutral",
};

/** Copies text, falling back to a hidden textarea where the async clipboard API is blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

// Shared control styles for the staff console (light panel, terracotta primary).
export const field = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-[#c45520] focus:outline-none focus:ring-2 focus:ring-[#c45520]/20 disabled:bg-stone-100 disabled:text-stone-500";
export const fieldLabel = "mb-1 block text-xs font-semibold text-stone-700";
export const btnPrimary = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-[#c45520] px-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#b04a15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/40 disabled:cursor-not-allowed disabled:opacity-50";
export const btnSecondary = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 transition-colors hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/30 disabled:cursor-not-allowed disabled:opacity-50";
export const btnDanger = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost = "inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/30 disabled:opacity-50";
