"use client";

import { useState, type ReactNode } from "react";
import { resolveMediaUrl } from "@/lib/mediaUrl";

/**
 * A campaign's own photo. When its link is missing or does not load (for example a photo uploaded
 * to a developer's own computer), shows `fallback` instead, then `empty` if there is no fallback.
 */
export function CampaignPhoto({ src, alt, fallback = null, empty = null, className, lazy, onDead }: {
  src: string | null | undefined; alt?: string | null; fallback?: string | null; empty?: ReactNode;
  className?: string; lazy?: boolean; onDead?: () => void;
}) {
  const [dead, setDead] = useState<string[]>([]);
  const own = resolveMediaUrl(src);
  const shown = [own, fallback].find((u): u is string => !!u && !dead.includes(u));
  if (!shown) return <>{empty}</>;
  return (
    // data-managed-image-error: the site-wide grey placeholder must not replace our fallback.
    // eslint-disable-next-line @next/next/no-img-element -- admin-supplied photo, any host
    <img key={shown} data-managed-image-error="" className={className} src={shown} alt={shown === own ? alt ?? "" : ""}
      loading={lazy ? "lazy" : undefined} onError={() => { setDead((d) => [...d, shown]); onDead?.(); }} />
  );
}
