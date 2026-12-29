#!/usr/bin/env node
/* DAY-START PANTRY (Dec 29 2026; feed-kind-test went red on PR 757 at tip 982,203 because block 982,205 started a game day): at a game day's
 * first block the Pantry feeds its lists before any burn of that block, but a page's world is swept only to its tip. Every feed button planned
 * on that world, so for that one block a day Feed my list now (and Feed all / chores / Feed selected) offered pets the Pantry was about to feed,
 * and the check before signing refused the burn. js/v2-own.js dayView / pantryFed give the pages the world the burn lands in.
 * Checks on the live world (the run's shared checkpoint, then empty blocks up to the next game day's first block D):
 *  1. V2Own.pantryFed names the wallet's pets the Pantry feeds at D (and nothing at a block that starts no day: dayView = the world itself);
 *  2. the old way (feedKindNow on the page's world) plans some of those pets and the check before signing refuses it (the bug);
 *  3. Feed my list now's plan (feedKindNow on V2Own.dayView) names none of them, passes the check before signing, and feeds exactly its pets at D;
 *  4. the feed guard (V2Habits.feedWhy) says why for those pets, and judges 'already fed' by the day the burn lands in (fedToday is the tip's
 *     day); Daily chores (V2Chores.plan) leaves them out.
 * node tools/pantry-day-start-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
ctx.setInterval = () => 0; ['v2-own.js', 'v2-habits.js', 'v2-chores.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx, { filename: 'js/' + f }));
const O = ctx.V2Own, HB = ctx.V2Habits; ok(!!(O && O.dayView && O.pantryFed && HB && HB.feedWhy), 'js/v2-own.js has dayView + pantryFed, js/v2-habits.js loads');
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index, nb = tip + 1;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true })); /* the run's shared checkpoint (rules file's own gates) */
const DS = b => V.dayStart(V.day(b)) === b; let D = nb; while (!DS(D) || D === nb) D++; /* the next game day's first block after tip + 1 */
const H2 = Object.assign({}, hashes); for (let b = nb; b <= D + 1; b++) if (!H2[b]) H2[b] = require('crypto').createHash('sha256').update('pantry-day-start:' + b).digest('hex');
const fopts = t => Object.assign(opts(t), { _forkUse: tip });
const w = D - 1 > tip ? V.replay(rows, H2, [], fopts(D - 1)) : w0; /* empty blocks up to D - 1: the page's world just before the day starts */
console.log('  tip ' + tip + ', next game day starts at ' + D + ' (world at ' + w.tip + ')');
ok(V.pantryOn(D) && V.feedKindOn(D), 'the Pantry and Feed my list are on at ' + D);
/* 1. which wallets the Pantry feeds at D */
const cand = Object.keys(w.pantry || {}).filter(o => { const P = w.pantry[o]; return P && P.bal > 0 && P.ids && P.ids.length; }).sort((a, b) => w.pantry[a].ids.length - w.pantry[b].ids.length);
let me = null, pf = null, old = null;
for (const o of cand) { const f = O.pantryFed(w, o, D), n = Object.keys(f).length; if (!n) continue; const p0 = V.feedKindNow(w, o, 'list', D);
  if (p0 && p0.petIds.some(id => f[id])) { me = o; pf = f; old = p0; break; } if (!me) { me = o; pf = f; old = p0; } }
ok(!!me, 'a wallet whose Pantry feeds listed pets at ' + D + ' (' + cand.length + ' wallets with a list and a balance)');
if (me) {
  const n = Object.keys(pf).length; console.log('  wallet ' + me.slice(0, 10) + '…: ' + w.pantry[me].ids.length + ' listed, the Pantry feeds ' + n + ' at ' + D);
  ok(O.dayView(w, me, D + 1) === w && Object.keys(O.pantryFed(w, me, D + 1)).length === 0, 'a block that starts no game day: dayView is the world itself, pantryFed is empty');
  /* 2. the bug: planned on the page's world */
  if (old && old.petIds.some(id => pf[id])) { const y = V.sendBlock(w, old, D - 1, { me, pending: [] });
    ok(!!y, 'the old plan (page world) names pets the Pantry feeds, and the check before signing refuses it (' + (y || 'passed') + ')'); }
  else console.log('  (the old plan names none of them here: ' + (old ? old.petIds.length + ' pets' : 'no plan') + ')');
  /* 3. Feed my list now plans on the world the burn lands in */
  const pl = V.feedKindNow(O.dayView(w, me, D), me, 'list', D);
  ok(!pl || !pl.petIds.some(id => pf[id]), 'Feed my list now names no pet the Pantry feeds at ' + D + (pl ? ' (' + pl.petIds.length + ' pets left to feed)' : ' (nothing left: no button)'));
  if (pl) { const y = V.sendBlock(w, pl, D - 1, { me, pending: [] }); ok(y === null, 'the check before signing passes it' + (y ? ' (' + y + ')' : ''));
    const r = { tx_index: rows[rows.length - 1].tx_index + 1, tx_hash: 'pds'.padStart(64, 'e'), block_index: D, source: me, asset: 'XCPETS', quantity: Math.round(pl.amount * 1e8), amount: pl.amount, tag: hex(pl.tag), status: 'valid' };
    const w2 = V.replay(rows.concat([r]), H2, [], fopts(D)), fed = w2.log.filter(e => e.tx === r.tx_hash && e.kind === 'feed')[0];
    ok(fed && fed.petIds.length === pl.petIds.length && fed.petIds.every(id => pl.petIds.indexOf(id) >= 0), 'it feeds exactly its ' + pl.petIds.length + ' pets at ' + D + (fed ? '' : ' (no feed: ' + JSON.stringify(w2.log.filter(e => e.tx === r.tx_hash)[0]) + ')')); }
  /* 4. the feed guard and Daily chores */
  const id0 = +Object.keys(pf)[0], why = HB.feedWhy(w, w.byId[id0], me, {}, D, V);
  ok(/Pantry/.test(why || ''), 'the feed guard leaves #' + id0 + ' out: ' + why);
  const yd = w.pets.filter(p => p && p.owner && !p.dead && !p.released && p.feedDays && p.feedDays[V.day(D - 1)] && !p.feedDays[V.day(D)] && !(pf[p.id])).slice(0, 50); /* fixture-ok: only asks the feed guard about this world at D, no burn needs the pet alive */
  ok(yd.length > 0 && yd.every(p => HB.feedWhy(w, p, p.owner, {}, D, V) !== 'already fed this chain day'), 'a pet fed yesterday is not "already fed" for a burn landing at ' + D + ' (' + yd.length + ' checked)');
  ctx.V2UI = { world: () => w, ME: me, S: () => ({ tip: D - 1 }), hiddenIds: () => [] };
  const C = ctx.V2Chores, P = C && C.plan ? C.plan() : null;
  if (P) { const ids = P.plans.reduce((a, q) => a.concat(q.petIds || (q.petId != null ? [q.petId] : [])), []); ok(!ids.some(id => pf[id]), 'Daily chores leaves them out (' + ids.length + ' pets in its burns)'); }
  else console.log('  (Daily chores makes no plan for this wallet at ' + D + ')');
}
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
