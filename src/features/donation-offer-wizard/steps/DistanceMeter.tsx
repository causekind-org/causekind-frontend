"use client";

/**
 * "How far are you?" bar (design idea 3, owner pick 2026-12-02).
 *
 * <p>A 0 → N km bar: green up to the matching radius, grey after it, a dashed
 * mark at the limit, and a dot where the donor is. The bar always reaches a bit
 * past the limit so the limit is visible; when the donor is further than that,
 * the bar stretches to fit them. The words under it say the same thing, so the
 * picture is never the only place the answer lives.
 */
export function DistanceMeter({ distanceKm, radiusKm }: { distanceKm: number; radiusKm: number }) {
  const max = Math.max(radiusKm * 1.25, Math.ceil(distanceKm * 1.1));
  const pct = (km: number) => Math.min(100, Math.max(0, (km / max) * 100));
  const inside = distanceKm <= radiusKm;
  const d = distanceKm < 10 ? Math.round(distanceKm * 10) / 10 : Math.round(distanceKm);

  return (
    <figure
      className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900"
      aria-label={`You are about ${d} km away. The limit is ${radiusKm} km.`}
    >
      <p className="text-sm font-bold text-stone-500 dark:text-stone-400">How far are you?</p>
      <p className={`mt-0.5 text-2xl font-bold ${inside ? "text-green-800 dark:text-green-300" : "text-amber-800 dark:text-amber-300"}`}
        style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
        About {d} km away
      </p>

      <div className="relative mt-5 h-10" aria-hidden>
        {/* green zone, then grey */}
        <div className="absolute inset-x-0 top-3.5 h-3 rounded-full bg-stone-200 dark:bg-zinc-700" />
        <div className="absolute left-0 top-3.5 h-3 rounded-l-full bg-green-200 dark:bg-green-900/60" style={{ width: `${pct(radiusKm)}%` }} />
        {/* the limit */}
        <div className="absolute top-0 h-10 border-l-2 border-dashed border-stone-500 dark:border-stone-400" style={{ left: `${pct(radiusKm)}%` }} />
        {/* you */}
        <div
          className={`absolute top-1.5 h-7 w-7 -translate-x-1/2 rounded-full border-4 border-white shadow-md dark:border-zinc-900 ${inside ? "bg-green-700" : "bg-amber-600"}`}
          style={{ left: `${pct(distanceKm)}%` }}
        />
      </div>
      <div className="relative mt-1 h-5 text-xs text-stone-500 dark:text-stone-400" aria-hidden>
        <span className="absolute left-0">0 km</span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap font-semibold" style={{ left: `${pct(radiusKm)}%` }}>{radiusKm} km limit</span>
        <span className="absolute right-0 hidden sm:inline">{Math.round(max)} km</span>
      </div>
    </figure>
  );
}
