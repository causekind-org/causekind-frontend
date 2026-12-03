"use client";
import { LandingText } from "@/components/LandingTranslation";


/**
 * StatsBars — Desktop stats row + live activity ticker.
 * Extracted from HomeClient.tsx for maintainability.
 */

import { useTranslations } from "next-intl";
import { Coins, Heart, Sparkles, Users } from "lucide-react";
import { TranslatedText } from "@/hooks/useDynamicTranslation";
import type { PlatformStats, RecentActivity } from "@/lib/api";
import { CategoryName } from "@/components/CategoryName";

function formatINR(n: number) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);
}

export function DesktopStatsBar({ stats }: { stats: PlatformStats | null }) {
  const tStats = useTranslations("stats");

  const items = [
    { value: stats ? `₹${formatINR(stats.totalRaised)}` : "₹5,652", label: tStats("totalRaised"),    icon: Coins,    color: "text-[var(--ck-home-ink,#b04a15)]"  },
    { value: stats ? stats.activeCampaigns             : "3",       label: tStats("activeCampaigns"), icon: Heart,    color: "text-[var(--ck-home-ink,#c2660a)]"  },
    { value: stats ? stats.totalDonations               : "24",      label: tStats("donations"),       icon: Sparkles, color: "text-[var(--ck-role-accent)]"  },
    { value: stats ? stats.uniqueDonors                 : "18",      label: tStats("donors"),          icon: Users,    color: "text-amber-700"  },
  ];

  return (
    <div className="hidden sm:block bg-white dark:bg-zinc-950 shadow-xs">
      <div className="flex items-stretch divide-x divide-orange-50 dark:divide-zinc-800 justify-around py-5">
        {items.map(s => (
          <div key={s.label} className="flex items-center gap-3 px-10">
            <s.icon className={`h-6 w-6 shrink-0 ${s.color}`} />
            <div>
              <p className="text-2xl font-black text-stone-900 dark:text-stone-100 tabular-nums leading-none"><LandingText>{s.value}</LandingText></p>
              <p className="text-2xs font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wider mt-0.5 whitespace-nowrap"><LandingText>{s.label}</LandingText></p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LiveTicker({ activity }: { activity: RecentActivity[] }) {
  if (!activity.length) return null;

  return (
    <div className="bg-[var(--ck-home-surface,#fff7ed)]/30 dark:bg-zinc-900/10 py-3 overflow-hidden flex items-center gap-3">
      <span className="shrink-0 ml-6 rounded-full bg-[var(--ck-home-accent,#963c0d)] px-3 py-1 text-3xs font-black tracking-widest text-white z-10 flex items-center gap-1 shadow-sm">
        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[var(--ck-home-highlight,#f0b97a)]" /><LandingText>
        LIVE
      </LandingText></span>
      <div className="overflow-hidden flex-1">
        <div className="ticker-track">
          {[...activity, ...activity].map((a, i) => (
            <span key={i} className="flex items-center gap-2 text-xs text-stone-500 font-bold whitespace-nowrap px-8">
              {a.type === "DONATION" ? (
                <>
                  <span className="inline-block h-2 w-2 rounded-full bg-[var(--ck-home-accent,#b04a15)]" />
                  <span className="text-[var(--ck-home-ink,#b04a15)] font-extrabold">₹{new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(a.amount ?? 0)}</span>
                  <LandingText>{" donated to "}</LandingText>
                  <span className="font-extrabold text-stone-800 dark:text-stone-200"><TranslatedText text={a.campaignTitle} /></span>
                  <span className="text-stone-400">· <TranslatedText text={a.city} /></span>
                </>
              ) : (
                <>
                  <span className="inline-block h-2 w-2 rounded-full bg-[var(--ck-role-accent)]" />
                  <span className="text-[var(--ck-role-accent)] font-extrabold"><LandingText>New Campaign </LandingText></span>
                  <span className="font-extrabold text-stone-800 dark:text-stone-200"><TranslatedText text={a.campaignTitle} /></span>
                  <span className="text-stone-400">· <CategoryName id={a.category} /> · <TranslatedText text={a.city} /></span>
                </>
              )}
              <span className="text-stone-200 dark:text-stone-800 mx-4">|</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
