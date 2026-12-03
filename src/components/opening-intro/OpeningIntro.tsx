import { OpeningIntroDismiss } from "./OpeningIntroDismiss";

/**
 * "Human Connection" opening overlay for the home page.
 *
 * Ported from _design-drafts/causekind-intro/human-connection.html. A donor hand
 * passes a parcel to a receiver hand while the CauseKind title, gold divider and
 * trust line appear.
 *
 * Safety rules from the draft:
 * - The overlay never takes clicks (pointer-events: none).
 * - CSS removes it at 4 s even if JavaScript never runs.
 * - It plays only when someone first enters the site on the home page, once per
 *   tab (sessionStorage). Reaching home by clicking around inside the site never
 *   plays it. If storage is blocked, it is skipped.
 * - prefers-reduced-motion shows the finished scene still.
 *
 * Server component. The gate script runs before first paint, so a visitor who
 * already saw the intro never gets a flash of it. The small client child handles
 * dismissal.
 */
// Runs only when the browser loads the HTML (the visitor's entry into the site),
// never on in-app navigation, so html.ck-intro-play can only exist on entry.
const GATE_SCRIPT = `(function(){try{var k='ck-intro-seen';if(!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');document.documentElement.classList.add('ck-intro-play')}}catch(e){}})();`;

const CSS = `
html:not(.ck-intro-play) #ck-intro{display:none}
#ck-intro{
  --orange:#DC5418;--slate:#5a6779;--gold:#C9A24A;--e-out:cubic-bezier(.16,1,.3,1);
  position:fixed;inset:0;z-index:9999;pointer-events:none;background:#fff;overflow:hidden;
  container-type:size;
  animation:ck-failsafe .22s linear 3.78s forwards;
}
#ck-intro.ck-leaving{animation:ck-out .22s ease forwards!important}
@keyframes ck-failsafe{to{opacity:0;visibility:hidden}}
@keyframes ck-out{to{opacity:0;visibility:hidden}}

#ck-intro .ck-lockup{position:absolute;inset:0;bottom:auto;top:13%;z-index:2;display:grid;place-content:center;justify-items:center;text-align:center;padding:0 7cqw}
#ck-intro .ck-title{position:relative;margin:0;font:800 clamp(28px,8cqw,130px)/1 var(--font-plus-jakarta-sans),system-ui,-apple-system,"Segoe UI",Arial,sans-serif;
  letter-spacing:-.035em;color:var(--orange);white-space:nowrap;display:flex}
#ck-intro .ck-w{display:inline-block;opacity:0;will-change:transform}
#ck-intro .ck-cause{animation:ck-in-l .5s .7s var(--e-out) forwards}
#ck-intro .ck-kind{animation:ck-in-r .5s .7s var(--e-out) forwards}
@keyframes ck-in-l{from{opacity:0;transform:translateX(-38cqw)}to{opacity:1;transform:none}}
@keyframes ck-in-r{from{opacity:0;transform:translateX(38cqw)}to{opacity:1;transform:none}}

#ck-intro .ck-streak{position:absolute;bottom:.12em;height:.035em;width:50%;opacity:0}
#ck-intro .ck-streak.l{right:50%;background:linear-gradient(90deg,transparent,#F08A3C 70%,#FFB36B);animation:ck-sl .25s cubic-bezier(.5,0,.2,1) .45s forwards,ck-sfade .3s .75s ease forwards}
#ck-intro .ck-streak.r{left:50%;background:linear-gradient(270deg,transparent,#F08A3C 70%,#FFB36B);animation:ck-sr .25s cubic-bezier(.5,0,.2,1) .45s forwards,ck-sfade .3s .75s ease forwards}
@keyframes ck-sl{from{opacity:0;transform:translateX(-120%) scaleY(.4)}to{opacity:1;transform:none}}
@keyframes ck-sr{from{opacity:0;transform:translateX(120%) scaleY(.4)}to{opacity:1;transform:none}}
@keyframes ck-sfade{from{opacity:1}to{opacity:0}}

#ck-intro .ck-title::after{content:"CauseKind";position:absolute;inset:0;pointer-events:none;color:transparent;
  background:linear-gradient(110deg,transparent 35%,#FFD18A 47%,#FFF3CF 50%,#FFD18A 53%,transparent 65%) 160% 0/300% 100%;
  -webkit-background-clip:text;background-clip:text;opacity:0;animation:ck-title-light 1.05s 1.2s ease-in-out forwards}
@keyframes ck-title-light{0%{opacity:0;background-position:160% 0}15%{opacity:1}85%{opacity:1}100%{opacity:0;background-position:-60% 0}}

#ck-intro .ck-divider{position:relative;overflow:hidden;width:min(44cqw,520px);height:2px;margin:clamp(14px,2.6cqw,30px) 0 clamp(10px,1.6cqw,18px);
  background:linear-gradient(90deg,transparent,var(--gold) 20%,#E8C878 50%,var(--gold) 80%,transparent);
  transform:scaleX(0);animation:ck-grow .3s 1.12s var(--e-out) forwards}
@keyframes ck-grow{to{transform:scaleX(1)}}
#ck-intro .ck-divider::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 15%,#FFF3CC 45%,#FFF 50%,#FFE09A 55%,transparent 85%);
  transform:translateX(-110%);animation:ck-line-light 1s 1.3s ease-in-out both}
@keyframes ck-line-light{to{transform:translateX(110%)}}
#ck-intro .ck-attr-mask{overflow:hidden}
#ck-intro .ck-attr{margin:0;font:500 clamp(13px,1.7cqw,22px)/1.35 var(--font-plus-jakarta-sans),system-ui,-apple-system,"Segoe UI",Arial,sans-serif;color:var(--slate);
  letter-spacing:.01em;transform:translateY(-110%);animation:ck-drop .45s 1.32s var(--e-out) forwards}
@keyframes ck-drop{to{transform:none}}

#ck-intro .ck-handover{position:absolute;left:0;bottom:4%;width:100%;height:auto;aspect-ratio:1200/440;overflow:visible}
#ck-intro .ck-donor{animation:ck-donor 3.2s cubic-bezier(.45,0,.2,1) both}
#ck-intro .ck-receiver{animation:ck-receiver 3.2s cubic-bezier(.45,0,.2,1) both}
#ck-intro .ck-parcel{transform-box:fill-box;transform-origin:center;animation:ck-parcel 3.2s cubic-bezier(.45,0,.2,1) both}
@keyframes ck-donor{0%,5%{transform:translateX(-2500px)}28%,51%{transform:translateX(0)}76%,100%{transform:translateX(-2500px)}}
@keyframes ck-receiver{0%,12%{transform:translateX(2500px)}36%,65%{transform:translateX(0)}100%{transform:translateX(2500px)}}
@keyframes ck-parcel{0%,5%{transform:translate(-2500px,0) rotate(-5deg)}28%,43%{transform:none}55%,65%{transform:none}100%{transform:translate(2500px,0)}}

@container (max-aspect-ratio:3/4){
  #ck-intro .ck-lockup{top:28%}
  #ck-intro .ck-title{font-size:14.2cqw}
  #ck-intro .ck-divider{width:56cqw;margin:20px 0 14px}
  #ck-intro .ck-attr{max-width:76cqw;font-size:clamp(12px,3.4cqw,16px);line-height:1.6;text-wrap:balance}
  #ck-intro .ck-handover{width:185%;left:-42.5%;bottom:16%}
}

@media (prefers-reduced-motion:reduce){
  #ck-intro *,#ck-intro *::after{animation:none!important}
  #ck-intro .ck-w{opacity:1;transform:none}
  #ck-intro .ck-attr,#ck-intro .ck-divider,#ck-intro .ck-handover g{transform:none}
  #ck-intro .ck-streak,#ck-intro .ck-title::after,#ck-intro .ck-divider::after{display:none}
}
`;

export function OpeningIntro() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: GATE_SCRIPT }} />
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div id="ck-intro" aria-hidden="true">
        <svg className="ck-handover" viewBox="0 0 1200 440" fill="none" aria-hidden="true">
          <g className="ck-receiver">
            <image href="/brand/intro/receiver-hand.webp" x="475" y="90" width="1000" height="333.333" />
          </g>
          <g className="ck-parcel">
            <image href="/brand/intro/parcel.webp" x="480" y="60" width="270" height="270" />
          </g>
          <g className="ck-donor">
            <image href="/brand/intro/donor-hand-v2.webp" x="-160" y="53" width="800" height="266.667" />
          </g>
        </svg>
        <div className="ck-lockup">
          <p className="ck-title">
            <span className="ck-streak l" />
            <span className="ck-streak r" />
            <span className="ck-w ck-cause">Cause</span>
            <span className="ck-w ck-kind">Kind</span>
          </p>
          <div className="ck-divider" />
          <div className="ck-attr-mask">
            <p className="ck-attr">An initiative of Sahas Charitable Trust</p>
          </div>
        </div>
      </div>
      <OpeningIntroDismiss />
    </>
  );
}
