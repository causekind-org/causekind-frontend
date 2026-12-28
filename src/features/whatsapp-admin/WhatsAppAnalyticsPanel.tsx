"use client";

import { useEffect, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { waAnalytics, type WhatsAppAnalytics } from "@/lib/api";
import { GlassCard } from "@/components/staff/primitives";
import { WhatsAppSelect, WhatsAppTable } from "./WhatsAppAdminBits";

const nf = new Intl.NumberFormat("en-IN");
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Today in India as yyyy-mm-dd, moved by some days. */
function indiaDay(shift = 0) {
  return new Date(Date.now() + shift * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
function daysBetween(from: string, to: string) {
  const out: string[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

type Key = "total" | "marketing" | "utility" | "authentication" | "service" | "other";
type Series = { key: string; label: string; color: string };
const TOTAL: Series = { key: "total", label: "Total", color: "#3a2a30" };
/** One fixed colour per category, the same in every graph (checked for colour-blind readers). */
const CATEGORIES: (Series & { key: Key })[] = [
  { key: "marketing", label: "Marketing", color: "#8a4bbf" },
  { key: "utility", label: "Utility", color: "#2a78d6" },
  { key: "authentication", label: "Authentication", color: "#0d8a72" },
  { key: "service", label: "Service", color: "#c4551b" },
];
const OTHER: Series & { key: Key } = { key: "other", label: "Other", color: "#6b5a62" };
const keyOf = (category: string): Key =>
  category === "MARKETING" || category === "MARKETING_LITE" ? "marketing" : category === "UTILITY" ? "utility"
    : category === "AUTHENTICATION" ? "authentication" : category === "SERVICE" ? "service" : "other";

type Sums = Record<Key, number>;
const zero = (): Sums => ({ total: 0, marketing: 0, utility: 0, authentication: 0, service: 0, other: 0 });
type DayRow = { date: string; label: string; delivered: Sums; free: Sums; paid: Sums; cost: Sums };

/** Meta leaves out quiet days; every chosen day gets a row, so a gap reads as 0. */
export function whatsAppAnalyticsDays(a: WhatsAppAnalytics): DayRow[] {
  const rows = new Map(daysBetween(a.from, a.to).map((date) =>
    [date, { date, label: dayLabel(date), delivered: zero(), free: zero(), paid: zero(), cost: zero() }]));
  for (const p of a.priced) {
    const row = rows.get(p.date);
    if (!row) continue;
    const free = p.freeService + p.freeEntry;
    for (const k of [keyOf(p.category), "total"] as Key[]) {
      row.delivered[k] += free + p.paid;
      row.free[k] += free;
      row.paid[k] += p.paid;
      row.cost[k] += p.cost;
    }
  }
  return [...rows.values()];
}

function Graph({ title, note, rows, series, format, percent = false }: {
  title: string; note?: string; rows: Record<string, string | number | null>[]; series: Series[]; format: (v: number) => string; percent?: boolean;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  return (
    <GlassCard solid>
      <h3 className="font-semibold">{title}</h3>
      {note && <p className="text-xs text-[color:var(--st-text-2)]">{note}</p>}
      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Lines in ${title}`}>
          {series.map((s) => {
            const on = !hidden.includes(s.key);
            return (
              <button key={s.key} type="button" aria-pressed={on} onClick={() => setHidden(on ? [...hidden, s.key] : hidden.filter((h) => h !== s.key))}
                className={`inline-flex min-h-7 items-center gap-1.5 rounded-full border border-[color:var(--wa-line)] px-2.5 text-xs ${on ? "" : "text-[color:var(--st-text-2)] line-through opacity-60"}`}>
                <span className="h-0.5 w-4 rounded" style={{ background: s.color }} aria-hidden /> {s.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-3 h-56" role="img" aria-label={`${title}, per day`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#f3e3ea" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "#6b5a62", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis allowDecimals={format !== whole} domain={percent ? [0, 100] : [0, "auto"]} tickFormatter={format} tick={{ fill: "#6b5a62", fontSize: 11 }}
              tickLine={false} axisLine={false} width={56} />
            <Tooltip formatter={(v: number, name: string) => [format(v), name]} contentStyle={{ borderRadius: 8, border: "1px solid #f8d7e3", fontSize: 12, color: "#3a2a30" }}
              itemStyle={{ color: "#3a2a30" }} />
            {series.filter((s) => !hidden.includes(s.key)).map((s) => (
              <Line key={s.key} type="linear" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} connectNulls
                dot={rows.length <= 10 ? { r: 3, fill: s.color, strokeWidth: 0 } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </GlassCard>
  );
}
const whole = (v: number) => nf.format(v);

function SummaryCard({ title, value, lines }: { title: string; value?: string; lines: [string, string, string?][] }) {
  return (
    <GlassCard solid>
      <div className="flex items-baseline justify-between gap-3 border-b border-[color:var(--wa-line)] pb-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {value !== undefined && <span className="text-lg font-bold tabular-nums">{value}</span>}
      </div>
      <dl className="mt-2 space-y-1.5 text-[13px]">
        {lines.map(([label, v, color]) => (
          <div key={label} className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2 text-[color:var(--st-text-2)]">
              {color && <span className="h-0.5 w-3 shrink-0 rounded" style={{ background: color }} aria-hidden />}{label}
            </dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}

function Pricing({ data }: { data: WhatsAppAnalytics }) {
  const days = useMemo(() => whatsAppAnalyticsDays(data), [data]);
  const sum = (part: "delivered" | "free" | "paid" | "cost") => days.reduce((all, d) => {
    for (const k of Object.keys(all) as Key[]) all[k] += d[part][k];
    return all;
  }, zero());
  const delivered = sum("delivered"), free = sum("free"), paid = sum("paid"), cost = sum("cost");
  const traffic = data.traffic.reduce((t, d) => ({ sent: t.sent + d.sent, delivered: t.delivered + d.delivered, received: t.received + d.received }),
    { sent: 0, delivered: 0, received: 0 });
  const categories = delivered.other > 0 ? [...CATEGORIES, OTHER] : CATEGORIES;
  const lines = (s: Sums, f: (v: number) => string) => categories.map((c): [string, string, string] => [c.label, f(s[c.key]), c.color]);
  const graph = (part: "delivered" | "free" | "paid" | "cost") => days.map((d) => ({ label: d.label, ...d[part] }));
  const all = [TOTAL, ...categories];
  const used = data.freeUsed ?? 0;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[color:var(--st-text-2)]">
        Meta says these numbers are approximate and can differ a little from the invoice. Updated {new Date(data.asOf).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}; Meta is asked again after 15 minutes.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <SummaryCard title="All messages" lines={[["Messages sent", whole(traffic.sent)], ["Messages delivered", whole(traffic.delivered)], ["Messages received", whole(traffic.received)]]} />
        <SummaryCard title="Messages delivered" value={whole(delivered.total)} lines={lines(delivered, whole)} />
        <SummaryCard title="Free messages delivered" value={whole(free.total)} lines={[
          ["Free customer service", whole(data.priced.reduce((n, p) => n + p.freeService, 0))],
          ["Free entry point (ads)", whole(data.priced.reduce((n, p) => n + p.freeEntry, 0))]]} />
        <SummaryCard title="Paid messages delivered" value={whole(paid.total)} lines={lines(paid, whole)} />
        <SummaryCard title="Approximate total charges" value={rupees(cost.total)} lines={lines(cost, rupees)} />
        {data.freeUsed != null && (
          <GlassCard solid>
            <h3 className="border-b border-[color:var(--wa-line)] pb-2 text-sm font-semibold">Free chat replies this month</h3>
            <p className="mt-3 text-lg font-bold tabular-nums">{whole(used)} <span className="text-sm font-normal text-[color:var(--st-text-2)]">of {whole(data.freeLimit)} used</span></p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--wa-picked)]" role="progressbar" aria-label="Free chat replies used" aria-valuenow={Math.min(used, data.freeLimit)} aria-valuemin={0} aria-valuemax={data.freeLimit}>
              <div className="h-full rounded-full bg-[color:var(--wa-accent)]" style={{ width: `${Math.min(100, (used / data.freeLimit) * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-[color:var(--st-text-2)]">Each number gets {whole(data.freeLimit)} free replies a month. After that, each reply is charged.</p>
          </GlassCard>
        )}
      </div>
      <Graph title="Messages delivered" rows={graph("delivered")} series={all} format={whole} />
      <Graph title="Free messages delivered" rows={graph("free")} series={[TOTAL]} format={whole} />
      <Graph title="Paid messages delivered" rows={graph("paid")} series={all} format={whole} />
      <Graph title="Approximate total charges" rows={graph("cost")} series={all} format={rupees} />
      <details>
        <summary className="cursor-pointer text-sm font-semibold">Show the same numbers as a table</summary>
        <div className="mt-3">
          <WhatsAppTable head={["Day", "Delivered", "Free", "Paid", ...categories.map((c) => c.label), "Charges"]} empty={false}>
            {[...days].reverse().map((d) => (
              <tr key={d.date} className="border-t tabular-nums">
                <td className="px-3 py-2 whitespace-nowrap">{d.label}</td>
                {[d.delivered.total, d.free.total, d.paid.total, ...categories.map((c) => d.delivered[c.key])].map((v, i) => <td key={i} className="px-3 py-2">{whole(v)}</td>)}
                <td className="px-3 py-2">{rupees(d.cost.total)}</td>
              </tr>
            ))}
          </WhatsAppTable>
        </div>
      </details>
    </div>
  );
}

function Performance({ data }: { data: WhatsAppAnalytics }) {
  const [name, setName] = useState("");
  const names = [...new Set(data.templates.map((t) => t.name))].sort();
  const chosen = names.includes(name) ? name : "";
  const mine = data.templates.filter((t) => !chosen || t.name === chosen);
  const add = (list: WhatsAppAnalytics["templates"]) => list.reduce((s, t) => ({ delivered: s.delivered + t.delivered, read: s.read + t.read }), { delivered: 0, read: 0 });
  const rate = (s: { delivered: number; read: number }) => (s.delivered ? Math.round((s.read / s.delivered) * 100) : null);
  const total = add(mine);
  const rows = daysBetween(data.from, data.to).map((date) => {
    const s = add(mine.filter((t) => t.date === date));
    return { label: dayLabel(date), delivered: s.delivered, rate: rate(s) };
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <WhatsAppSelect label="Template" value={chosen} onChange={setName} options={[["", "All templates"], ...names.map((n): [string, string] => [n, n])]} />
        <p className="text-xs text-[color:var(--st-text-2)]">From our own records. People who turned off blue ticks are not counted as read.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SummaryCard title="Templates delivered" value={whole(total.delivered)} lines={[["Opened by the person", whole(total.read)]]} />
        <SummaryCard title="Read rate" value={rate(total) == null ? "—" : `${rate(total)}%`} lines={[["Read out of delivered", `${whole(total.read)} of ${whole(total.delivered)}`]]} />
      </div>
      <Graph title="Read rate" note="Days without a template are left out. New messages can still be opened later." rows={rows} percent
        series={[{ key: "rate", label: "Read rate", color: "#b8325f" }]} format={(v) => `${v}%`} />
      <Graph title="Templates delivered" rows={rows} series={[{ key: "delivered", label: "Delivered", color: "#b8325f" }]} format={whole} />
      <WhatsAppTable head={["Template", "Delivered", "Read", "Read rate"]} empty={names.length === 0}>
        {names.map((n) => {
          const s = add(data.templates.filter((t) => t.name === n));
          return (
            <tr key={n} className="border-t tabular-nums">
              <td className="px-3 py-2.5 font-mono text-xs">{n}</td><td className="px-3 py-2.5">{whole(s.delivered)}</td>
              <td className="px-3 py-2.5">{whole(s.read)}</td><td className="px-3 py-2.5">{rate(s)}%</td>
            </tr>
          );
        })}
      </WhatsAppTable>
    </div>
  );
}

const RANGES: [string, string][] = [["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["month", "This month"], ["own", "Choose dates"]];
function rangeOf(id: string) {
  const to = indiaDay();
  return { from: id === "month" ? `${to.slice(0, 8)}01` : indiaDay(1 - Number(id)), to };
}
const field = "h-9 rounded-lg border border-[color:var(--wa-line)] bg-white px-2 text-sm";

/** WhatsApp Manager's Insights inside our Reports tab: message pricing and template performance (owner, 2026-12-26). */
export function WhatsAppAnalyticsPanel() {
  const [view, setView] = useState<"pricing" | "performance">("pricing");
  const [range, setRange] = useState("7");
  const [dates, setDates] = useState(() => rangeOf("7"));
  const [answer, setAnswer] = useState<{ key: string; data?: WhatsAppAnalytics; error?: string } | null>(null);
  const key = `${dates.from}/${dates.to}`;
  const valid = !!dates.from && !!dates.to && dates.from <= dates.to;

  useEffect(() => {
    if (!valid) return;
    let gone = false;
    waAnalytics(dates.from, dates.to)
      .then((data) => { if (!gone) setAnswer({ key, data }); })
      .catch((e) => { if (!gone) setAnswer({ key, error: e instanceof Error ? e.message : "Could not load the numbers." }); });
    return () => { gone = true; };
  }, [dates, key, valid]);

  const now = answer?.key === key ? answer : null;
  return (
    <section className="space-y-4" aria-label="WhatsApp insights">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-[color:var(--wa-picked)] p-1" role="group" aria-label="Report">
          {([["pricing", "Message pricing"], ["performance", "Performance overview"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
              className={`min-h-8 rounded-lg px-3 text-[13px] font-semibold ${view === id ? "bg-white text-[color:var(--wa-ink)] shadow-sm" : "text-[color:var(--st-text-2)]"}`}>{label}</button>
          ))}
        </div>
        <WhatsAppSelect label="Dates" value={range} onChange={(v) => { setRange(v); if (v !== "own") setDates(rangeOf(v)); }} options={RANGES} />
        {range === "own" ? (
          <span className="flex items-center gap-2 text-sm">
            <input type="date" aria-label="From" className={field} min={indiaDay(-365)} max={indiaDay()} value={dates.from} onChange={(e) => setDates({ ...dates, from: e.target.value })} />
            to
            <input type="date" aria-label="To" className={field} min={indiaDay(-365)} max={indiaDay()} value={dates.to} onChange={(e) => setDates({ ...dates, to: e.target.value })} />
          </span>
        ) : <span className="text-sm text-[color:var(--st-text-2)]">{dayLabel(dates.from)} to {dayLabel(dates.to)}</span>}
      </div>
      {!valid ? <p className="text-sm text-red-700">Choose a start date that is before the end date.</p>
        : !now ? <p className="text-sm text-[color:var(--st-text-2)]">Loading Meta&apos;s numbers…</p>
        : now.error || !now.data ? <p className="text-sm text-red-700">{now.error}</p>
        : view === "performance" ? <Performance data={now.data} />
        : now.data.problem ? <p role="alert" className="rounded-lg bg-[color:var(--wa-picked)] p-3 text-sm">{now.data.problem}</p>
        : <Pricing data={now.data} />}
    </section>
  );
}
