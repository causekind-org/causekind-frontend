import { isValidElement, type ReactNode } from "react";
import { toast as sonnerToast } from "sonner";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { SwipeToast } from "@/components/ui/swipe-toast";

const ERROR_TOAST_ID = "global-error";
const DEFAULT_MS = 4500;

/**
 * Drop-in replacement for sonner's toast (owner, 2026-12-08: every toast is a
 * React Bits SwipeToast). Sonner still queues, stacks and places the toasts;
 * each one is drawn by <SwipeToast inline>, which runs its own burning-fuse
 * timer and swipe-down dismiss, then tells sonner to remove it.
 *
 * The call shape is unchanged — `toast.error(message, { description, action,
 * duration, id })` — so the ~430 call sites and the tests that mock sonner keep
 * working. error() always reuses one id so spam-clicking never stacks errors.
 */
type Kind = "success" | "error" | "info" | "warning" | "loading" | "default";
type Msg = Parameters<typeof sonnerToast>[0];
type Opts = NonNullable<Parameters<typeof sonnerToast>[1]>;

const LOOK: Record<Kind, { fuse: string; icon: ReactNode }> = {
  success: { fuse: "#34d399", icon: <CheckCircle2 /> },
  error: { fuse: "#f87171", icon: <AlertCircle /> },
  warning: { fuse: "#fbbf24", icon: <AlertTriangle /> },
  info: { fuse: "#93c5fd", icon: <Info /> },
  loading: { fuse: "#e5e7eb", icon: <Loader2 className="swipe-toast__spin" /> },
  default: { fuse: "#f5a524", icon: null },
};

const text = (v: unknown): ReactNode => (typeof v === "function" ? (v as () => ReactNode)() : (v as ReactNode));
let seq = 0;

function show(kind: Kind, message: Msg, options: Opts = {}) {
  const id = options.id ?? `ck-toast-${++seq}`;
  const { description, action, duration, icon } = options as Opts & { icon?: ReactNode };
  const act = action && !isValidElement(action) ? (action as { label: ReactNode; onClick: (e: unknown) => void }) : null;
  const ms = kind === "loading" ? 0 : duration === Infinity ? 0 : (duration ?? DEFAULT_MS);
  const look = LOOK[kind];
  const call = kind === "default" ? sonnerToast : sonnerToast[kind];
  return call(message, {
    ...options,
    id,
    duration: Infinity, // SwipeToast owns the timer
    dismissible: false, // and the swipe
    unstyled: true,
    icon: null,
    // Sonner still renders its own description/action next to `jsx`; the card
    // already shows them, so hide sonner's copies (kept in the options so the
    // call shape, and the tests that read it, stay the same).
    classNames: { ...options.classNames, content: "ck-toast-content", description: "ck-toast-hide", actionButton: "ck-toast-hide", cancelButton: "ck-toast-hide" },
    // Runtime field sonner renders in place of its own card (what toast.custom sets).
    jsx: (
      <SwipeToast
        key={++seq}
        inline
        title={text(message)}
        description={text(description)}
        icon={icon ?? look.icon}
        actionLabel={act?.label ?? ""}
        onAction={act ? () => act.onClick(undefined) : undefined}
        background="#1c1917"
        color="#fafaf9"
        fuseColor={look.fuse}
        duration={ms}
        closeButton={ms === 0 && kind !== "loading"}
        dismissible={kind !== "loading"}
        role={kind === "error" ? "alert" : "status"}
        onClose={() => sonnerToast.dismiss(id)}
      />
    ),
  } as Opts);
}

export const toast: typeof sonnerToast = Object.assign(
  (message: Msg, options?: Opts) => show("default", message, options),
  {
    ...sonnerToast,
    success: (m: Msg, o?: Opts) => show("success", m, o),
    info: (m: Msg, o?: Opts) => show("info", m, o),
    warning: (m: Msg, o?: Opts) => show("warning", m, o),
    loading: (m: Msg, o?: Opts) => show("loading", m, o),
    error: (m: Msg, o?: Opts) => show("error", m, { id: ERROR_TOAST_ID, ...o }),
  },
) as typeof sonnerToast;
