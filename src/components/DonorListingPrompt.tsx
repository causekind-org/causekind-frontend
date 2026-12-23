"use client";

import { UiText, useUiText } from "@/components/UiText";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/hooks/useAppRouter";
import { PackagePlus } from "lucide-react";
import { SwipeToast, type SwipeToastCloseReason } from "@/components/ui/swipe-toast";
import { useAuth } from "@/hooks/useAuth";
import { usePathname } from "next/navigation";
import { claimPromptLane, releasePromptLane } from "@/lib/promptLane";
import { useIsDesktop } from "@/hooks/useIsDesktop";

const LANE_ID = "donor-listing";

const FIRST_DELAY_MS  = 800;
const VISIBLE_MS      = 10_000;
const REPEAT_DELAY_MS = 45_000;
const RETRY_DELAY_MS  = 6_000; // lane busy — the other prompt is on screen

/**
 * Pages with a form and a bottom action bar. The pill sits bottom-centre, right
 * over their Continue button, so a click meant for Continue landed on
 * "List an Item" and sent the donor to /items/new mid-offer.
 */
function isFormPage(path: string | null): boolean {
  if (!path) return false;
  return path === "/items/new" || path === "/requests/new"
    || /^\/items\/[^/]+\/edit$/.test(path)
    || /^\/requests\/[^/]+\/offer$/.test(path)
    || /^\/drives\/[^/]+\/give$/.test(path)
    || /^\/offers\/[^/]+\/(purchase|handover|issues)$/.test(path);
}

export function DonorListingPrompt() {
  const ui = useUiText();
  const { user, isLoading } = useAuth();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  const router = useRouter();
  const [visible,   setVisible]   = useState(false);
  const [showKey,   setShowKey]   = useState(0); // remounts the toast so its fuse restarts
  const [dismissed, setDismissed] = useState(false);

  const t1 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRef = useRef<(delay: number) => void>(() => {});

  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);

  const userEmail = user?.email;
  const userRole  = user?.role;

  useEffect(() => {
    // Desktop only — on a phone there is no vertical band clear of the header,
    // the toast lane and the dock at once, so the prompt is dropped entirely.
    if (!isDesktop) return;
    if (isLoading || !userEmail || userRole !== "DONOR") return;
    if (dismissed) return;

    function show(delay: number) {
      t1.current = setTimeout(() => {
        if (isFormPage(pathnameRef.current)) { show(delay); return; }
        // Never open on top of DoneeRequestPrompt — wait for the lane instead.
        if (!claimPromptLane(LANE_ID)) { show(RETRY_DELAY_MS); return; }
        setShowKey(k => k + 1);
        setVisible(true);
      }, delay);
    }
    scheduleRef.current = show;

    show(FIRST_DELAY_MS);
    return () => {
      if (t1.current) clearTimeout(t1.current);
      releasePromptLane(LANE_ID);
    };
  }, [isDesktop, isLoading, userEmail, userRole, dismissed]);

  // SwipeToast (owner, 2026-12-08) runs the 10s fuse and the swipe itself.
  function onToastClose(reason: SwipeToastCloseReason) {
    setVisible(false);
    releasePromptLane(LANE_ID);
    if (reason === "timeout") scheduleRef.current(REPEAT_DELAY_MS);
    else if (reason !== "action") setDismissed(true); // swiped away, ✕ or Esc
  }

  // Also hides one already on screen when the donor moves onto a form page.
  if (!isDesktop || !visible || userRole !== "DONOR" || isFormPage(pathname)) return null;

  return (
    <SwipeToast
      key={showKey}
      title={<UiText>Got spare items?</UiText>}
      description={<UiText>Books, clothes, electronics — someone needs them</UiText>}
      icon={<PackagePlus />}
      actionLabel={ui("List an item")}
      onAction={() => router.push("/items/new")}
      onClose={onToastClose}
      background="#1c1917"
      color="#fafaf9"
      fuseColor="#e0702e"
      duration={VISIBLE_MS}
      closeButton
      width={380}
    />
  );
}
