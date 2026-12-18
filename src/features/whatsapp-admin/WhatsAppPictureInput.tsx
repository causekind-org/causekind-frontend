"use client";

import { useRef } from "react";
import { FileText, Film, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Picking one picture, video or PDF: a clear box with a Choose button, the file name, a preview (pictures only) and Remove. */
export function WhatsAppPictureInput({ label, hint, accept = "image/jpeg,image/png,video/mp4,application/pdf", uploaded, previewUrl, fileName, busy, disabled, onPick, onClear }: {
  label: string; hint: string;
  /** What the file chooser offers. */
  accept?: string;
  /** True once the picture is stored on the server. */
  uploaded: boolean; previewUrl: string | null; fileName: string | null;
  busy: boolean; disabled?: boolean;
  onPick: (file: File) => void; onClear: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className={`flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3 ${disabled ? "opacity-50" : "bg-background"}`}>
        <input ref={ref} type="file" accept={accept} className="hidden" disabled={busy || disabled}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
        {uploaded && previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt="Chosen file" className="size-16 rounded-md border object-cover" />
        ) : (
          <span className="grid size-16 place-items-center rounded-md bg-muted text-muted-foreground">
            {uploaded && /\.mp4$/i.test(fileName ?? "") ? <Film className="size-6" /> : uploaded && /\.pdf$/i.test(fileName ?? "") ? <FileText className="size-6" /> : <ImagePlus className="size-6" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{busy ? "Uploading…" : uploaded ? (fileName ?? "File chosen") : "Nothing chosen"}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy || disabled} onClick={() => ref.current?.click()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />} {uploaded ? "Change" : "Choose file"}
          </Button>
          {uploaded && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onClear}><X className="size-4" /> Remove</Button>}
        </div>
      </div>
    </div>
  );
}
