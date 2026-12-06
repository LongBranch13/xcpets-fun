#!/usr/bin/env node
/* The Cemetery's place pack (tools/sync-server/places/cemetery.js, Dec 4 2026 lean Cemetery) on the real chain:
 *   1. home / grave / zombie / plan answer for a giant wallet (G Money), Evan's and a keen player's, quickly, in small answers
 *   2. the page's raise math (shares the server sends -> times = 1 + 2 x (1 - keep)) equals the rules' own cemPreview for the same pets
 *   3. a planned seance is a real count burn the rules' dry run accepts, and replayed at the next block it RAISES the grave as that
 *      wallet's zombie with the power the screen promised (no burn for nothing)
 *   4. a Mythic grave asks for a Legendary (Evan's 654.75 XCPETS, Dec 4 2026): need = Legendary on the screen
 *   5. halo points: best value first (rarest first), the chance curve only climbs, and the rules' plan for the picked counts is accepted
 *   6. moments: the old page's animation code finds a wallet's confirmed raises / rolls / meals on the server (small, quick)
 *   7. bad asks: unknown view, not a grave, no wallet -> a plain error, never a throw */
'use strict';
const WC = require('./lib/work-clock'); /* time caps grow with this machine's load (tools/time-cap-guard-test.js) */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const Places = require('../tools/sync-server/places');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', 'boot.json'), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amt || 0) * 1e8) || 1, tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
let w = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const ask = (me, q) => { const t0 = Date.now(), a = Places.run('cem', w, V, { me: me, q: q }); a._ms = Date.now() - t0; a._kb = Math.round(JSON.stringify(a).length / 1024); return a; };
const LAD = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/wallet-ladder/ladder.json'), 'utf8')).rungs;
/* wallets: the ladder's giants + whoever has the most offerable discards now (fixtures age: pick from the live world) */
const offer = {}; w.pets.forEach(p => { if (p && p.hd && p.hd === p.owner && !p.dead && !p.released && !V.isZ(p)) offer[p.owner] = (offer[p.owner] || 0) + 1; });
const most = Object.keys(offer).sort((a, b) => offer[b] - offer[a])[0];
const WAL = [['biggest', LAD.biggest.addr], ['huge', LAD.huge.addr], ['keen', LAD.keen.addr], ['most discards', most]];

/* 1. every view answers, fast and small */
for (const [k, me] of WAL) {
  const h = ask(me, { view: 'home' });
  ok(h.ok && Array.isArray(h.zombies) && h.pile.length === 4 && h.costs.pledge > 0, k + ': home answers (' + h.zombies.length + ' zombies, pile ' + h.pile.join('/') + ') in ' + h._ms + ' ms, ' + h._kb + ' KB');
  ok(h._ms < WC.cap(3000) && h._kb < 400, k + ': home is quick and small');
}
const G0 = V.cemGraves(w, nb, { sort: 'easiest' }).find(g => g.raisable && !g.mythic && g.tier >= 1 && !(w.cem.altars[g.id] && w.cem.altars[g.id].status === 'open'));
ok(!!G0, 'a raisable grave to test on: #' + (G0 && G0.id));
const me = most, g = ask(me, { view: 'grave', id: String(G0.id) });
ok(g.ok && g.lists.length === 4 && g.lists.every(L => L.s.length === Math.min(L.n, 600)) && g._kb < 200, 'grave #' + G0.id + ' for the wallet with most discards (' + offer[me] + '): lists ' + g.lists.map(L => L.n).join('/') + ', ' + g._ms + ' ms, ' + g._kb + ' KB');
/* 2. page math = cemPreview */
function pageTimes(G, cnt) { let keep = 1; (G.held ? G.held.s : []).forEach(s => { keep *= 1 - s; }); (G.graveGear || []).forEach(s => { keep *= 1 - s; });
  for (let k = 0; k < 4; k++) for (let j = 0; j < cnt[k]; j++) keep *= 1 - G.lists[k].s[j]; if (G.flat) keep = 1; return Math.min(G.cap, 1 + 2 * (1 - keep)); }
const cnt = [0, 1, 2, 3].map(k => Math.min(g.lists[k].n, [7, 5, 3, 1][k]));
if (g.need > 0 && !cnt.slice(g.need).some(Boolean)) { for (let k = g.need; k < 4; k++) if (g.lists[k].n) { cnt[k] = 1; break; } }
const byK = V.cemCountPick(w, me, G0.id, nb, 'seance'), ids = []; for (let k = 0; k < 4; k++) byK[k].slice(0, cnt[k]).forEach(p => ids.push(p.id));
const pv = V.cemPreview(w, w.byId[G0.id], ids.map(i => w.byId[i]), [], nb), pt = pageTimes(g, cnt);
ok(Math.abs(pt - pv.times) < 1e-4 && Math.round(g.deathPower * pt) === pv.power, 'the screen\'s power for ' + cnt.join('/') + ' = the rules\' preview: ' + Math.round(g.deathPower * pt) + ' vs ' + pv.power);
/* 3. plan -> dry run -> real replay raises it */
const P = ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: cnt.join('.') });
ok(P.ok && P.plans.length === 1 && /^pet:sr:/.test(P.plans[0].tag) && P.why === null && P.preview.power === pv.power, 'plan: one count burn ' + (P.plans && P.plans[0] && P.plans[0].tag) + ', ' + P.total + ' XCPETS, dry run ok' + (P.why ? ' (refused: ' + P.why + ')' : ''));
ok(Math.abs(P.total - (g.costs.seance0 + P.n * g.costs.pledge)) < 1e-6, 'the screen\'s price (raise + pets x price) = the plan\'s price: ' + (g.costs.seance0 + P.n * g.costs.pledge) + ' vs ' + P.total);
if (P.ok && P.plans[0]) {
  const w2 = run([row(me, P.plans[0].tag, nb, P.total)], nb), Z = w2.byId[G0.id];
  ok(Z && V.isZ(Z) && Z.owner === me, 'replayed at block ' + nb + ': #' + G0.id + ' rose as this wallet\'s zombie');
  ok(Z && Math.abs(V.cemView(w2, Z, nb).power - P.preview.power) <= 1, 'it rose with the power the screen promised: ' + (Z && V.cemView(w2, Z, nb).power) + ' vs ' + P.preview.power);
}
/* 4. Mythic grave */
const MG = V.cemGraves(w, nb, { sort: 'rarest' }).find(x => x.mythic && x.raisable);
if (MG) { const m = ask(me, { view: 'grave', id: String(MG.id) }); ok(m.ok && m.need === 3 && m.needLabel === 'Legendary', 'a Mythic grave (#' + MG.id + ') asks for 1 Legendary+ on the screen (rules\' cemView said ' + (V.cemView(w, w.byId[MG.id], nb) || {}).need + ')'); }
else console.log('skip Mythic grave: none raisable at ' + tip);
/* 5. halo points */
const zw = WAL.map(x => x[1]).concat(Object.keys(offer)).find(a => (V.ownerPets ? [] : w.pets).some(p => p && p.owner === a && V.isZ(p) && !(p.zombie && p.zombie.mfed) && !V.mgPending(w, p.id) /* an unleashed zombie takes no meals or pledges until its Mythic meal (Dec 6 2026: #210442) */) && offer[a]);
if (zw) {
  const zid = w.pets.find(p => p && p.owner === zw && V.isZ(p) && !(p.zombie && p.zombie.mfed) && !V.mgPending(w, p.id) /* an unleashed zombie takes no meals or pledges until its Mythic meal (Dec 6 2026: #210442) */).id, z = ask(zw, { view: 'zombie', id: String(zid) });
  ok(z.ok && z.mine && z.halo && z.halo.curve.length === z.halo.tiers.length + 1, 'zombie #' + zid + ': halo curve for ' + z.halo.tiers.length + ' pets, ' + z._ms + ' ms');
  ok(z.halo.tiers.every((t, i) => i === 0 || t <= z.halo.tiers[i - 1]), 'halo: rarest first (most points for the same price)');
  ok(z.halo.curve.every((c, i) => i === 0 || c >= z.halo.curve[i - 1] - 1e-9), 'halo: the chance only climbs');
  const n = Math.min(3, z.halo.tiers.length), c = [0, 0, 0, 0]; for (let i = 0; i < n; i++) c[z.halo.tiers[i]]++;
  if (n) { const hp = ask(zw, { view: 'plan', kind: 'rpl', id: String(zid), cnt: c.join('.') }); ok(hp.ok && /^pet:rr:/.test(hp.plans[0].tag) && hp.why === null, 'halo plan ' + (hp.plans && hp.plans[0] && hp.plans[0].tag) + ' accepted by the dry run' + (hp.why ? ' (refused: ' + hp.why + ')' : '')); }
} else console.log('skip halo: no wallet with a hungry-capable zombie and discards');
/* 6. moments (Dec 4 2026, Jake: "it was so fun. dont lose it in the re write!"): the old page's own animation code finds a wallet's
 * confirmed raises / rolls / meals / pledges on the server, with the pets they draw, small and quick */
{ const act = {}; w.log.forEach(l => { if (tip - l.block < 1008 && /^(raise|zfeed|resurrect|rpl)$/.test(l.kind)) { const p = w.byId[l.petId]; if (p && p.owner) act[p.owner] = (act[p.owner] || 0) + 1; } });
  const mw = Object.keys(act).sort((a, b) => act[b] - act[a])[0];
  if (mw) { const m = ask(mw, { view: 'moments' }), E = (m.anim && m.anim.events) || [];
    ok(m.ok && E.length > 0 && E.every(e => e.key && e.kind && m.anim.pets[e.id] && m.anim.pets[e.id].art), 'moments for the busiest Cemetery wallet: ' + E.length + ' (' + E.map(e => e.kind).slice(0, 8).join(', ') + '), every one with its pet\'s art, ' + m._ms + ' ms, ' + m._kb + ' KB');
    ok(m._ms < WC.cap(3000) && m._kb < 200 && E.length <= 16, 'moments are quick and small');
    ok(E.every(e => e.block == null || tip - e.block <= 1008), 'moments: only the last week'); }
  else console.log('skip moments: no Cemetery activity in the last week');
  ok(ask('', { view: 'moments' }).anim === null, 'moments with no wallet: none');
  ok(g.lists.every(L => Array.isArray(L.pics) && L.pics.length === Math.min(L.n, 8) && L.pics.every(p => p.art)), 'grave: the first 8 pets of each rarity carry their art for the altar'); }
/* 7. bad asks */
ok(ask(me, { view: 'nope' }).ok === false, 'unknown view: plain error');
ok(ask(me, { view: 'grave', id: '1' }).ok === false || ask(me, { view: 'grave', id: '1' }).error, 'not a grave: plain error');
ok(ask('', { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '1.0.0.0' }).error === 'connect a wallet first', 'plan with no wallet: asks to connect');
ok(ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '0.0.0.0' }).ok === false, 'plan with no pets: plain error');
ok(ask(me, { view: 'plan', kind: 'seance', id: String(G0.id), cnt: '999999.0.0.0' }).ok === false, 'plan for more pets than the pile holds: plain error');
w = null;
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
