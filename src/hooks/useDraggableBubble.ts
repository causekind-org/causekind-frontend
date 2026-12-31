"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type BubblePosition = { x: number; y: number };

/** How far the pointer must travel before this counts as a drag and not a tap. */
const DRAG_THRESHOLD_PX = 6;

/** Keeps the bubble from being dragged flush into a corner. */
const EDGE_GAP_PX = 8;

/**
 * Makes a fixed-position bubble draggable, and remembers where it was left.
 *
 * <p><b>A drag must not fire a click.</b> The support bubble is a `<button>`
 * whose whole job is to open a panel, so the hard part here is not the movement
 * — it is that finishing a drag on top of the button would otherwise open the
 * panel every time. Movement past {@link DRAG_THRESHOLD_PX} latches `draggedRef`
 * and the click handler this hook returns swallows exactly one click.
 *
 * <p><b>It stays on screen.</b> Position is stored as a top-left point in
 * viewport pixels and clamped on every move, on release, and again whenever the
 * viewport changes — rotating a phone or opening the keyboard otherwise leaves
 * the bubble stranded outside. The caller passes the size it occupies plus any
 * bottom chrome it must not sit behind.
 *
 * <p><b>Keyboard and pointer stay independent.</b> Dragging is pointer-only, so
 * Enter and Space still open the panel; `setPointerCapture` keeps a drag alive
 * when the finger leaves the button, and touch scrolling is suppressed only
 * while a drag is actually in progress.
 */
export function useDraggableBubble({
  storageKey,
  size,
  bottomInset = 0,
  enabled = true,
}: {
  /** Where to remember the position. Per-viewer, never shared. */
  storageKey: string;
  /** The bubble's width and height in px — used for clamping. */
  size: number;
  /** Space at the bottom the bubble must stay clear of, e.g. a nav dock. */
  bottomInset?: number;
  enabled?: boolean;
}) {
  const [position, setPosition] = useState<BubblePosition | null>(null);
  const [dragging, setDragging] = useState(false);

  const originRef = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const draggedRef = useRef(false);
  const swallowClickRef = useRef(false);

  const clamp = useCallback(
    (p: BubblePosition): BubblePosition => {
      const maxX = Math.max(EDGE_GAP_PX, window.innerWidth - size - EDGE_GAP_PX);
      const maxY = Math.max(EDGE_GAP_PX, window.innerHeight - size - bottomInset - EDGE_GAP_PX);
      return {
        x: Math.min(Math.max(p.x, EDGE_GAP_PX), maxX),
        y: Math.min(Math.max(p.y, EDGE_GAP_PX), maxY),
      };
    },
    [size, bottomInset],
  );

  // Restore after mount, never during render: the server has no localStorage,
  // and a first paint that disagreed with it would be a hydration mismatch.
  useEffect(() => {
    if (!enabled) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === "number" && typeof parsed?.y === "number") {
        setPosition(clamp(parsed));
      }
    } catch {}
  }, [storageKey, enabled, clamp]);

  // A bubble parked against the right edge of a landscape phone is off-screen
  // once it turns portrait. Re-clamp rather than reset, so the viewer keeps
  // roughly the spot they chose.
  useEffect(() => {
    if (!enabled) return;
    const onResize = () => setPosition(p => (p ? clamp(p) : p));
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [enabled, clamp]);

  // The latest move/end logic, read by the window listeners below. Window
  // listeners (not only the element's) keep the drag alive even when the
  // browser drops pointer capture mid-gesture — that drop is what made the
  // bubble "let go" by itself after a moment of holding (2026-12-01).
  const moveRef = useRef<(x: number, y: number) => void>(() => {});
  const endRef = useRef<() => void>(() => {});
  const detachRef = useRef<() => void>(() => {});

  moveRef.current = (clientX: number, clientY: number) => {
    const origin = originRef.current;
    if (!origin) return;
    const dx = clientX - origin.px;
    const dy = clientY - origin.py;
    if (!draggedRef.current) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      draggedRef.current = true;
      setDragging(true);
    }
    setPosition(clamp({ x: origin.x + dx, y: origin.y + dy }));
  };

  endRef.current = () => {
    if (!originRef.current) return;
    originRef.current = null;
    detachRef.current();
    if (!draggedRef.current) return;
    // The click for this same gesture is still to come. Swallow it, or the
    // drag that just ended also opens the panel.
    swallowClickRef.current = true;
    setDragging(false);
    setPosition(p => {
      if (!p) return p;
      const next = clamp(p);
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  useEffect(() => () => detachRef.current(), []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enabled || e.button !== 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      originRef.current = { px: e.clientX, py: e.clientY, x: rect.left, y: rect.top };
      draggedRef.current = false;
      // A drag that ended off the bubble never got its click; it must not eat this tap.
      swallowClickRef.current = false;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}

      detachRef.current();
      const id = e.pointerId;
      const onMove = (ev: PointerEvent) => { if (ev.pointerId === id) moveRef.current(ev.clientX, ev.clientY); };
      const onUp = (ev: PointerEvent) => { if (ev.pointerId === id) endRef.current(); };
      // Stop the browser starting a native drag or a long-press menu, which
      // would cancel the pointer and end our drag early.
      const block = (ev: Event) => { if (originRef.current) ev.preventDefault(); };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      window.addEventListener("dragstart", block);
      window.addEventListener("contextmenu", block);
      window.addEventListener("selectstart", block);
      detachRef.current = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        window.removeEventListener("dragstart", block);
        window.removeEventListener("contextmenu", block);
        window.removeEventListener("selectstart", block);
        detachRef.current = () => {};
      };
    },
    [enabled],
  );

  /** Wrap the bubble's own click handler so a finished drag does not fire it (or follow it, when it is a link). */
  const guardClick = useCallback((run?: () => void) => {
    return (e?: React.MouseEvent) => {
      if (swallowClickRef.current) {
        swallowClickRef.current = false;
        e?.preventDefault();
        return;
      }
      run?.();
    };
  }, []);

  return {
    /** Null until the viewer has moved it — the caller keeps its CSS default. */
    position,
    dragging,
    guardClick,
    handlers: {
      onPointerDown,
    },
  };
}

export default useDraggableBubble;
