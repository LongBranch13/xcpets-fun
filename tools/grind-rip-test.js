#!/usr/bin/env node
/* GRIND THE GRAVES (ACTIVATE_GRIND_RIP_BLOCK, owner Dec 3 2026 after a player's ~4,000 Electric Egg pets starved while they waited, hidden in the
 * browser, for the Meat Grinder): pet:grind:N[:C|U|R]:RIP grinds the signer's own starved pets still in the Pet Cemetery, no discard needed.
 * One live replay, then forks. Picks the wallet with the most starved graves at the boot tip (no wallet named here).
 *   node tools/grind-rip-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const G = V.grindRipGate();
ok(Number.isInteger(G), 'gate set (' + G + ')');
ok(V.parseTag('pet:grind:2000:RIP').rip === 1 && V.parseTag('pet:grind:2000:R:RIP').maxT === 2 && V.parseTag('pet:grind:RIP').action === 'invalid' && V.parseTag('pet:grind:2000:L:RIP').action === 'invalid', 'tags: pet:grind:N:RIP and pet:grind:N:C|U|R:RIP');
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: ('d' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const Hs = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = 'd'.repeat(8) + require('crypto').createHash('sha256').update('grind-rip:' + b).digest('hex').slice(8); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), Hs(t), [], Object.assign(opts(t), { _forkUse: tip }));
const mine = l => l.filter(e => e.tx && /^0+d\d+$/.test(e.tx));
V._setGrindRipActivation(tip + 1);
const w0 = V.replay(rows, Hs(tip), [], Object.assign(opts(tip), { _forkSave: true })), b1 = tip + 1, starved = {}; /* the one full replay: every run() below forks from it (CI timed out at 600 s when each run replayed the chain) */
w0.pets.forEach(p => { if (p.dead && !p.released && !V.grindRipWhy(w0, p, p.owner, b1)) starved[p.owner] = (starved[p.owner] || 0) + 1; });
const who = Object.keys(starved).sort((a, b) => starved[b] - starved[a] || (a < b ? -1 : 1))[0];
const pv = V.grindPreview(w0, who, b1, 0, null, 1), pvLive = V.grindPreview(w0, who, b1, 0, null, 0);
ok(starved[who] > 100 && pv.ok && pv.n === Math.min(2000, pv.n) && pv.n > 0, 'preview: ' + pv.n + ' starved graves of the wallet with the most (' + starved[who] + '), ' + pv.meat + ' meat, ' + pv.eggs + ' Sausage Eggs');
const plan = V.grindPlan(w0, who, b1, 0, null, 1); ok(plan.tag === 'pet:grind:2000:RIP', 'plan tag ' + plan.tag);
ok(!V.sendBlock(w0, plan, tip, { me: who }), 'check before signing lets it through');
const ids = new Set(pv.ids), cost = plan.amount;
const living0 = w0.pets.filter(p => p.owner === who && !p.dead && !p.released).map(p => p.id); /* fixture-ok: every living pet of the wallet, checked only for 'not ground' one block later (starving would not release it) */
const w1 = run([row(who, plan.tag, b1, cost)], b1), l1 = mine(w1.log).filter(e => e.kind === 'grind')[0];
ok(l1 && l1.petIds.length === pv.n && l1.petIds.every(id => ids.has(id)), 'one burn ground ' + (l1 && l1.petIds.length) + ' graves: ' + (l1 && l1.msg));
ok(l1 && l1.newPets.length === pv.eggs + (l1.golden ? 1 : 0) && l1.newPets.every(id => w1.byId[id] && w1.byId[id].sausage), 'Sausage Eggs hatched for the wallet');
ok(pv.ids.every(id => w1.byId[id].released === b1 && w1.byId[id].usedUp === 'grind'), 'each ground grave is used up');
ok(living0.every(id => { const p = w1.byId[id]; return p && !p.released; }), 'none of the wallet\'s living pets went in (' + living0.length + ')');
const other = w1.pets.filter(p => p.owner !== who && p.released === b1).length; ok(other === 0, 'no other wallet\'s pet was ground');
const pv2 = V.grindPreview(w1, who, b1 + 1, 0, null, 1);
ok(pv2.ok === (starved[who] - pv.n > 0) && (!pv2.ok || pv2.ids.every(id => !ids.has(id))), 'the next RIP grind takes the rest (' + (pv2.n || 0) + ')');
/* a plain grind still takes only the discard pile */
ok(JSON.stringify(V.grindPreview(w0, who, b1, 0, null, 0).ids) === JSON.stringify(pvLive.ids) && pvLive.ids.every(id => !w0.byId[id].dead), 'a plain grind still takes only living discarded pets');
/* other kinds of graves never go in */
const notStarved = w0.pets.find(p => p.dead && (!p.neglected || p.mgDead)); /* fixture-ok: any grave of today's world, asked of that same world */ if (notStarved) ok(/did not starve|zombie|Mythic|not your/.test(V.grindRipWhy(w0, notStarved, notStarved.owner, b1) || ''), 'a grave that did not starve stays out');
const myth = w0.pets.find(p => p.dead && p.neglected && (p.stage >= 5 || p.mythicCare)); /* fixture-ok: any starved Mythic of today's world, asked of that same world */ if (myth) ok(/Mythic/.test(V.grindRipWhy(w0, myth, myth.owner, b1) || ''), 'a starved Mythic stays out');
/* only the last 7 game days */
const old = w0.pets.find(p => p.dead && p.neglected && !p.released && p.owner === who && V.clock(b1) - p.deathBlock > 7 * 144 + 200 && !(p.stage >= 5 || p.mythicCare)); if (old) ok(/more than 7 game days/.test(V.grindRipWhy(w0, old, who, b1) || '') && !pv.ids.includes(old.id), 'a pet that starved more than 7 game days ago stays out (#' + old.id + ')');
/* below the gate: unknown tag, nothing ground */
V._setGrindRipActivation(tip + 5);
const w3 = run([row(who, plan.tag, b1, cost)], b1); ok(!mine(w3.log).some(e => e.kind === 'grind') && pv.ids.every(id => !w3.byId[id].released), 'below the gate: not a game action, nothing ground');
ok(/opens at block/.test(V.sendBlock(w0, plan, tip, { me: who }) || ''), 'below the gate the check before signing refuses it');
V._setGrindRipActivation(G);
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
