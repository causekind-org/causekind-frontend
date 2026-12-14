"use client";

import { useEffect, useState } from "react";
import { monthlyGifts, type MonthlyGiftAdminRow } from "@/lib/api";
import { saTheme } from "@/components/super-admin/saTheme";
import { Chip, inr, shortDate } from "./fundraisers/shared";

const FILTERS = [
  { value: "", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "PAUSED", label: "Paused" },
  { value: "CREATED", label: "Waiting for approval" },
  { value: "CANCELLED", label: "Stopped" },
  { value: "COMPLETED", label: "Finished" },
];

/** Every monthly autopay gift (Super Admin). */
export function MonthlyGiftsPanel({ isDark }: { isDark: boolean }) {
  const t = saTheme(isDark);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ content: MonthlyGiftAdminRow[]; totalElements: number } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setData(null); setError(false);
    monthlyGifts.adminList(status, page).then(setData).catch(() => setError(true));
  }, [status, page]);

  const monthlyTotal = (data?.content ?? []).filter((r) => r.status === "ACTIVE").reduce((s, r) => s + Number(r.amount), 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => <Chip key={f.value} t={t} active={status === f.value} onClick={() => { setStatus(f.value); setPage(0); }}>{f.label}</Chip>)}
      </div>
      {error && <p className="text-red-500">Could not load monthly gifts.</p>}
      {!data && !error && <p className={t.muted}>Loading…</p>}
      {data && (
        <>
          <p className={t.muted}>{data.totalElements} gift(s). Active on this page: {inr(monthlyTotal)} a month.</p>
          <div className={`overflow-x-auto rounded-2xl border ${t.card}`}>
            <table className="w-full text-sm">
              <thead className={`border-b ${t.tableHead}`}>
                <tr className={`text-left ${t.muted}`}>
                  {["Donor", "Campaign", "Monthly", "Status", "Times", "Given", "Started", "Razorpay"].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className={`divide-y ${t.divide}`}>
                {data.content.map((r) => (
                  <tr key={r.id} className={`${t.text} ${t.rowHover}`}>
                    <td className="px-4 py-3"><div className="font-medium">{r.donor}{r.guest && <span className={`ml-2 text-xs ${t.dim}`}>guest</span>}</div><div className={`text-xs ${t.dim}`}>{r.email}</div></td>
                    <td className="px-4 py-3">{r.campaignTitle}</td>
                    <td className="px-4 py-3 font-semibold">{inr(r.amount)}</td>
                    <td className="px-4 py-3">{FILTERS.find((f) => f.value === r.status)?.label ?? r.status}</td>
                    <td className="px-4 py-3">{r.chargesCount}</td>
                    <td className="px-4 py-3">{inr(r.totalGiven)}</td>
                    <td className="px-4 py-3">{shortDate(r.createdAt)}</td>
                    <td className={`px-4 py-3 font-mono text-xs ${t.dim}`}>{r.subscriptionId ?? "—"}</td>
                  </tr>
                ))}
                {data.content.length === 0 && <tr><td colSpan={8} className={`px-4 py-8 text-center ${t.muted}`}>No monthly gifts yet.</td></tr>}
              </tbody>
            </table>
          </div>
          {data.totalElements > 50 && (
            <div className="flex gap-3">
              <Chip t={t} active={false} onClick={() => setPage(Math.max(0, page - 1))}>Previous</Chip>
              <Chip t={t} active={false} onClick={() => setPage(page + 1)}>Next</Chip>
            </div>
          )}
        </>
      )}
    </div>
  );
}
