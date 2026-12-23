"use client";

import { useTranslations } from "next-intl";
import { photoStatusCopy, approvedCount, photoView } from "../photoStatusCopy";
import type { OfferVideoState } from "@/features/donation-offer-wizard/useOfferVideo";
import { Check, Pencil, Plus, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import Image from "next/image";
import { DeclarationsBlock } from "@/features/wizard-kit/DeclarationsBlock";
import { DECLARATION_GROUPS, type WizardModel, type WizardStep } from "../wizardModel";
import { fieldsFor } from "../wizardFields";
import { CategoryName } from "@/components/CategoryName";

/**
 * Screen 2 of 2 — "Summary + what happens next" (design H, owner pick 2026-12-02,
 * full width beside the left bar).
 *
 * <p>Left: one receipt-style summary of the AI-filled listing. A value the AI was
 * unsure of says "not sure"; a required value that is missing is a "+ Add"
 * button that opens that group's editor right under the summary. Right: what
 * happens next, the declarations, and the resubmit note.
 *
 * <p>The declarations stay in full (legal/process copy, do not reword or hide).
 * Every row reads from the same model the API mapper serialises, so a value
 * cleared because it stopped being relevant is absent here too.
 */
export function ReviewSubmitStep({
  model, errors, groupTitles, declarationsInvalidated, onJump, onChange, resubmit, video,
  editors, openSection, onCloseSection, uncertain, needsInput,
}: {
  model: WizardModel;
  errors: Record<string, string>;
  groupTitles: Record<string, string>;
  declarationsInvalidated: boolean;
  onJump: (step: WizardStep) => void;
  onChange: <K extends keyof WizardModel>(key: K, value: WizardModel[K]) => void;
  resubmit: boolean;
  /** The optional item video, so review can show its screening state. */
  video?: OfferVideoState;
  /** Inline editors for basics, condition and location; they open under the summary. */
  editors?: Partial<Record<WizardStep, ReactNode>>;
  openSection?: WizardStep | null;
  onCloseSection?: () => void;
  /** Fields the AI filled but was not sure about. */
  uncertain?: Set<string>;
  /** Field groups that still fail validation. */
  needsInput?: Set<WizardStep>;
}) {
  const t = useTranslations();
  const fields = fieldsFor(model.category, model.subcategory);
  const views = model.photos.map(photoView);
  const approved = approvedCount(views);
  const cover = model.photos.find((p, i) => views[i].status === "APPROVED" && p.remoteUrl);

  const notSure = (key: string) =>
    uncertain?.has(key) ? <span className="font-bold text-amber-700 dark:text-amber-400"> · not sure</span> : null;

  /** A required value that is missing: a "+ Add" button opening its group's editor. */
  const add = (label: string, step: WizardStep) => (
    <button
      type="button"
      onClick={() => onJump(step)}
      className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-amber-50 px-3 text-xs font-bold text-amber-800 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:bg-amber-950/30 dark:text-amber-300"
    >
      <Plus className="h-3.5 w-3.5" aria-hidden /> {label}
    </button>
  );

  /** One summary line. `value` empty and `missing` given → "+ Add" button. */
  const row = (label: string, value: ReactNode, opts: { key?: string; missing?: [string, WizardStep] } = {}) => {
    const empty = value == null || value === "" || (typeof value === "string" && !value.trim());
    return (
      <div className="flex items-center justify-between gap-4 py-1.5">
        <dt className="shrink-0 text-sm text-stone-500 dark:text-stone-400">{label}</dt>
        <dd className="ck-user-text min-w-0 wrap-anywhere text-right text-sm font-semibold text-stone-800 dark:text-stone-100">
          {empty
            ? (opts.missing ? add(opts.missing[0], opts.missing[1]) : <span className="text-stone-300 dark:text-zinc-600">—</span>)
            : <>{value}{opts.key && notSure(opts.key)}</>}
        </dd>
      </div>
    );
  };

  const divider = <div className="my-2 border-t-2 border-dashed border-stone-200 dark:border-zinc-800" />;

  const locationText = [model.locality, model.city, model.pincode].filter(s => s && s.trim()).join(", ");
  const editor = openSection ? editors?.[openSection] : null;
  const editorTitle =
    openSection === "basics" ? "Item details"
      : openSection === "condition" ? "Condition & details"
        : openSection === "location" ? "Pickup location" : "";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
      {/* ── Left: the summary ─────────────────────────────────────────── */}
      <div className="min-w-0 space-y-4">
        {(uncertain?.size ?? 0) > 0 && (
          <p className="flex items-center gap-2 rounded-xl bg-stone-50 px-4 py-2.5 text-sm text-stone-600 dark:bg-zinc-950/40 dark:text-stone-300">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--ck-role-accent)]" aria-hidden />
            We filled this in from your photos. Check anything marked &ldquo;not sure&rdquo;.
          </p>
        )}

        <section className="rounded-2xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-stone-100 dark:bg-zinc-800">
              {cover?.remoteUrl && <Image src={cover.remoteUrl} alt="Main photo" fill className="object-cover" />}
            </div>
            <div className="min-w-0">
              <h3 className="ck-user-text wrap-anywhere text-xl font-bold text-stone-900 dark:text-stone-100" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
                {model.title.trim() || "Untitled item"}{notSure("title")}
              </h3>
              <p className="mt-0.5 text-sm text-stone-500 dark:text-stone-400">
                {approved} photo{approved === 1 ? "" : "s"} approved
                {model.category && <> · <CategoryName id={model.category} />{model.subcategory && <> › {model.subcategory}</>}</>}
                {notSure("category")}
              </p>
              {needsInput?.has("basics") && <div className="mt-1.5">{add("Add item details", "basics")}</div>}
            </div>
          </div>

          {/*
            Photos that are not approved are shown by state, never as an image:
            the server issues no URL for unapproved media, and a rejected photo
            must be visible here before Submit, not after it fails.
          */}
          {views.some(v => v.status !== "APPROVED") && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {model.photos.map((photo, i) => {
                const copy = photoStatusCopy(views[i]);
                if (views[i].status === "APPROVED") return null;
                return (
                  <span key={photo.id} className={`rounded-lg px-2 py-1 text-2xs font-bold ${copy.blocks ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" : "bg-stone-100 text-stone-600 dark:bg-zinc-800 dark:text-stone-300"}`}>
                    Photo {i + 1}: {t(copy.labelKey)}
                  </span>
                );
              })}
            </div>
          )}

          {divider}
          <dl>
            {row("Condition", model.condition, { key: "condition", missing: ["Add", "condition"] })}
            {fields.visible("workingStatus") && row(fields.label("workingStatus"), model.workingStatus, { missing: ["Add", "condition"] })}
            {row("Quantity", model.quantity)}
            {row("How old", model.approximateAge, { missing: ["Add", "condition"] })}
            {fields.visible("brand") && model.brand && row(fields.label("brand"), model.brand, { key: "brand" })}
            {fields.visible("model") && model.model && row(fields.label("model"), model.model, { key: "model" })}
            {row("Damage", model.noDefects ? "Nothing damaged" : model.knownDefects)}
            {fields.visible("dimensions") && model.dimensions && row(fields.label("dimensions"), model.dimensions, { key: "dimensions" })}
            {row("Pickup place", needsInput?.has("location") ? "" : locationText, { missing: ["Add PIN code", "location"] })}
            {video?.video && row(
              "Short video",
              video.video.status === "APPROVED" ? "Checked and ready"
                : video.video.status === "REJECTED" ? "Can't be accepted. Remove or replace it"
                  : video.video.status === "REVIEW_REQUIRED" ? "Our team will look at it"
                    : video.video.status === "FAILED" ? "Couldn't check. Retry or remove it"
                      : "Still being checked",
            )}
          </dl>
          {model.description.trim() && (
            <>
              {divider}
              <p className="ck-user-text whitespace-pre-line wrap-anywhere text-sm text-stone-600 dark:text-stone-300">{model.description}</p>
            </>
          )}
          {divider}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onJump("basics")}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 px-3 text-sm font-bold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-700 dark:text-stone-200 dark:hover:bg-zinc-800">
              <Pencil className="h-3.5 w-3.5" aria-hidden /> Change details
            </button>
            <button type="button" onClick={() => onJump("condition")}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 px-3 text-sm font-bold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-700 dark:text-stone-200 dark:hover:bg-zinc-800">
              <Pencil className="h-3.5 w-3.5" aria-hidden /> Change condition
            </button>
            <button type="button" onClick={() => onJump("photos")}
              className="flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 px-3 text-sm font-bold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)] dark:border-zinc-700 dark:text-stone-200 dark:hover:bg-zinc-800">
              <Pencil className="h-3.5 w-3.5" aria-hidden /> {video?.video || !video?.capability?.available ? "Change photos" : "Change photos or add a video"}
            </button>
          </div>
        </section>

        {/* The open editor, right under the summary it changes. */}
        {editor && (
          <section className="rounded-2xl border-2 border-[var(--ck-role-accent)] bg-white p-5 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-black uppercase tracking-wider text-stone-500 dark:text-stone-400">{editorTitle}</h3>
              <button
                type="button"
                onClick={onCloseSection}
                className="flex min-h-10 items-center gap-1 rounded-xl px-3 text-sm font-bold text-[var(--ck-role-accent)] hover:bg-[var(--ck-role-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ck-role-accent)]"
              >
                <Check className="h-4 w-4" aria-hidden /> Done
              </button>
            </div>
            {editor}
          </section>
        )}
      </div>

      {/* ── Right: what happens next + agreement ─────────────────────── */}
      <div className="space-y-4">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100" style={{ fontFamily: "var(--font-source-serif-4), serif" }}>
            What happens next
          </h3>
          <ol className="mt-3 space-y-3">
            {[
              "We check the photos and details.",
              "Our team looks at it, usually within a day.",
              "We find someone near you who needs it.",
              "You tell us it is still there before anyone picks it up.",
              "You hand it over with a code and get a thank-you certificate.",
            ].map((text, i) => (
              <li key={text} className="flex gap-3 text-sm text-stone-700 dark:text-stone-300">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--ck-role-soft)] text-xs font-black text-[var(--ck-role-accent)]">{i + 1}</span>
                {text}
              </li>
            ))}
          </ol>
        </section>

        <DeclarationsBlock
          groups={DECLARATION_GROUPS}
          groupTitles={groupTitles}
          confirmed={model.declarationsConfirmed}
          onConfirmedChange={v => onChange("declarationsConfirmed", v)}
          error={errors.declarationsConfirmed}
          invalidatedNotice={
            declarationsInvalidated
              ? "You changed the listing after agreeing, so please confirm the declarations again."
              : undefined
          }
        />

        <p className="text-xs text-stone-500 dark:text-stone-400">
          {resubmit
            ? "Your item goes back to our team to check again."
            : "You can pause or remove this item any time from your dashboard."}
        </p>
      </div>
    </div>
  );
}
