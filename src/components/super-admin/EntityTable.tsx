"use client";

import { SaLoadError } from "./SaLoadError";
import { serverDate } from "@/lib/serverTime";
import { Fragment, useCallback, useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  superAdminList, superAdminUpdate, superAdminDelete, superAdminCreateUser,
  type SuperAdminEntity, type SuperAdminRow, type SuperAdminDependent, type ApiConflictError,
} from "@/lib/api";
import { rowCode } from "@/lib/row-code";
import { useAuth } from "@/hooks/useAuth";
import { Search, Pencil, Trash2, X, Plus, Loader2, AlertTriangle, RefreshCw, Eye } from "lucide-react";
import { Dropdown } from "@/components/ui/glide-select";

export type ColumnType = "text" | "number" | "textarea" | "boolean" | "select";

export type Column = {
  key: string;
  label: string;
  editable?: boolean;
  type?: ColumnType;
  options?: string[];
  inTable?: boolean;
  /** Custom table-cell renderer (e.g. a status pill). Edit form is unaffected. */
  render?: (row: Record<string, unknown>) => import("react").ReactNode;
};

function fmt(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
    return serverDate(v).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  const s = String(v);
  return s.length > 60 ? s.slice(0, 57) + "…" : s;
}

/* ── Edit / Create modal — always dark overlay regardless of theme ─────────── */
function RowForm({
  title, columns, initial, onClose, onSave, saving,
}: {
  title: string;
  columns: Column[];
  initial: SuperAdminRow;
  onClose: () => void;
  onSave: (changes: Record<string, unknown>) => void;
  saving: boolean;
}) {
  const editable = columns.filter(c => c.editable);
  const [form, setForm] = useState<Record<string, unknown>>(() => {
    const f: Record<string, unknown> = {};
    editable.forEach(c => { f[c.key] = initial[c.key] ?? (c.type === "boolean" ? false : ""); });
    return f;
  });

  const set = (k: string, v: unknown) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm" onClick={onClose} style={{ animation: "fadeIn 0.15s ease forwards" }}>
      <div className="w-full max-w-lg max-h-[85vh] sm:max-h-[88vh] overflow-y-auto bg-[#0e1320] border border-[#f0b97a]/20 rounded-xl sm:rounded-2xl shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-4 border-b border-white/10 sticky top-0 bg-[#0e1320]">
          <h3 className="text-sm sm:text-sm font-bold text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-stone-400 hover:text-white transition-colors"><X className="w-4 h-4" aria-hidden="true" /></button>
        </div>
        <div className="p-4 sm:p-5 space-y-3 sm:space-y-4">
          {editable.map(c => (
            <div key={c.key} className="space-y-1.5">
              <label className="text-2xs font-bold uppercase tracking-wider text-stone-400">{c.label}</label>
              {c.type === "boolean" ? (
                <button
                  type="button"
                  onClick={() => set(c.key, !form[c.key])}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${form[c.key] ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400" : "bg-white/5 border-white/10 text-stone-400"}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${form[c.key] ? "bg-emerald-400" : "bg-stone-500"}`} />
                  {form[c.key] ? "Active / True" : "Inactive / False"}
                </button>
              ) : c.type === "select" ? (
                <Dropdown
                  value={String(form[c.key] ?? "")}
                  onChange={e => set(c.key, e.target.value)}
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-[#f0b97a]/50"
                >
                  <option value="" className="bg-[#0e1320]">—</option>
                  {c.options?.map(o => <option key={o} value={o} className="bg-[#0e1320]">{o}</option>)}
                </Dropdown>
              ) : c.type === "textarea" ? (
                <textarea
                  rows={3}
                  value={String(form[c.key] ?? "")}
                  onChange={e => set(c.key, e.target.value)}
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#f0b97a]/50 resize-none"
                />
              ) : (
                <input
                  type={c.type === "number" ? "number" : "text"}
                  value={String(form[c.key] ?? "")}
                  onChange={e => set(c.key, e.target.value)}
                  className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder:text-stone-600 focus:outline-none focus:border-[#f0b97a]/50"
                />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-2 px-4 py-3 sm:px-5 sm:py-4 border-t border-white/10 sticky bottom-0 bg-[#0e1320]">
          <button onClick={() => onSave(form)} disabled={saving} className="flex-1 flex items-center justify-center gap-2 bg-[#f0b97a] hover:bg-[#e0a96a] disabled:opacity-50 text-stone-950 font-bold py-2.5 rounded-lg text-sm transition-colors">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save changes"}
          </button>
          <button onClick={onClose} className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg border border-white/15 text-stone-300 hover:bg-white/5 text-sm font-semibold transition-colors">Cancel</button>
        </div>
      </div>
    </div>
  );
}

/* ── Delete confirm — always dark overlay ────────────────────────────────── */
function DeleteConfirm({
  code, onCancel, onConfirm, onCascade, deleting, blockers,
}: {
  code: string;
  onCancel: () => void;
  onConfirm: () => void;
  onCascade: () => void;
  deleting: boolean;
  blockers: SuperAdminDependent[] | null;
}) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={onCancel} style={{ animation: "fadeIn 0.15s ease forwards" }}>
      <div className="w-full max-w-sm bg-[#1a0e0e] border border-red-500/30 rounded-xl sm:rounded-2xl shadow-2xl p-4 sm:p-6 text-center" onClick={e => e.stopPropagation()}>
        <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto mb-3 sm:mb-4">
          <AlertTriangle className="w-7 h-7 text-red-400" />
        </div>
        {blockers ? (
          <>
            <h3 className="text-base font-bold text-white">Row {code} has linked records</h3>
            <p className="text-xs text-stone-400 mt-2 leading-relaxed">
              {blockers.length === 0
                ? "It's referenced by other records, but the exact rows couldn't be determined."
                : "It's still referenced by these rows. You can delete everything together — this removes the row AND all rows below (and anything linked to them):"}
            </p>
            {blockers.length > 0 && (
              <ul className="mt-3 space-y-1.5 text-left">
                {blockers.map(b => (
                  <li key={`${b.table}.${b.column}`} className="flex items-center justify-between text-xs bg-white/5 border border-white/10 rounded-lg px-3 py-2">
                    <span className="font-mono text-stone-300">{b.table}<span className="text-stone-500">.{b.column}</span></span>
                    <span className="font-bold text-red-400">{b.count} row{b.count !== 1 ? "s" : ""}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2 mt-6">
              <button onClick={onCascade} disabled={deleting} className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg text-sm transition-colors">
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete everything"}
              </button>
              <button onClick={onCancel} className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg border border-white/15 text-stone-300 hover:bg-white/5 text-sm font-semibold transition-colors">Cancel</button>
            </div>
          </>
        ) : (
          <>
            <h3 className="text-base font-bold text-white">Hard-delete row {code}?</h3>
            <p className="text-xs text-stone-400 mt-2 leading-relaxed">This permanently removes the row from the database. It cannot be undone.</p>
            <div className="flex gap-2 mt-6">
              <button onClick={onConfirm} disabled={deleting} className="flex-1 flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-lg text-sm transition-colors">
                {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete permanently"}
              </button>
              <button onClick={onCancel} className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg border border-white/15 text-stone-300 hover:bg-white/5 text-sm font-semibold transition-colors">Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ── Bulk delete confirm — always dark overlay ──────────────────────────── */
function BulkDeleteConfirm({
  count, progress, onCancel, onDelete,
}: {
  count: number;
  /** Rows processed so far while running; null when idle. */
  progress: number | null;
  onCancel: () => void;
  onDelete: (cascade: boolean) => void;
}) {
  const running = progress !== null;
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={running ? undefined : onCancel} style={{ animation: "fadeIn 0.15s ease forwards" }}>
      <div className="w-full max-w-sm bg-[#1a0e0e] border border-red-500/30 rounded-xl sm:rounded-2xl shadow-2xl p-4 sm:p-6 text-center" onClick={e => e.stopPropagation()}>
        <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-red-500/15 flex items-center justify-center mx-auto mb-3 sm:mb-4">
          <AlertTriangle className="w-7 h-7 text-red-400" />
        </div>
        <h3 className="text-base font-bold text-white">Hard-delete {count} row{count !== 1 ? "s" : ""}?</h3>
        <p className="text-xs text-stone-400 mt-2 leading-relaxed">
          This permanently removes them from the database. It cannot be undone.
          <br /><b className="text-stone-300">Delete</b> skips any row still referenced by other records.
          <br /><b className="text-stone-300">Delete everything</b> also removes those linked records.
        </p>
        {running ? (
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-stone-300">
            <Loader2 className="w-4 h-4 animate-spin" /> Deleting {Math.min(progress + 1, count)} of {count}…
          </div>
        ) : (
          <div className="flex flex-col gap-2 mt-6">
            <div className="flex gap-2">
              <button onClick={() => onDelete(false)} className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 rounded-lg text-sm transition-colors">Delete</button>
              <button onClick={() => onDelete(true)} className="flex-1 bg-red-900 hover:bg-red-800 border border-red-500/40 text-white font-bold py-2.5 rounded-lg text-sm transition-colors">Delete everything</button>
            </div>
            <button onClick={onCancel} className="py-2 rounded-lg border border-white/15 text-stone-300 hover:bg-white/5 text-sm font-semibold transition-colors">Cancel</button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Main table ──────────────────────────────────────────────────────────── */
export type TableFilter = {
  key: string;
  label: string;
  options: { value: string; label: string; match: (row: SuperAdminRow) => boolean }[];
  /**
   * Optional: build the options from the loaded rows — one per distinct value this
   * returns (e.g. every city or NGO name present). `options` may then be [].
   */
  fromRows?: (row: SuperAdminRow) => string | null | undefined;
};

export function EntityTable({
  entity, title, columns, canCreate = false, createColumns, isDark = true, onView, onRowClick, enrich, filters: filterSpecs, compact = false, hideTitle = false, fit = false,
}: {
  /** Fit the table to the page width: no horizontal scroll; long cells are cut with "…" (full text on hover). */
  fit?: boolean;
  entity: SuperAdminEntity;
  title: string;
  columns: Column[];
  canCreate?: boolean;
  createColumns?: Column[];
  isDark?: boolean;
  /** Tighter rows and toolbar, matching the Users "Find a user" table. */
  compact?: boolean;
  /** Skip the table heading when the page already shows one (Users tabs). */
  hideTitle?: boolean;
  /** Optional per-row "view" action (e.g. deep-link to a user's full profile). */
  onView?: (row: SuperAdminRow) => void;
  /**
   * Optional — makes the whole row clickable (not just an icon) to open a
   * details view. Mutually exclusive in practice with `onView`'s icon: pass
   * one or the other for a given table.
   */
  onRowClick?: (row: SuperAdminRow) => void;
  /**
   * The raw entity endpoint returns bare DB columns — foreign keys, not the
   * names they point at. When a column config asks for a joined display field
   * (e.g. `donorName`), this merges it in from a richer, purpose-built
   * endpoint after the raw rows load, keyed by `id`. Without it those columns
   * render as "—" for every row, not just ones actually missing data.
   */
  enrich?: (rows: SuperAdminRow[]) => Promise<SuperAdminRow[]>;
  /** Dropdown filters applied to the loaded rows (client-side). */
  filters?: TableFilter[];
}) {
  const [allRows, setRows] = useState<SuperAdminRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const filters = filterSpecs?.map((f): TableFilter => {
    const pick = f.fromRows;
    if (!pick) return f;
    const values = Array.from(new Set(allRows.map(r => pick(r)).filter((v): v is string => !!v && v.trim() !== "")))
      .sort((a, b) => a.localeCompare(b));
    return { ...f, options: values.map(v => ({ value: v, label: v, match: (r: SuperAdminRow) => pick(r) === v })) };
  });
  const activeFilters = (filters ?? []).filter(f => filterValues[f.key]);
  const rows = activeFilters.length === 0 ? allRows : allRows.filter(r =>
    activeFilters.every(f => {
      const opt = f.options.find(o => o.value === filterValues[f.key]);
      return opt ? opt.match(r) : true;
    }));
  const [editRow, setEditRow] = useState<SuperAdminRow | null>(null);
  // Rows whose extra details are open in a panel right under the row ("View").
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleExpanded = (id: string) =>
    setExpanded(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const [creating, setCreating] = useState(false);
  const [deleteRow, setDeleteRow] = useState<SuperAdminRow | null>(null);
  const [deleteBlockers, setDeleteBlockers] = useState<SuperAdminDependent[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<number | null>(null);
  const { user } = useAuth();

  /** Your own account cannot be selected, so a bulk delete never removes you. */
  const isSelf = (row: SuperAdminRow) =>
    entity === "users" && !!user?.email && String(row.email ?? "").toLowerCase() === user.email.toLowerCase();
  const selectable = rows.filter(r => !isSelf(r));
  const allSelected = selectable.length > 0 && selectable.every(r => selected.has(String(r.id)));
  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map(r => String(r.id))));

  const tableCols = columns.filter(c => c.inTable !== false);
  // Fields shown when a row is expanded: the ones kept off the table, minus write-only ones like a password reset.
  const viewCols = columns.filter(c => c.inTable === false && c.key !== "password");
  const hasHiddenCols = viewCols.length > 0;

  // A failed load used to leave "No rows found." on screen.
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(async (q?: string) => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const raw = await superAdminList(entity, q);
      // Enrichment is best-effort display polish — its endpoint failing
      // shouldn't block showing the raw rows that did load.
      setRows(enrich ? await enrich(raw).catch(() => raw) : raw);
      setSelected(new Set());
    } catch (e) {
      setLoadFailed(true);
      toast.error(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [entity, enrich]);

  useEffect(() => { load(); }, [load]);

  async function handleSave(changes: Record<string, unknown>) {
    if (!editRow) return;
    setSaving(true);
    try {
      const updated = await superAdminUpdate(entity, Number(editRow.id), changes);
      setRows(prev => prev.map(r => (r.id === editRow.id ? updated : r)));
      toast.success("Updated");
      setEditRow(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreate(values: Record<string, unknown>) {
    setSaving(true);
    try {
      const created = await superAdminCreateUser(values);
      setRows(prev => [created, ...prev]);
      toast.success("User created");
      setCreating(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteRow) return;
    setSaving(true);
    try {
      await superAdminDelete(entity, Number(deleteRow.id));
      setRows(prev => prev.filter(r => r.id !== deleteRow.id));
      toast.success("Deleted");
      setDeleteRow(null);
      setDeleteBlockers(null);
    } catch (e) {
      const dependents = (e as ApiConflictError)?.dependents;
      if (dependents) {
        setDeleteBlockers(dependents);
      } else {
        toast.error(e instanceof Error ? e.message : "Delete failed");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleCascadeDelete() {
    if (!deleteRow) return;
    setSaving(true);
    try {
      const result = await superAdminDelete(entity, Number(deleteRow.id), true);
      setRows(prev => prev.filter(r => r.id !== deleteRow.id));
      toast.success(result?.total ? `Deleted ${result.total} row${result.total !== 1 ? "s" : ""} (with dependencies)` : "Deleted");
      setDeleteRow(null);
      setDeleteBlockers(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setSaving(false);
    }
  }

  /** One row at a time, so each failure is counted against its own row. */
  async function handleBulkDelete(cascade: boolean) {
    const ids = rows.filter(r => selected.has(String(r.id)) && !isSelf(r)).map(r => r.id);
    let deleted = 0, linked = 0, skipped = 0, failed = 0;
    for (let i = 0; i < ids.length; i++) {
      setBulkProgress(i);
      const id = ids[i];
      try {
        const result = await superAdminDelete(entity, Number(id), cascade);
        deleted++;
        if (cascade && result?.total) linked += Math.max(0, result.total - 1);
        setRows(prev => prev.filter(r => r.id !== id));
        setSelected(prev => { const n = new Set(prev); n.delete(String(id)); return n; });
      } catch (e) {
        if ((e as ApiConflictError)?.dependents) skipped++; else failed++;
      }
    }
    setBulkProgress(null);
    setBulkOpen(false);
    const parts = [`Deleted ${deleted} row${deleted !== 1 ? "s" : ""}`];
    if (linked) parts.push(`${linked} linked record${linked !== 1 ? "s" : ""}`);
    if (skipped) parts.push(`${skipped} skipped (still referenced)`);
    if (failed) parts.push(`${failed} failed`);
    (failed || skipped ? toast.error : toast.success)(parts.join(" · "));
  }

  // ── Theme tokens ──
  const t = isDark ? {
    title:       "text-white",
    subtitle:    "text-stone-500",
    search:      "bg-white/5 border-white/10 text-white placeholder:text-stone-600 focus:border-[#f0b97a]/50",
    refreshBtn:  "border-white/10 text-stone-400 hover:text-white hover:bg-white/5",
    table:       "border-white/10 bg-[#0b0f1a]",
    thead:       "bg-[#10141f] border-b border-white/10",
    theadTh:     "text-stone-500",
    divider:     "divide-y divide-white/5",
    rowHover:    "hover:bg-white/[0.03]",
    cellId:      "text-stone-500",
    cell:        "text-stone-300",
    skeleton:    "bg-white/5",
    empty:       "text-stone-500",
    editHover:   "hover:text-[#f0b97a] hover:bg-[#f0b97a]/10",
    deleteHover: "hover:text-red-400 hover:bg-red-500/10",
    iconMuted:   "text-stone-400",
    newBtn:      "bg-[#f0b97a] hover:bg-[#e0a96a] text-stone-950",
  } : {
    title:       "text-stone-900",
    subtitle:    "text-stone-400",
    search:      "bg-white border-stone-200 text-stone-900 placeholder:text-stone-400 focus:border-[#b04a15]/50",
    refreshBtn:  "border-stone-200 text-stone-500 hover:text-stone-800 hover:bg-stone-100",
    table:       "border-stone-200 bg-white",
    thead:       "bg-stone-50 border-b border-stone-200",
    theadTh:     "text-stone-500",
    divider:     "divide-y divide-stone-100",
    rowHover:    "hover:bg-stone-50",
    cellId:      "text-stone-400",
    cell:        "text-stone-700",
    skeleton:    "bg-stone-100",
    empty:       "text-stone-500",
    editHover:   "hover:text-[#b04a15] hover:bg-[#b04a15]/10",
    deleteHover: "hover:text-red-600 hover:bg-red-50",
    iconMuted:   "text-stone-400",
    newBtn:      "bg-[#b04a15] hover:bg-[#963c0d] text-white",
  };

  const pad = compact ? "px-3 py-2" : "px-2.5 py-2 sm:px-4 sm:py-3";
  const chk = compact ? "pl-3 pr-1 py-2" : "pl-3 pr-1 py-2 sm:pl-4 sm:py-3";
  const ctl = compact ? "h-9 text-xs" : "py-2 text-sm";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div>
          {!hideTitle && <h2 className={compact ? `text-lg font-bold leading-tight ${t.title}` : `ck-page-title ${t.title}`}>{title}</h2>}
          <p className={`text-xs ${t.subtitle}`}>{rows.length}{activeFilters.length > 0 ? ` of ${allRows.length}` : ""} row{rows.length !== 1 ? "s" : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {filters?.map(f => (
            <Dropdown
              key={f.key}
              aria-label={f.label}
              value={filterValues[f.key] ?? ""}
              onChange={e => { setFilterValues(v => ({ ...v, [f.key]: e.target.value })); setSelected(new Set()); }}
              className={`${ctl} ${fit ? "max-w-[11rem]" : ""} pl-3 pr-8 rounded-lg border focus:outline-none transition-colors cursor-pointer ${t.search}`}
            >
              <option value="">{f.label}: All</option>
              {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Dropdown>
          ))}
          {activeFilters.length > 0 && (
            <button type="button" onClick={() => setFilterValues({})} className={`text-xs font-semibold underline ${t.subtitle}`}>
              Clear
            </button>
          )}
          <form onSubmit={e => { e.preventDefault(); load(search); }} className="relative">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 ${t.iconMuted}`} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search…"
              className={`pl-9 pr-3 ${ctl} w-44 sm:w-56 rounded-lg border focus:outline-none transition-colors ${t.search}`}
            />
          </form>
          <button
            onClick={() => load(search)}
            className={`p-2 rounded-lg border transition-colors ${t.refreshBtn}`}
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          {canCreate && (
            <button
              onClick={() => setCreating(true)}
              className={`flex items-center gap-1.5 font-bold px-4 ${ctl} rounded-lg transition-colors ${t.newBtn}`}
            >
              <Plus className="w-4 h-4" /> New
            </button>
          )}
        </div>
      </div>

      {selected.size > 0 && (
        <div className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${isDark ? "border-red-500/30 bg-red-500/10 text-stone-200" : "border-red-200 bg-red-50 text-stone-800"}`}>
          <span className="font-bold">{selected.size} selected</span>
          <button onClick={() => setBulkOpen(true)} className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition-colors">
            <Trash2 className="w-3.5 h-3.5" /> Delete selected
          </button>
          <button onClick={() => setSelected(new Set())} className={`text-xs font-semibold underline-offset-2 hover:underline ${t.iconMuted}`}>Clear</button>
        </div>
      )}

      {/* Table */}
      <div className={`rounded-xl sm:rounded-2xl border overflow-hidden ${t.table}`}>
        {/* Own scroll box sized to the screen, so the scrollbars stay in view
            instead of the admin scrolling the whole page to the last row. */}
        <div className={`${fit ? "overflow-y-auto overflow-x-hidden" : "overflow-auto"} max-h-[calc(100dvh-16rem)] min-h-[14rem]`}>
          <table className={`w-full ${fit ? "table-fixed" : ""} ${compact ? "text-xs" : "text-sm"}`}>
            <thead className={`sticky top-0 z-10 ${t.thead}`}>
              <tr>
                <th className={`${chk} w-8`}>
                  <input
                    type="checkbox"
                    aria-label="Select all rows"
                    checked={allSelected}
                    disabled={loading || selectable.length === 0}
                    onChange={toggleAll}
                    className="w-4 h-4 cursor-pointer accent-[#b04a15]"
                  />
                </th>
                {!fit && (
                <th className={`${pad} text-left font-bold text-2xs uppercase tracking-wider whitespace-nowrap ${t.theadTh}`}>
                  #
                </th>
                )}
                <th className={`${pad} ${fit ? "w-24" : ""} text-left font-bold text-2xs uppercase tracking-wider whitespace-nowrap ${t.theadTh}`}>
                  Code
                </th>
                {tableCols.map(c => (
                  <th key={c.key} className={`${pad} text-left align-bottom font-bold text-2xs uppercase tracking-wider ${fit ? "break-words" : "whitespace-nowrap"} ${t.theadTh}`}>
                    {c.label}
                  </th>
                ))}
                <th className={`${pad} ${fit ? "w-40" : ""} text-right font-bold text-2xs uppercase tracking-wider ${t.theadTh}`}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className={t.divider}>
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    {Array.from({ length: tableCols.length + 3 }).map((_, c) => (
                      <td key={c} className={pad}>
                        <div className={`h-3.5 rounded animate-pulse ${t.skeleton}`} />
                      </td>
                    ))}
                    <td className={pad}>
                      <div className={`h-3.5 w-16 rounded animate-pulse ml-auto ${t.skeleton}`} />
                    </td>
                  </tr>
                ))
              ) : loadFailed ? (
                <tr>
                  <td colSpan={tableCols.length + 4} className="px-4">
                    <SaLoadError what="these rows" onRetry={() => void load()} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={tableCols.length + 4} className={`px-4 py-10 sm:py-16 text-center text-sm ${t.empty}`}>
                    No rows found.
                  </td>
                </tr>
              ) : (
                rows.map((row, i) => (
                  <Fragment key={String(row.id)}>
                  <tr
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`sa-row-cascade transition-colors ${t.rowHover} ${onRowClick ? "cursor-pointer" : ""}`}
                    style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                  >
                    <td className={chk} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select row ${rowCode(entity, row.id)}`}
                        checked={selected.has(String(row.id))}
                        disabled={isSelf(row)}
                        title={isSelf(row) ? "Your own account cannot be bulk-deleted" : undefined}
                        onChange={() => toggle(String(row.id))}
                        className="w-4 h-4 cursor-pointer accent-[#b04a15] disabled:cursor-not-allowed disabled:opacity-30"
                      />
                    </td>
                    {!fit && <td className={`${pad} whitespace-nowrap tabular-nums ${t.cellId}`}>{i + 1}</td>}
                    <td className={`${pad} whitespace-nowrap font-mono text-xs ${t.cellId}`}>{rowCode(entity, row.id)}</td>
                    {tableCols.map(c => (
                      <td key={c.key} className={`${pad} ${fit ? "break-words align-top" : "whitespace-nowrap"} ${t.cell}`}>
                        {c.render
                          ? c.render(row)
                          : c.type === "boolean"
                          ? <span className={`text-xs font-bold ${row[c.key] ? "text-emerald-500" : t.iconMuted}`}>{fmt(row[c.key])}</span>
                          : fmt(row[c.key])}
                      </td>
                    ))}
                    <td className={pad} onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {hasHiddenCols && (
                          <button
                            onClick={() => toggleExpanded(String(row.id))}
                            aria-expanded={expanded.has(String(row.id))}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${t.refreshBtn}`}
                            title={expanded.has(String(row.id)) ? "Hide details" : "See all details"}
                          >
                            {expanded.has(String(row.id)) ? "Hide" : "View"}
                          </button>
                        )}
                        {onView && (
                          <button
                            onClick={() => onView(row)}
                            className={`p-1.5 rounded-lg transition-colors ${t.iconMuted} ${t.editHover}`}
                            title="View full profile"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => setEditRow(row)}
                          className={`p-1.5 rounded-lg transition-colors ${t.iconMuted} ${t.editHover}`}
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => { setDeleteRow(row); setDeleteBlockers(null); }}
                          className={`p-1.5 rounded-lg transition-colors ${t.iconMuted} ${t.deleteHover}`}
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expanded.has(String(row.id)) && (
                    // No divider above: the panel belongs to the row it opened from.
                    <tr className="!border-t-0">
                      <td colSpan={tableCols.length + 4} className="px-4 pb-3 pt-0">
                        <div className={`flex flex-wrap items-start gap-x-6 gap-y-2 rounded-lg px-4 py-2.5 ${isDark ? "bg-white/5" : "bg-stone-100/70"}`}>
                          <dl className="grid flex-1 grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                            {viewCols.map(c => (
                              <div key={c.key} className="min-w-0">
                                <dt className={`text-2xs font-semibold uppercase tracking-wider ${t.iconMuted}`}>{c.label}</dt>
                                <dd className={`mt-0.5 whitespace-pre-wrap break-words text-xs ${t.cell}`}>{c.render ? c.render(row) : fmt(row[c.key])}</dd>
                              </div>
                            ))}
                          </dl>
                          <button onClick={() => setEditRow(row)} className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${t.refreshBtn}`}>Edit</button>
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editRow && (
        <RowForm title={`Edit ${title} ${rowCode(entity, editRow.id)}`} columns={columns} initial={editRow} saving={saving} onClose={() => setEditRow(null)} onSave={handleSave} />
      )}
      {creating && (
        <RowForm title={`Create ${title}`} columns={createColumns ?? columns} initial={{}} saving={saving} onClose={() => setCreating(false)} onSave={handleCreate} />
      )}
      {bulkOpen && (
        <BulkDeleteConfirm
          count={selected.size}
          progress={bulkProgress}
          onCancel={() => setBulkOpen(false)}
          onDelete={handleBulkDelete}
        />
      )}
      {deleteRow && (
        <DeleteConfirm
          code={rowCode(entity, deleteRow.id)}
          deleting={saving}
          blockers={deleteBlockers}
          onCancel={() => { setDeleteRow(null); setDeleteBlockers(null); }}
          onConfirm={handleDelete}
          onCascade={handleCascadeDelete}
        />
      )}
    </div>
  );
}
