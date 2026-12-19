import { locales } from "@/i18n/config";

/** Runs before paint, like the existing role-theme boot script. Fail closed.
 *  Plays once per visitor (owner, 2026-12-14): returning visitors skip it, so the
 *  homepage is not hidden behind the splash on every visit. Starts when the HTML is
 *  ready, not on `load`: waiting for every image kept the page hidden for seconds. */
export const OPENING_INTRO_BOOT_SCRIPT = `(function(){try{
var parts=location.pathname.split('/').filter(Boolean);
if(${JSON.stringify(locales)}.indexOf(parts[0])!==-1)parts.shift();
if(parts.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
if(localStorage.getItem('ck_intro_seen'))return;
localStorage.setItem('ck_intro_seen','1');
document.documentElement.setAttribute('data-ck-intro','pending');
function release(e){if(e&&e.target.id!=='ck-opening-intro')return;
delete document.documentElement.dataset.ckIntro;
document.removeEventListener('animationend',release,true);}
document.addEventListener('animationend',release,true);
function start(){if(document.documentElement.dataset.ckIntro!=='pending')return;
document.documentElement.dataset.ckIntro='on';setTimeout(function(){release();},4000);}
if(document.readyState!=='loading')requestAnimationFrame(start);
else document.addEventListener('DOMContentLoaded',function(){requestAnimationFrame(start);},{once:true});
}catch(e){}})();`;
