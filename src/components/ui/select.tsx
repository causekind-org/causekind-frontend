"use client";

/**
 * Select — same API as the old shadcn/Radix select (Select, SelectTrigger,
 * SelectValue, SelectContent, SelectItem, …) but rendered with GlideSelect
 * (React Bits "Glide Select", owner 2026-12-08: every dropdown uses it).
 *
 * <Select> reads its children once: the SelectTrigger's className / size /
 * variant, the SelectValue placeholder, and every SelectItem (value, label,
 * disabled). The other parts are markers and render nothing on their own.
 * The previous Radix implementation is in git history (before this change).
 */

import * as React from "react";
import { cn } from "@/lib/utils";
import { GlideSelect, type GlideOption } from "@/components/ui/glide-select";

type Marker<P> = ((props: P) => null) & { __ck: string };
const marker = <P,>(name: string) => {
  const C = (() => null) as unknown as Marker<P>;
  C.__ck = name;
  (C as unknown as { displayName: string }).displayName = name;
  return C;
};

interface SelectTriggerProps extends Omit<React.ComponentProps<"button">, "value"> {
  size?: "sm" | "default";
  variant?: "default" | "wizard";
}
interface SelectItemProps extends Omit<React.ComponentProps<"div">, "value"> {
  value: string;
  disabled?: boolean;
  textValue?: string;
}

const SelectTrigger = marker<SelectTriggerProps>("SelectTrigger");
const SelectValue = marker<{ placeholder?: React.ReactNode; children?: React.ReactNode; className?: string }>("SelectValue");
const SelectContent = marker<{ children?: React.ReactNode; className?: string; position?: string; align?: string; side?: string; sideOffset?: number }>("SelectContent");
const SelectItem = marker<SelectItemProps>("SelectItem");
const SelectGroup = marker<{ children?: React.ReactNode }>("SelectGroup");
const SelectLabel = marker<{ children?: React.ReactNode; className?: string }>("SelectLabel");
const SelectSeparator = marker<{ className?: string }>("SelectSeparator");
const SelectScrollUpButton = marker<{ className?: string }>("SelectScrollUpButton");
const SelectScrollDownButton = marker<{ className?: string }>("SelectScrollDownButton");

const nameOf = (el: React.ReactElement) => (el.type as { __ck?: string })?.__ck;

function walk(
  children: React.ReactNode,
  acc: { trigger?: SelectTriggerProps; placeholder?: React.ReactNode; items: GlideOption[] },
) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const n = nameOf(child);
    const p = child.props as Record<string, unknown> & { children?: React.ReactNode };
    if (n === "SelectTrigger") {
      acc.trigger = p as unknown as SelectTriggerProps;
      walk(p.children, acc);
    } else if (n === "SelectValue") {
      acc.placeholder = p.placeholder as React.ReactNode;
    } else if (n === "SelectItem") {
      acc.items.push({ value: String(p.value), label: p.children, disabled: Boolean(p.disabled) });
    } else if (p.children) {
      walk(p.children, acc);
    }
  });
}

const BASE =
  "flex w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm whitespace-nowrap shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30";
const WIZARD =
  "flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 text-sm text-stone-900 outline-none focus-visible:border-ngo-700 focus-visible:ring-2 focus-visible:ring-ngo-700/40 aria-[invalid=true]:border-red-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-stone-100";

function Select({
  value,
  defaultValue,
  onValueChange,
  disabled,
  name,
  required,
  children,
}: {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  name?: string;
  required?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  dir?: string;
  children?: React.ReactNode;
}) {
  const acc: { trigger?: SelectTriggerProps; placeholder?: React.ReactNode; items: GlideOption[] } = { items: [] };
  walk(children, acc);
  const t = acc.trigger ?? {};
  const wizard = t.variant === "wizard";
  const h = wizard ? "" : t.size === "sm" ? "h-8" : "h-9";
  return (
    <GlideSelect
      options={acc.items}
      value={value}
      defaultValue={defaultValue}
      onChange={(v) => onValueChange?.(v)}
      placeholder={acc.placeholder ?? "Select…"}
      disabled={disabled || Boolean(t.disabled)}
      name={name}
      required={required}
      id={t.id}
      title={t.title}
      size={wizard ? "lg" : "md"}
      showTags={false}
      ariaLabel={(t["aria-label"] as string) ?? (typeof acc.placeholder === "string" ? acc.placeholder : "Select")}
      aria-invalid={t["aria-invalid"] as boolean | undefined}
      aria-describedby={t["aria-describedby"]}
      data-field={t.name}
      triggerClassName={cn(wizard ? WIZARD : BASE, h, t.className)}
    />
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
