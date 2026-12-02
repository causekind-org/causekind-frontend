"use client";

import { Loader2 } from "lucide-react";
import { ConditionalField, WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import type { CompatibilityCheck } from "@/lib/api";
import { OFFER_CONDITIONS, type OfferModel } from "../offerModel";

import { UiText, useUiText } from "@/components/UiText";
import { useOfferCopy } from "../offerCopy";
export type CompatState =
  | { kind: "incomplete" }
  | { kind: "saving" }
  | { kind: "checking" }
  | { kind: "result"; check: CompatibilityCheck }
  | { kind: "unavailable" };

/**
 * Condition, defects, and the compatibility preview.
 *
 * <p>`workingStatus` is intentionally not rendered. It exists in the API and the
 * backend reads it for a few subcategories, but this form has never shown it and
 * adding it here would be a new required-feeling field, not a redesign.
 */
export function OfferConditionStep({
  model, errors, onChange, compat, conditions = OFFER_CONDITIONS, conditionHint,
}: {
  model: OfferModel;
  errors: Record<string, string>;
  onChange: <K extends keyof OfferModel>(key: K, value: OfferModel[K]) => void;
  compat: CompatState;
  /** Only for NGO drives: the conditions the drive accepts. Everyone else gets the full list. */
  conditions?: readonly string[];
  /** Only for NGO drives: the drive's rule in plain words. */
  conditionHint?: string;
}) {
  const tr = useOfferCopy();
  const ui = useUiText();
  // Design 5 (owner pick, 2026-12-02): quick tap cards instead of a dropdown
  // and a checkbox. Same two fields, same values — only the way you answer changed.
  const choice = (selected: boolean) =>
    `min-h-12 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] ${
      selected
        ? "border-2 border-[var(--ck-role-accent)] bg-[var(--ck-role-soft)] text-stone-900 dark:text-stone-100"
        : "border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-200 dark:hover:bg-zinc-800"
    }`;
  const card = "rounded-2xl border border-stone-200 bg-stone-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/40";

  return (
    <div className="space-y-3">
      <fieldset data-field="condition" tabIndex={-1} className={`${card} outline-none`} aria-invalid={!!errors.condition}>
        <legend className="sr-only"><UiText>How good is it?</UiText></legend>
        <p className="text-base font-bold text-stone-900 dark:text-stone-100" aria-hidden><UiText>How good is it?</UiText></p>
        {conditionHint && <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{conditionHint}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {conditions.map(c => (
            <button key={c} type="button" aria-pressed={model.condition === c}
              onClick={() => onChange("condition", c)} className={choice(model.condition === c)}>
              {tr(c)}
            </button>
          ))}
        </div>
        {errors.condition && <p role="alert" className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">{errors.condition}</p>}
      </fieldset>

      <fieldset className={card}>
        <legend className="sr-only"><UiText>Is anything broken, damaged or missing?</UiText></legend>
        <p className="text-base font-bold text-stone-900 dark:text-stone-100" aria-hidden><UiText>Is anything broken, damaged or missing?</UiText></p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:max-w-sm">
          <button type="button" name="hasKnownDefects" aria-pressed={model.hasKnownDefects}
            onClick={() => onChange("hasKnownDefects", true)} className={choice(model.hasKnownDefects)}>
            <UiText>Yes</UiText>
          </button>
          <button type="button" aria-pressed={!model.hasKnownDefects}
            onClick={() => onChange("hasKnownDefects", false)} className={choice(!model.hasKnownDefects)}>
            <UiText>No</UiText>
          </button>
        </div>

        <ConditionalField show={model.hasKnownDefects}>
          <div className="mt-3">
            <WizardField
              label={ui("What is wrong with it?")}
              required
              hint={ui("A scratch, a worn part, something that only half works. Say it plainly.")}
              error={errors.knownDefects}
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id} name="knownDefects" rows={3}
                  value={model.knownDefects}
                  onChange={e => onChange("knownDefects", e.target.value)}
                  aria-describedby={describedBy} aria-invalid={invalid}
                  className={controlClass}
                />
              )}
            </WizardField>
          </div>
        </ConditionalField>
      </fieldset>

      {/* Compatibility preview. Guidance only — it never blocks Continue, because
          the real decision belongs to the donee and the admin, and a preview
          that quietly became a gate would be a new business rule. */}
      <div aria-live="polite" className="rounded-2xl border border-stone-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-base font-bold text-stone-900 dark:text-stone-100"><UiText>Does it fit their need?</UiText></p>

        {compat.kind === "incomplete" && (
          <p className="mt-1 text-2xs text-stone-500 dark:text-stone-400">
            <UiText>Add a quantity and condition and we&apos;ll check how well this matches.</UiText>
          </p>
        )}
        {compat.kind === "saving" && (
          <p className="mt-1 flex items-center gap-2 text-2xs text-stone-500 dark:text-stone-400">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> <UiText>Saving your answers…</UiText>
          </p>
        )}
        {compat.kind === "checking" && (
          <p className="mt-1 flex items-center gap-2 text-2xs text-stone-500 dark:text-stone-400">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> <UiText>Checking the fit…</UiText>
          </p>
        )}
        {compat.kind === "unavailable" && (
          <p className="mt-1 text-2xs text-stone-500 dark:text-stone-400">
            <UiText>We couldn&apos;t check the fit just now. You can still continue.</UiText>
          </p>
        )}
        {compat.kind === "result" && (
          <>
            <p className={`mt-1 text-sm font-bold ${
              compat.check.indicator === "STRONG_MATCH" ? "text-green-700 dark:text-green-400"
                : compat.check.indicator === "NOT_ELIGIBLE" ? "text-red-700 dark:text-red-400"
                : "text-amber-700 dark:text-amber-400"}`}>
              {compat.check.indicator === "STRONG_MATCH" ? ui("Strong match")
                : compat.check.indicator === "NOT_ELIGIBLE" ? ui("This may not match the request")
                : ui("Possible match")}
            </p>
            {compat.check.explanation && (
              <p className="mt-0.5 text-2xs text-stone-600 dark:text-stone-300">{compat.check.explanation}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
