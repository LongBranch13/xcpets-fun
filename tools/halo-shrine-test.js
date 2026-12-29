#!/usr/bin/env node
/* The halo scene (js/v2-halo-shrine.js, Dec 29 2026, Jake: "Adding halo points should be more fun") and the Cemetery screen that uses it.
 *  1. picks (V2HaloShrine.trim / fill): whatever is tapped, the rules never call a pet wasted (V2Rules.cemCountPlan offers the burn, random piles and
 *     random pet numbers), and "Fill it" fills the halo with the fewest pets (checked against every smaller number)
 *  2. cemetery-lean.html on a pretend game server, phone size: the odds shown are the rules' own, a tap adds one pet, a hold adds a stream,
 *     Undo / Clear / Fill it / Swap work, the plan asks for exactly the picked counts, picks and the scene survive a new block, a burn still
 *     on its way counts first, a full halo offers no pets, and an older server (no pictures) still works; reduced motion keeps still
 *   node tools/halo-shrine-test.js [--shots DIR] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.resolve(__dirname, '..');
const si = process.argv.indexOf('--shots'), SHOTS = si > 0 ? process.argv[si + 1] : null;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const c = require('./lib/load-rules').load(), V = c.V2Rules; vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-halo-shrine.js'), 'utf8'), c);
const S = c.V2HaloShrine, P = V.CEM.POINTS, B = 985000, me = 'bc1qhalo';
const chance = (pts, mg) => V.cemResInfo({ byId: {}, items: {}, pets: [], cem: { altars: {} } }, { id: 77, owner: me, tier: 2, mgDead: mg ? 1 : undefined, zombie: { halo: pts, rpl: [] } }, B);

/* 1. the picks against the rules */
{ let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; }; let waste = 0, short = 0, more = 0, n = 0, wasted = 0;
  const death = { vigor: 30, spark: 30, grit: 30, zoom: 30, luck: 30 };
  for (let i = 0; i < 400; i++) { const full = 100, start = rnd(100), gap = full - start, have = [rnd(130), rnd(40), rnd(12), rnd(5)]; let cnt = [0, 0, 0, 0];
    for (let t = 0; t < 40; t++) { const k = rnd(4); if (cnt[k] < have[k] && S.sum(cnt, P) < gap) { cnt[k]++; cnt = S.trim(cnt, P, gap); } }
    const f = S.fill(have, P, gap), max = S.sum(have, P);
    for (const pick of [cnt, f]) { if (!S.count(pick)) continue; n++; const w = V.replay([], { tip: B - 1 }), ids = []; let id = 1000;
      /* at its power ceiling (keep 0): a pet that lights nothing adds nothing, the strictest case */
      w.byId[77] = { id: 77, owner: me, tier: 2, stage: 3, zombie: { halo: start, rpl: [], death, bonus: {}, keep: 0, cap: 3, raisedAt: B - 100, fedAt: B - 50 } };
      const order = []; pick.forEach((x, k) => { for (let j = 0; j < x; j++) order.push([rnd(1e6), k]); }); order.sort((a, b) => a[0] - b[0]).forEach(o => { w.pets.push(w.byId[++id] = { id, owner: me, hd: me, tier: o[1], stage: 1, hatchBlock: B - 600, bornBlock: B - 1500, feedDays: {}, lastFed: B - 20, stats: {}, bonus: {}, worn: {} }); ids.push(id); });
      if (!V.cemCountPlan(w, 'rpl', 77, ids, me, B)) waste++;
      if (!wasted && start + S.sum(pick, P) >= full && ids.length < 200) { w.pets.push(w.byId[++id] = { id, owner: me, hd: me, tier: 0, stage: 1, hatchBlock: B - 600, bornBlock: B - 1500, feedDays: {}, lastFed: B - 20, stats: {}, bonus: {}, worn: {} }); w.tip++; wasted = V.cemCountPlan(w, 'rpl', 77, ids.concat(id), me, B) ? 0 : 1; } }
    if (S.sum(f, P) < Math.min(gap, max)) short++;
    /* the fewest: the top (count - 1) rarities can not reach the same points */
    let left = S.count(f) - 1, best = 0; for (let k = 3; k >= 0 && left > 0; k--) { const u = Math.min(left, have[k]); best += u * P[k]; left -= u; } if (S.sum(f, P) >= gap && best >= gap) more++; }
  ok(wasted === 1, 'control: one pet more than a full halo needs is refused');
  ok(n > 500 && !waste, 'picks: the rules call no pet wasted in ' + n + ' random picks' + (waste ? ' (' + waste + ' refused)' : ''));
  ok(!short && !more, 'Fill it: fills the halo when the pile can, with the fewest pets'); }

/* 2. the page */
const T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2' };
(async () => {
  let pw; for (const p of ['playwright', 'playwright-core']) { try { pw = pw || require(p); } catch (e) { } }
  const exe = process.env.CHROME || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined), br = await pw.chromium.launch(Object.assign({ args: ['--no-sandbox'] }, exe ? { executablePath: exe } : {}));
  const pct = x => Math.round(x * 1000) / 10 + '%';
  async function open(o) {
    const cx = await br.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: o.still ? 'reduce' : 'no-preference', serviceWorkers: 'block' }), pg = await cx.newPage(), st = Object.assign({ tip: B - 1, points: 0, plans: [], errors: [], mempool: [] }, o);
    pg.on('pageerror', e => st.errors.push(e.message)); pg.on('console', m => { if (/halo|cem fun/.test(m.text())) st.errors.push(m.text()); });
    await cx.addInitScript(a => { localStorage.setItem('xcpets-v2-me', a); localStorage.setItem('xcpets-sync', 'http://node.test'); window.EventSource = function () { window.__es = this; this.close = function () { }; }; }, me);
    const art = { species: 'pepe', background: 'solid', bgColor: '#223344', pattern: 'none' };
    await cx.route('**/*', r => { const u = new URL(r.request().url()), J = j => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(j) });
      if (u.host === 'node.test') { if (!/place\/cem/.test(u.pathname)) return r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }); const q = u.searchParams;
        if (q.get('view') === 'plan') { st.plans.push(q.get('kind') + ':' + q.get('id') + ':' + q.get('cnt')); return J({ ok: true, tip: st.tip, plans: [{ tag: 'pet:rr:2D:L1', amount: 4.3125 }], total: 4.3125, n: 1, why: null }); }
        if (q.get('view') !== 'zombie') return J({ ok: true, tip: st.tip, mempool: st.mempool, anim: null });
        const I = chance(st.points, st.mg); return J({ ok: true, tip: st.tip, mempool: st.mempool, mine: true, zombie: { id: 77, name: 'Zed', species: 'pepe', tier: 2, stage: 3, owner: me, art, mgDead: st.mg ? 1 : undefined },
          view: { power: 100, times: 2, cap: 3, hunger: 1, hungerLeft: 400, res: { chance: I.chance, points: I.points } }, feed: [{ n: 1 }, { n: 1 }, { n: 1 }, { n: 1 }], costs: { zmeal: 4.3125, rpl: 4.3125, resurrect: 100 },
          halo: { avail: [200, 40, 12, 9], tiers: [3], curve: [0, 0], points: I.points, chance: I.chance, pics: st.old ? undefined : [0, 1, 2, 3].map(k => [{ id: 100 + k, tier: k, stage: 2, art }]) } }); }
      if (u.host !== 'pets.test') return r.abort(); const f = path.join(ROOT, u.pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: T[f.split('.').pop()] || 'application/octet-stream', body: fs.readFileSync(f) }); });
    await pg.goto('http://pets.test/cemetery-lean.html#z=77', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#clHpts', { timeout: 60000 }); await pg.waitForTimeout(400); st.pg = pg; st.cx = cx;
    st.odds = () => pg.$eval('#clOdds .cl-big', e => e.textContent); st.txt = s => pg.$eval(s, e => e.textContent); st.shot = n => SHOTS && (fs.mkdirSync(SHOTS, { recursive: true }), pg.locator('#clHaloBox').screenshot({ path: path.join(SHOTS, n + '.png') }));
    return st; }
  try {
    const a = await open({}), p = a.pg;
    ok(await a.odds() === pct(chance(0).chance) && await p.isDisabled('#clHaloGo'), 'opens with nothing picked and the odds it has now (' + await a.odds() + ')');
    await p.click('[data-jar="3"]'); ok(await a.odds() === pct(chance(33).chance), 'one Legendary: ' + await a.odds() + ', the rules\' own odds at 33 points');
    ok(/GIVE 1 PET · 4\.31 XCPETS/.test(await a.txt('#clHaloGo')), 'the button shows the price: ' + await a.txt('#clHaloGo'));
    await p.click('#clHUndo'); ok(await a.odds() === pct(chance(0).chance), 'Undo sends it home');
    await p.locator('[data-jar="1"]').scrollIntoViewIfNeeded(); const b = await p.locator('[data-jar="1"]').boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.waitForFunction(() => +document.querySelector('[data-jar="1"] em').textContent.slice(1) >= 5, null, { timeout: 15000 }); await p.mouse.up();
    const held = +(await a.txt('[data-jar="1"] em')).slice(1); await p.waitForTimeout(500); ok(+(await a.txt('[data-jar="1"] em')).slice(1) === held, 'a hold sends a stream (' + held + ' pets) and stops when let go');
    ok(await p.isVisible('#clHTip'), 'many low pets: it says rarer ones light the same for less'); await p.click('#clHSwap'); ok(!(await p.isVisible('#clHTip')) && +(await a.txt('#clHpts')).split(' ')[0] >= held * 3, 'Swap lights at least as much with fewer pets: ' + await a.txt('#clHaloSum'));
    await a.shot('swap'); await p.click('#clHNone'); await p.click('#clHFill'); ok(await a.odds() === pct(chance(100).chance) && await p.isDisabled('[data-jar="0"]'), 'Fill it: best odds (' + await a.odds() + '), and no more pets go in');
    await p.waitForTimeout(1800); await a.shot('full');
    /* a new block repaints the screen: same picks, same scene */
    a.tip++; await p.evaluate(t => { window.__cv = document.querySelector('.hs-cv'); window.__h = document.getElementById('clHpts'); window.__es.onmessage({ data: JSON.stringify({ tip: t, ck: t }) }); }, a.tip); await p.waitForFunction(() => document.getElementById('clHpts') && document.getElementById('clHpts') !== window.__h, null, { timeout: 15000 });
    ok(await p.evaluate(() => document.querySelector('.hs-cv') === window.__cv) && await a.odds() === pct(chance(100).chance), 'a new block keeps the picks and the scene');
    await p.click('#clHaloGo'); await p.waitForSelector('#clSheetT'); ok(a.plans[a.plans.length - 1] === 'rpl:77:1.0.0.3', 'the server plans exactly the picked pets (' + a.plans.join() + ')'); await p.click('#clNo');
    ok(await a.odds() === pct(chance(100).chance), 'closing the sheet keeps the picks'); ok(!a.errors.length, 'no page errors' + (a.errors.length ? ': ' + a.errors.join(' | ') : '')); await a.cx.close();

    const w = await open({ points: 33, mempool: [{ tx: 'ab', tag: 'pet:rr:' + (77).toString(32).toUpperCase() + ':R2L1' }] });
    ok(await w.odds() === pct(chance(86).chance) && /3 pets are already counted/.test(await w.txt('#clHaloBox')), 'a burn on its way counts first: ' + await w.odds()); await w.cx.close();
    const f = await open({ points: 100 }); ok(!(await f.pg.$('[data-jar]')) && /halo is full/.test(await f.txt('#clHaloBox')), 'a full halo asks for no pets'); await f.cx.close();
    const m = await open({ mg: 1, old: 1, still: 1 }); await m.pg.click('#clHFill'); ok(await m.odds() === pct(chance(9 * 33 + 120 + 120 + 157, 1).chance), 'Mythic zombie, older server without pictures, reduced motion: ' + await m.odds() + ' with ' + await m.txt('#clHaloSum')); ok(!m.errors.length, 'no page errors there' + (m.errors.length ? ': ' + m.errors.join(' | ') : '')); await m.shot('mythic-still'); await m.cx.close();
  } finally { await br.close(); }
  console.log(fails ? fails + ' failed' : 'halo-shrine-test ok'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
