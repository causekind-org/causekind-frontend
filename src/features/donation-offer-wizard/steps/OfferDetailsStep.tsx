"use client";

import { WizardField, controlClass } from "@/features/wizard-kit/WizardField";
import { OFFER_AGE_RANGES, type OfferModel } from "../offerModel";

import { useUiText } from "@/components/UiText";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTranslations } from "next-intl";
/**
 * What is being donated, and how much of it.
 *
 * <p>Only fields the previous form actually showed. `brand`, `model`,
 * `dimensions` and `approximateWeight` exist on the API and are deliberately
 * still not rendered — exposing them here would be a new demand on the donor
 * dressed up as a redesign.
 */
export function OfferDetailsStep({
  model, errors, onChange, requestedQuantity, stillNeededQuantity, showSpecNotes, purchase = false,
}: {
  model: OfferModel;
  errors: Record<string, string>;
  onChange: <K extends keyof OfferModel>(key: K, value: OfferModel[K]) => void;
  /** Shown as context only — never enforced here. */
  requestedQuantity?: number | null;
  /** What is left once earlier donations are counted; also caps the input. */
  stillNeededQuantity?: number | null;
  showSpecNotes: boolean;
  /**
   * Flow B — the donor has not bought the item yet.
   *
   * <p>This step was written for a donor describing something already in their
   * hands, and Flow B reused it whole. Two of its three fields then read as
   * written for somebody else, which is the same objection that got `condition`
   * dropped from the purchase flow entirely.
   */
  purchase?: boolean;
}) {
  const wt = useTranslations("wizardFlow");
  const ui = useUiText();
  const partlyMet = requestedQuantity != null && stillNeededQuantity != null
    && stillNeededQuantity < requestedQuantity;
  return (
    <div className="space-y-3">
      <WizardField
        label={ui("How many are you donating?")}
        required
        error={errors.quantity}
        hint={partlyMet
          ? wt("partlyMetHint", { still: stillNeededQuantity ?? 0, requested: requestedQuantity ?? 0 })
          : requestedQuantity ? wt("requestAsks", { requested: requestedQuantity }) : undefined}
      >
        {({ id, describedBy, invalid }) => (
          <input
            id={id} name="quantity" type="number" inputMode="numeric" min={1} step={1}
            {...(stillNeededQuantity != null && stillNeededQuantity > 0 ? { max: stillNeededQuantity } : {})}
            value={model.quantity}
            onChange={e => onChange("quantity", e.target.value)}
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass}
          />
        )}
      </WizardField>

      {/* Age is a property of an item that exists. On a purchase offer the item
          has not been bought yet and will be new, so "roughly how old is it?"
          has no answer — the field invites a number that means nothing and is
          then stored against the offer. Dropped for that flow, exactly as
          `condition` already is. */}
      {!purchase && (
      <WizardField label={ui("How old is the item?")} required hint={ui("Roughly how long you've had it or used it.")} error={errors.approximateAge}>
        {({ id, describedBy, invalid }) => (
          // A dropdown, the same choices as List an item (owner, 26 Nov 2026).
          // The site's own styled dropdown since 1 Dec 2026, not the browser's
          // (its blue list spilled out of the card). A value typed before
          // (or copied from a listing) that is not one of the choices stays
          // selectable, so it is never lost.
          <Select value={model.approximateAge || undefined} onValueChange={v => onChange("approximateAge", v)}>
            <SelectTrigger id={id} name="approximateAge" aria-describedby={describedBy} aria-invalid={invalid} className="h-11 w-full rounded-xl text-sm">
              <SelectValue placeholder={ui("Select how old it is")} />
            </SelectTrigger>
            <SelectContent position="popper" className="rounded-xl">
              {model.approximateAge && !(OFFER_AGE_RANGES as readonly string[]).includes(model.approximateAge) && (
                <SelectItem value={model.approximateAge}>{model.approximateAge}</SelectItem>
              )}
              {OFFER_AGE_RANGES.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </WizardField>
      )}

      {/* Same field, but the question is different depending on whether the
          donor is looking at the item or planning to buy it. */}
      <WizardField
        label={purchase ? ui("What will it come with?") : ui("Accessories included")}
        hint={purchase
          ? ui("Optional — cables, parts or extras you intend to buy alongside it.")
          : ui("Optional — cables, remote, parts, original box.")}
        error={errors.accessoriesIncluded}
      >
        {({ id, describedBy, invalid }) => (
          <textarea
            id={id} name="accessoriesIncluded" rows={2}
            value={model.accessoriesIncluded}
            onChange={e => onChange("accessoriesIncluded", e.target.value)}
            aria-describedby={describedBy} aria-invalid={invalid}
            className={controlClass}
            placeholder={ui("Charger, carry case…")}
          />
        )}
      </WizardField>

      {/* Only for a flow that is genuinely offering something other than the
          requested item. ALREADY_OWN never sees this. */}
      {showSpecNotes && (
        <WizardField
          label={ui("How does yours differ?")}
          hint={ui("Tell the recipient what is different from what they asked for.")}
          error={errors.specNotes}
        >
          {({ id, describedBy, invalid }) => (
            <textarea
              id={id} name="specNotes" rows={2}
              value={model.specNotes}
              onChange={e => onChange("specNotes", e.target.value)}
              aria-describedby={describedBy} aria-invalid={invalid}
              className={controlClass}
            />
          )}
        </WizardField>
      )}
    </div>
  );
}
