"use client";

import { UiText, useUiText } from "@/components/UiText";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { useRouter } from "@/hooks/useAppRouter";
import { useNeedProfileGate } from "@/hooks/useNeedProfileGate";
import { SwipeToast, type SwipeToastCloseReason } from "@/components/ui/swipe-toast";
import { useAuth } from "@/hooks/useAuth";
import { useIsDesktop } from "@/hooks/useIsDesktop";

const FIRST_DELAY_MS = 30_000;
const VISIBLE_MS = 10_000;
const REPEAT_DELAY_MS = 30_000;

export function DoneeListingPrompt() {
  const ui = useUiText();
  const { user, isLoading } = useAuth();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  const router = useRouter();
  const { requestAccess } = useNeedProfileGate();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showKey, setShowKey] = useState(0);

  const t1 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRef = useRef<(delay: number) => void>(() => {});

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const userEmail = user?.email;
  const userRole = user?.role;

  useEffect(() => {
    // Desktop only — same reasoning as the two donor prompts.
    if (!isDesktop) return;
    if (isLoading || !userEmail || userRole !== "DONEE" || dismissed) return;

    let cancelled = false;

    function show(delay: number) {
      t1.current = setTimeout(() => {
        if (cancelled) return;
        if (pathnameRef.current === "/requests/new") {
          show(REPEAT_DELAY_MS);
          return;
        }
        setShowKey(k => k + 1);
        setVisible(true);
      }, delay);
    }
    scheduleRef.current = show;
    show(FIRST_DELAY_MS);

    return () => {
      cancelled = true;
      if (t1.current) clearTimeout(t1.current);
    };
  }, [isDesktop, dismissed, isLoading, userEmail, userRole]);

  // SwipeToast (owner, 2026-12-08) runs the 10s fuse and the swipe itself.
  function onToastClose(reason: SwipeToastCloseReason) {
    setVisible(false);
    if (reason === "timeout") scheduleRef.current(REPEAT_DELAY_MS);
    else setDismissed(true); // acted on, swiped away, ✕ or Esc
  }

  async function listItem() {
    // Same need-profile check NewRequestLink does before opening the wizard.
    if (await requestAccess("/requests/new")) router.push("/requests/new");
  }

  if (!isDesktop || !visible || userRole !== "DONEE") return null;

  return (
    <SwipeToast
      key={showKey}
      title={<UiText>Need to list an item?</UiText>}
      description={<UiText>Tell donors what you need.</UiText>}
      icon={<ClipboardList />}
      actionLabel={ui("List")}
      onAction={() => void listItem()}
      onClose={onToastClose}
      background="#1c1917"
      color="#fafaf9"
      fuseColor="#7aa2d6"
      duration={VISIBLE_MS}
      closeButton
      width={360}
    />
  );
}
