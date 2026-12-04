#!/usr/bin/env node
/* script-heal-1203 test (Dec 3 2026). Chrome now and then cancels a page's core script downloads mid-load (rjs/config.js onward);
 * the page used to carry on without them ("Cannot read properties of undefined (reading 'read')"). tools/build-script-heal.js puts a
 * snippet first in every page that stops such a half-loaded page and reloads it once. This test:
 *  1. every page (and every practice page) carries exactly one current snippet, first thing after <meta charset>;
 *  2. in real Chrome, on a small test page: a core script that fails once heals with one reload and nothing runs without it; one that
 *     keeps failing reloads only once (no loop) and is reported; a boot loader's async=false script heals too; async / defer extras
 *     and other sites' scripts never cause a reload. */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..'), H = require('./build-script-heal.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

/* 1 · pages */
const chk = cp.spawnSync(process.execPath, [path.join(__dirname, 'build-script-heal.js'), '--check'], { encoding: 'utf8' });
ok(chk.status === 0, 'build-script-heal --check: ' + chk.stdout.trim().split('\n').pop());
const all = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f)).concat(['templates/game.html', 'tg/index.html']);
all.forEach(f => { const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (H.isRedirect(s)) return ok(!/<script src=/.test(s), f + ': redirect stub runs no page script');
  ok(s.split(H.SNIP).length === 2 && (s.match(/<!--script-heal-1203-->/g) || []).length === 2, f + ': exactly one current script-heal snippet');
  const at = s.indexOf('<!--script-heal-1203-->'), firstSrc = s.search(/<script[^>]* src=/);
  ok(at >= 0 && (firstSrc < 0 || at < firstSrc), f + ': snippet comes before every page script'); });

/* 2 · in Chrome */
function chromium() { for (const p of [process.env.PW, 'playwright-core', 'playwright']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } return null; }
const C = chromium();
if (!C) { console.log('script-heal-test: ' + pass + ' pass, ' + fail + ' fail (Chrome part skipped: playwright not installed)'); process.exit(fail ? 1 : 0); }
const exe = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const STUB = "<script>window.xcErr=function(w,e){navigator.sendBeacon('/said',w+'|'+(e&&e.message))}</script>";
let hits = {}, said = [], plan = {}, CUR = '';
const page = (body) => '<!doctype html><html><head><meta charset="utf-8">' + H.SNIP + STUB + body + '</head><body><p>ok</p></body></html>';
const PAGES = {
  '/core.html': page('<script src="/a.js"></script><script src="/b.js"></script>'),
  '/boot.html': page('<script src="/a.js"></script><script>document.addEventListener("DOMContentLoaded",function(){var s=document.createElement("script");s.src="/c.js";s.async=false;document.head.appendChild(s)})</script>'),
  '/extras.html': page('<script src="/a.js"></script><script src="/d.js" async></script><script src="/e.js" defer></script><script src="http://other.invalid/x.js"></script>'),
};
const JS = { '/a.js': 'window.A={x:1};', '/b.js': 'window.B=A.x;', '/c.js': 'window.Cc=1;', '/d.js': 'window.D=1;', '/e.js': 'window.E=1;' };
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; hits[u] = (hits[u] || 0) + 1;
  if (u === '/said') { let b = ''; q.on('data', d => b += d); q.on('end', () => { said.push(b); r.writeHead(204); r.end(); }); return; }
  if (PAGES[u]) { r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); return r.end(PAGES[u]); }
  if (JS[u]) { const p = plan[u] || 0;
    /* 'page1': fail while the page has loaded only once (Chrome may retry a dropped connection by itself, so count page loads, not hits) */
    if (p === 'always' || (p === 'page1' && (hits[CUR] || 0) < 2) || (p > 0 && hits[u] <= p)) { if (u === '/b.js') return q.socket.destroy(); r.writeHead(404); return r.end(); } /* a dropped connection and a 404 */
    r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); return r.end(JS[u]); }
  r.writeHead(404); r.end(); });
(async () => {
  await new Promise(res => srv.listen(0, '127.0.0.1', res)); const O = 'http://127.0.0.1:' + srv.address().port;
  const b = await C.launch(Object.assign({ args: ['--no-sandbox'] }, exe ? { executablePath: exe } : {}));
  async function run(url, p) { hits = {}; said = []; plan = p; CUR = url; const cx = await b.newContext(), pg = await cx.newPage(), errs = [];
    await cx.route(u => !u.href.startsWith(O), r => r.abort());
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(O + url, { waitUntil: 'load' }).catch(() => {}); await pg.waitForTimeout(1500); await pg.waitForLoadState('load').catch(() => {}); await pg.waitForTimeout(500);
    const st = await pg.evaluate(() => ({ A: !!window.A, B: window.B, C: window.Cc, D: window.D, E: window.E, healed: window.__xcpHealed || '', failed: window.__xcpScriptFail || '' })).catch(e => ({ err: e.message }));
    await cx.close(); return { st, errs, loads: hits[url] || 0, said: said.slice() }; }

  let r = await run('/core.html', { '/a.js': 1 });
  ok(r.loads === 2 && r.st.A && r.st.B === 1 && !r.errs.length, 'core script fails once: one reload, page whole, no errors ' + JSON.stringify(r));
  ok(r.st.healed === '/a.js' && r.said.some(s => /^script-heal\|\/a\.js/.test(s)), 'the healed page reports script-heal ' + JSON.stringify(r.said));
  r = await run('/core.html', { '/b.js': 'page1' });
  ok(r.loads === 2 && r.st.B === 1 && !r.errs.length, 'a dropped connection (not just a 404) heals the same way ' + JSON.stringify(r));
  r = await run('/core.html', { '/a.js': 'always' });
  ok(r.loads === 2, 'a script that keeps failing reloads only once, no loop (' + r.loads + ' loads)');
  ok(r.errs.length === 1 && /A is not defined|reading 'x'/.test(r.errs[0]), 'nothing ran in the first, stopped page; only the second shows the break ' + JSON.stringify(r.errs));
  ok(r.said.some(s => /^script-load\|\/a\.js did not load \(again after a reload\)/.test(s)), 'the second failure is reported ' + JSON.stringify(r.said));
  r = await run('/boot.html', { '/c.js': 1 });
  ok(r.loads === 2 && r.st.C === 1 && !r.errs.length, "a boot loader's async=false script heals too " + JSON.stringify(r));
  r = await run('/extras.html', { '/d.js': 'always', '/e.js': 'always' });
  ok(r.loads === 1 && r.st.A && !r.st.D && !r.st.E && !r.said.length, 'async / defer extras and other sites never reload the page ' + JSON.stringify(r));
  r = await run('/core.html', {});
  ok(r.loads === 1 && r.st.B === 1 && !r.said.length, 'a normal load is untouched ' + JSON.stringify(r));
  await b.close(); srv.close();
  console.log('script-heal-test: ' + pass + ' pass, ' + fail + ' fail'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL error', e && e.stack); process.exit(1); });
