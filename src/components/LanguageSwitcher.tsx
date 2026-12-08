"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Globe } from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/i18n/config";
import type { Locale } from "@/i18n/config";
import { useLandingTranslation } from "@/components/LandingTranslation";
import { GlideSelect } from "@/components/ui/glide-select";


/**
 * `pillClassName` switches to the compact header trigger: a round button
 * (styled by the caller to match its neighbours) showing a globe and the
 * short language code instead of the native name.
 */
/** Remembers the chosen language for the server render (outside the component: a global write). */
function persistLocaleCookie(code: Locale) {
  document.cookie = `ck_locale=${code}; path=/; max-age=31536000; SameSite=Lax`;
}

export function LanguageSwitcher({ dropUp = false, pillClassName }: { dropUp?: boolean; pillClassName?: string } = {}) {
  const languageLabel = useLandingTranslation("Select language");
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>("en");

  useEffect(() => {
    const match = document.cookie.match(/(?:^|;\s*)ck_locale=([^;]+)/);
    const saved = match?.[1] as Locale | undefined;
    if (saved && LANGUAGE_OPTIONS.some((o) => o.code === saved)) setLocale(saved);
  }, []);

  function select(code: Locale) {
    persistLocaleCookie(code);
    setLocale(code);
    router.refresh();
  }

  const current = LANGUAGE_OPTIONS.find((o) => o.code === locale) ?? LANGUAGE_OPTIONS[0];

  // GlideSelect (owner 2026-12-08): the menu is portalled and flips/clamps to
  // the viewport itself, so the old left/right flip maths is gone.
  return (
    <GlideSelect
      options={LANGUAGE_OPTIONS.map(({ code, nativeName }) => ({ value: code, label: nativeName }))}
      value={locale}
      onChange={(v) => select(v as Locale)}
      ariaLabel={languageLabel}
      placement={dropUp ? "top" : "bottom"}
      align="right"
      menuWidth={176}
      size="sm"
      showTags={false}
      triggerClassName={
        pillClassName
          ? `${pillClassName} flex-col gap-0.5`
          : "flex items-center gap-1 h-8 rounded-full px-2.5 text-xs font-bold border border-stone-200 dark:border-stone-700 hover:bg-[var(--ck-role-soft)] dark:hover:bg-zinc-800 transition-colors text-stone-700 dark:text-stone-300"
      }
      className={pillClassName ? "!inline-block" : "!inline-block"}
      triggerContent={
        pillClassName ? (
          <>
            <Globe className="h-3.5 w-3.5 shrink-0 text-stone-600 dark:text-stone-400" />
            <span className="text-[0.6rem] font-extrabold leading-none tracking-wide">{current.code.toUpperCase()}</span>
          </>
        ) : (
          <>
            <Globe className="h-3 w-3 text-stone-400 shrink-0" />
            <span className="max-w-[4rem] truncate">{current.nativeName}</span>
            <ChevronDown className="glide-select__chevron h-3 w-3 text-stone-400" />
          </>
        )
      }
    />
  );
}
