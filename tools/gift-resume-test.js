#!/usr/bin/env node
/* grok-audit (Dec 3 2026): Continue on an unfinished gift (js/v2-gift.js run).
 * 1. After the first batch confirmed, those tokens sat with the recipient; the old code re-derived the list from who holds each
 *    token now and stopped with "no token yet, nothing was sent", so the rest of the pets never went.
 * 2. Run before a big wallet's pets were loaded, it found nothing to send and said "Sent!".
 * Runs the real run() in a vm with a stub page, wallet and rules. node tools/gift-resume-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-gift.js'), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const ME = 'bc1qme', TO = 'bc1qfriend';

function page(world) {
  const els = {}, store = {}, timers = [], sends = [];
  const el = id => els[id] || (els[id] = { id, innerHTML: '', onclick: null, classList: { add() {}, remove() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, querySelectorAll: () => [], style: {} });
  const document = { getElementById: id => els[id] || (/^(gfBox|gfX|gfRe|gfCss)$/.test(id) && els[id]) || null, createElement: () => el('n' + Object.keys(els).length),
    querySelector: () => null, addEventListener() {}, body: { appendChild(n) { els.gfBox = n; } }, head: { appendChild(n) { els.gfCss = n; } } };
  const origCreate = document.createElement; document.createElement = () => { const n = origCreate(); return n; };
  const W = { world: world, ME, prod: true, state: () => ({ tip: 978700 }) };
  const V = { giveOn: () => true, TIER_LABELS: [], deedOf: (w, p) => p && p.deed ? { ok: true, holder: p.deed.holder, asset: p.deed.asset } : null };
  const win = { V2Rules: V, V2Mock: W, xcpLivingFill: 1, XCPETS_CONFIG: { coreFetch() { throw new Error('no network'); } },
    V2Wallet: { sendDex(plan) { sends.push(plan); return Promise.resolve(); } } };
  const ctx = { window: win, document, location: { pathname: '/play.html', search: '' }, console,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout() {}, crypto: require('crypto').webcrypto, Promise };
  Object.assign(ctx, win); win.document = document; ctx.self = win;
  vm.createContext(ctx); vm.runInContext(SRC, ctx, { filename: 'js/v2-gift.js' });
  /* the stub page's element ids: modal() looks for gfBox; buttons gfX / gfRe are made from innerHTML, so make them on demand */
  const box = () => els.gfBox ? els.gfBox.innerHTML : '';
  document.getElementById = id => { if (id === 'gfBox') return els.gfBox || null; if (id === 'gfCss') return els.gfCss || null; return el(id); };
  return { G: win.V2Gift, store, timers, sends, box };
}
const flush = () => new Promise(r => setImmediate(r));
const pets = (n, holder) => Array.from({ length: n }, (_, i) => ({ id: 100 + i, owner: ME, deed: { holder, asset: 'A' + (1000 + i) } }));
const byId = ps => { const o = {}; ps.forEach(p => { o[p.id] = p; }); return o; };

(async () => {
  /* 1. 15 pets, first batch of 10 already sent and confirmed (those 10 tokens now with the friend) */
  {
    const ps = pets(15, ME); ps.slice(0, 10).forEach(p => { p.deed.holder = TO; });
    const w = { tip: 978700, pets: ps, byId: byId(ps) };
    const P = page(() => w);
    const job = { to: TO, ids: ps.map(p => p.id), mint: {}, tied: {}, sent: 10, assets: ps.map(p => p.deed.asset) };
    P.G._run(job); await flush(); await flush();
    ok(P.sends.length === 1 && P.sends[0].kind === 'mpma' && P.sends[0].assets.length === 5 && P.sends[0].assets[0] === 'A1010', 'Continue sends the 5 tokens that were left (' + JSON.stringify(P.sends.map(s => s.assets || s.asset)) + ')');
    ok(!/no token yet/.test(P.box()), 'no "no token yet, nothing was sent" for pets already sent');
    ok(/Sent!/.test(P.box()), 'ends with Sent!');
  }
  /* 2. Continue 4 s after load, a big wallet's pets not in yet */
  {
    let loaded = false; const ps = pets(3, ME); const w = { tip: 978700, pets: [], byId: {} };
    const P = page(() => (loaded ? { tip: 978700, pets: ps, byId: byId(ps) } : w));
    P.G._run({ to: TO, ids: ps.map(p => p.id), mint: {}, tied: {} }); await flush();
    ok(P.sends.length === 0 && !/Sent!/.test(P.box()), 'pets not loaded: nothing sent and no false "Sent!"');
    ok(/Loading your pets/.test(P.box()) && P.timers.some(t => t.ms === 3000), 'waits for the pets (retries in 3 s)');
    loaded = true; P.timers.filter(t => t.ms === 3000).pop().f(); await flush(); await flush();
    ok(P.sends.length === 1 && P.sends[0].kind === 'mpma' && P.sends[0].assets.length === 3, 'sends once the pets are in');
  }
  /* 3. the plan is saved after each batch, so a reload mid-gift continues from the right place */
  {
    const ps = pets(12, ME); const w = { tip: 978700, pets: ps, byId: byId(ps) };
    const P = page(() => w);
    P.G._run({ to: TO, ids: ps.map(p => p.id), mint: {}, tied: {} }); await flush(); await flush(); await flush();
    ok(P.sends.length === 2 && P.sends[0].assets.length === 10 && P.sends[1].assets.length === 2, 'a 12-pet gift goes as 10 + 2 (' + P.sends.map(s => s.assets ? s.assets.length : 1).join('+') + ')');
    const P2 = page(() => w); let saved = null; P2.G._run({ to: TO, ids: ps.map(p => p.id), mint: {}, tied: {} });
    saved = JSON.parse(P2.store['xcpets-gift-pending']); /* the first batch is in flight: the plan is saved before it */
    ok(saved && saved.assets && saved.assets.length === 12, 'the token list is saved before the first send');
    await flush(); saved = JSON.parse(P2.store['xcpets-gift-pending'] || 'null');
    ok(!saved || saved.sent === 10 || saved.sent === 12, 'progress is saved after each batch');
  }
  console.log('gift-resume-test: ' + (fail ? fail + ' failed' : 'all ok'));
  process.exit(fail ? 1 : 0);
})();
