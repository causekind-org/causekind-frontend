/** Two soft notes for a new WhatsApp message; "Talk to a human" keeps its own loud beeps. Silent until the page was clicked once (browser rule). */
export function playWhatsAppMessageSound() {
  try {
    const audio = new AudioContext();
    ([[660, 0], [990, 0.18]] as const).forEach(([pitch, at]) => {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + at;
      tone.type = "sine";
      tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0.6, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      tone.connect(gain).connect(audio.destination);
      tone.start(start);
      tone.stop(start + 0.45);
    });
    setTimeout(() => void audio.close(), 1000);
  } catch {
    // No sound on this device: the bell and the inbox still show the message.
  }
}

/** While the WhatsApp admin is open it plays the sound itself, within seconds; the bell then stays quiet. */
let watching = 0;
export function whatsAppAdminWatching() {
  watching += 1;
  return () => { watching -= 1; };
}

let lastNotice = "";
const pageOpened = Date.now();

/** Called by the bell with its WhatsApp notice: sounds once per new message, never for one from before this page was opened. */
export function soundForWhatsAppNotice(notice: { id: string; title: string; receivedAt: number }) {
  const key = `${notice.id}:${notice.title}`;
  if (key === lastNotice || notice.receivedAt < pageOpened) return;
  lastNotice = key;
  if (watching === 0) playWhatsAppMessageSound();
}
