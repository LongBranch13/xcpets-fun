#!/usr/bin/env node
/* Load guard (Dec 3 2026). A page's engine scripts (rjs/config.js, the rules, chain, wallet, pet-core ...) are plain parser scripts. When one
 * failed to download (a phone dropping one request; the layout-check robot lost rjs/config.js on pet.html and tokens.html), every script after
 * it that reads its global threw ("reading 'read'", "reading 'network'") and the page stayed half-broken with no message.
 * This tool writes, on every page:
 *   - one small helper (window.XG) right before the first guarded script;
 *   - XG(src, 'Global') right after each guarded script: when its global is missing (or, for the two files that replace an earlier one,
 *     unchanged) AND the browser never received the file, the same file is asked for again at once, before the scripts that need it;
 *     a file that arrived but did not set its global is never run twice;
 *   - onerror on the scripts the boot loaders add later (js/v2.js, js/v2-render.js ...);
 *   - if anything is still missing when the page is parsed, or a later script fails: a "Could not load the game ... Retry" bar (same words as v2-chain.js's own missing-rules panel, so tools/chain-deps-browser-test.js reads one message).
 * 404.html answers any address (/pet/123), so its links start with '/': both forms are guarded.
 * Idempotent: run it after adding a page or a guarded script. tools/load-guard-test.js fails when a page is not up to date.
 *   node tools/load-guard.js [--check] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
/* file -> the global it sets. '!' = it replaces an object an earlier file set under the same name (rjs/ then js/). */
const GUARD = {
  'rjs/config.js': 'XCPETS_CONFIG', 'rjs/pet-core.js': 'PetCore', 'rjs/game-core.js': 'GameCore', 'rjs/bonus-gear.js': 'BonusGear', 'rjs/real-core.js': 'RealCore',
  'rjs/chain.js': 'Chain', 'rjs/wallet.js': 'Wallet', 'rjs/burn-core.js': 'BurnCore', 'js/v2-wallet.js': 'V2Wallet', 'js/pet-core.js': '!PetCore', 'js/bonus-gear.js': '!BonusGear',
  'js/v2-gear.js': 'V2Gear', 'js/v2-fit.js': 'V2Fit', 'js/v2-rules.js': 'V2Rules', 'js/v2-art.js': 'XcpArt', 'js/v2-split.js': 'V2Split', 'js/v2-chain.js': 'V2Mock',
  'js/species-registry.js': 'XcpSpecies', 'js/v2-boot-sync.js': 'V2BootSync', 'js/v2-resume.js': 'XcpResume', 'js/block-hashes.js': 'XCPETS_BLOCK_HASHES',
  'js/v2-own.js': 'V2Own', 'js/v2-sales.js': 'V2Sales', 'js/v2-view.js': 'V2View', 'js/v2-merge.js': 'V2Merge'
};
const BAR = 'var b=document.getElementById("v2boot"),m=document.createElement("div");m.id="loadMissing";m.setAttribute("role","alert");m.style.cssText="position:sticky;top:0;z-index:99999;background:#3a1010;color:#fff;font:700 15px system-ui,sans-serif;text-align:center;padding:10px";m.innerHTML="Could not load the game: part of the page did not arrive (weak connection?). <button type=\\"button\\" onclick=\\"location.reload()\\" style=\\"font:inherit;margin-left:8px\\">Retry</button>";if(b){b.textContent="";b.appendChild(m);}else if(document.body)document.body.insertBefore(m,document.body.firstChild);';
const HELPER = '<script>/* load-guard (Dec 3 2026, tools/load-guard.js): an engine script that failed to download is asked for again at once; still missing = a Retry bar */' +
  '(function(w,d){var L=[],shown=0;function bar(){if(shown)return;shown=1;function go(){' + BAR + '}if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",go);else go();}' +
  'function got(src){try{var e=performance.getEntriesByName(new URL(src,location.href).href);for(var i=0;i<e.length;i++)if(e[i].decodedBodySize>0)return true;}catch(x){}return false;}' +
  'w.XG=function(src,g){var r=g.charAt(0)==="!",n=r?g.slice(1):g,k="__xg_"+n,p=w[k],miss=!w[n]||(r&&w[n]===p);if(miss){L.push([n,r?p:null]);if(!got(src))d.write(\'<script src="\'+src+\'"><\\/script><script>XGc()<\\/script>\');else w.XGc();}w[k]=w[n];};' +
  /* right after the second try: still missing = the page is marked failed at once (js/v2-chain.js then does not boot a game it cannot run:
   * with rjs/chain.js missing for good the page froze) and the bar shows */
  'w.XGc=function(){for(var i=0;i<L.length;i++){var v=w[L[i][0]];if(!v||v===L[i][1]){w.XCPETS_LOAD_FAILED=L[i][0];bar();return;}}};' +
  'w.XGfail=function(){w.XCPETS_LOAD_FAILED=w.XCPETS_LOAD_FAILED||"loader";bar();};' +
  'd.addEventListener("DOMContentLoaded",function(){w.XGc();});})(window,document);</script>';
const pages = () => fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).concat(fs.readdirSync(path.join(ROOT, 'templates')).filter(f => f.endsWith('.html')).map(f => 'templates/' + f));
function strip(h) {
  /* the first version (config-guard, two inline scripts after rjs/config.js) and every earlier run of this tool */
  h = h.replace(/<script>\/\* config-guard \(Dec 3 2026\)[\s\S]*?<\\\/script>'\);\}<\/script>/g, '').replace(/<script>\/\* config-guard: still missing[\s\S]*?<\/script>/g, '');
  h = h.replace(/<script>\/\* load-guard \(Dec 3 2026[\s\S]*?\}\)\(window,document\);<\/script>/g, '').replace(/<script>XG\("[^"]+","!?[A-Za-z_0-9]+"\)<\/script>/g, '');
  h = h.replace(/t\.async=false;t\.onerror=function\(\)\{window\.XGfail&&XGfail\(\)\};/g, 't.async=false;');
  return h;
}
function build(h) {
  h = strip(h); let first = -1;
  h = h.replace(/<script src="(\/?)((rjs|js)\/[a-z0-9-]+\.js)(\?v=[^"]*)?"><\/script>/g, (all, lead, file, d, q, at) => {
    const g = GUARD[file]; if (!g) return all;
    if (first < 0) first = at;
    return all + '<script>XG("' + lead + file + (q || '') + '","' + g + '")</script>';
  });
  if (first < 0) return h;
  h = h.slice(0, first) + HELPER + h.slice(first);
  return h.replace(/t\.async=false;document\.body\.appendChild\(t\)/g, 't.async=false;t.onerror=function(){window.XGfail&&XGfail()};document.body.appendChild(t)');
}
if (require.main === module) {
  const check = process.argv.includes('--check'); let bad = 0;
  for (const f of pages()) { const p = path.join(ROOT, f), h = fs.readFileSync(p, 'utf8'), o = build(h); if (o !== h) { bad++; if (check) console.log('not up to date: ' + f); else { fs.writeFileSync(p, o); console.log('guarded ' + f); } } }
  if (check) { console.log(bad ? bad + ' page(s) need node tools/load-guard.js' : 'load-guard: every page up to date'); process.exit(bad ? 1 : 0); }
}
module.exports = { GUARD, HELPER, build, strip, pages };
