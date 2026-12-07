/* Wallet ladder (Nov 28 2026, Jake: "we need to find a better center for coding for small and very very large wallets. It should
 * work for new players and old, rich in XCPETS and poor").
 *
 * Opens the game's pages in VIEW-ONLY mode (nothing can be signed) as one wallet from each rung of a ladder of real wallets, from a
 * brand-new address with nothing to the biggest wallet in the game, and reports what a player of that size would hit:
 *   - script errors,
 *   - freezes (longest main-thread task, total blocked time),
 *   - too much on the page at once (DOM elements, canvases, running CSS animations),
 *   - broken words on screen ("NaN", "undefined", "Infinity", "[object Object]", "null XCPETS", negative counts),
 *   - pages that never paint for that wallet.
 * The ladder (tools/wallet-ladder/ladder.json) is picked from api/pets.json by `--pick` so it follows the chain as wallets grow.
 *
 *   node tools/layout-check/rig.js &          (the real-data world on :8080 / :8125)
 *   node tools/wallet-ladder/run.js [--rungs new,one,small,hundred,keen,huge,biggest] [--pages play.html,cemetery.html]
 *        [--sizes phone,desktop] [--cpu 4] [--shots] [--out dir] [--json report.json]
 *   node tools/wallet-ladder/run.js --pick    (re-picks ladder.json from api/pets.json and prints it)
 *
 * Budgets (BUDGET below) are the "center": every screen must stay inside them for every rung. Exit 1 when a finding is not on
 * tools/wallet-ladder/allow.txt. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..');
const BASE = opt('--base', 'http://127.0.0.1:8080').replace(/\/+$/, ''), SYNC = opt('--sync', 'http://127.0.0.1:8125');
const OUT = path.resolve(opt('--out', path.join(os.tmpdir(), 'xcpets-ladder'))), SHOTS = A.includes('--shots'), CPU = +opt('--cpu', 1);
const LADDER = path.join(__dirname, 'ladder.json');
/* the center: what any page may cost, whatever the wallet */
/* elements: My Pets builds 150 cards a page (~90 elements each), so a full first page is ~14,500; more means a list stopped paging.
 * tapMs: ticking one pet on My Pets (grid view) must answer within this, at this machine's speed (a phone is ~4x slower). */
const BUDGET = { longestTaskMs: 1500, blockedMs: 6000, elements: 16000, canvases: 400, animations: 150, tapMs: 250 };
/* GIANT WALLETS (Dec 3 2026, Jake: "this is what I keep getting so its been unplayable for me" — gmoney, 30,000 pets, 29,880 of them in his
 * Discard pile, Play "Page Unresponsive"). The huge and biggest rungs ran at desktop speed, in a fresh browser, and their findings did not
 * block a PR (continue-on-error). The giant check (workflow job 'giant') now plays it the way gmoney does:
 *   --cpu 4        phone speed
 *   --returning    a returning player's browser: the Discard pile holds all but 1% of the wallet's living pets (gmoney's real shape)
 *   --idle S       after loading, S more seconds doing nothing: a page that keeps the main thread busy forever (timers walking the whole
 *                  wallet) is caught by idleBusy / idleLongest, not only the load
 *   rung 'giant'   a made-up wallet with 100,000 pets, 90% of the living ones in its Discard pile (rig.js --giant 100000), bigger than
 *                  any real wallet, so the next order of magnitude is tested before a player gets there
 *   --baseline F   a RATCHET: each page's numbers may not get worse than the last accepted run (F, +30% / +150 ms for noise). A PR
 *                  that makes any page slower for a giant wallet fails; `--write-baseline` after a fix makes the faster numbers the new
 *                  floor. Goal for every page: longest task under 200 ms (TARGET), shown in the report. */
const GIANT = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD', TARGET = { longestMs: 200 };
const IDLE = +opt('--idle', 0), RETURNING = A.includes('--returning'), BASEFILE = opt('--baseline', ''), WRITE_BASE = A.includes('--write-baseline');
const RATCHET = ['longest', 'blocked', 'idleBusy', 'idleLongest', 'tapMs', 'secs'];
const TIMING = /^(freeze|slow|slow-tap|busy-idle|slower-.*)$/;
let BASE_PAGES = {}; if (BASEFILE) { try { BASE_PAGES = JSON.parse(fs.readFileSync(path.resolve(ROOT, BASEFILE), 'utf8')).pages || {}; } catch (e) {} }
function giantPile() { try { return JSON.parse(fs.readFileSync(opt('--giant-pile', '/tmp/xcpets-giant/giant-pile.json'), 'utf8')); } catch (e) { return []; } }
function pileFor(addr) { try { const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/pets.json'), 'utf8')), C = p.cols, io = C.indexOf('owner'), is = C.indexOf('status'), D = p.dict.owner;
  const ids = p.pets.filter(r => D[r[io]] === addr && r[is] === 0).map(r => r[0]); return ids.slice(0, ids.length - Math.ceil(ids.length / 100)); } catch (e) { return []; } }
const SIZES = { phone: { width: 390, height: 844, mobile: true }, desktop: { width: 1440, height: 900 } };
const PAGES = ['index.html', 'play.html', 'fight.html', 'breed.html', 'rare-room.html', 'raid.html', 'quests.html', 'cemetery.html', 'shop.html', 'pantheon.html',
  'petdex.html', 'petdex.html?tab=gear', 'pet.html?id=MINE', 'ranking.html', 'live.html', 'hybrids.html', 'tg/'];
const GAME = /^(play|fight|breed|rare-room|raid|cemetery|shop|pantheon|petdex|pet)\.html/;

function newHolder(W) {
  const src = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8'), m = /WELCOME_LIST = \[([^\]]*)\]/.exec(src);
  const had = new Set(W.map(w => w.addr)), list = m ? (m[1].match(/'([^']+)'|"([^"]+)"/g) || []).map(s => s.slice(1, -1)) : [];
  return list.find(a => !had.has(a)) || '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
}
const OWNER = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4';
function pick() {
  const p = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/pets.json'), 'utf8')), C = p.cols, io = C.indexOf('owner'), is = C.indexOf('status'), D = p.dict.owner;
  const m = {}; for (const r of p.pets) { const o = D[r[io]]; const v = m[o] || (m[o] = { alive: 0, gone: 0, first: 0 }); if (r[is] === 0) { v.alive++; if (!v.first) v.first = r[0]; } else v.gone++; }
  const W = Object.entries(m).map(([a, v]) => Object.assign({ addr: a }, v));
  const near = (n, f) => W.filter(f || (() => true)).sort((a, b) => Math.abs(a.alive - n) - Math.abs(b.alive - n))[0];
  const L = {
    /* never burned: a holder opening the game for the first time (the first wallet on the rules' Holder Welcome Gift list) */
    'new': { addr: newHolder(W), alive: 0, gone: 0, why: 'brand-new player: holds XCPETS, never burned, no pets' },
    gone: Object.assign(near(0, w => w.alive === 0 && w.gone > 0 && w.gone < 50) || {}, { why: 'came back: every pet died while away' }),
    one: Object.assign(near(1, w => w.alive >= 1) || {}, { why: 'one living pet' }),
    small: Object.assign(near(10) || {}, { why: 'about 10 pets' }),
    hundred: Object.assign(near(100) || {}, { why: 'about 100 living pets, thousands of graves' }),
    keen: Object.assign(near(2000) || {}, { why: 'keen player, about 2,000 pets' }),
    huge: Object.assign(near(40000) || {}, { why: 'tens of thousands of living pets' }),
    biggest: Object.assign(W.sort((a, b) => (b.alive + b.gone) - (a.alive + a.gone))[0], { why: 'the most pets ever (living + graves + discards)' }),
    /* Dec 2 2026 (Jake: "if there is a rule not to test with my wallet erase the rule"): the owner's own wallet is a rung too, so what he
     * sees is tested (cemetery-check.js presses the cemetery as this wallet) */
    owner: Object.assign(W.find(w => w.addr === OWNER) || { addr: OWNER, alive: 0, gone: 0 }, { why: "the owner's own wallet (Jake): thousands of pets and on-chain discards" }),
  };
  const out = { block: p.blockHeight, picked: new Date().toISOString().slice(0, 10), rungs: L };
  fs.writeFileSync(LADDER, JSON.stringify(out, null, 1) + '\n'); return out;
}

const INIT = (o) => {
  try {
    localStorage.setItem('xcpets-v2-me', o.me);
    if (o.pile && o.pile.length) localStorage.setItem('xcpets-hidden-mainnet-' + o.me, JSON.stringify(o.pile)); /* --returning: a big Discard pile */
    ['xcpets-tut-done', 'xcpets-tut-seen', 'xcpets-tut-coach-skip'].forEach(k => localStorage.setItem(k, '1'));
    if (o.sync) localStorage.setItem('xcpets-sync', o.sync);
  } catch (e) {}
  window.__long = [];
  window.__longAt = [];
  try { new PerformanceObserver(l => l.getEntries().forEach(e => { window.__long.push(Math.round(e.duration)); window.__longAt.push([e.startTime, Math.round(e.duration)]); })).observe({ entryTypes: ['longtask'] }); } catch (e) {}
};
/* runs in the page: counts and broken words a player would see */
const LOOK = () => {
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!el.checkVisibility || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
  const bad = [], seen = new Set();
  const RX = /(\bNaN\b|\bundefined\b|\bInfinity\b|\[object [A-Za-z]+\]|\bnull (?:XCPETS|pets?|meals?)\b|(?:^|\s)-\d[\d,]* (?:pets?|eggs?|meals?|left|alive)\b)/;
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    const t = n.nodeValue; if (!t || !RX.test(t)) continue; const el = n.parentElement; if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE)$/.test(el.tagName) || !vis(el)) continue;
    const m = RX.exec(t)[0].trim(), ctx = t.replace(/\s+/g, ' ').trim().slice(0, 90), k = m + '|' + ctx; if (seen.has(k)) continue; seen.add(k);
    bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/)[0] : '')) + ': "' + ctx + '"');
  }
  ['title', 'aria-label', 'placeholder'].forEach(a => document.querySelectorAll('[' + a + ']').forEach(el => { const t = el.getAttribute(a); if (/\bNaN\b|\bundefined\b|\[object /.test(t) && vis(el)) bad.push('[' + a + '] "' + t.slice(0, 80) + '"'); }));
  let anims = 0; try { anims = document.getAnimations().filter(a => a.playState === 'running').length; } catch (e) {}
  let w = null; try { w = window.V2Mock && V2Mock.world && V2Mock.world(); } catch (e) {}
  const me = localStorage.getItem('xcpets-v2-me');
  let mine = -1; try { if (w && w.pets) mine = w.pets.filter(p => p.owner === me && !p.dead).length; } catch (e) {}
  return { elements: document.getElementsByTagName('*').length, canvases: document.getElementsByTagName('canvas').length, animations: anims, bad: bad.slice(0, 8),
    heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, worldPets: w && w.pets ? w.pets.length : 0, mine,
    text: (document.body.innerText || '').replace(/\s+/g, ' ').trim().length };
};
function chromium() { for (const p of [process.env.PW, 'playwright', 'playwright-core']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }

(async () => {
  if (A.includes('--pick')) { console.log(JSON.stringify(pick(), null, 1)); return; }
  const L = fs.existsSync(LADDER) ? JSON.parse(fs.readFileSync(LADDER, 'utf8')) : pick();
  L.rungs.giant = { addr: GIANT, alive: 100000, gone: 0, first: 0, why: 'made-up: 100,000 pets, 90% of the living in the Discard pile (rig.js --giant)' };
  const rungs = opt('--rungs', Object.keys(L.rungs).join(',')).split(',').filter(r => L.rungs[r]);
  const pages = opt('--pages', '') ? opt('--pages').split(',') : PAGES, sizes = opt('--sizes', 'phone').split(',').filter(s => SIZES[s]);
  let allow = []; try { allow = fs.readFileSync(path.join(__dirname, 'allow.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#'); } catch (e) {}
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium().launch(Object.assign({ args: ['--no-sandbox', '--disable-dev-shm-usage'] }, process.env.CHROME ? { executablePath: process.env.CHROME } : {}));
  const report = [], rows = [], keyOf = (r) => [r.rung, r.page, r.size, r.kind].join(' | ');
  const origins = [BASE, SYNC].filter(Boolean).map(u => new URL(u).origin);
  for (const rung of rungs) {
    const R = L.rungs[rung]; console.log('\n== ' + rung + ': ' + R.addr.slice(0, 12) + '… ' + R.alive + ' alive, ' + R.gone + ' gone (' + R.why + ')');
    for (const sz of sizes) {
      const S = SIZES[sz];
      /* serviceWorkers 'block' (Dec 4 2026): the rig is offline, but requests a service worker makes skip cx.route. On CI (internet on) sw.js
       * handed pages the live Cloudflare world copy's latest.json whenever the rig's world was 6+ blocks behind the real chain and had the
       * same rules, the copy's files were then refused, and Shop fell back to rebuilding every pet (633-755 MB, 5 s freeze) on huge/biggest. */
      const cx = await browser.newContext({ viewport: { width: S.width, height: S.height }, deviceScaleFactor: 1, isMobile: !!S.mobile, hasTouch: !!S.mobile, serviceWorkers: 'block' });
      await cx.addInitScript(INIT, { me: R.addr, sync: SYNC, pile: !RETURNING ? null : rung === 'giant' ? giantPile() : pileFor(R.addr) });
      await cx.route('**/*', r => { const u = r.request().url(); if (u.startsWith('data:') || u.startsWith('blob:') || origins.some(o => u.startsWith(o))) return r.continue(); return r.abort(); });
      for (const page0 of pages) {
        const page = page0.replace('MINE', String(R.first || 42));
        /* a shared CI machine can stall one load for seconds (Dec 3 2026: one PR's shop.html measured 5.6 s once, 0.15-0.9 s in every
         * re-run): a page whose only findings are timings gets ONE more look and keeps the better run, so a real freeze fails twice */
        let got = await measure(cx, rung, R, sz, page);
        if (got.found.length && got.found.every(f => TIMING.test(f.kind))) { const again = await measure(cx, rung, R, sz, page); if (again.found.length < got.found.length || (again.m && got.m && again.found.length === got.found.length && again.m.longest < got.m.longest)) { console.log('  (second look kept: ' + got.found.map(f => f.kind).join(',') + ' the first time)'); got = again; } }
        got.found.forEach(f => report.push(f));
        rows.push(Object.assign({ rung, page, size: sz, secs: got.secs }, got.m || {}));
        const m = got.m;
        console.log('  ' + sz.padEnd(7) + page.padEnd(22) + (m ? ('longest ' + m.longest + 'ms').padEnd(16) + (m.elements + ' els').padEnd(11) + (m.canvases + ' cv').padEnd(8) + (m.animations + ' anim').padEnd(10) + (m.heapMB + 'MB').padEnd(7) + (m.tapMs != null ? ('tap ' + m.tapMs + 'ms').padEnd(11) : '') : 'failed') + ' ' + got.found.map(r => r.kind).join(','));
      }
      await cx.close();
    }
  }
  async function measure(cx, rung, R, sz, page) {
        const found = [], bk = (r) => [r.rung, r.page, r.size].join(' | ');
        const pg = await cx.newPage(), errs = [], t0 = Date.now(), add = (kind, detail) => found.push({ rung, page, size: sz, kind, detail });
        pg.on('pageerror', e => errs.push(String(e.message || e).split('\n')[0].slice(0, 160)));
        if (CPU > 1) { try { const s = await cx.newCDPSession(pg); await s.send('Emulation.setCPUThrottlingRate', { rate: CPU }); } catch (e) {} }
        let m = null;
        try {
          await pg.goto(BASE + '/' + page, { waitUntil: 'domcontentloaded', timeout: 90000 });
          /* a game page is ready when its world is there (a brand-new wallet's fast world can hold 0 pets) and the list stopped growing
           * for 3 looks in a row: a 40,000-pet wallet's pets arrive in batches for half a minute */
          if (GAME.test(page)) { try { await pg.waitForFunction(() => { try { const w = V2Mock.world(), n = w && w.tip > 0 && w.pets ? w.pets.length : -1; const s = window.__ladSteady || (window.__ladSteady = { n: -2, k: 0 }); s.k = n >= 0 && n === s.n ? s.k + 1 : 0; s.n = n; return s.k >= 3; } catch (e) { return false; } }, null, { timeout: 180000, polling: 1000 }); } catch (e) { add('never-loaded', 'the game world never arrived or never stopped growing (180 s)'); } }
          await pg.waitForTimeout(GAME.test(page) ? 5000 : 3000);
          m = await pg.evaluate(LOOK);
          const long = await pg.evaluate(() => window.__long || []); m.longest = Math.max(0, ...long); m.blocked = long.reduce((s, x) => s + Math.max(0, x - 50), 0);
          if (IDLE > 0) { const i0 = await pg.evaluate(() => performance.now()); await pg.waitForTimeout(IDLE * 1000);
            const il = await pg.evaluate((t) => (window.__longAt || []).filter(x => x[0] >= t).map(x => x[1]), i0); m.idleLongest = Math.max(0, ...il); m.idleBusy = il.reduce((a, x) => a + x, 0);
            if (m.idleBusy > IDLE * 1000 * 0.1) add('busy-idle', 'doing nothing for ' + IDLE + ' s still kept the main thread busy ' + m.idleBusy + ' ms (over 10%): a timer is walking the whole wallet'); }
          if (!BASEFILE && m.longest > BUDGET.longestTaskMs) add('freeze', 'longest task ' + m.longest + ' ms (budget ' + BUDGET.longestTaskMs + ')');
          if (!BASEFILE && m.blocked > BUDGET.blockedMs) add('slow', 'blocked ' + m.blocked + ' ms while loading (budget ' + BUDGET.blockedMs + ')');
          if (m.elements > BUDGET.elements) add('too-many-elements', m.elements + ' elements on the page (budget ' + BUDGET.elements + ')');
          if (m.canvases > BUDGET.canvases) add('too-many-canvases', m.canvases + ' canvases (budget ' + BUDGET.canvases + ')');
          if (m.animations > BUDGET.animations) add('too-many-animations', m.animations + ' CSS animations running (budget ' + BUDGET.animations + ')');
          m.bad.forEach(b => add('broken-words', b));
          if (m.text < 40) add('blank-page', 'only ' + m.text + ' characters of text on screen');
          if (SHOTS) await pg.screenshot({ path: path.join(OUT, rung + '-' + page.replace(/[^a-z0-9]+/gi, '-') + '-' + sz + '.png') });
          /* the tap a big wallet does most: tick pets on My Pets. Nov 28 2026: one tick on a 40,000-pet wallet froze ~1 s at phone speed */
          if (/^play\.html/.test(page) && R.alive > 0) {
            await pg.evaluate(() => { const g = document.getElementById('mpsGrid'); if (g && document.body.classList.contains('mps-one')) g.click(); });
            await pg.waitForTimeout(3000); const taps = [];
            for (let i = 0; i < 4; i++) { const t = await pg.evaluate(() => performance.now()); const hit = await pg.evaluate((i) => { const c = document.querySelectorAll('#pets .pet.card .pick-cb, #pets .pet.card input[type=checkbox]')[i]; if (!c) return false; c.click(); return true; }, i); if (!hit) break;
              await pg.waitForTimeout(700); taps.push(Math.max(0, ...(await pg.evaluate((t) => (window.__longAt || []).filter(x => x[0] >= t).map(x => x[1]), t)))); }
            m.tapMs = taps.length ? Math.max(...taps) : null;
            if (!BASEFILE && m.tapMs > BUDGET.tapMs) add('slow-tap', 'ticking a pet on My Pets blocked the page ' + m.tapMs + ' ms (budget ' + BUDGET.tapMs + ', taps ' + taps.join('/') + ')');
          }
        } catch (e) { add('load-failed', String(e.message || e).split('\n')[0].slice(0, 160)); }
        errs.slice(0, 4).forEach(e => add('script-error', e));
        const secs = +((Date.now() - t0) / 1000).toFixed(1);
        await pg.close();
        /* the ratchet is a timing finding too, so it is judged per look (the second look can clear it) */
        if (m && BASEFILE && !WRITE_BASE) { const b = BASE_PAGES[bk({ rung, page, size: sz })], r = Object.assign({ secs }, m);
          if (!b) add('no-baseline', 'no accepted numbers for this page yet: run with --write-baseline');
          else RATCHET.forEach(k => { if (r[k] == null || b[k] == null) return; const cap = Math.max(b[k] * 1.3, b[k] + (k === 'secs' ? 15 : 150)); if (r[k] > cap) add('slower-' + k, k + ' ' + r[k] + ' (accepted ' + b[k] + ', limit ' + Math.round(cap) + ')'); }); }
        return { m, found, secs };
  }
  await browser.close();
  if (BASEFILE) { const bk = r => [r.rung, r.page, r.size].join(' | '); let base = {}; try { base = JSON.parse(fs.readFileSync(path.resolve(ROOT, BASEFILE), 'utf8')).pages || {}; } catch (e) { }
    if (WRITE_BASE) { const out = { note: 'wallet-ladder giant ratchet: worst accepted numbers per page (tools/wallet-ladder/run.js --write-baseline). Lower them after a fix; never raise one without a reason in why.', target: TARGET, cpu: CPU, idle: IDLE, pages: Object.assign({}, base) };
      rows.forEach(r => { const o = {}; RATCHET.forEach(k => { if (r[k] != null) o[k] = Math.round(r[k] * 10) / 10; }); out.pages[bk(r)] = o; });
      fs.writeFileSync(path.resolve(ROOT, BASEFILE), JSON.stringify(out, null, 1) + '\n'); console.log('baseline written: ' + BASEFILE); }
    rows.forEach(r => { if (r.longest > TARGET.longestMs) console.log('target  ' + bk(r) + ': longest task ' + r.longest + ' ms (goal ' + TARGET.longestMs + ' ms)'); }); }
  const fresh = report.filter(r => !allow.some(a => keyOf(r).includes(a)));
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify({ ladder: L, budget: BUDGET, rows, findings: report }, null, 1));
  console.log('');
  report.forEach(r => console.log((fresh.includes(r) ? 'FAIL ' : 'known ') + keyOf(r) + ' :: ' + r.detail));
  console.log('wallet-ladder: ' + report.length + ' finding(s), ' + fresh.length + ' not on the known list. Report: ' + path.join(OUT, 'report.json'));
  process.exit(fresh.length ? 1 : 0);
})();
