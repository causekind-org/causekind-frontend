"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * On-screen "are you sure?" popup (instead of the browser's own). Stays open while working and shows the
 * error if the action fails. Mount it only while it is needed.
 */
export function WhatsAppConfirmDialog({ title, message, confirmLabel, reasonLabel, onConfirm, onClose }: {
  title: string; message: string; confirmLabel: string;
  /** When given, a reason must be typed first. */
  reasonLabel?: string;
  onConfirm: (reason: string) => Promise<unknown>; onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <AlertDialogContent className="wa-theme">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        {reasonLabel && (
          <label className="block space-y-1 text-sm">
            <span className="font-medium">{reasonLabel}</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={300}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Go back</AlertDialogCancel>
          <Button variant="destructive" disabled={busy || (!!reasonLabel && !reason.trim())} onClick={confirm}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
