import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { waSupportSummary, type WhatsAppHumanSummary } from "@/lib/api";

const SPOKEN = "Attention. Someone wants to talk to a human on WhatsApp.";

/** Three loud beeps, then the words. Browsers stay silent until the page has been clicked once. */
export function playWhatsAppHumanAlert() {
  try {
    const audio = new AudioContext();
    [0, 0.35, 0.7].forEach((at) => {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = "square";
      tone.frequency.value = 880;
      gain.gain.value = 0.5;
      tone.connect(gain).connect(audio.destination);
      tone.start(audio.currentTime + at);
      tone.stop(audio.currentTime + at + 0.25);
    });
    setTimeout(() => {
      void audio.close();
      const words = new SpeechSynthesisUtterance(SPOKEN);
      words.volume = 1;
      window.speechSynthesis?.speak(words);
    }, 1100);
  } catch {
    // No sound on this device: the message on screen still shows.
  }
}

const NOBODY: WhatsAppHumanSummary = { open: 0, latestAt: 0 };

/**
 * Announces each "Talk to a human" request, also when the same person asks again, while the WhatsApp admin or
 * the CRM is open (owner, 2026-12-28). It keeps checking when the tab is in the background, because that is
 * when the team needs to hear it. Returns how many people are waiting.
 */
export function useWhatsAppHumanAlert(onOpen: () => void, load: () => Promise<WhatsAppHumanSummary> = waSupportSummary) {
  const [summary, setSummary] = useState(NOBODY);
  const latest = useRef({ onOpen, load });
  useEffect(() => { latest.current = { onOpen, load }; });
  useEffect(() => {
    let known: number | null = null;
    const check = () => {
      latest.current.load().then((now) => {
        if (known !== null && now.latestAt > known) {
          playWhatsAppHumanAlert();
          toast.warning("Someone wants to talk to a human on WhatsApp", {
            id: "wa-human",
            duration: Infinity,
            action: { label: "Open", onClick: () => latest.current.onOpen() },
          });
        }
        known = Math.max(known ?? 0, now.latestAt); // closing the newest request must not make an older one "new"
        setSummary((old) => old.open === now.open && old.latestAt === now.latestAt ? old : now);
      }).catch(() => {});
    };
    check();
    const t = setInterval(check, 5000);
    return () => clearInterval(t);
  }, []);
  return summary;
}
