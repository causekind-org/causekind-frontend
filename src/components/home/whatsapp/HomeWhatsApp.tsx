"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Image from "next/image";
import { Gift, Heart, IndianRupee, MessageSquareText, Mic, Pause, Play } from "lucide-react";
import { LandingText, useLandingTranslation, useLandingTranslations } from "@/components/LandingTranslation";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { whatsappChatLink } from "@/lib/whatsappChat";
import { DESKTOP_CHATS, PHONE_CHATS, type ChatMessage } from "./chats";
import { ChatQr } from "./icons";
import { useChatPlayer } from "./useChatPlayer";
import s from "./HomeWhatsApp.module.css";

/** `say` is what lands in the visitor's WhatsApp, ready to send. The bot knows these
    exact English words (WhatsAppTextIntent in the backend), so they are never translated. */
const CHOICES = [
  { say: "I want to donate money", Icon: IndianRupee, title: "Donate money", short: "Donate", cta: "Donate on WhatsApp",
    text: "Pick a cause and pay by UPI, card or net banking. Your certificate comes in the chat." },
  { say: "I want to give an item", Icon: Gift, title: "Give an item", short: "Give item", cta: "Give on WhatsApp",
    text: "Send two photos. We message you when a verified person needs it." },
  { say: "I need help", Icon: Heart, title: "Ask for help", short: "Get help", cta: "Get help on WhatsApp",
    text: "Tell us what you need. Our team checks every request first." },
  { say: "Talk to a human", Icon: MessageSquareText, title: "Talk to a human", short: "Talk", cta: "Talk on WhatsApp",
    text: "Our team gets back to you within 24 hours." },
];

/** Every word in the chats once, so they are translated together. */
const WORDS = [...new Set([...DESKTOP_CHATS, ...PHONE_CHATS].flat()
  .flatMap((m) => [m.chip, m.title, m.text, m.alt, m.file, ...(m.replies ?? [])])
  .filter((w): w is string => !!w))];

type Player = ReturnType<typeof useChatPlayer>[1];

/** "Give or get help, right on WhatsApp": computers get the phone that plays the chat,
    phones and tablets get story circles over a chat card (owner, 2026-12-28). */
export function HomeWhatsApp() {
  const label = useLandingTranslation("Give or get help, right on WhatsApp");
  const words = useLandingTranslations(WORDS);
  const t = (word?: string) => (word ? words[WORDS.indexOf(word)] ?? word : "");
  return (
    <section aria-label={label} className={s.section}>
      <OnComputer t={t} />
      <OnPhone t={t} />
    </section>
  );
}

type Translate = (word?: string) => string;

/** "WhatsApp", also as Hindi and Marathi write it (व्हाट्सएप, वॉट्सऐप, व्हॉट्सॲप, व्हॉट्सअ‍ॅप). */
const WHATSAPP = /(WhatsApp|व(?:्ह)?[ाॉ]?ट्?स्?[अएऐॲआ]\u200d?ॅ?प(?:्प)?)/u;

function Heading() {
  const [before, name, after] = useLandingTranslation("Give or get help, right on WhatsApp").split(WHATSAPP);
  return <h2 className={s.heading}>{before}{name && <span>{name}</span>}{after}</h2>;
}

function OnComputer({ t }: { t: Translate }) {
  const [ref, player] = useChatPlayer(DESKTOP_CHATS);
  const qrLabel = useLandingTranslation("QR code that opens the CauseKind chat on WhatsApp");
  const listLabel = useLandingTranslation("What you can do on WhatsApp");
  return (
    <div ref={ref} className={s.computer}>
      <div className={s.intro}>
        <Heading />
        <p><LandingText>Send us a Hi. The chat guides you one step at a time, and there is no new app to download.</LandingText></p>
        <a href={whatsappChatLink(CHOICES[player.active].say)} target="_blank" rel="noopener noreferrer" className={s.cta}>
          <WhatsAppIcon size={25} /><LandingText>Chat on WhatsApp</LandingText>
        </a>
        <div className={s.qr}>
          <ChatQr size={88} label={qrLabel} />
          <span><LandingText>On a computer?</LandingText><br /><LandingText>Scan with your phone.</LandingText></span>
        </div>
      </div>

      <div className={s.device}>
        <div className={s.frame}>
          <div className={s.screen}>
            <ChatHeader player={player} />
            <Chat player={player} t={t} />
            <div className={s.typeBar} aria-hidden="true">
              <span><LandingText>Message</LandingText></span>
              <b><Mic size={21} /></b>
            </div>
          </div>
        </div>
        <div className={s.sample}>
          <LandingText>Sample conversation</LandingText>
          <button type="button" onClick={player.toggle}><LandingText>{player.paused ? "Play" : "Pause"}</LandingText></button>
        </div>
      </div>

      <div role="group" aria-label={listLabel} className={s.list}>
        {CHOICES.map((c, i) => {
          const on = i === player.active;
          return (
            <button key={c.say} type="button" aria-pressed={on} onClick={() => player.pick(i)} className={s.row}>
              <span className={s.rowIcon}><c.Icon size={22} aria-hidden="true" /></span>
              <span className={s.rowText}>
                <strong><LandingText>{c.title}</LandingText></strong>
                <span><LandingText>{c.text}</LandingText></span>
                <span className={s.track} aria-hidden="true"><i style={{ width: on ? `${player.progress * 100}%` : 0 }} /></span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OnPhone({ t }: { t: Translate }) {
  const [ref, player] = useChatPlayer(PHONE_CHATS);
  const pickLabel = useLandingTranslation("What would you like to do?");
  const chosen = CHOICES[player.active];
  return (
    <div ref={ref} className={s.phone}>
      <Heading />
      <div role="group" aria-label={pickLabel} className={s.circles}>
        {CHOICES.map((c, i) => {
          const on = i === player.active;
          return (
            <button key={c.say} type="button" aria-pressed={on} onClick={() => player.pick(i)} className={s.circle}>
              <span className={s.ring} style={{ "--done": `${on ? player.progress * 100 : 0}%` } as CSSProperties}>
                <span><c.Icon size={23} aria-hidden="true" /></span>
              </span>
              <LandingText>{c.short}</LandingText>
            </button>
          );
        })}
      </div>
      <div className={s.card}>
        <ChatHeader player={player} withPause />
        <Chat player={player} t={t} />
      </div>
      <a href={whatsappChatLink(chosen.say)} target="_blank" rel="noopener noreferrer" className={s.cta}>
        <WhatsAppIcon size={24} /><LandingText>{chosen.cta}</LandingText>
      </a>
      <p className={s.note}><LandingText>Sample conversation. No new app to download.</LandingText></p>
    </div>
  );
}

function ChatHeader({ player, withPause = false }: { player: Player; withPause?: boolean }) {
  const toggleLabel = useLandingTranslation(player.paused ? "Play the sample chat" : "Pause the sample chat");
  return (
    <div className={s.chatHeader}>
      <span className={s.avatar}><Image src="/logo-filled.webp" alt="" width={30} height={30} /></span>
      <span className={s.who}>
        <strong>CauseKind</strong>
        <span><LandingText>{player.typing ? "typing…" : "online"}</LandingText></span>
      </span>
      {withPause && (
        <button type="button" onClick={player.toggle} aria-label={toggleLabel} className={s.pause}>
          {player.paused ? <Play size={18} fill="currentColor" aria-hidden="true" /> : <Pause size={18} fill="currentColor" aria-hidden="true" />}
        </button>
      )}
    </div>
  );
}

function Chat({ player, t }: { player: Player; t: Translate }) {
  const label = useLandingTranslation("Sample WhatsApp conversation with CauseKind");
  const times = clock(player.messages);
  return (
    <div role="group" aria-label={label} className={s.chat}>
      <div className={s.messages} data-fading={player.fading || undefined}>
        {player.messages.map((m, i) => (
          <div key={`${player.chat}-${i}`} className={s.grow} data-new={player.whole ? undefined : m.chip || m.mine ? "sent" : "reply"}>
            <Message m={m} time={times[i]} t={t} still={player.whole} />
          </div>
        ))}
        {player.typing && (
          <div className={s.grow} data-new="sent" aria-hidden="true">
            <div className={s.message}><span className={s.dots}><i /><i /><i /></span></div>
          </div>
        )}
      </div>
    </div>
  );
}

/** One minute per message, starting at 10:41; labels like "Today" take no time. */
function clock(messages: ChatMessage[]): string[] {
  return messages.map((_, i) => `10:${40 + messages.slice(0, i + 1).filter((m) => !m.chip).length}`);
}

function Message({ m, time, t, still }: { m: ChatMessage; time: string; t: Translate; still: boolean }) {
  if (m.chip) return <div className={s.message}><span className={s.chip} data-good={m.good || undefined}>{t(m.chip)}</span></div>;
  return (
    <div className={s.message} data-mine={m.mine || undefined}>
      <div className={s.bubble} data-photo={m.img ? true : undefined}>
        {m.img && <span className={s.photo}><Image src={m.img} alt={t(m.alt)} fill sizes="280px" /></span>}
        <div className={s.words}>
          {m.title && <strong>{t(m.title)}</strong>}
          {m.text && <span>{m.raised ? <Raised line={t(m.text)} amount={m.raised} still={still} /> : t(m.text)}</span>}
          {m.file && <span className={s.file}><b>PDF</b>{t(m.file)}</span>}
          <span className={s.time}>{time}{m.mine && <Ticks />}</span>
        </div>
      </div>
      {m.replies && <div className={s.replies}>{m.replies.map((r) => <span key={r}>{t(r)}</span>)}</div>}
    </div>
  );
}

/** The whole sentence is translated in one piece, because languages put the two amounts in
    a different order. The raised amount then counts up wherever it ended up. */
function Raised({ line, amount, still }: { line: string; amount: number; still: boolean }) {
  const digits = amount.toLocaleString("en-IN");
  const at = line.indexOf(digits);
  if (at < 0) return line;
  return <>{line.slice(0, at)}<Count to={amount} still={still} />{line.slice(at + digits.length)}</>;
}

/** Counts up once when its message arrives. */
function Count({ to, still }: { to: number; still: boolean }) {
  const [part, setPart] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const p = Math.max(0, Math.min(1, (now - start) / 900));
      setPart(1 - (1 - p) ** 3);
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [still]);
  return <>{Math.round(to * (still ? 1 : part)).toLocaleString("en-IN")}</>;
}

function Ticks() {
  return (
    <svg aria-hidden="true" width="17" height="11" viewBox="0 0 17 11" fill="none" stroke="#1a7fb5" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 6l3 3 6-7.5M7.5 8.4l.8.6 6.2-7.5" />
    </svg>
  );
}
