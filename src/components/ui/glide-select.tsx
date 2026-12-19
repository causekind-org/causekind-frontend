"use client";

/**
 * GlideSelect — React Bits "Glide Select" (owner, 2026-12-08: use it for every
 * dropdown in the project). Ported to TypeScript, lucide icons instead of
 * @hugeicons, and the menu is portalled to <body> with fixed positioning so it
 * is never clipped by an overflow:hidden card, table or modal.
 *
 * Two ways to use it:
 *  - <GlideSelect options={[...]} value onChange={(v) => ...} />
 *  - <Dropdown> — a drop-in for a native <select>: same props (value,
 *    defaultValue, onChange(event), name, required, disabled, className,
 *    aria-label) and the same <option>/<optgroup> children. This is what the
 *    old native selects were swapped to.
 *
 * Styles: `glide-select.css` (imported once in app/globals.css).
 */

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type GlideOption = { value: string; label: ReactNode; tag?: string; disabled?: boolean };

const SIZES = {
  sm: { chip: 28, row: 28, font: 12 },
  md: { chip: 36, row: 32, font: 13.5 },
  lg: { chip: 44, row: 40, font: 14 },
} as const;
const PAD = 4;
const GAP = 1;
const MENU_GAP = 6;
const MAX_H = 300;

const norm = (o: string | GlideOption): GlideOption => (typeof o === "string" ? { value: o, label: o } : o);
const textOf = (it: GlideOption) => (typeof it.label === "string" ? it.label : String(it.value));

export interface GlideSelectProps {
  options: (string | GlideOption)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, option: GlideOption) => void;
  /** Multi-select: rows toggle, the menu stays open, every chosen row shows a tick. */
  multiple?: boolean;
  values?: string[];
  onValuesChange?: (values: string[]) => void;
  placeholder?: ReactNode;
  showTags?: boolean;
  size?: keyof typeof SIZES;
  radius?: number;
  menuWidth?: number;
  placement?: "top" | "bottom";
  align?: "left" | "right";
  popDuration?: number;
  glideDuration?: number;
  rememberPosition?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  /** Classes for the root wrapper. */
  className?: string;
  /** Classes for the trigger button. When set, they replace the default chip look (keeps old select styling). */
  triggerClassName?: string;
  /** Replaces the label + chevron inside the trigger (icon pills, e.g. the language switcher). */
  triggerContent?: ReactNode;
  id?: string;
  name?: string;
  required?: boolean;
  title?: string;
  style?: CSSProperties;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
  /** The form field this is, so an error link can find and focus it. */
  "data-field"?: string;
  onBlur?: () => void;
}

export function GlideSelect({
  options,
  value,
  defaultValue,
  onChange,
  multiple = false,
  values,
  onValuesChange,
  placeholder = "Select…",
  showTags = true,
  size = "md",
  radius = 12,
  menuWidth = 200,
  placement = "bottom",
  align = "left",
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  disabled = false,
  ariaLabel,
  className = "",
  triggerClassName,
  triggerContent,
  id: idProp,
  name,
  required,
  title,
  style,
  onBlur,
  ...aria
}: GlideSelectProps) {
  const items = options.map(norm);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const selected = items.findIndex((it) => it.value === current);
  const chosen = (i: number) => (multiple ? (values ?? []).includes(items[i]?.value) : i === selected);
  const [phase, setPhase] = useState<"closed" | "open" | "closing">("closed");
  const [active, setActive] = useState<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; width: number; side: "top" | "bottom"; maxH: number } | null>(null);
  // Inside a Radix/vaul dialog the menu is portalled into the dialog itself, so
  // the dialog's focus trap and outside-click guard treat it as "inside".
  const [host, setHost] = useState<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  /** Set by a touch/pen pointer-down; the click that follows (a real tap) opens the menu. */
  const tapRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const instant = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrub = useRef<{ id: number } | null>(null);
  const uid = useId();
  const S = SIZES[size] ?? SIZES.md;
  const step = S.row + GAP;
  const popOut = Math.round((popDuration * 2) / 3);

  const place = useCallback(() => {
    const t = triggerRef.current;
    if (!t) return;
    const r = t.getBoundingClientRect();
    const want = Math.min(MAX_H, items.length * step + PAD * 2);
    const below = window.innerHeight - r.bottom - MENU_GAP - 8;
    const above = r.top - MENU_GAP - 8;
    const side: "top" | "bottom" =
      placement === "bottom" ? (below < want && above > below ? "top" : "bottom") : above < want && below > above ? "bottom" : "top";
    const width = Math.max(r.width, menuWidth);
    let left = align === "left" ? r.left : r.right - width;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    const maxH = Math.max(120, Math.min(MAX_H, side === "bottom" ? below : above));
    const dlg = t.closest<HTMLElement>('[role="dialog"], [data-vaul-drawer]');
    setHost(dlg);
    // Offsets relative to the host box (dialogs are often transformed, which re-anchors position:fixed).
    const c = dlg ? dlg.getBoundingClientRect() : { left: 0, top: 0, bottom: window.innerHeight };
    const sx = dlg ? dlg.scrollLeft : 0;
    const sy = dlg ? dlg.scrollTop : 0;
    setPos(
      side === "bottom"
        ? { left: left - c.left + sx, top: r.bottom + MENU_GAP - c.top + sy, width, side, maxH }
        : dlg
          ? { left: left - c.left + sx, top: r.top - MENU_GAP - c.top + sy - Math.min(maxH, items.length * step + PAD * 2), width, side, maxH }
          : { left, bottom: window.innerHeight - r.top + MENU_GAP, width, side, maxH },
    );
  }, [items.length, step, placement, menuWidth, align]);

  useLayoutEffect(() => {
    if (phase !== "open") return;
    place();
    const el = menuRef.current;
    if (el) {
      el.style.transitionDuration = instant.current ? "0ms" : "";
      el.dataset.state = "closed";
      void el.offsetHeight;
      el.dataset.state = "open";
    }
    const p = pillRef.current;
    if (p) {
      p.style.transition = "none";
      p.style.transform = `translateY(${Math.max(0, selected) * step}px)`;
      p.style.opacity = "0";
      void p.offsetHeight;
      p.style.transition = "";
    }
    if (selected >= 0 && menuRef.current) {
      menuRef.current.scrollTop = Math.max(0, selected * step - (MAX_H / 2 - step));
    }
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useLayoutEffect(() => {
    const p = pillRef.current;
    if (!p || phase !== "open") return;
    if (active === null) {
      p.style.opacity = "0";
      return;
    }
    const jump = instant.current || p.style.opacity !== "1";
    p.style.transitionDuration = jump ? "0ms, 150ms" : "";
    p.style.transform = `translateY(${active * step}px)`;
    p.style.opacity = "1";
    if (instant.current && menuRef.current) {
      const m = menuRef.current;
      const y = PAD + active * step;
      if (y < m.scrollTop) m.scrollTop = y - PAD;
      else if (y + step > m.scrollTop + m.clientHeight) m.scrollTop = y + step - m.clientHeight + PAD;
    }
    instant.current = false;
  }, [active, phase, step]);

  const open = (viaKey: boolean) => {
    if (disabled) return;
    clearTimeout(closeTimer.current);
    instant.current = true;
    setActive(selected >= 0 ? selected : viaKey ? 0 : null);
    setPhase("open");
  };
  const close = (mode: "instant" | "pop") => {
    setActive(null);
    clearTimeout(closeTimer.current);
    const el = menuRef.current;
    if (mode === "instant" || !el) {
      setPhase("closed");
      return;
    }
    el.style.transitionDuration = "";
    el.dataset.state = "closed";
    setPhase("closing");
    closeTimer.current = setTimeout(() => setPhase("closed"), popOut + 20);
  };
  const pick = (i: number, viaKey: boolean) => {
    const it = items[i];
    if (!it || it.disabled) {
      if (!it) close("instant");
      return;
    }
    if (multiple) {
      const cur = values ?? [];
      onValuesChange?.(cur.includes(it.value) ? cur.filter((x) => x !== it.value) : [...cur, it.value]);
      return;
    }
    if (it.value !== current) {
      if (value === undefined) setInner(it.value);
      onChange?.(it.value, it);
      if (!viaKey && rootRef.current) rootRef.current.dataset.swap = "";
    }
    close("instant");
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const n = items.length;
    const cur = active ?? Math.max(0, selected);
    if (phase !== "open") {
      if (k === "Enter" || k === " " || k === "ArrowDown" || k === "ArrowUp") {
        e.preventDefault();
        open(true);
      }
      return;
    }
    const go = (i: number) => {
      e.preventDefault();
      instant.current = true;
      setActive(Math.min(n - 1, Math.max(0, i)));
    };
    if (k === "ArrowDown" || k === "ArrowUp") go(active === null ? cur : cur + (k === "ArrowDown" ? 1 : -1));
    else if (k === "Home" || k === "End") go(k === "Home" ? 0 : n - 1);
    else if (k === "Enter" || k === " ") {
      e.preventDefault();
      pick(cur, true);
    } else if (k === "Escape" || k === "Tab") {
      if (k === "Escape") e.preventDefault();
      close("instant");
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const c = k.toLowerCase();
      for (let s = 1; s <= n; s++) {
        const i = (cur + s) % n;
        if (textOf(items[i]).toLowerCase().startsWith(c)) return go(i);
      }
    }
  };

  useEffect(() => {
    if (phase === "closed") return undefined;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      close("pop");
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (disabled && phase !== "closed") close("instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const rowAt = (y: number) => {
    const l = listRef.current;
    if (!l) return null;
    const i = Math.floor((y - l.getBoundingClientRect().top) / step);
    return i >= 0 && i < items.length ? i : null;
  };
  const onListDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scrub.current) return;
    // Touch keeps native scrolling of long lists; it picks on tap (click) instead.
    if (e.pointerType === "touch") return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    scrub.current = { id: e.pointerId };
    setActive(rowAt(e.clientY));
  };
  const onListMove = (e: React.PointerEvent) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return;
    const i = rowAt(e.clientY);
    if (i !== active) setActive(i);
  };
  const onListUp = (e: React.PointerEvent) => {
    if (!scrub.current || scrub.current.id !== e.pointerId) return;
    const i = e.type === "pointerup" ? rowAt(e.clientY) : null;
    scrub.current = null;
    if (i !== null) pick(i, false);
    else if (!rememberPosition) setActive(null);
  };
  const onListOver = (e: React.PointerEvent) => {
    if (e.pointerType === "touch" || scrub.current) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (!row) return;
    const i = Number(row.dataset.index);
    if (i !== active) setActive(i);
  };
  const onListClick = (e: React.MouseEvent) => {
    // Touch path (pointerdown skipped above).
    if (scrub.current) return;
    const row = (e.target as HTMLElement).closest<HTMLElement>("[data-index]");
    if (row) pick(Number(row.dataset.index), false);
  };

  const vars = {
    "--gs-radius": `${radius}px`,
    "--gs-inner-radius": `${Math.max(4, radius - 4)}px`,
    "--gs-chip": `${S.chip}px`,
    "--gs-row": `${S.row}px`,
    "--gs-font": `${S.font}px`,
    "--gs-pop": `${popDuration}ms`,
    "--gs-pop-out": `${popOut}ms`,
    "--gs-glide": `${glideDuration}ms`,
  } as CSSProperties;

  const menu =
    phase !== "closed" && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={menuRef}
            className="glide-select__menu"
            // Pages with Lenis smooth scroll eat wheel/touch scrolling; this lets the list scroll itself.
            data-lenis-prevent=""
            data-state="open"
            data-side={pos?.side ?? "bottom"}
            style={{
              ...vars,
              position: host ? "absolute" : "fixed",
              left: pos?.left ?? -9999,
              top: pos?.top,
              bottom: pos?.bottom,
              width: pos?.width,
              maxHeight: pos?.maxH ?? MAX_H,
              transformOrigin: `${pos?.side === "top" ? "bottom" : "top"} ${align}`,
            }}
          >
            <div
              ref={listRef}
              id={`${uid}-list`}
              role="listbox"
              aria-label={ariaLabel ?? "Options"}
              aria-multiselectable={multiple || undefined}
              className="glide-select__list"
              data-live={active !== null ? "" : undefined}
              onPointerOver={onListOver}
              onPointerLeave={() => {
                if (!scrub.current && !rememberPosition) setActive(null);
              }}
              onPointerDown={onListDown}
              onPointerMove={onListMove}
              onPointerUp={onListUp}
              onPointerCancel={onListUp}
              onLostPointerCapture={onListUp}
              onClick={onListClick}
            >
              <span ref={pillRef} className="glide-select__pill" aria-hidden="true" />
              {items.map((it, i) => (
                <div
                  key={`${it.value}-${i}`}
                  id={`${uid}-${i}`}
                  role="option"
                  aria-selected={chosen(i)}
                  aria-disabled={it.disabled || undefined}
                  data-index={i}
                  data-value={it.value}
                  className="glide-select__option"
                >
                  <span className="glide-select__name">{it.label}</span>
                  {showTags && it.tag ? <span className="glide-select__tag">{it.tag}</span> : null}
                  <span className="glide-select__check" data-on={chosen(i) ? "" : undefined} aria-hidden="true">
                    <Check size={14} strokeWidth={2.5} />
                  </span>
                </div>
              ))}
            </div>
          </div>,
          host ?? document.body,
        )
      : null;

  return (
    <div
      ref={rootRef}
      className={`glide-select${triggerClassName ? " glide-select--custom" : ""}${className ? ` ${className}` : ""}`}
      data-size={size}
      data-disabled={disabled ? "" : undefined}
      style={{ ...vars, ...style }}
      onAnimationEnd={(e) => {
        if (e.animationName === "gs-swap" && rootRef.current) delete rootRef.current.dataset.swap;
      }}
    >
      <button
        ref={triggerRef}
        id={idProp}
        type="button"
        role="combobox"
        title={title}
        aria-haspopup="listbox"
        aria-expanded={phase === "open"}
        aria-controls={`${uid}-list`}
        aria-activedescendant={active !== null ? `${uid}-${active}` : undefined}
        aria-label={ariaLabel}
        aria-invalid={aria["aria-invalid"]}
        aria-describedby={aria["aria-describedby"]}
        data-field={aria["data-field"]}
        aria-required={required || undefined}
        disabled={disabled}
        className={`glide-select__trigger${triggerClassName ? ` ${triggerClassName}` : ""}`}
        onPointerDown={(e) => {
          if (e.button !== 0 || disabled) return;
          // Touch and pen open on a real tap (onClick below), never on touch-down:
          // a finger that starts a scroll on the trigger used to open the menu
          // (2026-12-14). Mouse keeps press-to-open, so press-drag-release still picks.
          if (e.pointerType === "touch" || e.pointerType === "pen") { tapRef.current = true; return; }
          e.preventDefault();
          e.currentTarget.focus({ preventScroll: true });
          if (phase === "open") close("pop");
          else open(false);
        }}
        onClick={(e) => {
          // Only the tap that a touch/pen pointer-down handed over; the browser
          // fires no click when the finger scrolled instead of tapping.
          if (!tapRef.current || disabled) return;
          tapRef.current = false;
          e.currentTarget.focus({ preventScroll: true });
          if (phase === "open") close("pop");
          else open(false);
        }}
        onKeyDown={onTriggerKey}
        onBlur={onBlur}
      >
        {triggerContent ?? (
          <>
            <span className="glide-select__label" key={current} data-empty={selected < 0 ? "" : undefined}>
              {selected >= 0 ? items[selected].label : placeholder}
            </span>
            <span className="glide-select__chevron" aria-hidden="true">
              <ChevronDown size={14} strokeWidth={2.5} />
            </span>
          </>
        )}
      </button>
      {name ? <input type="hidden" name={name} value={current} required={required} /> : null}
      {menu}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Dropdown — drop-in replacement for a native <select>.
 * ------------------------------------------------------------------------- */

type OptionLike = { value: string; label: ReactNode; disabled?: boolean; hidden?: boolean };

function readOptions(children: ReactNode, out: OptionLike[] = []): OptionLike[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as { value?: unknown; children?: ReactNode; disabled?: boolean; hidden?: boolean; label?: string };
    if (child.type === "option") {
      const label = props.children;
      const v = props.value ?? (typeof label === "string" ? label : "");
      out.push({ value: String(v), label: label ?? String(v), disabled: props.disabled, hidden: props.hidden });
    } else if (child.type === "optgroup") {
      readOptions(props.children, out);
    } else if (props.children) {
      // Fragments / wrapper components that render options inline.
      readOptions(props.children, out);
    }
  });
  return out;
}

export type DropdownChangeEvent = { target: { value: string; name?: string }; currentTarget: { value: string; name?: string } };

export interface DropdownProps {
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (e: DropdownChangeEvent & React.ChangeEvent<HTMLSelectElement>) => void;
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  required?: boolean;
  title?: string;
  style?: CSSProperties;
  placeholder?: string;
  size?: keyof typeof SIZES;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-describedby"?: string;
}

export function Dropdown({
  value,
  defaultValue,
  onChange,
  children,
  className,
  disabled,
  name,
  id,
  required,
  title,
  style,
  placeholder,
  size,
  onBlur,
  ...aria
}: DropdownProps) {
  const all = readOptions(children);
  // An option with value "" acts as the placeholder (native "Choose…" pattern).
  const ph = all.find((o) => o.value === "");
  const options: GlideOption[] = all.filter((o) => !o.hidden).map((o) => ({ value: o.value, label: o.label, disabled: o.disabled }));
  const v = value === undefined ? undefined : String(value);
  const dv = defaultValue === undefined ? undefined : String(defaultValue);
  return (
    <GlideSelect
      options={options}
      value={v}
      defaultValue={dv ?? (v === undefined ? all[0]?.value : undefined)}
      onChange={(next) => {
        const target = { value: next, name };
        onChange?.({ target, currentTarget: target } as unknown as DropdownChangeEvent & React.ChangeEvent<HTMLSelectElement>);
      }}
      placeholder={placeholder ?? ph?.label ?? "Select…"}
      disabled={disabled}
      name={name}
      id={id}
      required={required}
      title={title}
      style={style}
      size={size}
      onBlur={onBlur}
      ariaLabel={aria["aria-label"]}
      aria-invalid={aria["aria-invalid"]}
      aria-describedby={aria["aria-describedby"]}
      triggerClassName={className}
      showTags={false}
    />
  );
}

export default GlideSelect;
