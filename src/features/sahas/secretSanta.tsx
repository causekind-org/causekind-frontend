"use client";

import { useState } from "react";
import { UiText } from "@/components/UiText";
import { SantaSky } from "./secretSantaScene";
import "./secretSanta.css";

/**
 * The Christmas "Secret Santa" look. It applies only to campaigns whose page address starts with
 * "secret-santa"; every other Sahas campaign page is untouched. All words, amounts and photos
 * still come from the admin panel.
 */
export const isSecretSanta = (slug: string) => slug.startsWith("secret-santa");

/** Christmas dressing around the normal top section: the layout stays the same as every campaign. */
export function SecretSantaDress({ children }: { children: React.ReactNode }) {
  const [still, setStill] = useState(false);
  return (
    <div className={`ck-santa-band${still ? " ck-santa-still" : ""}`}>
      <SantaSky />
      <div className="ck-santa-content">{children}</div>
      <button type="button" className="ck-santa-pause" aria-pressed={still} onClick={() => setStill((v) => !v)}>
        {still ? <UiText>Play animation</UiText> : <UiText>Pause animation</UiText>}
      </button>
    </div>
  );
}
