"use client";

import { Input } from "@/components/ui/input";

/** How the backend knows a value is the person's name; the word after the bar is used when we have no name. */
export const whatsAppNameValue = (backup: string) => `{{name|${backup}}}`;
/** The backup word of a name value ("" while it is being typed), or null for ordinary text. */
export function whatsAppNameBackup(value: string): string | null {
  return /^\{\{name\|([^{}|\n]*)\}\}$/.exec(value)?.[1] ?? null;
}

/** One blank of a campaign's template: each person's own name, or the same text for everyone (owner, 2026-12-26). */
export function WhatsAppCampaignValue({ number, value, onChange }: { number: number; value: string; onChange: (value: string) => void }) {
  const backup = whatsAppNameBackup(value);
  const blank = `{{${number}}}`;
  return (
    <div className="space-y-2 text-sm">
      <label className="block space-y-1 font-medium">Value for {blank}
        <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={backup === null ? "text" : "name"}
          onChange={(e) => onChange(e.target.value === "name" ? whatsAppNameValue("friend") : "")}>
          <option value="name">Each person&apos;s name</option>
          <option value="text">Same text for everyone</option>
        </select>
      </label>
      {backup === null ? (
        <Input aria-label={`Text for ${blank}`} placeholder="Everyone gets these words" value={value} maxLength={200} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <label className="block space-y-1 font-medium">If we don&apos;t have a name, write
          <Input value={backup} maxLength={40} onChange={(e) => onChange(whatsAppNameValue(e.target.value.replace(/[{}|\n]/g, "")))} />
          <span className="block text-xs font-normal text-muted-foreground">
            Example: Asha gets &quot;Asha&quot;. Someone without a saved name gets &quot;{backup || "…"}&quot;.
          </span>
        </label>
      )}
    </div>
  );
}
