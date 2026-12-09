"use client";

import { GlideSelect } from "@/components/ui/glide-select";

/**
 * Blog category picker — now GlideSelect (React Bits "Glide Select", owner
 * 2026-12-08: every dropdown uses it). The old hand-built framer-motion
 * staggered menu is in git history.
 */
export function CategoryDropdown({
  categories,
  selected,
  onSelect,
  renderLabel,
  label,
}: {
  categories: string[];
  selected: string;
  onSelect: (category: string) => void;
  /** The page owns translation, so labels come in already localised. */
  renderLabel: (category: string) => string;
  /** Visible heading, e.g. "Categories". */
  label: string;
}) {
  return (
    <div className="relative w-full">
      <p className="pb-2 text-3xs font-bold uppercase tracking-widest text-stone-400 dark:text-stone-500">
        {label}
      </p>
      <GlideSelect
        options={categories.map((c) => ({ value: c, label: renderLabel(c) }))}
        value={selected}
        onChange={(v) => onSelect(v)}
        ariaLabel={label}
        size="lg"
        showTags={false}
        triggerClassName="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-bold text-stone-800 shadow-sm transition-colors hover:border-[#b04a15]/40 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-100"
      />
    </div>
  );
}
