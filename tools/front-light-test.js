/* front-light (Dec 6 2026, cheap-phone audit "light front page", Jake chose "Build all"): the front page's first screen works
 * before the game engine. On a cheap phone with slow 4G the engine (~100 scripts, ~4 MB) takes ~23 s; the hatch conveyor sat
 * empty and a returning player's button said "Hatch your first pet" until it arrived. Now js/v2-front-hero.js loads right after the
 * page's own markup, carries the cast pictures inside itself (tools/build-front-cast.js), and needs nothing from the engine to start.
 *   node tools/front-light-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), hero = fs.readFileSync(path.join(ROOT, 'js/v2-front-hero.js'), 'utf8');
const tag = /<script src="js\/v2-front-hero\.js\?v=[^"]+"(\s+(defer|async))?><\/script>/.exec(html);
ok(tag && !tag[1], 'index.html loads v2-front-hero.js as a plain script (not defer/async: defer waits for every engine script)');
const at = tag ? tag.index : -1, firstEngine = html.search(/<script src="(rjs\/config|js\/v2-chain|js\/v2-split|js\/v2-art)\.js/);
ok(at > html.indexOf('id="homeMore"') && at > html.indexOf('id="hatchBelt"') && at > html.indexOf('id="heroHatch"'), 'it comes after the markup it works on');
ok(firstEngine > 0 && at < firstEngine, 'it comes before the first engine script');
ok(!/PetCore/.test(hero), 'the conveyor no longer waits for js/pet-core.js (part of the engine)');
let chk; try { chk = cp.execFileSync(process.execPath, [path.join(__dirname, 'build-front-cast.js'), '--check'], { encoding: 'utf8' }); } catch (e) { chk = ''; }
ok(/up to date/.test(chk), 'the cast sheet inside v2-front-hero.js matches js/pet-core.js (node tools/build-front-cast.js)');
let chromium; try { chromium = require('playwright').chromium; } catch (e) { console.log('front-light: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  for (const who of ['new', 'wallet']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    if (who === 'wallet') await ctx.addInitScript(() => { try { localStorage.setItem('xcpets-v2-me', '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD'); } catch (e) {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    /* the engine never arrives: every script but the front page's own hero script (and the header) is held back */
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.route(/\.js(\?|$)/, r => /v2-front-hero\.js|v2-header\.js/.test(r.request().url()) ? r.continue() : r.abort());
    await p.goto(base + '/index.html', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    const s = await p.evaluate(() => { const c = document.getElementById('hatchBelt'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0, warm = 0;
      for (let k = 0; k < d.length; k += 4) { if (d[k] + d[k + 1] + d[k + 2] > 0) lit++; if (d[k] > 150 && d[k + 1] > 100 && d[k + 2] < 90) warm++; }
      return { lit, warm, w: c.width, engine: !!(window.V2Mock || window.PetCore), btn: document.getElementById('heroHatchTxt').textContent.trim(), href: document.getElementById('heroHatch').getAttribute('href') }; });
    ok(!s.engine, who + ': the engine really is missing in this check');
    ok(s.lit > 2000 && s.w === 200, who + ': the conveyor is drawn without the engine, phone width (' + s.lit + ' lit pixels, ' + s.w + ' wide)');
    ok(s.warm > 30, who + ': cast pets ride the conveyor (doge/legendary colours seen: ' + s.warm + ')');
    if (who === 'wallet') ok(s.btn === 'Play' && s.href === 'play.html', 'wallet: the big button already says Play');
    else ok(/Hatch your first pet/.test(s.btn) && /practice\.html/.test(s.href), 'new: the big button says Hatch your first pet');
    ok(!errs.length, who + ': no page errors ' + errs.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await b.close(); server.close();
  console.log('front-light: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
