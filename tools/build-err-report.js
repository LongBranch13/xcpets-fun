#!/usr/bin/env node
/* err-report-1102 (safeguards-1102, owner 'Yes' Nov 2 2026 [pt2671u]): after a nav-cache deploy blocked every burn for ~16 h with a page
 * error nobody saw, every page carries a tiny inline page-error reporter, first thing in <head> after the nav-cache prerender guard.
 * It sends ONLY {k: error|rejection, m: message, f: script path, l: line, c: col, b: build id, p: page path} to the collector on
 * HatchBot's Cloudflare worker (POST /e, hatchbot/worker.js pageError; Dec 3 2026, Jake chose it: the old collector on xcpets-bot-1 was gone, so no
 * report had arrived since Nov 18). Never a wallet address (bc1/1/3 addresses, long hex and emails are cut from the
 * message), never a query string (?addr= stays home), no cookies, no storage. Deduped (same report once per page load), at most 5 per
 * page load, nothing while a page is only prerendered (sent when opened), cross-origin "Script error." skipped. Each UTC day becomes one GitHub
 * issue labelled page-errors (hatchbot/bugs-to-issues.js), and one error many players hit sends one Telegram alert (worker pageError).
 * Freezes (Dec 3 2026, Jake found a Cemetery freeze himself): where the browser reports long tasks (Chrome, Edge, Android), one main-thread
 * task of 3 s or more is sent once per page load as k 'freeze', message 'froze 3-5 s' / '5-10 s' / '10+ s', with the page path. Display/monitoring only: no game rule, read or wallet path changes.
 *   node tools/build-err-report.js          write the snippet into every root page + templates/game.html (practice pages: build-practice-page.js)
 *   node tools/build-err-report.js --check  exit 1 if a page lacks the current snippet */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const URL_ = 'https://hatchbot.jakewinburn.workers.dev/e';
const JS = "(function(){try{var U='" + URL_ + "',seen={},n=0,q=[],W=window,D=document;" +
  "function cut(s,k){return String(s==null?'':s).replace(/\\b(bc1|tb1)[a-z0-9]{20,90}\\b/gi,'<addr>').replace(/\\b[13mn2][a-km-zA-HJ-NP-Z1-9]{25,34}\\b/g,'<addr>').replace(/\\b[0-9a-f]{40,}\\b/gi,'<hex>').replace(/[^\\s@]+@[^\\s@]+\\.[a-z]{2,}/gi,'<email>').slice(0,k)}" +
  "function pth(u){try{var x=new URL(u,location.href);return x.origin===location.origin?x.pathname:x.origin}catch(e){return ''}}" +
  "function bid(){var s=D.querySelector('script[src*=\"?v=\"]'),m=s&&/[?&]v=([0-9a-f]{6,12})/.exec(s.src);return m?m[1]:'?'}" +
  /* Dec 7 2026: only real players on xcpets.fun report. Robots (navigator.webdriver: the wallet ladder's cemetery check loads the owner's
   * wallet with the whole game at 4x CPU, playtest, soak...) and local rigs posted 'froze 5-10 s' on /cemetery.html all day, and those counted
   * as player freezes on Jake's phone alert. A classic Cemetery visit (cemetery.html?classic=1, or the tab that remembers it) is marked as such
   * (a fixed marker, never the query string), so a plain /cemetery.html report means a copy the lean-page redirect did not run on. */
  "var RL=!!(navigator&&navigator.webdriver)||!/^https:\\/\\/(www\\.)?xcpets\\.fun\\//.test(String(location.href||''));" +
  "function pg(){var p=location.pathname;try{if(p==='/cemetery.html'&&(/[?&]classic=1(&|$)/.test(location.search||'')||W.sessionStorage.getItem('xcpets-cem-classic')))p+='?classic=1'}catch(x){}return p}" +
  "function go(o){if(RL)return;try{var b=JSON.stringify(o);if(!(navigator.sendBeacon&&navigator.sendBeacon(U,b)))fetch(U,{method:'POST',body:b,mode:'no-cors',keepalive:true})}catch(e){}}" +
  "function rep(k,m,f,l,c,y){m=cut(m,300);if(!m||/^Script error\\.?$/.test(m)||n>=5)return;var o={k:k,m:m,f:pth(f),l:l|0,c:c|0,b:bid(),p:pg()};if(y)o.y=y.slice(0,300);var key=[k,m,o.f,o.l].join('|');if(seen[key])return;seen[key]=1;n++;" +
  "if(D.prerendering){if(!q.length)D.addEventListener('prerenderingchange',function(){q.splice(0).forEach(go)},{once:true});q.push(o)}else go(o)}" +
  /* Dec 26 2026 (breed.html froze most days for two weeks and no report said where): a freeze also carries y = what ran in it: the page mode (fast
   * world or the full game), the id or class of the button tapped just before (never its text), and the 3 longest scripts (seconds, file:function@position)
   * from Chrome's long-animation-frame entries, which arrive a moment after the long task, so the report waits 1.5 s for them (or until the page closes). */
  "try{var ET=W.PerformanceObserver&&PerformanceObserver.supportedEntryTypes||[];if(ET.indexOf('longtask')>=0){var fz=0,lf=[],tp=null,LA=ET.indexOf('long-animation-frame')>=0;" +
  "W.addEventListener('pointerdown',function(e){try{var t=e.target,b=t&&t.closest&&t.closest('button,a,label,select,summary,[role=button]')||t;tp={t:e.timeStamp,n:String(b.id||(b.getAttribute&&b.getAttribute('class'))||b.tagName).split(/\\s+/)[0].replace(/\\d+/g,'#').slice(0,40)}}catch(x){}},true);" +
  "if(LA)new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(e.duration>=3000)lf.push(e)})}).observe({type:'long-animation-frame',buffered:true});" +
  /* Dec 28 2026: a yes/no question (window.confirm) holds the page while the player reads it, and Chrome counts that as one long task ("froze 5-10 s" on
   * Discard all and Restore). The time each question was open is noted here and left out: that is not a freeze. (Chrome's own pauseDuration says 0 for it.) */
  "var lfOf=function(e){return lf.filter(function(q){return q.startTime<=e.startTime+e.duration&&q.startTime+q.duration>=e.startTime})[0]},ask=[];" +
  "['confirm','alert','prompt'].forEach(function(k){var f=W[k];if(typeof f!=='function')return;W[k]=function(){var t=performance.now();try{return f.apply(W,arguments)}finally{ask.push([t,performance.now()]);if(ask.length>20)ask.shift()}}});" +
  "var held=function(e){return ask.reduce(function(n,q){return n+Math.max(0,Math.min(q[1],e.startTime+e.duration)-Math.max(q[0],e.startTime))},0)};" +
  "var why=function(e){var s='';try{var M=W.V2Mock&&W.V2Mock.state&&W.V2Mock.state();s=M?(M.view?'fast':'full'):'-';if(tp&&e.startTime-tp.t<5000&&tp.t<=e.startTime+e.duration)s+=' tap '+tp.n;" +
  "var L=lfOf(e);if(L)s+=[].slice.call(L.scripts||[]).sort(function(a,b){return b.duration-a.duration}).slice(0,3).map(function(q){return ' | '+(q.duration/1000).toFixed(1)+'s '+pth(q.sourceURL)+':'+(q.sourceFunctionName||'?')+'@'+q.sourceCharPosition}).join('')}catch(x){}return s};" +
  "new PerformanceObserver(function(l){l.getEntries().forEach(function(e){var d=e.duration-held(e);if(fz||d<3000)return;fz=1;" +
  "var sent=0,go2=function(){if(sent)return;sent=1;rep('freeze','froze '+(d<5000?'3-5':d<10000?'5-10':'10+')+' s','',0,0,why(e))};if(!LA)return go2();setTimeout(go2,1500);W.addEventListener('pagehide',go2)})}).observe({type:'longtask',buffered:true})}}catch(x){}" +
  "W.addEventListener('error',function(e){if(!e||!e.message)return;rep('error',e.message,e.filename,e.lineno,e.colno)});" +
  "W.addEventListener('unhandledrejection',function(e){var r=e&&e.reason,f='',l=0,c=0,s=r&&r.stack&&String(r.stack).split('\\n'),i,m;" +
  "for(i=0;s&&i<s.length;i++){m=/(https?:\\/\\/[^\\s)]+?):(\\d+):(\\d+)/.exec(s[i]);if(m){f=m[1];l=+m[2];c=+m[3];break}}" +
  "rep('rejection',r&&r.message?(r.name&&r.name!=='Error'?r.name+': ':'')+r.message:String(r),f,l,c)});" +
  /* xcErr(where, e) (Dec 2 2026 audit C1): an error a page caught on purpose so the page keeps going is still reported (k 'caught') and logged */
  "W.xcErr=function(w,r){try{var f='',l=0,c=0,s=r&&r.stack&&String(r.stack).split('\\n'),i,m;for(i=0;s&&i<s.length;i++){m=/(https?:\\/\\/[^\\s)]+?):(\\d+):(\\d+)/.exec(s[i]);if(m){f=m[1];l=+m[2];c=+m[3];break}}" +
  "if(W.console&&console.warn)console.warn('[xcpets] '+w,r);rep('caught',w+': '+(r&&r.message?r.message:String(r)),f,l,c)}catch(x){}}}catch(e){}})();";
const TAG = '<!--err-report-1102-->', SNIP = TAG + '<script>/* err-report-1102: page errors -> message, file, line, build, page only (no wallet, no query string); see tools/build-err-report.js */' + JS + '</script>' + TAG;
const RE = /<!--err-report-1102-->[\s\S]*?<!--err-report-1102-->/;
function apply(h) { h = h.replace(RE, '');
  const nc = h.indexOf('<!--nav-cache-1102-->'), nc2 = nc >= 0 ? h.indexOf('<!--nav-cache-1102-->', nc + 5) : -1;
  if (nc2 >= 0) { const at = nc2 + '<!--nav-cache-1102-->'.length; return h.slice(0, at) + SNIP + h.slice(at); }
  /* a page with no nav-cache guard (tg/index.html): after the charset and the script-heal snippet, which tools/build-script-heal.js also puts
   * right after the charset (both wanting the first place made each builder's --check fail after the other ran) */
  const m = /<meta charset="utf-8">(?:<!--script-heal-1203-->[\s\S]*?<!--script-heal-1203-->)?/i.exec(h); if (!m) throw new Error('no <meta charset> to put the reporter after');
  return h.slice(0, m.index + m[0].length) + SNIP + h.slice(m.index + m[0].length); }
/* A redirect stub (<meta name="xcpets-redirect">, e.g. hall-of-fame.html, watch.html since the Nov 23 page merges) runs no page script:
 * it only forwards to the merged page, which has its own reporter. */
const isRedirect = h => /<meta name="xcpets-redirect"/.test(h);
const pages = () => fs.readdirSync(ROOT).filter(f => /\.html$/.test(f) && !/^practice/.test(f) && !isRedirect(fs.readFileSync(path.join(ROOT, f), 'utf8'))).concat(['templates/game.html', 'tg/index.html']);
module.exports = { SNIP, JS, URL: URL_, apply, pages, RE, isRedirect };
if (require.main === module) {
  const check = process.argv.includes('--check'); let bad = 0;
  pages().forEach(f => { const p = path.join(ROOT, f), h = fs.readFileSync(p, 'utf8'), out = apply(h);
    if (check) { if (h !== out) { bad++; console.log('OUT OF DATE: ' + f + ' (run node tools/build-err-report.js)'); } }
    else if (h !== out) { fs.writeFileSync(p, out); console.log('wrote ' + f); } });
  if (check) { console.log(bad ? bad + ' page(s) out of date' : 'err-report: all ' + pages().length + ' pages current'); process.exit(bad ? 1 : 0); }
}
