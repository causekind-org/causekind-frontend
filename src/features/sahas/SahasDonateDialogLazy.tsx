"use client";

import { useEffect, useState, type ComponentType } from "react";
import { toast } from "sonner";
import { useUiText } from "@/components/UiText";

type Props = { slug: string; onClose: () => void };

/**
 * The donate form, kept out of the page's first download because it only shows after a click.
 * It is fetched at the visitor's first move on the page (touch, mouse, scroll or key), so it is
 * normally there before they press Donate. Fetching it while idle instead slowed the home page's
 * main picture by about 70 ms.
 *
 * Not next/dynamic: React holds a lazy component back for about 300 ms even when its code is
 * already here, which made the Donate button feel slow. This shows it at once.
 */
let Form: ComponentType<Props> | null = null;
let loading: Promise<ComponentType<Props>> | null = null;

function load(): Promise<ComponentType<Props>> {
  loading ??= import("./SahasDonateDialog").then(
    (m) => (Form = m.SahasDonateDialog),
    (error) => { loading = null; throw error; }, // so the next click tries again
  );
  return loading;
}

export function SahasDonateDialog(props: Props) {
  const ui = useUiText();
  const [, ready] = useState(false);
  const { onClose } = props;

  useEffect(() => {
    if (Form) return;
    let gone = false;
    load().then(
      () => { if (!gone) ready(true); },
      () => { if (!gone) { toast.error(ui("That didn't work. Check your connection and try again.")); onClose(); } },
    );
    return () => { gone = true; };
    // Once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return Form ? <Form {...props} /> : null;
}

if (typeof window !== "undefined" && process.env.NODE_ENV === "production") {
  const signs = ["pointerdown", "pointermove", "touchstart", "scroll", "keydown"] as const;
  const fetchIt = () => {
    signs.forEach((s) => window.removeEventListener(s, fetchIt));
    load().catch(() => { /* offline: the click tries again */ });
  };
  signs.forEach((s) => window.addEventListener(s, fetchIt, { passive: true }));
}
