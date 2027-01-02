"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import { waMetaTemplates, waTestSend, waUploadCampaignImage, type WhatsAppMetaTemplate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardTitle, GlassCard } from "@/components/staff/primitives";
import { WhatsAppSelect } from "./WhatsAppAdminBits";
import { blanks, mediaWord } from "./WhatsAppCampaignsPanel";
import { whatsAppErrorInWords } from "./whatsAppErrors";
import { WhatsAppPictureInput } from "./WhatsAppPictureInput";

const FILE: Record<string, { accept: string; hint: string }> = {
  "[video]": { accept: "video/mp4", hint: "MP4 video, up to 10 MB. Required for this template." },
  "[document]": { accept: "application/pdf", hint: "PDF, up to 10 MB. Required for this template." },
  "[image]": { accept: "image/jpeg,image/png", hint: "JPG or PNG, up to 5 MB. Required for this template." },
};
const keyOf = (t: WhatsAppMetaTemplate) => `${t.name}|${t.language}`;

/** Sends one approved template to one number. Every approved template at Meta is listed, except phone codes (sent only on request). */
export function WhatsAppTemplateTest() {
  const [templates, setTemplates] = useState<WhatsAppMetaTemplate[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState("");
  const [phone, setPhone] = useState("");
  const [params, setParams] = useState<string[]>([]);
  const [file, setFile] = useState<{ key: string; name: string; preview: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    waMetaTemplates().then((all) => {
      const approved = all.filter((t) => t.status === "APPROVED" && t.category !== "AUTHENTICATION");
      setTemplates(approved);
      if (approved[0]) { setKey(keyOf(approved[0])); setParams(Array(blanks(approved[0].body)).fill("")); }
    }).catch(() => setFailed(true));
  }, []);

  const chosen = templates?.find((t) => keyOf(t) === key);
  const media = chosen?.header?.startsWith("[") ? chosen.header : null;

  function pick(next: string) {
    setKey(next);
    setParams(Array(blanks(templates?.find((t) => keyOf(t) === next)?.body ?? null)).fill(""));
    setFile(null);
  }

  async function upload(f: File) {
    setBusy(true);
    try {
      const stored = await waUploadCampaignImage(f);
      setFile({ key: stored, name: f.name, preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : null });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not upload the file.");
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (!chosen) return;
    setBusy(true);
    try {
      const r = await waTestSend({ template: chosen.name, language: chosen.language, phone, params, headerImageKey: file?.key ?? "" });
      toast.success(r.status === "SENT" ? "Test sent. Check the phone, or this number's chat in the Inbox." : "Test queued. Check the Message log for the result.");
    } catch (e) {
      toast.error(e instanceof Error ? whatsAppErrorInWords(e.message) : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard solid>
      <CardTitle title="Send a test" description="Sends one approved template to one number. The number must have opted in, and be on the test list while test mode is on." />
      {failed && <p className="text-sm text-red-700">The approved templates could not be loaded from Meta. Refresh the page to try again.</p>}
      {!failed && !templates && <p className="text-sm text-muted-foreground">Loading the approved templates…</p>}
      {templates?.length === 0 && <p className="text-sm text-muted-foreground">No approved templates yet.</p>}
      {chosen && templates && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium">Template ({templates.length} approved)
              <div><WhatsAppSelect label="Template" value={key} onChange={pick}
                options={templates.map((t) => [keyOf(t), templates.some((x) => x !== t && x.name === t.name) ? `${t.name} (${t.language})` : t.name])} /></div>
            </label>
            <label className="space-y-1 text-sm font-medium">WhatsApp number (10 digits)
              <Input inputMode="tel" placeholder="9876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            {params.map((p, i) => (
              <label key={i} className="space-y-1 text-sm font-medium">Value {`{{${i + 1}}}`}
                <Input value={p} maxLength={200} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
          </div>
          {media && (
            <div className="mt-3">
              <WhatsAppPictureInput label={`${mediaWord(media)} on top of the message`} hint={(FILE[media] ?? FILE["[image]"]).hint}
                accept={(FILE[media] ?? FILE["[image]"]).accept} uploaded={!!file} previewUrl={file?.preview ?? null} fileName={file?.name ?? null}
                busy={busy} onPick={upload} onClear={() => setFile(null)} />
            </div>
          )}
          <Button className="mt-4" disabled={busy || phone.replace(/\D/g, "").length < 10 || params.some((p) => !p.trim()) || (!!media && !file)} onClick={send}>
            Send test
          </Button>
        </>
      )}
    </GlassCard>
  );
}
