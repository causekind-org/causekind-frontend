"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, ExternalLink, FileText, Film, Image as ImageIcon, Loader2, X } from "lucide-react";
import {
  superAdminUserDetails,
  superAdminUserFiles,
  type SaDetailSection,
  type SaUserFile,
} from "@/lib/api";
import { serverDate } from "@/lib/serverTime";
import type { SaTheme } from "@/components/super-admin/saTheme";
import { SaLoadError } from "./SaLoadError";

function when(at: string | null) {
  return at ? serverDate(at).toLocaleString("en-GB") : "date unknown";
}

/**
 * Every file this user has anywhere on the site, grouped, with a viewer.
 * Product decision 2026-12-08: documents open directly for super admins.
 */
export function UserDocumentsTab({ userId, t }: { userId: number; t: SaTheme }) {
  const [files, setFiles] = useState<SaUserFile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [group, setGroup] = useState<string>("All");
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    setFiles(null);
    setFailed(false);
    superAdminUserFiles(userId)
      .then((f) => { if (live) setFiles(f); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [userId, reload]);

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    (files ?? []).forEach((f) => m.set(f.group, (m.get(f.group) ?? 0) + 1));
    return [...m.entries()];
  }, [files]);

  const shown = useMemo(
    () => (files ?? []).filter((f) => group === "All" || f.group === group),
    [files, group],
  );

  if (failed) return <SaLoadError what="this user's documents" onRetry={() => setReload((k) => k + 1)} />;
  if (!files) return <div className="flex justify-center py-16"><Loader2 className={`size-6 animate-spin ${t.dim}`} /></div>;
  if (files.length === 0) {
    return (
      <p className={`rounded-xl border p-8 text-center text-sm ${t.card} ${t.muted}`}>
        This user hasn&apos;t uploaded any documents, photos or videos yet.
      </p>
    );
  }

  const chip = (active: boolean) =>
    `rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${active ? t.chipActive : t.chipInactive}`;

  // Sections in the order the groups first appear, newest file first inside each.
  const sections = group === "All" ? groups.map(([g]) => g) : [group];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        <button className={chip(group === "All")} onClick={() => setGroup("All")}>All · {files.length}</button>
        {groups.map(([g, n]) => (
          <button key={g} className={chip(group === g)} onClick={() => setGroup(g)}>{g} · {n}</button>
        ))}
      </div>

      {sections.map((g) => (
        <section key={g} className={`rounded-xl border p-4 ${t.card}`}>
          <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>{g}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {shown.filter((f) => f.group === g).map((f) => {
              const idx = shown.indexOf(f);
              return <FileTile key={f.url + idx} f={f} t={t} onOpen={() => setOpen(idx)} />;
            })}
          </div>
        </section>
      ))}

      {open !== null && shown[open] && (
        <FileViewer
          files={shown}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

function FileTile({ f, t, onOpen }: { f: SaUserFile; t: SaTheme; onOpen: () => void }) {
  const Icon = f.kind === "video" ? Film : f.kind === "image" ? ImageIcon : FileText;
  const thumb = f.kind === "image" ? f.url : f.thumbUrl;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group overflow-hidden rounded-lg border text-left transition-shadow hover:shadow-md ${t.cardFlat}`}
      title="Open"
    >
      <div className="relative flex aspect-[4/3] items-center justify-center bg-black/5">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={thumb} alt={f.label} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <Icon className={`size-9 ${t.dim}`} />
        )}
        <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
          {f.kind}
        </span>
      </div>
      <div className="p-2">
        <p className={`truncate text-xs font-semibold ${t.heading}`}>{f.label.replace(/_/g, " ")}</p>
        {f.source && <p className={`truncate text-[11px] ${t.muted}`}>{f.source}</p>}
        <p className={`text-[10px] tabular-nums ${t.dim}`}>{when(f.at)}</p>
      </div>
    </button>
  );
}

function FileViewer({ files, index, onIndex, onClose }: {
  files: SaUserFile[]; index: number; onIndex: (i: number) => void; onClose: () => void;
}) {
  const f = files[index];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight" && index < files.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, files.length, onIndex, onClose]);

  const nav = "rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-30";
  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/85 p-4" onClick={onClose}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{f.label.replace(/_/g, " ")}</p>
          <p className="truncate text-xs opacity-75">{f.group}{f.source ? ` · ${f.source}` : ""} · {when(f.at)}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs opacity-75">{index + 1} / {files.length}</span>
          <button className={nav} disabled={index === 0} onClick={() => onIndex(index - 1)}>Prev</button>
          <button className={nav} disabled={index === files.length - 1} onClick={() => onIndex(index + 1)}>Next</button>
          <a className={`${nav} inline-flex items-center gap-1`} href={f.url} target="_blank" rel="noreferrer">
            <ExternalLink className="size-3.5" /> New tab
          </a>
          <a className={`${nav} inline-flex items-center gap-1`} href={f.url} download>
            <Download className="size-3.5" /> Download
          </a>
          <button className={nav} onClick={onClose} aria-label="Close"><X className="size-4" /></button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {f.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={f.url} alt={f.label} className="max-h-full max-w-full rounded-lg object-contain" />
        ) : f.kind === "video" ? (
          <video src={f.url} controls autoPlay className="max-h-full max-w-full rounded-lg" />
        ) : f.kind === "pdf" ? (
          <iframe src={f.url} title={f.label} className="h-full w-full max-w-5xl rounded-lg bg-white" />
        ) : (
          <a href={f.url} target="_blank" rel="noreferrer" className="rounded-lg bg-white px-4 py-3 text-sm font-semibold text-black">
            Open this file
          </a>
        )}
      </div>
    </div>
  );
}

/** Every stored detail, straight from the database, grouped by where it lives. */
export function UserDetailSections({ userId, t }: { userId: number; t: SaTheme }) {
  const [sections, setSections] = useState<SaDetailSection[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    superAdminUserDetails(userId)
      .then((s) => { if (live) setSections(s); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [userId]);

  if (failed) return <p className={`text-xs ${t.muted}`}>Couldn&apos;t load the stored details.</p>;
  if (!sections) return <div className="flex justify-center py-8"><Loader2 className={`size-5 animate-spin ${t.dim}`} /></div>;

  return (
    <>
      {sections.map((s) => (
        <section key={s.title} className={`rounded-xl border p-4 ${s.fields.length > 8 ? "md:col-span-2" : ""} ${t.card}`}>
          <h3 className={`mb-3 text-sm font-bold ${t.heading}`}>{s.title}</h3>
          <dl className={`grid gap-x-6 ${s.fields.length > 8 ? "md:grid-cols-2" : ""}`}>
            {s.fields.map((f) => (
              <div key={f.label} className={`flex justify-between gap-3 border-b py-1.5 ${t.cardFlat}`}>
                <dt className={`shrink-0 text-xs ${t.muted}`}>{f.label}</dt>
                <dd className={`break-words text-right text-xs font-semibold ${t.text}`}>{f.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
