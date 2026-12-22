"use client";

import { WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import { CATEGORIES, subcategoriesFor, type WizardModel } from "../wizardModel";
import { useCategoryLabel } from "@/lib/categoryLabel";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Step 2, first part: what the item is. */
export function BasicsStep({
  model, errors, aiFilled, uncertain, onChange,
}: {
  model: WizardModel;
  errors: Record<string, string>;
  aiFilled: Set<string>;
  uncertain: Set<string>;
  onChange: <K extends keyof WizardModel>(key: K, value: WizardModel[K]) => void;
}) {
  const categoryLabel = useCategoryLabel();
  const subs = subcategoriesFor(model.category);

  return (
    <div className="space-y-2">
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
      <WizardField label="Category" required error={errors.category} aiFilled={aiFilled.has("category")} uncertain={uncertain.has("category")}>
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.category) || undefined} onValueChange={v => onChange("category", v)}>
            <SelectTrigger id={id} name="category" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={"Select a category"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {CATEGORIES.map(c => <SelectItem key={c} value={c}>{categoryLabel(c)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>

      <WizardField
        label="Subcategory" required
        error={errors.subcategory}
        hint={!model.category ? "Choose a category first" : undefined}
        aiFilled={aiFilled.has("subcategory")} uncertain={uncertain.has("subcategory")}
      >
        {({ id, describedBy, invalid }) => (
          // The site's styled dropdown (1 Dec 2026), not the browser's blue list.
          <Select value={(model.subcategory) || undefined} onValueChange={v => onChange("subcategory", v)} disabled={!model.category}>
            <SelectTrigger id={id} name="subcategory" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={model.category ? "Pick one" : "—"} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72 rounded-xl">
              {subs.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>
      </div>

      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
      <WizardField
        label="Item name" required
        error={errors.title}
        hint={model.title.length > 100 ? `${model.title.length}/120` : undefined}
        aiFilled={aiFilled.has("title")} uncertain={uncertain.has("title")}
      >
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="title" type="text" maxLength={120}
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass}
            placeholder="e.g. Wooden study desk with chair"
            value={model.title}
            onChange={e => onChange("title", e.target.value)}
          />
        )}
      </WizardField>

      <WizardField label="Quantity" required error={errors.quantity}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="quantity" type="number" min={1} inputMode="numeric"
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass}
            value={model.quantity}
            onChange={e => onChange("quantity", e.target.value === "" ? "" : Number(e.target.value))}
          />
        )}
      </WizardField>
      </div>
    </div>
  );
}
