/**
 * Where a request, listing or match is in its flow: the step name and a segmented bar, like the
 * NGO registration progress (owner, 2026-12-24). Pure display, worked out from the status alone.
 */

export type FlowKind = "request" | "listing" | "match";

type Flow = { steps: string[]; stepOf: (status: string) => number; broken: Set<string>; brokenLabel: (status: string) => string };

const any = (...s: string[]) => new Set(s);
const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

const FLOWS: Record<FlowKind, Flow> = {
  request: {
    steps: ["Draft", "Verification", "Open", "Matched", "Completed"],
    stepOf: (s) =>
      s === "DRAFT" ? 1
      : any("PENDING_VERIFICATION", "ON_HOLD", "NEEDS_INFORMATION").has(s) ? 2
      : any("POTENTIAL_MATCH_FOUND", "AWAITING_MATCH_APPROVAL", "RESERVED", "MATCH_IN_PROGRESS", "FULFILMENT_IN_PROGRESS", "PARTIALLY_MATCHED", "PARTIALLY_FULFILLED").has(s) ? 4
      : any("FULFILLED", "COMPLETED").has(s) ? 5
      : 3,
    broken: any("REJECTED", "CANCELLED", "WITHDRAWN", "EXPIRED", "CLOSED"),
    brokenLabel: nice,
  },
  listing: {
    steps: ["Draft", "Review", "Live", "Reserved", "Donated"],
    stepOf: (s) =>
      s === "DRAFT" ? 1
      : any("SUBMITTED", "AI_SCREENING", "MANUAL_REVIEW", "NEEDS_INFORMATION").has(s) ? 2
      : any("SOFT_RESERVED", "MATCHED", "PARTIALLY_DONATED").has(s) ? 4
      : any("DONATED", "FULFILLED").has(s) ? 5
      : 3,
    broken: any("REJECTED", "WITHDRAWN", "CANCELLED", "EXPIRED"),
    brokenLabel: nice,
  },
  match: {
    steps: ["Approval", "Accepted", "Handover planned", "On the way", "Done"],
    stepOf: (s) =>
      any("DONOR_REVIEW", "PENDING_APPROVAL").has(s) ? 1
      : any("AWAITING_DONEE_CONFIRMATION", "DONEE_ACCEPTED", "BOTH_PARTIES_ACCEPTED").has(s) ? 2
      : any("PICKED_UP", "IN_TRANSIT", "DELIVERY_ATTEMPTED", "DELIVERED_PENDING_CONFIRMATION").has(s) ? 4
      : any("COMPLETED", "FULFILLED").has(s) ? 5
      : 3,
    broken: any("DONOR_REJECTED", "FAILED", "CANCELLED", "REJECTED"),
    brokenLabel: nice,
  },
};

export function flowStep(kind: FlowKind, status: string) {
  const f = FLOWS[kind];
  const broken = f.broken.has(status);
  const step = broken ? 0 : f.stepOf(status);
  const total = f.steps.length;
  const done = !broken && step === total;
  const label = broken ? f.brokenLabel(status) : `Step ${step}/${total} – ${f.steps[step - 1]}`;
  return { step, total, broken, done, label: done ? f.steps[total - 1] : label, steps: f.steps };
}

/** `compact`: one line, the bar then a short "2/5 Verification", for rows that already show a status badge. */
export function FlowProgress({ kind, status, compact = false }: { kind: FlowKind; status: string; compact?: boolean }) {
  const p = flowStep(kind, status);
  const tone = p.broken ? "bg-red-50 text-red-700 border-red-200"
    : p.done ? "bg-emerald-50 text-emerald-700 border-emerald-200"
    : "bg-sky-50 text-sky-700 border-sky-200";
  const fill = p.broken ? "bg-red-400" : p.done ? "bg-emerald-400" : "bg-sky-400";
  const bar = (
    <div className="flex gap-0.5" aria-hidden={compact || undefined} aria-label={compact ? undefined : p.broken ? p.label : `Step ${p.step} of ${p.total}`}>
      {Array.from({ length: p.total }, (_, i) => (
        <span key={i} className={`h-1 w-3.5 rounded-full ${p.broken ? (i === 0 ? fill : "bg-stone-200") : i < p.step ? fill : "bg-stone-200"}`} />
      ))}
    </div>
  );
  if (compact) {
    const text = p.broken || p.done ? p.label : `${p.step}/${p.total} ${p.steps[p.step - 1]}`;
    const color = p.broken ? "text-red-700" : p.done ? "text-emerald-700" : "text-sky-700";
    return (
      <div className="inline-flex items-center gap-1.5" title={p.steps.join(" → ")}>
        {bar}
        <span className={`text-[11px] font-semibold leading-none ${color}`}><span className="sr-only">Progress: </span>{text}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1" title={p.steps.join(" → ")}>
      <span className={`inline-flex w-fit rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{p.label}</span>
      <div className="flex gap-0.5" aria-label={p.broken ? p.label : `Step ${p.step} of ${p.total}`}>
        {Array.from({ length: p.total }, (_, i) => (
          <span key={i} className={`h-1 w-4 rounded-full ${p.broken ? (i === 0 ? fill : "bg-stone-200") : i < p.step ? fill : "bg-stone-200"}`} />
        ))}
      </div>
    </div>
  );
}
