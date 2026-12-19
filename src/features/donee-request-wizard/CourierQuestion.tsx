"use client";

import { AlertTriangle, HandCoins, Wallet } from "lucide-react";
import { ConditionalField } from "@/features/wizard-kit/WizardField";
import { UiText, useUiText } from "@/components/UiText";

/**
 * "Will you pay the courier charges?" — the same question as on WhatsApp (owner,
 * 2026-12-18). It only matters for items sent from the CauseKind centre; nearby
 * handovers are unchanged. Native radios, so arrow keys work without extra code.
 */
export function CourierQuestion({ value, onChange, error }: {
  value: boolean | null;
  onChange: (pays: boolean) => void;
  error?: string;
}) {
  const ui = useUiText();
  const options = [
    { pays: true, Icon: Wallet, title: ui("Yes, I'll pay"), text: ui("You pay the courier when the item is delivered.") },
    { pays: false, Icon: HandCoins, title: ui("No, I can't pay"), text: ui("We will ask the donor. Your chances of getting a match are lower.") },
  ];

  return (
    <fieldset
      data-field="courier" tabIndex={-1} aria-describedby={error ? "courier-hint courier-error" : "courier-hint"}
      className="min-w-0 rounded-xl border border-stone-200 bg-white p-4 outline-none sm:p-5 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <legend className="sr-only"><UiText>Will you pay the courier charges?</UiText></legend>
      <p aria-hidden className="text-sm font-bold text-stone-900 dark:text-stone-100">
        <UiText>Will you pay the courier charges?</UiText><span className="ml-0.5 text-[var(--ck-role-accent)]">*</span>
      </p>
      <p id="courier-hint" className="mt-1 text-xs leading-relaxed text-stone-500 dark:text-stone-400">
        <UiText>Only needed if your item is sent from the CauseKind centre by courier. If a donor near you gives it, nothing changes.</UiText>
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {options.map(({ pays, Icon, title, text }) => {
          const selected = value === pays;
          return (
            <label
              key={String(pays)}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#2d5a96] ${
                selected
                  ? "border-[#1e3a60] bg-[#eef4fc] ring-1 ring-[#1e3a60] dark:border-blue-300 dark:bg-slate-800 dark:ring-blue-300"
                  : "border-stone-200 bg-white hover:border-stone-300 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-500"
              }`}
            >
              <input type="radio" name="courier" className="sr-only" checked={selected} onChange={() => onChange(pays)} />
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                selected ? "bg-[#1e3a60] text-white dark:bg-blue-200 dark:text-slate-900" : "bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-stone-300"
              }`}>
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-stone-900 dark:text-stone-100">{title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-stone-600 dark:text-stone-400">{text}</span>
              </span>
            </label>
          );
        })}
      </div>

      <ConditionalField show={value === false}>
        <div role="status" className="mt-3 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-xs leading-relaxed">
            <UiText>You can still continue. If the donor can&apos;t pay either, we can&apos;t send that item. Your request will stay open and wait for another match.</UiText>
          </p>
        </div>
      </ConditionalField>

      {error && <p id="courier-error" role="alert" className="mt-3 text-xs font-semibold text-[var(--ck-role-accent)]">{error}</p>}
    </fieldset>
  );
}
