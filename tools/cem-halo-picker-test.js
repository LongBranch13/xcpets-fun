#!/usr/bin/env node
/* The cemetery's Add halo / Feed sheet picks by kind and amount like the raise screen (Dec 1 2026, Evan: "In the resurrection phase I can't
 * select legendary sacrifices. It's going to make me wade through 37,000 common/uncommon/rare before getting to legendaries").
 * This runs the real rules (js/v2-rules.js, same scripts as tools/lib/load-rules.js) and the real js/v2-own.js + js/v2-cem-sacrifice.js in a
 * browser, on a wallet with 37,000 Discarded pets, and checks:
 *  1. the stand-in chance (V2CemSacrifice._chance) is exactly V2Rules.cemResInfo for a zombie holding real pledged pets, for a normal and a
 *     Mythic zombie, at every points total on the way;
 *  2. Add halo: the Legendary chip lists only Legendaries, its "Best odds" chip ticks them all (no Commons), every pet the slider reaches
 *     raises the chance, and Sacrifice sends exactly those pets;
 *  3. the All chip goes lowest rarity first and stops a kind once it no longer raises the chance (no pets burned for nothing);
 *  4. Mythics are never in reach, even when the offer check lets them through;
 *  5. Feed: one meal (the weakest) is ready, each extra pet the slider reaches adds 1+ power;
 *  6. the sheet opens in well under a second with 37,000 pets.
 *   node tools/cem-halo-picker-test.js [--shots DIR] */
'use strict';
const WC = require('./lib/work-clock'); /* time caps grow with the page's load right now (tools/time-cap-guard-test.js) */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
function chromium() { for (const p of [process.env.PW, 'playwright-core', 'playwright']) { if (!p) continue; try { return require(p).chromium; } catch (e) {} } throw new Error('playwright not found'); }
function launchOpts() { const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium'].find(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }); return exe ? { executablePath: exe, args: ['--no-sandbox'] } : {}; }
const SCRIPTS = ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', '@LIVE', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null;

const SETUP = () => {
  const R = window.V2Rules, me = 'bc1qhalo', tip = 978300, b = tip + 1, w = { tip, pets: [], byId: {}, items: {}, itemList: [], cem: { altars: {} } };
  /* 37,000 Discarded pets: 30,000 Common, 4,000 Uncommon, 2,500 Rare, 480 Legendary, 20 Mythic (the sheet must never reach a Mythic) */
  const mix = [[0, 30000], [1, 4000], [2, 2500], [3, 480], [3, 20, true]]; let id = 1000;
  mix.forEach(([t, n, m]) => { for (let i = 0; i < n; i++) { const p = { id: ++id, owner: me, hd: me, tier: t, stage: 3, name: 'Pet ' + id, neglected: i % 7 === 0 }; if (m) { p.stage = 5; p.mythicCare = true; } w.pets.push(p); w.byId[p.id] = p; } });
  const death = { vigor: 30, spark: 30, grit: 30, zoom: 30, luck: 30 };
  const Z = { id: 77, owner: me, name: 'Zed', tier: 2, stage: 3, zombie: { rpl: [], death: Object.assign({}, death), bonus: {}, keep: 1, cap: 3, raisedAt: tip - 100, fedAt: tip - 50 } };
  w.pets.push(Z); w.byId[Z.id] = Z;
  /* the real rules, except the pieces that need a replayed world: who may be offered (every Discarded pet, Mythics too, so the sheet's own
   * Mythic guard is what is tested), and burn plans (one id list per burn) */
  const V = Object.assign(Object.create(R), { cemOfferWhy: (w, p, src) => (p && p.owner === src && p.hd === src ? null : 'no'), cemCost: () => 8.625, cemPetAmount: (w, p) => p,
    cemPlan: (w, kind, z, ids) => ({ tag: 'pet:' + kind + ':' + z + ':' + ids.join('.'), amount: 8.625 * ids.length, ids: ids.slice() }), cemRunsPlan: null,
    /* the rules' count pick (the page's list since PR 491) with this stand-in cemOfferWhy, same order as V2Rules.cemCountPick: by rarity, ripe first (a pledge ripe last), lowest stage, lowest id */
    cemCountPickUI: (w, src, t, b, kind) => { const rl = kind === 'rpl' ? -1 : 1, by = [[], [], [], []]; w.pets.forEach(p => { if (p.owner === src && p.hd === src && p.id !== t && !V.cemOfferWhy(w, p, src)) by[Math.max(0, Math.min(3, p.tier | 0))].push(p); });
      by.forEach(L => L.sort((x, y) => rl * ((y.neglected ? 1 : 0) - (x.neglected ? 1 : 0)) || (x.stage | 0) - (y.stage | 0) || x.id - y.id)); return by; }, isZ: (p) => !!(p && p.zombie && !p.zombie.end) });
  window.T = { R, V, w, Z, me, b, sent: [] };
  window.openSheet = (kind) => { const t0 = performance.now(); V2CemSacrifice.open({ kind, z: Z.id, w, V, R: { lazy() {} }, ME: me, b, send: (L, title) => window.T.sent.push({ L, title }) }); return performance.now() - t0; };
};

/* 1. in Node: the stand-in chance = V2Rules.cemResInfo for a zombie holding real pledged pets (the rules' own cemOfferWhy and odds) */
function chanceCheck(ok) { const Lr = require('./lib/load-rules'), vm = require('vm'), c = Lr.load(), R = c.V2Rules; vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-cem-sacrifice.js'), 'utf8'), c);
  const me = 'bc1qhalo', tip = 978300, b = tip + 1, w = { tip, pets: [], byId: {}, items: {}, itemList: [], cem: { altars: {} }, fights: [], log: [] };
  for (let i = 0; i < 400; i++) { const p = { id: 10 + i, owner: me, hd: me, tier: i % 4, stage: 3, name: 'P' + i, care: 500, lastFed: tip - 10, hatchBlock: tip - 2000, feedDays: {}, stats: { vigor: 9, spark: 9, grit: 9, zoom: 9, luck: 9 } }; w.pets.push(p); w.byId[p.id] = p; }
  const bad = []; let n = 0;
  for (const mythic of [false, true]) { const Z = { id: 7, owner: me, tier: 2, mgDead: mythic ? { block: tip - 500 } : undefined }, ch = c.V2CemSacrifice._chance({ V: R, b }, Z), pick = []; let pts = 0;
    for (const p of w.pets) { pick.push({ id: p.id }); pts += R.CEM.POINTS[p.tier]; const I = R.cemResInfo(w, Object.assign({}, Z, { zombie: { rpl: pick.slice() } }), b); n++;
      if (I.points !== pts || I.chance !== ch(pts)) bad.push({ mythic, pts, rules: I.points + ' / ' + I.chance, mine: ch(pts) }); } }
  ok(n === 800 && bad.length === 0, 'the slider chance equals V2Rules.cemResInfo for real pledged pets (normal + Mythic zombie, ' + n + ' totals)' + (bad.length ? ' ' + JSON.stringify(bad.slice(0, 3)) : '')); }

(async () => {
  const browser = await chromium().launch(launchOpts());
  let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
  chanceCheck(ok);
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('http://halo.test/**', r => r.fulfill({ contentType: 'text/html', body: '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="background:#0f0d1e"></body></html>' }));
    await page.goto('http://halo.test/');
    await page.evaluate(() => { window.XCPETS_BLOCK_HASHES = {}; });
    for (const f of SCRIPTS) { if (f === '@LIVE') { await page.evaluate(() => { window.LiveEngine = { RealCore: window.RealCore }; }); continue; } await page.addScriptTag({ path: path.join(ROOT, f) }); }
    await page.addScriptTag({ path: path.join(ROOT, 'js/v2-own.js') }); await page.addScriptTag({ path: path.join(ROOT, 'js/v2-cem-sacrifice.js') });
    await page.evaluate(SETUP);

    /* 2. Add halo, Legendary chip */
    const ms = await page.evaluate(() => window.openSheet('rpl'));
    const fPage = await page.evaluate(WC.PAGE);
    ok(ms < WC.capAt(1500, fPage), 'the halo sheet opens with 37,000 Discarded pets in ' + Math.round(ms) + ' ms (page ' + fPage.toFixed(1) + 'x slower than quiet)');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, 'halo-phone-open.png') }); }
    const leg = await page.evaluate(() => { const S = V2CemSacrifice._sheet(), cnt = document.querySelector('[data-kn="3"]').textContent; document.querySelector('[data-k="3"]').click();
      const Q = S.build(), best = [...document.querySelectorAll('#csacChips [data-qn]')].pop(); best.click(); const I = S.ids(), w = window.T.w;
      let up = true; for (let n = 1; n < Q.c.length; n++) if (!(Q.c[n] > Q.c[n - 1])) up = false;
      return { cnt, n: Q.list.length, pool: Q.pool, best: best.textContent, ids: I.length, allLeg: I.every(id => w.byId[id].tier === 3 && !w.byId[id].mythicCare), up, chance: document.getElementById('csacG2').textContent, chips: [...document.querySelectorAll('#csacChips [data-qn]')].map(b => b.textContent) }; });
    ok(/^480/.test(leg.cnt), 'the Legendary chip counts 480 Legendaries, Mythics left out (' + leg.cnt + ')');
    ok(leg.pool === 480 && leg.n > 0 && leg.n <= 480, 'the Legendary chip puts only Legendaries in reach (' + leg.n + ' of ' + leg.pool + ')');
    ok(leg.ids === leg.n && leg.allLeg, 'its last chip (' + leg.best + ') ticks those Legendaries and nothing else (' + leg.ids + ' ticked)');
    ok(leg.up, 'every Legendary in reach raises the chance (chance ' + leg.chance + '; chips ' + leg.chips.join(' | ') + ')');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'halo-phone-legendary.png') });
    /* Sacrifice: the Legendary check asks once more, then the plans hold exactly the ticked pets */
    const sent = await page.evaluate(async () => { const S = V2CemSacrifice._sheet(); S.setN(10); const want = S.ids().sort((a, b) => a - b).join(); const go = document.getElementById('csacGo'); go.click(); const warn = go.textContent; go.click();
      const s = window.T.sent.pop(); const got = s ? s.L.flatMap(p => p.ids).sort((a, b) => a - b).join() : ''; return { warn, ok: !!s && got === want, title: s && s.title, open: !!document.getElementById('cemSac') }; });
    ok(/Yes, sacrifice all 10 Legendary/.test(sent.warn), 'Sacrifice with Legendaries asks once more (' + sent.warn + ')');
    ok(sent.ok && !sent.open, 'the burns carry exactly the 10 Legendaries picked (' + sent.title + ')');

    /* 3. All: the most halo points per XCPETS first (Legendary first; every pet costs the same), a kind stops once it adds under 0.05% chance; chips show the price */
    const all = await page.evaluate(() => { window.openSheet('rpl'); const S = V2CemSacrifice._sheet(), Q = S.build(), w = window.T.w, t = Q.list.map(p => p.tier);
      let sorted = true; for (let i = 1; i < t.length; i++) if (t[i] > t[i - 1]) sorted = false; let up = true; for (let n = 1; n < Q.c.length; n++) if (!(Q.c[n] > Q.c[n - 1])) up = false;
      const myth = Q.list.some(p => p.mythicCare); const top = Math.max(...Q.list.map(p => p.tier)), chips = [...document.querySelectorAll('#csacChips [data-qn]')].map(b => b.textContent); return { n: Q.list.length, pool: Q.pool, first: t[0], top, sorted, up, myth, full: Q.full, chips, note: document.getElementById('csacNote').textContent }; });
    ok(all.first === all.top && all.sorted, 'All: most points per XCPETS first, Legendary down (' + all.n + ' in reach of ' + all.pool + ')');
    ok(all.chips.length && all.chips.every(c => /XCPETS/.test(c)), 'every chip shows its XCPETS price (' + all.chips.join(' | ') + ')');
    ok(all.up && all.n < all.pool, 'All: every pet in reach raises the chance; the rest stay out (' + all.note + ')');
    ok(!all.myth && leg.allLeg, 'no Mythic is ever in reach');

    /* 5. Feed */
    const fd = await page.evaluate(() => { window.openSheet('zfeed'); const S = V2CemSacrifice._sheet(), Q = S.build(); let small = 0; for (let n = 2; n < Q.v.length; n++) if (Q.v[n] - Q.v[n - 1] < 1) small++;
      const I = S.ids(), p = window.T.w.byId[I[0]], MS = V2Rules.CEM.MEAL_SHARE, sh = q => MS[q.tier | 0] * (q.neglected ? 1.5 : 1), best = Math.max(...Q.list.map(sh)); return { firstBest: !!p && sh(p) === best, n: Q.list.length, ticked: I.length, first: p && (p.tier + (p.neglected ? 'r' : '')), small, btn: document.getElementById('csacGo').textContent, pw: document.getElementById('csacG1').textContent }; });
    ok(fd.ticked === 1 && fd.firstBest, 'Feed: one meal is ready, the biggest meal per XCPETS first (' + fd.first + ', ' + fd.btn + ')');
    ok(fd.n > 1 && fd.small === 0, 'Feed: every extra pet in reach adds 1+ power (' + fd.n + ' in reach, power ' + fd.pw + ')');
    if (SHOTS) { await page.screenshot({ path: path.join(SHOTS, 'feed-phone.png') }); await page.setViewportSize({ width: 1280, height: 860 }); await page.evaluate(() => { window.openSheet('rpl'); document.querySelector('[data-k="3"]').click(); V2CemSacrifice._sheet().setN(60); }); await page.screenshot({ path: path.join(SHOTS, 'halo-desktop.png') }); }
    ok(!errors.length, 'no script errors (' + errors.join('; ') + ')');
  } finally { await browser.close(); }
  console.log(fails ? fails + ' FAILED' : 'PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
