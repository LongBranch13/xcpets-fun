#!/usr/bin/env node
/* script-heal-1203 (Dec 3 2026, flaky layout check on many branches: "Cannot read properties of undefined (reading 'read')").
 * Root cause: now and then Chrome cancels the download of the page's core scripts while the page is still loading (seen locally
 * 7 times in ~12,000 page loads, always the run of scripts starting at rjs/config.js, net::ERR_ABORTED "canceled", only while the
 * site's service worker controls the page; a dropped download on a phone does the same). A classic <script> that fails to load is
 * simply skipped, so the page carried on WITHOUT XCPETS_CONFIG / the rules and broke in confusing ways for players too (no wallet
 * reads, no pets, errors on every tap), with no way back but a manual reload.
 *
 * This snippet is the first thing in <head> on every page (root pages, templates/game.html, the practice pages built from them,
 * tg/index.html). When a same-origin script that the page needs IN ORDER (a parser-blocking script, or one a boot loader added
 * with async=false) fails to load, it stops the half-loaded page (so nothing runs without it) and reloads it once. The reloaded
 * page reports 'script-heal' through the page-error reporter (xcErr) so we can see how often players hit it. If the same page
 * fails again within 10 minutes it does not reload again (no loop): it reports 'script-load' and leaves the page as it is.
 * Display/loading only: no game rule, read, wallet or burn path changes. Async/defer extras (sprites, effects) are not watched.
 *   node tools/build-script-heal.js          write the snippet into every page
 *   node tools/build-script-heal.js --check  exit 1 if a page lacks the current snippet
 * Test: node tools/script-heal-test.js */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const KEY = 'xcpets-script-heal', WINDOW_MS = 10 * 60e3;
const JS = "(function(){try{var W=window,D=document,K='" + KEY + "',S;try{S=W.sessionStorage}catch(x){S=null}" +
  "function get(){try{return JSON.parse(S.getItem(K)||'null')}catch(x){return null}}" +
  "function say(w,m){try{if(W.xcErr)W.xcErr(w,new Error(m))}catch(x){}}" +
  /* the page after a heal reload: say it once, keep the mark (it stops a second reload for 10 minutes) */
  "var h=S&&get();if(h&&h.p===location.pathname&&Date.now()-h.at<" + WINDOW_MS + "&&!h.told){W.__xcpHealed=h.f;h.told=1;try{S.setItem(K,JSON.stringify(h))}catch(x){}" +
  "W.addEventListener('load',function(){say('script-heal',h.f+' did not load; one reload fixed it')})}" +
  "W.addEventListener('error',function(e){try{var s=e.target;if(!s||s.tagName!=='SCRIPT'||!s.src||s.async||s.defer||s.type==='module')return;" +
  "var u=new URL(s.src,location.href);if(u.origin!==location.origin)return;var f=u.pathname,p=location.pathname,now=Date.now(),l=get();" +
  "W.__xcpScriptFail=f;" +
  "if(!S||(l&&l.p===p&&now-l.at<" + WINDOW_MS + ")){say('script-load',f+' did not load'+(S?' (again after a reload)':''));return}" +
  "try{S.setItem(K,JSON.stringify({p:p,at:now,f:f}))}catch(x){say('script-load',f+' did not load');return}" +
  "if(D.readyState==='loading')try{W.stop()}catch(x){}" +
  "if(D.prerendering){D.addEventListener('prerenderingchange',function(){location.reload()},{once:true});return}" +
  "location.reload()}catch(x){}},true)}catch(e){}})();";
const TAG = '<!--script-heal-1203-->', SNIP = TAG + '<script>/* script-heal-1203: a core script that failed to download stops the half-loaded page and reloads it once; see tools/build-script-heal.js */' + JS + '</script>' + TAG;
const RE = /<!--script-heal-1203-->[\s\S]*?<!--script-heal-1203-->/;
function apply(h) {
  h = h.replace(RE, '');
  const m = /<meta charset="utf-8">/i.exec(h); if (!m) throw new Error('no <meta charset> to put the script heal after');
  return h.slice(0, m.index + m[0].length) + SNIP + h.slice(m.index + m[0].length);
}
/* redirect stubs run no page script (they forward to a page that has the snippet) */
const isRedirect = h => /<meta name="xcpets-redirect"/.test(h);
/* practice pages are built from play.html / pet.html by tools/build-practice-page.js and keep the snippet from their source */
const pages = () => fs.readdirSync(ROOT).filter(f => /\.html$/.test(f) && !/^practice/.test(f) && !isRedirect(fs.readFileSync(path.join(ROOT, f), 'utf8')))
  .concat(['templates/game.html', 'tg/index.html']);
module.exports = { SNIP, JS, KEY, WINDOW_MS, apply, pages, RE, isRedirect };
if (require.main === module) {
  const check = process.argv.includes('--check'); let bad = 0;
  pages().forEach(f => { const p = path.join(ROOT, f), h = fs.readFileSync(p, 'utf8'), out = apply(h);
    if (check) { if (h !== out) { bad++; console.log('OUT OF DATE: ' + f + ' (run node tools/build-script-heal.js)'); } }
    else if (h !== out) { fs.writeFileSync(p, out); console.log('wrote ' + f); } });
  if (check) { console.log(bad ? bad + ' page(s) out of date' : 'script-heal: all ' + pages().length + ' pages current'); process.exit(bad ? 1 : 0); }
}
