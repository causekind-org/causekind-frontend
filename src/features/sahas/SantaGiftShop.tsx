import Link from "@/components/AppLink";
import { santaFonts } from "./santaFonts";
import { withAmount, type SantaShopGift } from "./secretSantaLetters";
import { art } from "./secretSantaLettersArt";
import { toys } from "./santaToys";
import "./santaGiftShop.css";

/** The amounts list as a toy-shop window: each gift lit on the shelf with its price tag hanging below. */
export function SantaGiftShop({ gifts, title, note, donateHref }: { gifts: SantaShopGift[]; title: string | null; note: string | null; donateHref: string | null }) {
  return (
    <section className={`ckg-shop ${santaFonts}`}>
      <div className="ckg-awning" aria-hidden />
      <div className="ckg-window">
        {title && <h2>{title}</h2>}
        <ul className="ckg-shelf" data-count={gifts.length}>
          {gifts.map((g, i) => {
            const body = <>
              <span className="ckg-lamp" aria-hidden />
              <span className="ckg-spot" aria-hidden />
              <svg className="ckg-toy" viewBox={toys[g.gift] ? "0 0 200 220" : "-6 -12 112 134"} aria-hidden dangerouslySetInnerHTML={{ __html: toys[g.gift] ?? art[g.gift] }} />
              <span className="ckg-plank" aria-hidden />
              <span className="ckg-tag"><b>{g.amount}</b><span>{g.label}</span></span>
            </>;
            return <li key={i} style={{ "--i": i } as React.CSSProperties}>{donateHref ? <Link href={withAmount(donateHref, g.amount)} className="ckg-item">{body}</Link> : <div className="ckg-item">{body}</div>}</li>;
          })}
        </ul>
        {note && <p className="ckg-note">{note}</p>}
      </div>
    </section>
  );
}
