#!/usr/bin/env node
/* HALVING KEEP (pet-path audit, Dec 2 2026). The White Rabbit is ~5 days from Cold Storage; 6 blocks later every price halves (halving 4).
 * A burn is judged at the block it lands in, so a burn signed at the old price just before the halving, or from a page that had not heard of
 * the Cold Storage yet, paid twice the new price and the rest was lost (the Nov 25 2026 wasted-burns audit: ~110k XCPETS 'paid above the
 * price', mostly Homer's halving at 974,847).
 * Checks on the real chain (api/boot.json, forked once):
 *  1. the White Rabbit reaches Mythic with synthetic burns; halving 4 = his Cold Storage + 6; Groyper takes over (handover, raiser prizes);
 *  2. a hatch and a meal paid at the old price that land in the 6 blocks from the halving are taken, and the difference goes to the Pantry;
 *     a burn at the new price keeps nothing; the old price after the window keeps nothing; gate off: nothing kept (replay as before);
 *  3. the check before signing refuses a fixed-price burn above or below its price at the next block (any gate), and allows the price itself;
 *  4. forked = full replay for the main scenario.
 *   node --max-old-space-size=9000 tools/halving-keep-test.js [--boot FILE] [--full] */
'use strict';
const LP = require('./lib/live-pick'); /* pets that hold for the whole test, not just the tip (Dec 3 2026) */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amt) => ({ tx_index: tx++, tx_hash: crypto.createHash('sha256').update('hk' + tx).digest('hex'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amt * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = crypto.createHash('sha256').update('hk-block-' + b).digest('hex'); return h; };
const run = (extra, t, full) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), full ? {} : { _forkUse: tip }));

const w0 = V.replay(rows, H(tip), [], Object.assign(opts(tip), { _forkSave: true }));
if (w0.rabbitMythic) { console.log('skip: the White Rabbit is already in Cold Storage at ' + tip + ' (move this test to the next community pet)'); process.exit(0); }
/* b0 = the first block the scenario's burns may land in. Halving keeps (and the over-price check before signing) are off while a Fire Sale or its
   grace is on (GRACE KEEP covers those), so when the real chain is in a sale the scenario starts after it (Dec 6 2026: a sale at 979,025 turned 6
   checks red on main; the cooldown after a sale keeps a new one from arming in the next ~3 days). With no sale, b0 = tip + 1 as before. */
const quiet = b => { for (let i = 0; i < 40; i++) if (V.saleAt(w0, b + i) || (V.graceSale && V.graceSale(w0, b + i))) return false; return true; };
let b0 = tip + 1; while (!quiet(b0 - 1) && b0 < tip + 200) b0++; /* b0 - 1 quiet too: pet.nextMeal is the price at the world's tip */
const w0b = b0 === tip + 1 ? w0 : run([], b0 - 1); /* the world the check before signing sees for a burn landing at b0 */
const need = V.COMMUNITY_THRESHOLDS[5] - (w0.rabbit ? w0.rabbit.fed : 0), eraNow = V.eraAt(w0, tip + 1);
/* the feeder: the living, hungry, non-Mythic pet whose owner holds the most pets (a big real wallet) */
const cnt = {}; w0.pets.forEach(p => { if (p.owner) cnt[p.owner] = (cnt[p.owner] || 0) + 1; });
const pet = w0.pets.filter(p => !p.dead && LP.lasts(V, p, LP.until(b0 + 2 + V.HALVING_KEEP_BLOCKS, V.FEED_LAND_BLOCKS)) /* fed at g + 1 */ && !p.released && !p.community && !V.isZ(p) && !V.isMythic(p) && !p.hd && p.hungry && p.nextMeal > 0 && p.stage >= 1 && !p.quest)
  .sort((a, b) => (cnt[b.owner] - cnt[a.owner]) || (a.id - b.id))[0];
const who = pet.owner, other = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', big = '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD';
const cs = b0 + 1, g = cs + V.HALVING_KEEP_BLOCKS, oldHatch = V.costAt(w0b, 69, b0), oldMeal = w0b.byId[pet.id].nextMeal; /* the meal price outside the sale (a sale's meal is 69% off) */
console.log('tip ' + tip + (b0 > tip + 1 ? ' (Fire Sale: scenario starts at ' + b0 + ')' : '') + ', era ' + eraNow + ', White Rabbit needs ' + Math.ceil(need) + '; feeder ' + who.slice(0, 10) + '... pet #' + pet.id + ' meal ' + oldMeal + '; hatch ' + oldHatch);

/* 1 + 2: Cold Storage at cs, halving at cs + 6 */
V._setHalvingKeep(tip + 1);
const ex = [row(big, 'xcpets community', cs, need + 10),
  row(who, 'pet:hatch', g, oldHatch),            /* old price, lands at the halving block: keeps half */
  row(who, 'pet:feed:' + pet.id, g + 1, oldMeal), /* old meal price in the window: keeps the difference */
  row(other, 'pet:hatch', g + 2, oldHatch / 2),   /* new price: keeps nothing */
  row(other, 'pet:hatch', g + V.HALVING_KEEP_BLOCKS, oldHatch)]; /* old price after the window: keeps nothing */
const T = g + V.HALVING_KEEP_BLOCKS + 1, w = run(ex, T);
ok(w.rabbitMythic && w.rabbitMythic.block === cs, 'the White Rabbit reaches Mythic at ' + cs + ' (' + (w.rabbitMythic && Math.round(w.rabbitMythic.total)) + ' burned)');
ok(w.community.current === 'groyper' && w.log.some(l => l.block === cs && l.kind === 'grant' && /RABBIT raisers/.test(l.msg)), 'Groyper takes over and the Rabbit\'s raisers get their prizes');
const hb = V.halvingBlocks(w);
ok(hb[hb.length - 1] === g && V.eraAt(w, g - 1) === eraNow && V.eraAt(w, g) === eraNow + 1, 'halving ' + hb.length + ' at ' + g + ' (Cold Storage + 6): era ' + eraNow + ' -> ' + (eraNow + 1));
const keeps = w.log.filter(l => l.block > tip && l.halvingKeep != null), kb = b => keeps.filter(l => l.block === b);
ok(kb(g).length === 1 && Math.abs(kb(g)[0].halvingKeep - oldHatch / 2) < 1e-8 && kb(g)[0].src === who, 'old-price hatch at the halving block keeps ' + (kb(g)[0] && kb(g)[0].halvingKeep) + ' (= the new price) in the Pantry');
ok(w.log.some(l => l.block === g && l.kind === 'hatch'), 'that hatch still hatched');
const fk = kb(g + 1)[0];
ok(fk && Math.abs(fk.halvingKeep - oldMeal / 2) < 1e-6 && w.byId[pet.id].lastFed != null, 'old-price meal for #' + pet.id + ' keeps ' + (fk && fk.halvingKeep) + ' (half of ' + oldMeal + ')' + (fk ? '' : ': ' + w.log.filter(l => l.block === g + 1).map(l => l.kind + ' ' + String(l.msg || '').slice(0, 140)).join(' | ')));
ok(!kb(g + 2).length && !kb(g + V.HALVING_KEEP_BLOCKS).length, 'new price keeps nothing; old price after the ' + V.HALVING_KEEP_BLOCKS + '-block window keeps nothing (that is the check before signing\'s job)');
const P = w.pantry && w.pantry[who];
ok(P && Math.abs((P.halv || 0) - (oldHatch / 2 + oldMeal / 2)) < 1e-6, 'Pantry .halv = ' + (P && P.halv) + ' for the feeder');
ok(keeps.length === 2, 'exactly 2 halving keeps (' + keeps.length + ')');

/* gate off: nothing kept, everything else the same */
V._setHalvingKeep(null);
const wOff = run(ex, T);
ok(!wOff.log.some(l => l.block > tip && l.halvingKeep != null), 'gate off: no halving keep');
ok(JSON.stringify(V.halvingBlocks(wOff)) === JSON.stringify(hb) && wOff.log.filter(l => l.block > tip && l.kind !== 'pantry').length === w.log.filter(l => l.block > tip && l.kind !== 'pantry').length, 'gate off: same halvings and same other log lines');
V._setHalvingKeep(tip + 1);

/* 3: the check before signing */
const wPre = run(ex.slice(0, 1), g - 1); /* world at g - 1: the next block is the halving */
const why = V.sendBlock(wPre, { tag: 'pet:hatch', amount: oldHatch }, g - 1, { me: who }) || '';
ok(/pays .* but the price at block .* is .*prices halved at block/.test(why), 'old-price hatch for the halving block is refused before signing: ' + why);
ok(!V.sendBlock(wPre, { tag: 'pet:hatch', amount: oldHatch / 2 }, g - 1, { me: who }), 'the new price passes');
ok(!V.sendBlock(w0b, { tag: 'pet:hatch', amount: oldHatch }, b0 - 1, { me: who }), 'before the halving the old price passes');
ok(/below/.test(V.sendBlock(w0b, { tag: 'pet:hatch', amount: oldHatch / 2 }, b0 - 1, { me: who }) || ''), 'before the halving, half the price is refused (the replay would reject it): ' + V.sendBlock(w0b, { tag: 'pet:hatch', amount: oldHatch / 2 }, b0 - 1, { me: who }));
ok(/pays/.test(V.sendBlock(w0b, { tag: 'pet:hatch12', amount: V.costAt(w0b, 690, b0) * 2 }, b0 - 1, { me: who }) || ''), 'a 12-egg pack at twice its price is refused');
ok(!V.sendBlock(w0b, { tag: 'pet:hatch12', amount: V.costAt(w0b, 690, b0) }, b0 - 1, { me: who }), 'a 12-egg pack at its price passes');

/* 4: forked = full */
if (A.includes('--full') || !process.env.CI) {
  const wF = run(ex, T, true), kF = wF.log.filter(l => l.block > tip && l.halvingKeep != null).map(l => l.block + ':' + l.halvingKeep).join();
  ok(kF === keeps.map(l => l.block + ':' + l.halvingKeep).join() && JSON.stringify(wF.pantry[who]) === JSON.stringify(P), 'forked replay = full replay (keeps and Pantry)');
}
console.log(fails ? fails + ' failed' : 'halving-keep-test: all passed'); process.exit(fails ? 1 : 0);
