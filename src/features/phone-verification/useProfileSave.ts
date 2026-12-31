"use client";

import { getProfile, updateProfile, type UserProfile } from "@/lib/api";
import { usePhoneCode } from "./usePhoneCode";

/**
 * Saves the profile. A new phone number needs its WhatsApp code first (owner, 2026-12-31): the name and city are
 * saved at once, the number only after the code. `phoneChanged: false` = they went back, so the old number stays;
 * `profile` is then what is really saved. Render `phoneCodeDialog` on the page.
 */
export function useProfileSave() {
  const { run, phoneCodeDialog } = usePhoneCode({ mergeBackLabel: "Go back, keep my old number" });

  async function save(data: Parameters<typeof updateProfile>[0]): Promise<{ profile: UserProfile; phoneChanged: boolean }> {
    // The name is saved by the first call, so only that answer can carry the warning about the ID document.
    let documentWarning: string | undefined;
    const updated = await run<UserProfile>(async (proof, _phone, confirmMerge) => {
      const answer = await updateProfile(data, proof, confirmMerge);
      documentWarning ??= answer.documentWarning;
      return answer;
    });
    const profile = updated ?? (await getProfile());
    return { profile: { ...profile, documentWarning }, phoneChanged: updated !== null };
  }

  return { save, phoneCodeDialog };
}
