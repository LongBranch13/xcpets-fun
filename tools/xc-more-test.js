#!/usr/bin/env node
/* xc-more-test (Dec 11 2026, Jacob: "I wasn't able to find the tokenize option"). On a phone the pet page's one-line tab row hid Family,
 * Token and History past the right edge (phones draw no scrollbar), and other sideways rows hid buttons the same way.
 *  1. guard: every page that loads js/v2-dock.js (every game page) also loads js/xc-more.js.
 *  2. browser (Playwright, a local page, network cut, phone size): a sideways row with buttons past its edge fades on the right (xc-more-r),
 *     fades on both sides mid-way, only on the left at the end; a row that fits and a row with no buttons never fade; a row whose
 *     overflow comes from a style sheet added later is found too.
 *  3. browser: the real pet page tab script (js/v2-pet-tabs.js) shows every tab on screen at phone width, and names the Token tab
 *     "Tokenize" while a step button waits in it.
 *   NODE_PATH=/opt/node-tools/node_modules node tools/xc-more-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m, extra) => { if (c) pass++; else fail++; console.log((c ? 'ok   ' : 'FAIL ') + m + (c || extra == null ? '' : '  [' + extra + ']')); };

/* 1. guard */
const pages = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f) && /js\/v2-dock\.js/.test(rd(f)));
const miss = pages.filter(f => !/<script src="\/?js\/xc-more\.js\?v=0000000000"/.test(rd(f)));
ok(pages.length > 20 && !miss.length, 'every game page (' + pages.length + ') loads js/xc-more.js', miss.join(', '));

function chromium() { for (const m of [process.env.PW, 'playwright-core', 'playwright']) { if (!m) continue; try { return require(m).chromium; } catch (e) { } } return null; }
(async () => {
  const C = chromium(); if (!C) { ok(false, 'playwright is available (run with NODE_PATH=/opt/node-tools/node_modules)'); return done(); }
  const PAGE = '<!doctype html><html><head><meta name="viewport" content="width=device-width">' +
    '<style>body{margin:0;font:14px sans-serif}.row{display:flex;gap:6px;overflow-x:auto;white-space:nowrap;scrollbar-width:none}.row button{flex:0 0 auto;width:120px;height:36px}</style>' +
    '<script src="/js/xc-more.js"></script></head><body>' +
    '<div class="row" id="long"><button>A</button><button>B</button><button>C</button><button>D</button><button>E</button><button>F</button></div>' +
    '<div class="row" id="fits"><button>A</button><button>B</button></div>' +
    '<div class="row" id="words"><span style="display:inline-block;width:2000px">just text</span></div>' +
    '<div class="late" id="late"><button style="width:300px;flex:0 0 auto">1</button><button style="width:300px;flex:0 0 auto">2</button></div>' +
    '<div id="page"><div class="pcard-wrap"></div><div id="pcQuests">Quests here</div><div id="questCard"></div><div id="gear">g</div><div id="bornTraits">t</div><div id="famTree">f</div>' +
    '<div id="pcTok"><button id="pcTokMint">Tokenize: step 1 of 2</button></div><h2>Burn history</h2><div class="scrollx"><table><tbody id="hist"><tr><td>x</td></tr></tbody></table></div></div>' +
    '<script src="/js/v2-pet-tabs.js"></script></body></html>';
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0];
    if (u === '/pet.html') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return r.end(PAGE); }
    const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
  await new Promise(r => srv.once('listening', r)); const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await C.launch(require('./lib/chrome').launchOpts()); let errs = [];
  try {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await cx.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
    const pg = await cx.newPage(); pg.on('pageerror', e => errs.push(String(e)));
    await pg.goto(base + '/pet.html?id=7', { waitUntil: 'load' }); await pg.waitForTimeout(600);
    const cls = id => pg.evaluate(i => { const e = document.getElementById(i); return (e.classList.contains('xc-more-l') ? 'L' : '') + (e.classList.contains('xc-more-r') ? 'R' : ''); }, id);
    ok(await cls('long') === 'R', 'row with buttons past the right edge fades on the right', await cls('long'));
    ok(await cls('fits') === '', 'row that fits never fades', await cls('fits'));
    ok(await cls('words') === '', 'row with no buttons never fades', await cls('words'));
    await pg.evaluate(() => { document.getElementById('long').scrollLeft = 200; }); await pg.waitForTimeout(150);
    ok(await cls('long') === 'LR', 'mid-way: fades on both sides', await cls('long'));
    await pg.evaluate(() => { const e = document.getElementById('long'); e.scrollLeft = e.scrollWidth; }); await pg.waitForTimeout(150);
    ok(await cls('long') === 'L', 'at the end: fades only on the left', await cls('long'));
    await pg.evaluate(() => { const s = document.createElement('style'); s.textContent = '.late{display:flex;overflow-x:auto}'; document.head.appendChild(s); XcMore.scan(); });
    ok(await cls('late') === 'R', 'a row styled by a sheet added later is found', await cls('late'));
    /* 3. pet page tabs */
    await pg.waitForSelector('#ptTabs button', { timeout: 5000 }).catch(() => {}); await pg.waitForTimeout(200);
    const tabs = await pg.evaluate(() => [...document.querySelectorAll('#ptTabs button')].filter(b => !b.hidden).map(b => { const r = b.getBoundingClientRect(); return { t: b.textContent, on: r.left >= 0 && r.right <= innerWidth + 1 && r.width > 0 }; }));
    ok(tabs.length >= 5 && tabs.every(t => t.on), 'pet page: every tab is on screen at phone width', JSON.stringify(tabs));
    ok(tabs.some(t => /Tokenize/.test(t.t)), 'pet page: the Token tab says Tokenize while a step button waits in it', tabs.map(t => t.t).join(' | '));
    const go = await pg.evaluate(() => { const g = document.getElementById('ptTokGo'); return g && !g.hidden ? g.textContent : ''; });
    ok(/Tokenize this pet/.test(go), 'pet page: a Tokenize button shows above the tabs while another tab is open', go);
    await pg.click('#ptTokGo'); await pg.waitForTimeout(200);
    const open = await pg.evaluate(() => [!document.getElementById('ptPane-token').hidden, document.getElementById('ptTokGo').hidden]);
    ok(open[0] && open[1], 'pet page: pressing it opens the Token tab (and the button goes)', JSON.stringify(open));
    await pg.evaluate(() => { document.getElementById('pcTokMint').disabled = true; V2PetTabs.select('quests'); }); await pg.waitForTimeout(1800);
    ok(await pg.evaluate(() => { const g = document.getElementById('ptTokGo'); return !g || g.hidden; }), 'pet page: no Tokenize button when the step cannot be pressed (view only / not the owner)');
    await pg.evaluate(() => { document.getElementById('pcTok').innerHTML = '<div>🎟 Tied!</div>'; }); await pg.waitForTimeout(1800);
    const t2 = await pg.evaluate(() => [...document.querySelectorAll('#ptTabs button')].map(b => b.textContent));
    ok(t2.includes('🎟 Token') && !t2.some(t => /Tokenize/.test(t)), 'pet page: a tied pet\'s tab goes back to Token', t2.join(' | '));
    ok(!errs.length, 'no page errors', errs.join(' / '));
  } finally { await b.close(); srv.close(); }
  done();
})().catch(e => { ok(false, 'browser part threw', e && e.stack || e); done(); });
function done() { console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
