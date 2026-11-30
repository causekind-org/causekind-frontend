"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { superAdminMoney, type SaMoneyKind, type SaMoneyRow, type SaPaymentStatus } from "@/lib/api";
import { saTheme } from "@/components/super-admin/saTheme";
import { Card, ErrorLine, Pill, Spinner, Stat, errorText, inr } from "./fundraisers/shared";
import { AdCell, DonorCell, KINDS, NO_AD, PaymentDetailCard, dayOf, donorType, paymentState, platformOf, when } from "./payments";

const SIZE = 50;

const PAN = {
  given: (r: SaMoneyRow) => r.hasPan === true,
  missing: (r: SaMoneyRow) => r.hasPan !== true,
  "80g-missing": (r: SaMoneyRow) => r.wants80g === true && r.hasPan !== true,
};

const STATUSES: { value: SaPaymentStatus; label: string }[] = [
  { value: "COMPLETED", label: "Paid" },
  { value: "FAILED", label: "Failed" },
  { value: "INITIATED", label: "Not completed" },
];

/** Every payment attempt, paid or not. `records` is the raw table, for editing or deleting a row. */
export function DonationsPanel({ isDark, onOpenProfile, records }: { isDark: boolean; onOpenProfile?: (userId: number) => void; records?: ReactNode }) {
  const t = saTheme(isDark);
  const [rows, setRows] = useState<SaMoneyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaPaymentStatus | "">("");
  const [mode, setMode] = useState("");
  const [kind, setKind] = useState<SaMoneyKind | "">("");
  const [platform, setPlatform] = useState("");
  const [pan, setPan] = useState<keyof typeof PAN | "">("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [shown, setShown] = useState(SIZE);
  const [open, setOpen] = useState<SaMoneyRow | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    setError(null);
    setRows(null);
    superAdminMoney.transactions().then(setRows).catch((e) => setError(errorText(e, "We couldn't load the donations.")));
  }, []);
  useEffect(() => { if (!editing) load(); }, [load, editing]);
  useEffect(() => { setShown(SIZE); }, [status, mode, kind, platform, pan, q, from, to]);
  const close = useCallback(() => setOpen(null), []);

  const platforms = useMemo(() => Array.from(new Set((rows ?? []).map(platformOf).filter((x): x is string => !!x))).sort(), [rows]);

  // Everything but the status filter, so the three totals stay comparable while one status is picked.
  const matched = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      const day = dayOf(r.at);
      return (!mode || r.donorMode === mode) && (!kind || r.kind === kind)
        && (!platform || (platformOf(r) ?? NO_AD) === platform)
        && (!pan || PAN[pan](r))
        && (!from || day >= from) && (!to || day <= to)
        && (!needle || `${r.donorName ?? ""} ${r.donorEmail ?? ""} ${r.donorPhone ?? ""} ${r.towards ?? ""} ${r.paymentId ?? ""} ${r.adSource ?? ""} ${r.adCampaign ?? ""} ${r.adContent ?? ""}`.toLowerCase().includes(needle));
    });
  }, [rows, mode, kind, platform, pan, q, from, to]);
  const filtered = status ? matched.filter((r) => r.status === status) : matched;

  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <button type="button" className={`min-h-9 self-start rounded-lg border px-3 text-[13px] ${t.btn}`} onClick={() => setEditing(false)}>Back to all donations</button>
        {records}
      </div>
    );
  }
  if (error) return <ErrorLine message={error} onRetry={load} />;
  if (!rows) return <Spinner t={t} />;

  const sel = `min-h-9 rounded-lg border px-2 text-[13px] ${t.input}`;
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className={`ck-page-title ${t.heading}`}>Donations</h1>
          <p className={`mt-1 text-sm ${t.muted}`}>Every payment: paid, failed and not completed. Select a row for all its details.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={`min-h-9 rounded-lg border px-3 text-[13px] ${t.btn}`} onClick={load}>Refresh</button>
          {records && <button type="button" className={`min-h-9 rounded-lg border px-3 text-[13px] ${t.btn}`} onClick={() => setEditing(true)}>Edit records</button>}
        </div>
      </header>

      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-3" aria-label="Donation totals">
        {STATUSES.map((s) => {
          const own = matched.filter((r) => r.status === s.value);
          return <Stat key={s.value} t={t} label={s.label} value={own.length}
            sub={inr(own.reduce((sum, r) => sum + Math.round(Number(r.paid) * 100), 0) / 100)} />;
        })}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Status" className={sel} value={status} onChange={(e) => setStatus(e.target.value as SaPaymentStatus | "")}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select aria-label="Donor type" className={sel} value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">Guests and logged in</option>
          <option value="GUEST">Guest</option>
          <option value="LOGGED_IN">Logged in</option>
        </select>
        <select aria-label="Source" className={sel} value={kind} onChange={(e) => setKind(e.target.value as SaMoneyKind | "")}>
          <option value="">All sources</option>
          {Object.entries(KINDS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select aria-label="Ad platform" className={sel} value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">All ad platforms</option>
          {platforms.map((p) => <option key={p} value={p}>{p}</option>)}
          <option value={NO_AD}>{NO_AD}</option>
        </select>
        <select aria-label="PAN" className={sel} value={pan} onChange={(e) => setPan(e.target.value as keyof typeof PAN | "")}>
          <option value="">PAN: All</option>
          <option value="given">PAN given</option>
          <option value="missing">PAN not given</option>
          <option value="80g-missing">Wants 80G, no PAN</option>
        </select>
        <input aria-label="From date" type="date" className={sel} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input aria-label="To date" type="date" className={sel} value={to} onChange={(e) => setTo(e.target.value)} />
        <input aria-label="Search donations" placeholder="Donor, email, phone, campaign or ad" className={`${sel} min-w-0 flex-1 sm:max-w-[280px]`} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Card t={t} className="overflow-x-auto">
        <table className={`w-full min-w-[920px] text-left text-[13px] ${t.text}`}>
          <thead className={`border-b ${t.tableHead}`}>
            <tr>{["Date", "Donor", "Towards", "Donor type", "Ad / platform", "Amount", "Status"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className={`divide-y ${t.divide}`}>
            {filtered.slice(0, shown).map((r) => {
              const s = paymentState(r);
              return (
                <tr key={r.id} className={`cursor-pointer ${t.rowHover}`} onClick={() => setOpen(r)}>
                  <td className="px-3 py-2.5">{when(r.at)}</td>
                  <td className="px-3 py-2.5"><DonorCell row={r} t={t} onOpen={() => setOpen(r)} /></td>
                  <td className="px-3 py-2.5"><div className="font-semibold">{r.towards ?? "—"}</div><div className={t.muted}>{KINDS[r.kind]}</div></td>
                  <td className="whitespace-nowrap px-3 py-2.5">{donorType(r)}</td>
                  <td className="max-w-[220px] px-3 py-2.5"><AdCell row={r} t={t} /></td>
                  <td className="px-3 py-2.5 font-semibold tabular-nums">{inr(r.paid)}</td>
                  <td className="px-3 py-2.5"><Pill tone={s.tone}>{s.label}</Pill><div className={`mt-0.5 ${t.muted}`}>{s.stage}</div></td>
                </tr>
              );
            })}
            {filtered.length === 0 && <tr><td colSpan={7} className={`px-3 py-8 text-center ${t.muted}`}>No donations match these filters.</td></tr>}
          </tbody>
        </table>
      </Card>
      {filtered.length > shown && <button type="button" className={`min-h-9 self-center rounded-lg border px-3 text-[13px] ${t.btn}`} onClick={() => setShown(shown + SIZE)}>Show more</button>}
      {open && <PaymentDetailCard row={open} t={t} onClose={close} onOpenProfile={onOpenProfile && ((id) => { setOpen(null); onOpenProfile(id); })} />}
    </div>
  );
}
