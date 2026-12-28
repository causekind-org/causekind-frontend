import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import type { ChatMessage } from "./chats";

type Play = {
  chat: number;
  /** How many of the chat's messages are on screen. */
  shown: number;
  /** still: the whole chat, before it first plays. out: fading to the `next` chat. */
  phase: "still" | "out" | "on" | "typing";
  next: number;
};

const FADE_MS = 420;
const TYPING_MS = 950;
const HOLD_MS = 3600;

/** Time to read a message before the next one starts. */
function pauseAfter(m?: ChatMessage): number {
  if (!m) return 150;
  if (m.chip) return 750;
  if (m.mine) return 420;
  return 1250 + ((m.text ?? "").length + (m.title ?? "").length) * 9;
}

/** The next moment of the show, and how long to wait for it. */
export function nextMoment(p: Play, chats: ChatMessage[][]): [Play, number] {
  const list = chats[p.chat];
  if (p.phase === "still") return [{ ...p, phase: "out", next: p.chat }, 0];
  if (p.phase === "out") return [{ chat: p.next, shown: 0, phase: "on", next: p.next }, FADE_MS];
  if (p.phase === "typing") return [{ ...p, shown: p.shown + 1, phase: "on" }, TYPING_MS];
  if (p.shown >= list.length) return [{ ...p, phase: "out", next: (p.chat + 1) % chats.length }, HOLD_MS];
  const coming = list[p.shown];
  const wait = pauseAfter(list[p.shown - 1]);
  return coming.chip || coming.mine ? [{ ...p, shown: p.shown + 1 }, wait] : [{ ...p, phase: "typing" }, wait];
}

/** Plays the chats one after another while `ref` is on screen. With motion turned off, shows them whole. */
export function useChatPlayer(chats: ChatMessage[][]) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion() ?? false;
  const [play, setPlay] = useState<Play>({ chat: 0, shown: chats[0].length, phase: "still", next: 0 });
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(false);

  // A hidden layout (phone on a computer, or the other way round) never intersects, so it never plays.
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.2 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const running = seen && !paused && !reduced;
  useEffect(() => {
    if (!running) return;
    const [next, wait] = nextMoment(play, chats);
    const timer = setTimeout(() => setPlay(next), wait);
    return () => clearTimeout(timer);
  }, [play, running, chats]);

  const whole = play.phase === "still" || reduced;
  const active = play.phase === "out" ? play.next : play.chat;
  const list = chats[play.chat];
  const player = {
    /** The chosen chat (already the coming one while the old one fades). */
    active,
    chat: play.chat,
    messages: whole ? list : list.slice(0, play.shown),
    typing: play.phase === "typing" && !reduced,
    fading: play.phase === "out" && !reduced,
    whole,
    reduced,
    progress: whole ? 1 : play.phase === "out" ? 0 : play.shown / list.length,
    paused,
    toggle: () => setPaused((p) => !p),
    pick: (chat: number) => {
      setPaused(false);
      setPlay(reduced ? { chat, shown: chats[chat].length, phase: "still", next: chat } : { ...play, phase: "out", next: chat });
    },
  };
  return [ref, player] as const;
}
