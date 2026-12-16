import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { waSupportReport } from "@/lib/api";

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

/**
 * Announces each new "Talk to a human" request while the WhatsApp admin is open. It keeps checking when the
 * tab is in the background, because that is when the team needs to hear it.
 */
export function useWhatsAppHumanAlert(onOpen: () => void) {
  const open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; });
  useEffect(() => {
    let known: number | null = null;
    const check = () => {
      waSupportReport("ALL", 0).then((p) => {
        if (known !== null && p.totalElements > known) {
          playWhatsAppHumanAlert();
          toast.warning("Someone wants to talk to a human", {
            duration: Infinity,
            action: { label: "Open", onClick: () => open.current() },
          });
        }
        known = p.totalElements;
      }).catch(() => {});
    };
    check();
    const t = setInterval(check, 5000);
    return () => clearInterval(t);
  }, []);
}
