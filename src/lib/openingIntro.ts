import { locales } from "@/i18n/config";

/** Runs before paint, like the existing role-theme boot script. Fail closed. */
export const OPENING_INTRO_BOOT_SCRIPT = `(function(){try{
var parts=location.pathname.split('/').filter(Boolean);
if(${JSON.stringify(locales)}.indexOf(parts[0])!==-1)parts.shift();
if(parts.length||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
document.documentElement.setAttribute('data-ck-intro','on');
function release(e){if(e&&e.target.id!=='ck-opening-intro')return;
delete document.documentElement.dataset.ckIntro;
document.removeEventListener('animationend',release,true);}
document.addEventListener('animationend',release,true);
setTimeout(function(){release();},4000);
}catch(e){}})();`;
