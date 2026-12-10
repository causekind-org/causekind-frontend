"use client";

/**
 * Live donations tape under the navbar (owner, 2026-12-08). A React Bits
 * TextLoop ribbon in the brand rust colour, showing the latest money
 * donations from the public `/api/v1/stats/recent-activity` feed.
 *
 * "Live" = polled every 30s while the tab is visible (no socket exists for
 * this feed). Renders nothing until there is at least one donation, and on
 * admin / super-admin / volunteer screens.
 */

import { useEffect, useMemo, useState } from "react";
import { useSitePathname } from "@/lib/useSitePathname";
import { usesGivingHome } from "@/lib/givingHome";
import { getRecentActivity, type RecentActivity } from "@/lib/api";
import { TextLoop } from "@/components/ui/text-loop";
import { useUiText } from "@/components/UiText";
import { useAuth } from "@/hooks/useAuth";
import { roleColors, themeForRole } from "@/lib/roleTheme";

const POLL_MS = 30_000;
const MAX_ITEMS = 12;

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} d ago`;
}

function hiddenOn(path: string | null): boolean {
  if (!path) return false;
  const p = path.replace(/^\/(en|hi|mr|gu|ta|te|bn|kn|ml|pa)(?=\/|$)/, "");
  return /^\/(admin|super-admin|volunteer)(\/|$)/.test(p);
}

export function LiveDonationTape() {
  const ui = useUiText();
  const pathname = useSitePathname();
  const { user } = useAuth();
  const hidden = hiddenOn(pathname) || usesGivingHome(pathname, user);
  // Navy for donees, rust for everyone else (owner, 2026-12-09). TextLoop paints
  // an SVG stroke, which cannot read a CSS variable, so use the JS palette.
  const theme = themeForRole(user?.role?.replace(/^ROLE_/, ""));
  const palette = theme === "donee" ? roleColors("donee") : null;
  const tape = palette?.accent ?? "#b04a15";
  const badge = palette?.deep ?? "#7a3410";
  const [rows, setRows] = useState<RecentActivity[]>([]);

  useEffect(() => {
    if (hidden) return;
    let alive = true;
    const load = () => {
      if (document.hidden) return;
      getRecentActivity()
        .then((all) => {
          if (!alive) return;
          const donations = all
            .filter((r) => r.type === "DONATION")
            .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
            .slice(0, MAX_ITEMS);
          setRows(donations);
        })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, POLL_MS);
    const onVis = () => !document.hidden && load();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [hidden]);

  const text = useMemo(
    () =>
      rows
        .map((r) => {
          const who = r.donorName?.trim() || ui("Someone");
          const amount = r.amount ? ` ₹${Math.round(r.amount).toLocaleString("en-IN")}` : "";
          const where = r.city ? ` · ${r.city}` : "";
          return `${who} ${ui("gave")}${amount} ${ui("to")} ${r.campaignTitle}${where} · ${ago(r.createdAt)}`;
        })
        .join("   ✦   "),
    [rows, ui],
  );

  if (!text || hidden) return null;

  return (
    <div className="relative z-40 flex items-stretch" style={{ background: tape }}>
      <span style={{ background: badge }} className="z-10 flex shrink-0 items-center gap-1.5 px-3 text-2xs font-black uppercase tracking-wider text-white">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-70 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
        </span>
        {ui("Live")}
      </span>
      <TextLoop
        text={text}
        label={`${ui("Latest donations")}: ${text}`}
        shape="line"
        speed={55}
        separator="✦"
        fontSize={13}
        fontWeight={700}
        letterSpacing={0.3}
        ribbon
        ribbonColor={tape}
        ribbonWidth={32}
        color="#fff7ed"
        edgeFade={0}
        pauseOnHover
        className="min-w-0 flex-1"
      />
    </div>
  );
}
