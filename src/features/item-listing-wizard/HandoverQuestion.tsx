"use client";

import { useEffect, useState } from "react";
import { Building2, Car, ExternalLink, HeartHandshake, MapPin, Truck, type LucideIcon } from "lucide-react";
import { ConditionalField } from "@/features/wizard-kit/WizardField";
import { UiText, useUiText } from "@/components/UiText";
import { getInventoryCentre, type InventoryCentre } from "@/lib/api";
import type { WizardModel } from "./wizardModel";

type Option = { value: string; Icon: LucideIcon; title: string; text: string };

/**
 * "How would you like to donate this item?" — the same choice as on WhatsApp (owner, 2026-12-18).
 * "Give directly" is the flow the website always had. Native radios, so arrow keys work.
 */
export function HandoverQuestion({ route, method, errors, onRoute, onMethod }: {
  route: WizardModel["handoverRoute"];
  method: WizardModel["inboundMethod"];
  errors: Record<string, string>;
  onRoute: (route: "DIRECT" | "INVENTORY") => void;
  onMethod: (method: "DROP_OFF" | "COURIER") => void;
}) {
  const ui = useUiText();
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <Choices
        name="handoverRoute" legend={ui("How would you like to donate this item?")} value={route} error={errors.handoverRoute}
        onPick={(v) => onRoute(v as "DIRECT" | "INVENTORY")}
        options={[
          { value: "DIRECT", Icon: HeartHandshake, title: ui("Give directly"), text: ui("We find someone near you, and you hand it over to them.") },
          { value: "INVENTORY", Icon: Building2, title: ui("Give to CauseKind"), text: ui("You send it to our centre once. We find a family and send it to them.") },
        ]}
      />
      {route !== "DIRECT" && <CentreAddress />}
      <ConditionalField show={route === "INVENTORY"}>
        <div className="mt-5 border-t border-stone-200 pt-5 dark:border-zinc-800">
          <Choices
            name="inboundMethod" legend={ui("How will you send it to our centre?")} value={method} error={errors.inboundMethod}
            onPick={(v) => onMethod(v as "DROP_OFF" | "COURIER")}
            options={[
              { value: "DROP_OFF", Icon: Car, title: ui("I'll drop it off"), text: ui("You bring it to our centre yourself.") },
              { value: "COURIER", Icon: Truck, title: ui("I'll courier it"), text: ui("You book any courier and pay for it.") },
            ]}
          />
          <p className="mt-4 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
            <UiText>Please wait for our approval before you bring or send the item.</UiText>
          </p>
        </div>
      </ConditionalField>
    </section>
  );
}

/** Shown before the choice too, so the donor can see how far our centre is. */
function CentreAddress() {
  const [centre, setCentre] = useState<InventoryCentre | null>(null);
  useEffect(() => {
    let live = true;
    getInventoryCentre().then(c => { if (live) setCentre(c); }).catch(() => { /* the area below still shows */ });
    return () => { live = false; };
  }, []);
  return (
    <div className="mt-4 flex items-start gap-3 rounded-xl bg-stone-50 p-4 dark:bg-zinc-800/60">
      <MapPin className="mt-0.5 size-5 shrink-0 text-[var(--ck-role-accent)]" aria-hidden />
      <div className="min-w-0">
        <p className="text-xs font-bold text-stone-900 dark:text-stone-100"><UiText>Our centre, if you give it to CauseKind</UiText></p>
        <p className="mt-0.5 text-sm leading-relaxed text-stone-700 dark:text-stone-300">{centre?.address ?? "CauseKind, Vasai West, Maharashtra 401202"}</p>
        {centre && (
          <a href={centre.mapUrl} target="_blank" rel="noreferrer"
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[var(--ck-role-accent)] hover:underline">
            <UiText>See it on Google Maps</UiText><ExternalLink className="size-4" aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
}

function Choices({ name, legend, value, options, error, onPick }: {
  name: string; legend: string; value: string; options: Option[]; error?: string; onPick: (value: string) => void;
}) {
  return (
    <fieldset data-field={name} tabIndex={-1} aria-describedby={error ? `${name}-error` : undefined} className="min-w-0 outline-none">
      <legend className="text-sm font-bold text-stone-900 dark:text-stone-100">
        {legend}<span aria-hidden className="ml-0.5 text-[var(--ck-role-accent)]">*</span>
      </legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {options.map(({ value: v, Icon, title, text }) => {
          const selected = value === v;
          return (
            <label
              key={v}
              className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ck-role-accent)] ${
                selected
                  ? "border-transparent bg-[var(--ck-role-soft)] ring-2 ring-[var(--ck-role-accent)]"
                  : "border-stone-200 bg-white hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
              }`}
            >
              <input type="radio" name={name} value={v} className="sr-only" checked={selected} onChange={() => onPick(v)} />
              <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${
                selected ? "bg-[var(--ck-role-accent)] text-white dark:text-zinc-950" : "bg-stone-100 text-stone-500 dark:bg-zinc-800 dark:text-stone-300"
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
      {error && <p id={`${name}-error`} role="alert" className="mt-3 text-xs font-semibold text-red-700 dark:text-red-400">{error}</p>}
    </fieldset>
  );
}
