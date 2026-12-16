"use client";

import { useCallback, useEffect, useState } from "react";
import { Bug, LayoutTemplate, Loader2, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import { readUrlParam, writeUrlParams } from "@/components/admin/adminUrlState";
import { adminApi, type AssessmentFilter, type ReportFilter } from "../api";
import { btnPrimary, btnSecondary, errorMessage } from "../format";
import type { CampaignRow, Dashboard, Mode, Options } from "../types";
import { AssessmentDrawer } from "./AssessmentDrawer";
import { AssessmentsTab } from "./AssessmentsTab";
import { NewAssessmentDialog, NewCampaignDialog } from "./CreateDialogs";
import { ReportsTab } from "./ReportsTab";

type View = "assessments" | "reports";

const MODE_ICON = { QA: Bug, UIUX: LayoutTemplate } as const;

function readMode(): Mode { return readUrlParam("waMode") === "uiux" ? "UIUX" : "QA"; }
function readView(): View { return readUrlParam("waView") === "reports" ? "reports" : "assessments"; }

/**
 * Website Assessment in the staff console: QA testing and UI/UX testing, each with its
 * assessments and its report-wise view. Mode, view and the open assessment live in the URL.
 */
export function WebsiteAssessmentPanel() {
  const [options, setOptions] = useState<Options | null>(null);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("QA");
  const [view, setView] = useState<View>("assessments");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [campaignsError, setCampaignsError] = useState<string | null>(null);
  const [aFilter, setAFilter] = useState<AssessmentFilter>({});
  const [rFilter, setRFilter] = useState<ReportFilter>({ groupBy: "area" });
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState<null | "assessment" | "campaign">(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setMode(readMode());
    setView(readView());
    const a = Number(readUrlParam("waAssessment"));
    if (Number.isInteger(a) && a > 0) setOpenId(a);
  }, []);

  const loadOptions = useCallback(() => {
    setOptionsError(null);
    adminApi.options().then(setOptions).catch(e => setOptionsError(errorMessage(e, "We couldn't load Website Assessment.")));
  }, []);
  useEffect(loadOptions, [loadOptions]);

  const loadDashboard = useCallback(() => {
    adminApi.dashboard(mode).then(setDashboard).catch(() => setDashboard(null));
  }, [mode]);
  const loadCampaigns = useCallback(() => {
    setCampaignsLoading(true);
    setCampaignsError(null);
    adminApi.campaigns(mode).then(setCampaigns)
      .catch(e => setCampaignsError(errorMessage(e, "We couldn't load the sign-up links.")))
      .finally(() => setCampaignsLoading(false));
  }, [mode]);
  useEffect(() => { setDashboard(null); setCampaigns([]); loadDashboard(); loadCampaigns(); }, [loadDashboard, loadCampaigns]);

  const pickMode = (m: Mode) => {
    if (m === mode) return;
    setMode(m);
    setAFilter({});
    setRFilter({ groupBy: "area" });
    writeUrlParams({ waMode: m === "UIUX" ? "uiux" : null });
  };
  const pickView = (v: View) => { setView(v); writeUrlParams({ waView: v === "reports" ? "reports" : null }); };
  const openAssessment = (id: number | null) => { setOpenId(id); writeUrlParams({ waAssessment: id ? String(id) : null }); };

  const refreshAll = () => {
    setRefreshing(true);
    loadDashboard();
    loadCampaigns();
    setRefreshKey(k => k + 1);
    setTimeout(() => setRefreshing(false), 400);
  };
  const changed = () => { loadDashboard(); setRefreshKey(k => k + 1); };

  if (optionsError) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {optionsError} <button type="button" className="ms-1 font-semibold underline" onClick={loadOptions}>Try again</button>
      </div>
    );
  }
  if (!options) return <div className="flex items-center gap-2 py-16 text-sm text-stone-500"><Loader2 className="size-4 animate-spin" aria-hidden />Loading Website Assessment…</div>;

  const m = options.modes.find(x => x.value === mode)!;
  const defaultUrl = typeof window !== "undefined" ? `${window.location.origin}/` : "";
  const reportTab = mode === "QA" ? "Bug-wise report" : "Issue-wise report";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 rounded-xl border border-stone-200 bg-white p-1" role="group" aria-label="Testing type">
        {options.modes.map(x => {
          const Icon = MODE_ICON[x.value];
          const active = x.value === mode;
          return (
            <button key={x.value} type="button" aria-pressed={active} onClick={() => pickMode(x.value)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors sm:flex-none ${active ? "bg-[#17141f] text-white" : "text-stone-700 hover:bg-stone-100"}`}>
              <Icon className="size-4" aria-hidden />{x.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-[-0.01em] text-stone-900">{m.label} assessments</h2>
          <p className="mt-0.5 text-sm text-stone-600">{mode === "QA"
            ? "Candidates test the live website and file one report per bug, with a screenshot and steps to reproduce."
            : "Candidates use the website as a real visitor would and file one report per usability, design or content issue."}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button type="button" className={btnSecondary} onClick={refreshAll} disabled={refreshing}><RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden />Refresh</button>
          <button type="button" className={btnPrimary} onClick={() => setCreating("assessment")}><Plus className="size-4" aria-hidden />New assessment</button>
        </div>
      </div>

      {!options.configured && (
        <p role="note" className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Candidate links are switched off on this server: the link secret is not set. Ask the person who deploys the backend to set WEBSITE_ASSESSMENT_LINK_SECRET.
        </p>
      )}

      <div className="flex gap-4 border-b border-stone-300" role="group" aria-label="View">
        {([["assessments", "Assessments"], ["reports", reportTab]] as const).map(([v, label]) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => pickView(v)}
            className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold transition-colors ${view === v ? "border-[#c45520] text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800"}`}>
            {label}
          </button>
        ))}
      </div>

      {view === "assessments" ? (
        <AssessmentsTab mode={mode} options={options} dashboard={dashboard} campaigns={campaigns} campaignsLoading={campaignsLoading}
          campaignsError={campaignsError} reloadCampaigns={loadCampaigns} reloadDashboard={loadDashboard} onOpen={openAssessment}
          onNewCampaign={() => setCreating("campaign")} refreshKey={refreshKey} filter={aFilter} setFilter={setAFilter} />
      ) : (
        <ReportsTab mode={mode} options={options} filter={rFilter} setFilter={setRFilter} refreshKey={refreshKey} onChanged={loadDashboard} />
      )}

      <AssessmentDrawer id={openId} options={options} onClose={() => openAssessment(null)} onChanged={changed} />
      <NewAssessmentDialog open={creating === "assessment"} mode={mode} options={options} defaultUrl={defaultUrl}
        onClose={() => setCreating(null)} onCreated={changed} />
      <NewCampaignDialog open={creating === "campaign"} mode={mode} options={options} defaultUrl={defaultUrl}
        onClose={() => setCreating(null)} onCreated={() => { setCreating(null); loadCampaigns(); loadDashboard(); }} />
    </div>
  );
}
