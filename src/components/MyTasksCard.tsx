"use client";

import { serverDate } from "@/lib/serverTime";
import { useEffect, useRef, useState } from "react";
import { myTasks, respondToTask, uploadTaskAttachment, type MyTask } from "@/lib/api";
import { compressDisplayPhoto } from "@/lib/imageCompression";
import { CameraCaptureDialog } from "@/components/CameraCaptureDialog";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, ClipboardList, AlertTriangle, Check, Camera, Upload } from "lucide-react";

import { UiText, useUiText } from "@/components/UiText";
import { useTranslations } from "next-intl";
/**
 * "We need something from you" — the user's side of an information request.
 *
 * <p>Renders nothing at all when there is nothing outstanding, so it can sit
 * unconditionally on the dashboard without adding an empty card to the common
 * case.
 *
 * <p>Unlike the console panels this uses the app's own shadcn components, because
 * it lives in the user-facing app where those resolve correctly. Only the Super
 * Admin console rolls its own theme.
 */
export function MyTasksCard() {
  const ui = useUiText();
  const dt = useTranslations("dashFlow");
  const [tasks, setTasks] = useState<MyTask[] | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    myTasks()
      .then(setTasks)
      // Silent: this is a supplementary card, and a toast about a panel the user
      // did not ask for is noise on a page that has its own job.
      .catch(() => setTasks([]))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !tasks || tasks.length === 0) return null;

  return (
    <section className="rounded-xl border border-amber-300/60 bg-amber-50/60 p-4 dark:border-amber-500/30 dark:bg-amber-500/[0.06]">
      <header className="mb-3 flex items-center gap-2">
        <ClipboardList className="size-4 text-amber-700 dark:text-amber-400" />
        <h2 className="text-sm font-semibold">
          <UiText>We need something from you</UiText>
          <span className="ml-1.5 font-normal text-muted-foreground">
            ({dt("taskRequests", { count: tasks.length })})
          </span>
        </h2>
      </header>

      <div className="space-y-3">
        {tasks.map((task) => (
          <TaskItem
            key={task.requestId}
            task={task}
            onDone={(updated) =>
              setTasks((prev) =>
                (prev ?? [])
                  .map((t) => (t.requestId === updated.requestId ? updated : t))
                  // A fully answered request drops out of the list; it is no
                  // longer something the user has to do.
                  .filter((t) => t.status !== "ANSWERED")
              )
            }
          />
        ))}
      </div>
    </section>
  );
}

function TaskItem({ task, onDone }: { task: MyTask; onDone: (t: MyTask) => void }) {
  const ui = useUiText();
  const dt = useTranslations("dashFlow");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  const unanswered = task.items.filter((i) => !i.answered);
  const requiredLeft = unanswered.filter((i) => i.required).length;

  async function submit() {
    const filled = Object.fromEntries(
      Object.entries(answers).filter(([, v]) => v.trim().length > 0)
    );
    if (Object.keys(filled).length === 0) {
      toast.error(ui("Fill in at least one answer first."));
      return;
    }
    setSaving(true);
    try {
      // Partial answers are kept, so a long request can be finished later
      // rather than lost by submitting early.
      const updated = await respondToTask(
        task.requestId,
        Object.fromEntries(Object.entries(filled).map(([k, v]) => [Number(k), v]))
      );
      onDone(updated);
      toast.success(
        updated.status === "ANSWERED" ? ui("Thanks — that's everything we needed.") : ui("Saved.")
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : ui("Couldn't save that."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm">{task.instructions}</p>
        {task.overdue && (
          <Badge variant="destructive" className="gap-1 text-[10px]">
            <AlertTriangle className="size-3" /> <UiText>Overdue</UiText>
          </Badge>
        )}
      </div>

      {task.dueAt && !task.overdue && (
        <p className="mt-1 text-xs text-muted-foreground">
          {dt("replyBy", { date: serverDate(task.dueAt).toLocaleDateString("en-GB") })}
        </p>
      )}

      <div className="mt-3 space-y-2.5">
        {task.items.map((item) =>
          item.answered ? (
            <p key={item.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
              {item.label}
            </p>
          ) : (
            <div key={item.id}>
              <label htmlFor={`item-${item.id}`} className="text-xs font-medium">
                {item.label}
                {!item.required && <span className="text-muted-foreground"> <UiText>(optional)</UiText></span>}
              </label>
              {item.itemType === "CONFIRMATION" ? (
                <div className="mt-1 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={answers[item.id] === "true" ? "default" : "outline"}
                    onClick={() => setAnswers((a) => ({ ...a, [item.id]: "true" }))}
                  >
                    <UiText>Yes</UiText>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={answers[item.id] === "false" ? "default" : "outline"}
                    onClick={() => setAnswers((a) => ({ ...a, [item.id]: "false" }))}
                  >
                    <UiText>No</UiText>
                  </Button>
                </div>
              ) : item.itemType === "TEXT" ? (
                <Textarea
                  id={`item-${item.id}`}
                  rows={2}
                  className="mt-1"
                  value={answers[item.id] ?? ""}
                  onChange={(e) => setAnswers((a) => ({ ...a, [item.id]: e.target.value }))}
                />
              ) : (
                // DOCUMENT and PHOTO: take the photo or pick one. A DOCUMENT
                // may also be a PDF, the same as ID and residence proofs.
                <PhotoAnswer
                  requestId={task.requestId}
                  itemId={item.id}
                  allowPdf={item.itemType === "DOCUMENT"}
                  value={answers[item.id] ?? ""}
                  onChange={(url) => setAnswers((a) => ({ ...a, [item.id]: url }))}
                />
              )}
            </div>
          )
        )}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" onClick={submit} disabled={saving}>
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          {requiredLeft > 1 ? ui("Save answers") : ui("Send")}
        </Button>
        {requiredLeft > 0 && (
          <span className="text-xs text-muted-foreground">
            {dt("nStillNeeded", { count: requiredLeft })}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Take a photo, or pick one — the answer to a PHOTO/DOCUMENT item.
 *
 * <p>The value carried in form state is the uploaded S3 URL, not the file, so
 * the photo is stored the moment it is chosen and the eventual respond() call
 * stays a small JSON body. That also means a failed upload is reported here and
 * now, rather than as part of a submit that appears to lose several answers at
 * once.
 *
 * <p>Rear camera by default: you photograph a delivered item or a document, not
 * your own face.
 */
function PhotoAnswer({
  requestId,
  itemId,
  allowPdf = false,
  value,
  onChange,
}: {
  requestId: number;
  itemId: number;
  allowPdf?: boolean;
  value: string;
  onChange: (url: string) => void;
}) {
  const ui = useUiText();
  const dt = useTranslations("dashFlow");
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function store(file: File) {
    setBusy(true);
    try {
      // A task attachment is looked at, not read for text, so it takes the same
      // ~1MB ladder as listing and offer photos rather than the gentler
      // single-pass the documents keep.
      const prepared = file.type === "application/pdf" ? file : await compressDisplayPhoto(file);
      onChange(await uploadTaskAttachment(requestId, prepared));
      toast.success(ui("Photo attached."));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : ui("Couldn't upload that photo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-1">
      <input
        ref={fileRef}
        id={`item-${itemId}`}
        type="file"
        accept={allowPdf ? "image/*,application/pdf" : "image/*"}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          // Reset first: picking the same file twice must still fire onChange.
          e.target.value = "";
          if (f) void store(f);
        }}
      />

      {value ? (
        <div className="flex items-center gap-2">
          {/\.pdf(\?|$)/i.test(value) ? (
            <a href={value} target="_blank" rel="noreferrer" className="flex size-12 items-center justify-center rounded border text-xs font-semibold"><UiText>PDF</UiText></a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={ui("Your uploaded photo")} className="size-12 rounded object-cover border" />
          )}
          <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
            <Check className="size-3" /> <UiText>Attached</UiText>
          </span>
          <Button type="button" size="sm" variant="ghost" disabled={busy}
            onClick={() => fileRef.current?.click()}>
            <UiText>Replace</UiText>
          </Button>
        </div>
      ) : (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => setCameraOpen(true)}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
            <UiText>Take photo</UiText>
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" />
            <UiText>Upload</UiText>
          </Button>
        </div>
      )}

      <CameraCaptureDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        facingMode="environment"
        // Rear camera here too, so the same un-mirroring applies: a document
        // photographed through a mirrored preview comes back with every line of
        // its text reversed.
        title={ui("Take a photo")}
        instructions={ui("Fill the frame and keep the whole thing readable.")}
        filenamePrefix="task-photo"
        onCapture={(file) => { setCameraOpen(false); void store(file); }}
        onChoosePhoto={() => { setCameraOpen(false); fileRef.current?.click(); }}
      />
    </div>
  );
}
