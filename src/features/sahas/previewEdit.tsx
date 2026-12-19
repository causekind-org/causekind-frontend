"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";

/**
 * A form field the phone preview can edit in place (owner, 2026-12-19): a Details field, or an amount
 * card from Page content as `tier:<row>:amount` / `tier:<row>:text`, or `tier:add` for a new card.
 */
export type PreviewField = "title" | "category" | "description" | "summary" | `tier:${number}:${"amount" | "text" | "remove"}` | "tier:add" | "amounts";

/** Set only inside the admin's phone preview: what to do with a text edited there. */
const Edit = createContext<((field: PreviewField, value: string) => void) | null>(null);
export const PreviewEditProvider = Edit.Provider;
export const usePreviewEdit = () => useContext(Edit);

/**
 * Text the admin can change by tapping it in the phone preview; everywhere else it is just the
 * text (`children`). The element owns its text while it's being edited, so the cursor never jumps
 * when the form echoes the change back.
 */
export function EditableText({ field, value, multiline = false, className, children }: {
  field: PreviewField; value: string; multiline?: boolean; className?: string; children: ReactNode;
}) {
  const edit = usePreviewEdit();
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = el.current;
    if (node && document.activeElement !== node && node.innerText !== value) node.innerText = value;
  }, [value]);
  if (!edit) return <>{children}</>;
  return (
    <span ref={el} role="textbox" aria-multiline={multiline} aria-label={`Edit ${field}`} tabIndex={0}
      contentEditable="plaintext-only" suppressContentEditableWarning spellCheck
      data-preview-edit={field}
      className={`${className ?? ""} block min-w-[2ch] cursor-text rounded-md outline-dashed outline-2 outline-offset-2 outline-[#E07032]/45 hover:outline-[#E07032] focus:outline-solid focus:outline-[#E07032] ${multiline ? "whitespace-pre-line" : ""}`}
      onInput={(e) => edit(field, multiline ? e.currentTarget.innerText : e.currentTarget.innerText.replace(/\s*\n\s*/g, " "))}
      onKeyDown={(e) => { if (!multiline && e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
  );
}
