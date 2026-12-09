"use client";

import { useCategoryLabel } from "@/lib/categoryLabel";
import { useUiText } from "@/components/UiText";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "@/hooks/useAppRouter";
import { SwipeToast, type SwipeToastCloseReason } from "@/components/ui/swipe-toast";
import { usePathname } from "next/navigation";
import { MapPin } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { getItemRequests, type ItemRequest } from "@/lib/api";
import { CATEGORY_VISUALS, readSelectedDonorCategories } from "@/lib/categoryVisuals";
import { claimPromptLane, releasePromptLane } from "@/lib/promptLane";
import { useIsDesktop } from "@/hooks/useIsDesktop";

const LANE_ID = "donee-request";

// Staggered clear of DonorListingPrompt's 800ms/10s/45s rhythm so the two rarely
// want the screen at the same moment. The guarantee that they never *do* is the
// shared lane in @/lib/promptLane — see the reasoning there for why the offsets
// alone cannot be trusted.
const FIRST_DELAY_MS  = 22_000;
const VISIBLE_MS      = 12_000;
const REPEAT_DELAY_MS = 90_000;
const RETRY_DELAY_MS  = 6_000; // lane busy — the other prompt is on screen

export function DoneeRequestPrompt() {
  const ui = useUiText();
  const categoryLabel = useCategoryLabel();
  const { user, isLoading } = useAuth();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);

  const router = useRouter();
  const [visible,   setVisible]   = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [request,   setRequest]   = useState<ItemRequest | null>(null);
  const [showKey,   setShowKey]   = useState(0);

  const t1 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRef = useRef<(delay: number) => void>(() => {});

  const userEmail = user?.email;
  const userRole  = user?.role;

  useEffect(() => {
    // Desktop only — gating the effect and not just the render is what stops the
    // getItemRequests() poll below from running for a pill no phone will show.
    if (!isDesktop) return;
    if (isLoading || !userEmail || userRole !== "DONOR") return;
    if (dismissed) return;

    let cancelled = false;

    // Picks one request at random, scoped to the donor's chosen focus areas —
    // or the whole pool if they picked "all" (or never chose at all; a
    // discovery nudge should still have something to show either way).
    async function pickRandomRequest(): Promise<ItemRequest | null> {
      try {
        const all = await getItemRequests();
        if (all.length === 0) return null;
        const selected = readSelectedDonorCategories();
        const pool = selected && selected.length > 0
          ? all.filter(r => selected.includes(r.category))
          : all;
        if (pool.length === 0) return null;
        return pool[Math.floor(Math.random() * pool.length)];
      } catch {
        return null;
      }
    }

    function show(delay: number) {
      t1.current = setTimeout(async () => {
        if (cancelled) return;
        if (pathnameRef.current === "/requests") { show(delay); return; }

        const picked = await pickRandomRequest();
        if (cancelled) return;
        if (!picked) { show(REPEAT_DELAY_MS); return; }
        // Claimed after the fetch, not before, so a slow or empty request never
        // holds the lane shut while DonorListingPrompt is waiting on it.
        if (!claimPromptLane(LANE_ID)) { show(RETRY_DELAY_MS); return; }

        setRequest(picked);
        setShowKey(k => k + 1);
        setVisible(true);
      }, delay);
    }

    scheduleRef.current = show;
    show(FIRST_DELAY_MS);
    return () => {
      cancelled = true;
      if (t1.current) clearTimeout(t1.current);
      releasePromptLane(LANE_ID);
    };
  }, [isDesktop, isLoading, userEmail, userRole, dismissed]);

  // SwipeToast (owner, 2026-12-08) runs the 12s fuse and the swipe itself.
  function onToastClose(reason: SwipeToastCloseReason) {
    setVisible(false);
    releasePromptLane(LANE_ID);
    if (reason === "timeout") scheduleRef.current(REPEAT_DELAY_MS);
    else if (reason !== "action") setDismissed(true);
  }

  if (!isDesktop || !visible || userRole !== "DONOR" || !request) return null;

  const visual = CATEGORY_VISUALS[request.category] ?? CATEGORY_VISUALS["Medical aid"];

  return (
    <SwipeToast
      key={showKey}
      title={request.title}
      description={
        <span className="flex min-w-0 items-center gap-1 whitespace-nowrap" style={{ overflowWrap: "normal" }}>
          <span className="shrink-0 font-bold uppercase">{categoryLabel(request.category)}</span>
          <span className="shrink-0" aria-hidden>·</span>
          <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{request.city}</span>
        </span>
      }
      icon={
        <span className="relative block h-full w-full overflow-hidden rounded">
          <Image src={request.imageUrl ?? visual.fallbackImage} alt="" fill className="object-cover" sizes="18px" />
        </span>
      }
      actionLabel={ui("Help")}
      onAction={() => router.push("/requests")}
      onClose={onToastClose}
      background="#1c1917"
      color="#fafaf9"
      fuseColor="#7aa2d6"
      duration={VISIBLE_MS}
      closeButton
      width={380}
    />
  );
}
