/* Freeze doctor (Dec 4 2026, Jake: the Cemetery froze on his laptop but never in Incognito or on the test rig, so the cause is something saved
 * in his own browser). Opening any page with ?doctor=1 turns it on for that tab (sessionStorage, so it follows him from page to page); ?doctor=0
 * turns it off. It records every frame that froze the page 0.7 s or more with the scripts that ran in it (Chrome / Edge long-animation-frame),
 * plus the NAMES and sizes of what the site saved in this browser (never the values, except a few on/off settings; wallet addresses are cut),
 * IndexedDB names, the service worker, caches and the page mode. Nothing is sent anywhere: a yellow button copies the report for the player
 * to paste to us. Display / diagnostics only: no game rule, read or wallet path. Loaded by js/v2-header.js. */
(function(){if(window.__xcDoctor)return;window.__xcDoctor=1;
var R={t:new Date().toISOString(),page:location.pathname,ls:[],lsTotal:0,freezes:[],notes:{}};
function scrub(s){return String(s).replace(/\b(bc1|tb1)[a-z0-9]{20,90}\b/gi,'<addr>').replace(/\b[13][a-km-zA-HJ-NP-Z1-9]{25,34}\b/g,'<addr>');}
try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i),v=localStorage.getItem(k)||'';R.lsTotal+=k.length+v.length;R.ls.push([scrub(k),v.length]);}R.ls.sort(function(a,b){return b[1]-a[1]});R.ls=R.ls.slice(0,40);}catch(e){R.notes.lsErr=String(e)}
try{['xcpets-sync','xcpets-worker-ms','xcpets-cem-sfx','xcpets-mode-v1','xcpets-snap-recheck','xcpets-v2-view','xcpets-v2-wallet-provider'].forEach(function(k){var v=localStorage.getItem(k);R.notes[k]=v==null?null:(k==='xcpets-sync'?'SET (custom server)':scrub(v).slice(0,60));});
 var off=[];for(var j=0;j<localStorage.length;j++){var kk=localStorage.key(j);if(/^xcpets-snap-off-/.test(kk))off.push(kk.slice(16,26));}R.notes.snapOff=off;}catch(e){}
try{R.notes.ua=navigator.userAgent.slice(0,140);R.notes.cores=navigator.hardwareConcurrency;R.notes.mem=navigator.deviceMemory;}catch(e){}
try{navigator.storage.estimate().then(function(x){R.notes.storeMB=Math.round(x.usage/1e6);R.notes.storeBy=x.usageDetails?Object.keys(x.usageDetails).reduce(function(o,k){o[k]=Math.round(x.usageDetails[k]/1e6);return o},{}):null;});}catch(e){}
try{indexedDB.databases().then(function(d){R.notes.idb=d.map(function(x){return x.name})});}catch(e){}
try{navigator.serviceWorker.getRegistrations().then(function(r){R.notes.sw=r.map(function(x){return x.active&&x.active.scriptURL.split('/').pop()})});caches.keys().then(function(k){R.notes.caches=k});}catch(e){}
try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){if(e.duration<700)return;R.freezes.push({ms:Math.round(e.duration),scripts:Array.prototype.slice.call(e.scripts||[]).sort(function(a,b){return b.duration-a.duration}).slice(0,4).map(function(s){return Math.round(s.duration)+'ms '+(s.sourceURL||'').split('/').pop().split('?')[0]+':'+(s.sourceFunctionName||'?')+'@'+s.sourceCharPosition+' ('+scrub(s.invoker||'').slice(0,60)+')'})});});}).observe({type:'long-animation-frame',buffered:true});}catch(e){R.notes.loafErr=String(e)}
var b=document.createElement('button');b.textContent='📋 Copy freeze report';b.style.cssText='position:fixed;z-index:2147483647;left:12px;bottom:70px;padding:12px 16px;font:bold 15px sans-serif;background:#ffc93c;color:#000;border:3px solid #000;border-radius:8px;cursor:pointer';
b.onclick=function(){try{var S=window.V2Mock&&V2Mock.state();R.notes.mode={view:!!(S&&S.view),viewVerify:!!(S&&S.viewVerify),verified:!!(S&&S.verified),tip:S&&S.tip,rows:S&&S.rows&&S.rows.length,ops:S&&S.ops&&S.ops.length,pets:(function(){try{return V2Mock.world().pets.length}catch(e){return -1}})()};}catch(e){R.notes.modeErr=String(e)}
var t=JSON.stringify(R);navigator.clipboard.writeText(t).then(function(){b.textContent='✅ Copied: paste it to Claude ('+R.freezes.length+' freezes)'},function(){prompt('Copy this:',t)});};(function add(){if(document.body)document.body.appendChild(b);else document.addEventListener('DOMContentLoaded',add);})();
console.log('XCPETS freeze report is recording. Tap around until it freezes, then press the yellow button.');})();
