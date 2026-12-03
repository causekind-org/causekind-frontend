"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Loader2, MessageCircle, Smartphone } from "lucide-react";
import { toast } from "@/lib/toast";

/**
 * "On a computer? Use your phone camera." (2026-12-02, Phase 3, design idea 11.)
 *
 * <p>Shown on large screens only — on a phone the camera is already right
 * there. Makes a 30-minute link, shows it as a QR code, and while it is live
 * asks the wizard every few seconds to pull in photos the phone has added.
 * The phone page needs no login (owner-approved); the link's token is the
 * permission and only reaches this one draft.
 */
const SYNC_EVERY_MS = 4000;

export function PhoneHandoffPanel({
  onCreateLink, onSync,
}: {
  /** Creates the draft if needed and returns a fresh link. */
  onCreateLink: () => Promise<{ token: string; expiresAt: number }>;
  /** Pulls newly added phone photos into the grid. */
  onSync: () => Promise<void>;
}) {
  const [link, setLink] = useState<{ url: string; expiresAt: number; qr: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const live = link != null && link.expiresAt * 1000 > now;

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      void onSync().catch(() => { /* next tick tries again */ });
    }, SYNC_EVERY_MS);
    return () => clearInterval(timer);
  }, [live, onSync]);

  const start = async () => {
    setBusy(true);
    try {
      const { token, expiresAt } = await onCreateLink();
      // The token goes after "#", so it never reaches server logs or a Referer header.
      const url = `${window.location.origin}/phone-photos#t=${encodeURIComponent(token)}`;
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 360 });
      setLink({ url, expiresAt, qr });
      setNow(Date.now());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "We couldn't make a phone link. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const minutesLeft = link ? Math.max(0, Math.ceil((link.expiresAt * 1000 - now) / 60000)) : 0;

  return (
    <section className="hidden rounded-2xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900 lg:block">
      <div className="flex items-start gap-3">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ck-role-accent)]" aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100">On a computer? Use your phone camera.</h3>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
            Scan the code with your phone and take photos there. They will show up here. You don't need to log in on the phone.
          </p>

          {!live && (
            <button
              type="button"
              onClick={() => void start()}
              disabled={busy}
              className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-[var(--ck-role-accent)]/40 bg-[var(--ck-role-soft)] px-4 text-sm font-bold text-[var(--ck-role-accent)] hover:brightness-95 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Smartphone className="h-4 w-4" aria-hidden />}
              {link ? "Make a new code" : "Show the code"}
            </button>
          )}
          {link && !live && <p className="mt-2 text-xs text-stone-500">That code has stopped working.</p>}

          {live && link && (
            <div className="mt-4 flex flex-wrap items-start gap-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={link.qr} alt="QR code to open the phone photo page" width={168} height={168} className="rounded-xl border border-stone-200" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400" aria-live="polite">
                  Waiting for photos from your phone. The code works for {minutesLeft} more minutes.
                </p>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Open this on your phone to add photos to your CauseKind item: ${link.url}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 px-4 text-sm font-bold text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:text-stone-200 dark:hover:bg-zinc-800"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden /> Send to WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => void navigator.clipboard.writeText(link.url).then(() => toast.success("Link copied."))}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 px-4 text-sm font-bold text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:text-stone-200 dark:hover:bg-zinc-800"
                >
                  <Copy className="h-4 w-4" aria-hidden /> Copy link
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
