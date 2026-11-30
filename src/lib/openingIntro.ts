import { locales } from "@/i18n/config";

/** Runs before paint, like the existing role-theme boot script. Fail closed. */
export const OPENING_INTRO_BOOT_SCRIPT = `(function(){try{
var parts=location.pathname.split('/').filter(Boolean);
if(${JSON.stringify(locales)}.indexOf(parts[0])!==-1)parts.shift();
if(parts.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
document.documentElement.setAttribute('data-ck-intro','pending');
function release(e){if(e&&e.target.id!=='ck-opening-intro')return;
delete document.documentElement.dataset.ckIntro;
document.removeEventListener('animationend',release,true);}
document.addEventListener('animationend',release,true);
function start(){if(document.documentElement.dataset.ckIntro!=='pending')return;
document.documentElement.dataset.ckIntro='on';setTimeout(function(){release();},4000);}
if(document.readyState==='complete')requestAnimationFrame(start);
else window.addEventListener('load',function(){requestAnimationFrame(start);},{once:true});
}catch(e){}})();`;
