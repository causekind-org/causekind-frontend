"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Loader2, Search, Sparkles, Star, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EmptyState, GlassCard, StatusBadge } from "@/components/staff/primitives";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/lib/toast";
import { adminApi, type ReportFilter } from "../api";
import {
  FIX_TONE, SEVERITY_TONE, VERDICT_TONE, btnGhost, btnPrimary, btnSecondary, categoryLabel, errorMessage, field,
  fmtDate, labelOf, unit,
} from "../format";
import type { Mode, Options, Prompt, ReportPage } from "../types";
import { Field, PromptDialog } from "./controls";
import { ReportCard } from "./ReportCard";

const PAGE_SIZE = 25;
// The top edge and the number carry the status colour, so the four states read at a glance. Per-side border
// widths (not `border`) keep the staff console's white-panel border rule from repainting the top edge.
const FIX_CARD: { value: string; border: string; text: string }[] = [
  { value: "NOT_SOLVED", border: "border-t-red-500", text: "text-red-700" },
  { value: "IN_PROGRESS", border: "border-t-sky-500", text: "text-sky-700" },
  { value: "SOLVED", border: "border-t-emerald-600", text: "text-emerald-700" },
  { value: "WONT_FIX", border: "border-t-stone-400", text: "text-stone-600" },
];

/** The report-wise view: fix progress, who solved what, sections, filters and bulk actions. */
export function ReportsTab({ mode, options, filter, setFilter, refreshKey, onChanged }: {
  mode: Mode; options: Options; filter: ReportFilter; setFilter: (f: ReportFilter) => void; refreshKey: number; onChanged: () => void;
}) {
  const [data, setData] = useState<ReportPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState(filter.q ?? "");
  const [open, setOpen] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [promptBusy, setPromptBusy] = useState(false);
  const seq = useRef(0);
  const reduce = useReducedMotion();

  const groupBy = filter.groupBy ?? "area";
  const W = unit(mode, true);
  const W1 = unit(mode, false, true);

  const load = useCallback(() => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    adminApi.reports(mode, { ...filter, groupBy, size: PAGE_SIZE })
      .then(res => { if (id === seq.current) setData(res); })
      .catch(e => { if (id === seq.current) setError(errorMessage(e, "We couldn't load the reports.")); })
      .finally(() => { if (id === seq.current) setLoading(false); });
  }, [mode, filter, groupBy]);
  useEffect(load, [load, refreshKey]);

  // A new query clears the selection: it may hold rows that are no longer shown.
  useEffect(() => { setSelected(new Set()); setOpen(null); }, [mode, filter]);

  useEffect(() => {
    if ((filter.q ?? "") === q) return;
    const t = setTimeout(() => setFilter({ ...filter, q: q || undefined, page: 0 }), 350);
    return () => clearTimeout(t);
  }, [q, filter, setFilter]);
  useEffect(() => { setQ(filter.q ?? ""); }, [filter.q]);

  const set = (patch: Partial<ReportFilter>) => setFilter({ ...filter, ...patch, page: 0 });
  const sectionKey = groupBy === "area" ? "area" : groupBy === "nature" ? "nature" : null;
  const sectionOptions = groupBy === "area" ? options.areas : options.natures;
  const activeSection = sectionKey ? filter[sectionKey] : undefined;

  const rows = useMemo(() => data?.items ?? [], [data]);
  const sectionOf = (r: (typeof rows)[number]) => (groupBy === "area" ? r.area : groupBy === "nature" ? r.nature : "");
  const pageCount = (key: string) => rows.filter(r => sectionOf(r) === key).length;
  const allOnPage = rows.length > 0 && rows.every(r => selected.has(r.id));

  const toggle = (ids: number[], on: boolean) => setSelected(prev => {
    const next = new Set(prev);
    ids.forEach(id => (on ? next.add(id) : next.delete(id)));
    return next;
  });

  const nextUnsolved = (after: number) => {
    const idx = rows.findIndex(r => r.id === after);
    const next = rows.slice(idx + 1).find(r => r.fixStatus === "NOT_SOLVED" || r.fixStatus === "IN_PROGRESS");
    setOpen(next ? next.id : null);
    if (!next) toast.success(`No more unsolved ${W} on this page.`);
  };

  const buildBulkPrompt = async () => {
    const ids = [...selected];
    if (ids.length > options.limits.bulkPromptMax) { toast.error(`Pick at most ${options.limits.bulkPromptMax} ${W} for one prompt.`); return; }
    setPromptBusy(true);
    try { setPrompt(await adminApi.bulkPrompt(ids)); }
    catch (e) { toast.error(errorMessage(e, "We couldn't build the prompt.")); }
    finally { setPromptBusy(false); }
  };

  const p = data?.progress;
  const pct = p && p.total ? Math.round((p.solved / p.total) * 100) : 0;

  return (
    <div className="space-y-5 pb-20">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {FIX_CARD.map(c => {
          const count = p ? { NOT_SOLVED: p.notSolved, IN_PROGRESS: p.inProgress, SOLVED: p.solved, WONT_FIX: p.wontFix }[c.value] : null;
          const active = filter.fix === c.value;
          return (
            <button key={c.value} type="button" aria-pressed={active} onClick={() => set({ fix: active ? undefined : c.value })}
              className={`rounded-xl border-x border-b border-t-4 border-x-stone-200 border-b-stone-200 ${c.border} bg-white p-3.5 text-left transition-colors hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/40 ${active ? "ring-2 ring-[#c45520]/50" : ""}`}>
              <span className={`block text-2xl font-bold tabular-nums ${c.text}`}>{count ?? "—"}</span>
              <span className="text-xs font-semibold text-stone-700">{labelOf(options.fixStatuses, c.value)}</span>
            </button>
          );
        })}
      </div>

      {p && (
        <GlassCard solid compact>
          <p className="text-sm font-semibold text-stone-900">{p.solved} of {p.total} {W} solved ({pct}%)</p>
          <p className="mt-0.5 text-xs text-stone-500">{p.notSolved + p.inProgress} remaining · {p.notSolved} not solved + {p.inProgress} in progress · {p.wontFix} won&apos;t fix</p>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-stone-200" role="img" aria-label={`${pct}% solved`}>
            {p.total > 0 && <>
              <span className="bg-emerald-600" style={{ width: `${(p.solved / p.total) * 100}%` }} />
              <span className="bg-sky-500" style={{ width: `${(p.inProgress / p.total) * 100}%` }} />
              <span className="bg-stone-400" style={{ width: `${(p.wontFix / p.total) * 100}%` }} />
            </>}
          </div>
          <p className="mt-2 text-xs text-stone-500">These numbers follow your other filters, not the fix-status one, so picking a status never changes them.</p>
          {data.solvers.length > 0 && (
            <div className="mt-3 border-t border-stone-200 pt-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-stone-500">Who solved how many</h3>
              <div className="flex flex-wrap gap-2">
                {data.solvers.map(s => {
                  const key = s.solverId === null ? "none" : String(s.solverId);
                  const active = filter.solver === key;
                  return (
                    <button key={key} type="button" aria-pressed={active} onClick={() => set({ solver: active ? undefined : key })}
                      className={`rounded-lg border px-3 py-1.5 text-left text-xs hover:bg-stone-50 ${active ? "border-[#c45520] bg-[#fbeee6]" : "border-stone-200 bg-white"}`}>
                      <span className="block font-semibold text-stone-900">{s.solverId === null ? "No solver recorded" : s.name}</span>
                      <span className="text-stone-500">{s.solved} solved · {s.count} total</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </GlassCard>
      )}

      <GlassCard solid compact className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-stone-600">Sections:</span>
          {([["area", "Part of the site"], ["nature", "Kind of problem"], ["none", "No sections"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={groupBy === v} onClick={() => set({ groupBy: v, area: undefined, nature: undefined })}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${groupBy === v ? "border-[#c45520] bg-[#fbeee6] text-[#8f3a10]" : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"}`}>{label}</button>
          ))}
        </div>
        {sectionKey && data && data.groups.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sections">
            <button type="button" aria-pressed={!activeSection} onClick={() => set({ [sectionKey]: undefined })}
              className={`rounded-full border px-2.5 py-1 text-xs ${!activeSection ? "border-stone-800 bg-stone-800 text-white" : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"}`}>
              All sections <span className="tabular-nums">{data.groups.reduce((n, g) => n + g.count, 0)}</span>
            </button>
            {data.groups.map(g => (
              <button key={g.key} type="button" aria-pressed={activeSection === g.key} onClick={() => set({ [sectionKey]: activeSection === g.key ? undefined : g.key })}
                className={`rounded-full border px-2.5 py-1 text-xs ${activeSection === g.key ? "border-stone-800 bg-stone-800 text-white" : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"}`}>
                {labelOf(sectionOptions, g.key)} <span className="tabular-nums">{g.count}</span>
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <label className="relative block md:col-span-2 xl:col-span-1">
            <span className="sr-only">Search reports</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search every ${unit(mode)} by title, #number, page or candidate`} className={`${field} pl-9`} />
          </label>
          <select aria-label="Fix status" value={filter.fix ?? ""} onChange={e => set({ fix: e.target.value || undefined })} className={field}>
            <option value="">Any fix status</option>
            {options.fixStatuses.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select aria-label="Solver" value={filter.solver ?? ""} onChange={e => set({ solver: e.target.value || undefined })} className={field}>
            <option value="">Anyone solved</option>
            <option value="none">No solver recorded</option>
            {options.staff.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
          </select>
          <select aria-label="Severity" value={filter.severity ?? ""} onChange={e => set({ severity: e.target.value || undefined })} className={field}>
            <option value="">Any severity</option>
            {options.severities.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <select aria-label="Verdict" value={filter.verdict ?? ""} onChange={e => set({ verdict: e.target.value || undefined })} className={field}>
            <option value="">Any verdict</option>
            {options.verdicts.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={!!filter.flagged} onChange={e => set({ flagged: e.target.checked || undefined })} className="size-4 accent-[#c45520]" />Flagged input only</label>
          <label className="flex items-center gap-1.5">Sort
            <select value={filter.sort ?? "newest"} onChange={e => set({ sort: e.target.value })} className="rounded-md border border-stone-300 bg-white px-2 py-1 text-xs">
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
              <option value="severity">Most severe first</option><option value="priority">Most urgent first</option>
            </select>
          </label>
          {filter.assessment && <button type="button" className={btnGhost} onClick={() => set({ assessment: null })}><X className="size-3.5" aria-hidden />Only assessment #{filter.assessment}</button>}
          {data && <span className="ms-auto">Showing {data.totalItems === 0 ? 0 : data.page * data.size + 1}–{data.page * data.size + rows.length} of {data.totalItems} {W}</span>}
        </div>

        {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error} <button type="button" className="ms-1 font-semibold underline" onClick={load}>Try again</button></div>}
        {!error && data && rows.length === 0 && !loading && <EmptyState title={`No ${W} match these filters`} description="Clear a filter or pick another section." />}
        {!error && !data && loading && <p className="py-8 text-center text-sm text-stone-500">Loading reports…</p>}
        {!error && rows.length > 0 && (
          <div className={`relative overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-stone-200 text-2xs uppercase tracking-wide text-stone-500">
                <tr>
                  <th scope="col" className="w-8 py-2"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={e => toggle(rows.map(r => r.id), e.target.checked)} className="size-4 accent-[#c45520]" /></th>
                  <th scope="col" className="py-2 pr-3 font-bold">{W1}</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Candidate</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Severity / rating</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Verdict</th>
                  <th scope="col" className="py-2 pr-3 font-bold">Fix status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const sec = sectionOf(r);
                  const header = sectionKey && (i === 0 || sectionOf(rows[i - 1]) !== sec);
                  const group = data?.groups.find(g => g.key === sec);
                  const secIds = rows.filter(x => sectionOf(x) === sec).map(x => x.id);
                  const expanded = open === r.id;
                  return (
                    <Fragment key={r.id}>
                      {header && (
                        <tr className="bg-stone-100">
                          <td className="py-1.5"><input type="checkbox" aria-label={`Select every ${labelOf(sectionOptions, sec)} report on this page`} checked={secIds.every(id => selected.has(id))} onChange={e => toggle(secIds, e.target.checked)} className="size-4 accent-[#c45520]" /></td>
                          <td colSpan={5} className="py-1.5 text-xs font-bold text-stone-700">{labelOf(sectionOptions, sec)} · {group?.count ?? pageCount(sec)} in total · {pageCount(sec)} on this page</td>
                        </tr>
                      )}
                      <tr className={`border-b border-stone-200 align-top ${expanded ? "bg-white" : "hover:bg-white"}`}>
                        <td className="py-2.5"><input type="checkbox" aria-label={`Select #${r.id}`} checked={selected.has(r.id)} onChange={e => toggle([r.id], e.target.checked)} className="size-4 accent-[#c45520]" /></td>
                        <td className="py-2.5 pr-3">
                          <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)} className="flex items-start gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c45520]/30">
                            {expanded ? <ChevronDown className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden /> : <ChevronRight className="mt-0.5 size-4 shrink-0 text-stone-500" aria-hidden />}
                            <span>
                              <span className="font-semibold text-stone-900"><span className="font-mono text-xs text-stone-500">#{r.id}</span> {r.title}</span>
                              <span className="block text-xs text-stone-500">{categoryLabel(options, r.category)} · {fmtDate(r.createdAt)}{r.flagged ? " · flagged input" : ""}{r.hasReply ? " · candidate replied" : ""}</span>
                            </span>
                          </button>
                        </td>
                        <td className="py-2.5 pr-3 text-stone-700">{r.candidateName}</td>
                        <td className="py-2.5 pr-3">
                          <StatusBadge label={labelOf(options.severities, r.severity)} tone={SEVERITY_TONE[r.severity]} />
                          <span className="mt-1 flex items-center gap-1 text-xs text-stone-500">{r.priority}{r.rating ? <> · <Star className="size-3 fill-amber-400 text-amber-400" aria-hidden />{r.rating}/5</> : null}</span>
                        </td>
                        <td className="py-2.5 pr-3"><StatusBadge label={labelOf(options.verdicts, r.verdict)} tone={VERDICT_TONE[r.verdict]} />{r.duplicateOfId && <span className="block text-xs text-stone-500">of #{r.duplicateOfId}</span>}</td>
                        <td className="py-2.5 pr-3"><StatusBadge label={labelOf(options.fixStatuses, r.fixStatus)} tone={FIX_TONE[r.fixStatus]} />{r.solver && <span className="block text-xs text-stone-500">by {r.solver.name}</span>}</td>
                      </tr>
                      {expanded && (
                        <tr><td colSpan={6} className="bg-stone-50 p-3">
                          <ReportCard reportId={r.id} options={options} onChanged={() => { load(); onChanged(); }} onNextUnsolved={() => nextUnsolved(r.id)} />
                        </td></tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data && data.totalPages > 1 && (
          <nav className="flex items-center justify-between text-xs text-stone-600" aria-label="Pages">
            <button type="button" className={btnSecondary} disabled={data.page === 0 || loading} onClick={() => setFilter({ ...filter, page: data.page - 1 })}>Previous</button>
            <span>Page {data.page + 1} of {data.totalPages}</span>
            <button type="button" className={btnSecondary} disabled={!data.hasNext || loading} onClick={() => setFilter({ ...filter, page: data.page + 1 })}>Next</button>
          </nav>
        )}
      </GlassCard>

      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div role="region" aria-label="Selected reports"
            initial={reduce ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
            className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-stone-700 bg-[#17141f] px-4 py-3 text-sm text-white shadow-xl">
            <span className="font-semibold">{selected.size} selected</span>
            <button type="button" className="rounded-md px-2 py-1 text-xs font-semibold text-stone-300 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>Clear selection</button>
            <span className="ms-auto flex flex-wrap gap-2">
              <button type="button" className={btnSecondary} onClick={() => setBulkOpen(true)}>Update status</button>
              {options.permissions.prompts && (
                <button type="button" className={btnPrimary} onClick={buildBulkPrompt} disabled={promptBusy}>
                  {promptBusy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}Build bulk prompt
                </button>
              )}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <BulkDialog open={bulkOpen} ids={[...selected]} mode={mode} options={options} onClose={() => setBulkOpen(false)}
        onDone={() => { setBulkOpen(false); setSelected(new Set()); load(); onChanged(); }} />
      <PromptDialog prompt={prompt} onClose={() => setPrompt(null)} />
    </div>
  );
}

const KEEP = "__keep";

function BulkDialog({ open, ids, mode, options, onClose, onDone }: {
  open: boolean; ids: number[]; mode: Mode; options: Options; onClose: () => void; onDone: () => void;
}) {
  const [fix, setFix] = useState(KEEP);
  const [solver, setSolver] = useState(KEEP);
  const [verdict, setVerdict] = useState(KEEP);
  const [severity, setSeverity] = useState(KEEP);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setFix(KEEP); setSolver(KEEP); setVerdict(KEEP); setSeverity(KEEP); } }, [open]);
  const nothing = fix === KEEP && solver === KEEP && verdict === KEEP && severity === KEEP;
  const words = `${ids.length} ${unit(mode, ids.length !== 1)}`;

  const save = async () => {
    setBusy(true);
    try {
      const res = await adminApi.bulk({
        reportIds: ids,
        fixStatus: fix === KEEP ? undefined : fix,
        verdict: verdict === KEEP ? undefined : verdict,
        severity: severity === KEEP ? undefined : severity,
        solverUserId: solver === KEEP || solver === "" ? undefined : Number(solver),
        clearSolver: solver === "" ? true : undefined,
      });
      toast.success(`${res.updated} updated${res.skipped ? `, ${res.skipped} no longer found` : ""}.`);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e, "We couldn't update them."));
    } finally { setBusy(false); }
  };

  const keep = <option value={KEEP}>Leave as it is</option>;
  return (
    <Dialog open={open} onOpenChange={o => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Update {words}</DialogTitle>
          <DialogDescription>Only the fields you set are changed, on every selected report. &ldquo;Leave as it is&rdquo; keeps each report&apos;s own value.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3 sm:grid-cols-2">
          <Field label="Fix status">{p => <select {...p} value={fix} onChange={e => setFix(e.target.value)} className={field}>{keep}{options.fixStatuses.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</Field>
          <Field label="Solved by">{p => <select {...p} value={solver} onChange={e => setSolver(e.target.value)} className={field}>{keep}<option value="">No solver recorded</option>{options.staff.map(s => <option key={s.id} value={String(s.id)}>{s.name}</option>)}</select>}</Field>
          <Field label="Verdict" hint="Duplicates are marked one at a time, with their original.">{p => <select {...p} value={verdict} onChange={e => setVerdict(e.target.value)} className={field}>{keep}{options.verdicts.filter(o => o.value !== "DUPLICATE").map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</Field>
          <Field label="Severity">{p => <select {...p} value={severity} onChange={e => setSeverity(e.target.value)} className={field}>{keep}{options.severities.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}</Field>
        </DialogBody>
        <DialogFooter>
          <button type="button" className={btnSecondary} onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className={btnPrimary} onClick={save} disabled={busy || nothing}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}Update {words}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
