"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ConditionalField, WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import type { WizardModel } from "../wizardModel";
import { fieldsFor, type OptionalFieldKey } from "../wizardFields";

const KEYS: OptionalFieldKey[] = ["brand", "model", "accessoriesIncluded", "dimensions", "approximateWeight"];

/**
 * Step 2, last part: the details a donor may skip, folded away so the step stays
 * short. Which ones exist comes from the per-category manifest. Opens by itself
 * when the AI filled one in or one has an error. A single field, such as the size
 * of clothes, is never folded.
 */
export function OptionalDetails({
  model, errors, aiFilled, uncertain, onChange,
}: {
  model: WizardModel;
  errors: Record<string, string>;
  aiFilled: Set<string>;
  uncertain: Set<string>;
  onChange: <K extends keyof WizardModel>(key: K, value: WizardModel[K]) => void;
}) {
  const fields = fieldsFor(model.category, model.subcategory);
  const shown = KEYS.filter(k => fields.visible(k));
  const needed = shown.some(k => !!model[k] || !!errors[k]);
  const [open, setOpen] = useState(needed);
  // Only ever opens: clearing a value while typing must not fold the box away.
  useEffect(() => { if (needed) setOpen(true); }, [needed]);

  if (shown.length === 0) return null;
  const showDims = fields.visible("dimensions");
  const showWeight = fields.visible("approximateWeight");

  const body = (
    <div className="space-y-2">
      {(fields.visible("brand") || fields.visible("model")) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.visible("brand") && (
            <WizardField label={fields.label("brand")} hint={fields.hint("brand")} error={errors.brand} aiFilled={aiFilled.has("brand")} uncertain={uncertain.has("brand")}>
              {({ id, describedBy, invalid }) => (
                <input
                  id={id} name="brand" type="text" aria-describedby={describedBy} aria-invalid={invalid}
                  placeholder={fields.placeholder("brand")}
                  className={controlClass} value={model.brand}
                  onChange={e => onChange("brand", e.target.value)}
                />
              )}
            </WizardField>
          )}

          {fields.visible("model") && (
            <WizardField label={fields.label("model")} hint={fields.hint("model")} error={errors.model} aiFilled={aiFilled.has("model")} uncertain={uncertain.has("model")}>
              {({ id, describedBy, invalid }) => (
                <input
                  id={id} name="model" type="text" aria-describedby={describedBy} aria-invalid={invalid}
                  placeholder={fields.placeholder("model")}
                  className={controlClass} value={model.model}
                  onChange={e => onChange("model", e.target.value)}
                />
              )}
            </WizardField>
          )}
        </div>
      )}

      {fields.visible("accessoriesIncluded") && (
      <WizardField label={fields.label("accessoriesIncluded")} hint={fields.hint("accessoriesIncluded")} error={errors.accessoriesIncluded}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="accessoriesIncluded" type="text"
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass} value={model.accessoriesIncluded}
            onChange={e => onChange("accessoriesIncluded", e.target.value)}
          />
        )}
      </WizardField>
      )}

      {(showDims || showWeight) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showDims && (
          <WizardField label={fields.label("dimensions")} hint={fields.hint("dimensions")} error={errors.dimensions} aiFilled={aiFilled.has("dimensions")} uncertain={uncertain.has("dimensions")}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id} name="dimensions" type="text" placeholder={fields.placeholder("dimensions")}
                aria-describedby={describedBy} aria-invalid={invalid}
                className={controlClass} value={model.dimensions}
                onChange={e => onChange("dimensions", e.target.value)}
              />
            )}
          </WizardField>
          )}

          {showWeight && (
          <WizardField label={fields.label("approximateWeight")} hint={fields.hint("approximateWeight")} error={errors.approximateWeight} aiFilled={aiFilled.has("approximateWeight")} uncertain={uncertain.has("approximateWeight")}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id} name="approximateWeight" type="text" placeholder={fields.placeholder("approximateWeight")}
                aria-describedby={describedBy} aria-invalid={invalid}
                className={controlClass} value={model.approximateWeight}
                onChange={e => onChange("approximateWeight", e.target.value)}
              />
            )}
          </WizardField>
          )}
        </div>
      )}
    </div>
  );
  if (shown.length === 1) return body;

  return (
    <div>
      <button
        type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 text-left text-sm font-bold text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-stone-200"
      >
        <span>Add more details <span className="font-normal text-stone-500 dark:text-stone-400">(optional)</span></span>
        <ChevronDown className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <ConditionalField show={open}><div className="pt-1">{body}</div></ConditionalField>
    </div>
  );
}
