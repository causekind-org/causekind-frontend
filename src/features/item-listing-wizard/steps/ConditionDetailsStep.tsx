"use client";

import { ConditionalField, WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import { AGE_RANGES, CONDITIONS, WORKING_STATUSES, type WizardModel } from "../wizardModel";
import { fieldsFor } from "../wizardFields";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Step 2, second part: condition and details.
 *
 * <p>Conditional fields are revealed immediately below the choice that caused
 * them, not collected in a block at the bottom. Clearing of stale values when a
 * field stops being relevant happens in the wizard's change handler, so it is
 * persisted rather than merely hidden.
 */
export function ConditionDetailsStep({
  model, errors, aiFilled, uncertain, onChange,
}: {
  model: WizardModel;
  errors: Record<string, string>;
  aiFilled: Set<string>;
  uncertain: Set<string>;
  onChange: <K extends keyof WizardModel>(key: K, value: WizardModel[K]) => void;
}) {
  const fields = fieldsFor(model.category, model.subcategory);
  const showWorking = fields.visible("workingStatus");

  return (
    <div className="space-y-2">
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
      <WizardField label="How old is the item?" hint="About how long you have had it." required error={errors.approximateAge} aiFilled={aiFilled.has("approximateAge")} uncertain={uncertain.has("approximateAge")}>
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.approximateAge) || undefined} onValueChange={v => onChange("approximateAge", v)}>
            <SelectTrigger id={id} name="approximateAge" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={"Select how old it is"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {AGE_RANGES.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>

      <WizardField label="Condition" required error={errors.condition} aiFilled={aiFilled.has("condition")} uncertain={uncertain.has("condition")}>
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.condition) || undefined} onValueChange={v => onChange("condition", v)}>
            <SelectTrigger id={id} name="condition" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={"Pick one"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {CONDITIONS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>
      </div>

      <ConditionalField show={showWorking}>
        <WizardField
          label="Does it work?" required
          error={errors.workingStatus}
          hint="We ask this for this kind of item."
          aiFilled={aiFilled.has("workingStatus")} uncertain={uncertain.has("workingStatus")}
        >
          {({ id, describedBy, invalid }) => (
            // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
            <Select value={(model.workingStatus) || undefined} onValueChange={v => onChange("workingStatus", v)}>
              <SelectTrigger id={id} name="workingStatus" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
                <SelectValue placeholder={"Pick one"} />
              </SelectTrigger>
              <SelectContent position="popper" className="max-h-72 rounded-xl">
                {WORKING_STATUSES.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </WizardField>
      </ConditionalField>

      {/* Defects — checkbox OR description, enforced by the schema. */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-bold text-stone-700 dark:text-stone-200">
          Known defects <span className="text-[var(--ck-role-accent)]" aria-hidden>*</span>
          <span className="sr-only"> (required)</span>
        </legend>

        <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 dark:border-zinc-800 dark:bg-zinc-900">
          <input
            type="checkbox"
            checked={model.noDefects}
            onChange={e => onChange("noDefects", e.target.checked)}
            className="h-5 w-5 shrink-0 accent-[var(--ck-role-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
          />
          <span className="text-sm font-semibold text-stone-700 dark:text-stone-200">Nothing is damaged or broken</span>
        </label>

        <ConditionalField show={!model.noDefects}>
          <WizardField label="What is damaged or broken?" error={errors.knownDefects} aiFilled={aiFilled.has("knownDefects")} uncertain={uncertain.has("knownDefects")}>
            {({ id, describedBy, invalid }) => (
              <textarea
                id={id} name="knownDefects" rows={3}
                aria-describedby={describedBy} aria-invalid={invalid}
                className={`${controlClass} resize-none`}
                placeholder="e.g. Small scratch on the left side; one drawer sticks."
                value={model.knownDefects}
                onChange={e => onChange("knownDefects", e.target.value)}
              />
            )}
          </WizardField>
        </ConditionalField>
      </fieldset>

      <WizardField
        label="Description" required
        error={errors.description}
        hint={`${model.description.length}/2000 · write at least 30 letters`}
        aiFilled={aiFilled.has("description")} uncertain={uncertain.has("description")}
      >
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id} name="description" rows={5} maxLength={2000}
            aria-describedby={describedBy} aria-invalid={invalid}
            className={`${controlClass} resize-none`}
            placeholder="What is it, how was it used, and what should the new owner know?"
            value={model.description}
            onChange={e => onChange("description", e.target.value)}
          />
        )}
      </WizardField>
    </div>
  );
}
