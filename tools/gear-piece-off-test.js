#!/usr/bin/env node
/* One piece off (Jake Dec 7 2026: "take any particular piece of gear off and replace it or replace it with nothing or take all gear off a pet in
 * one button"; he chose a new 1-piece take-off burn). pet:gearoff:ID:CODES takes off only the named slots of one pet (H G A D F R W).
 *  1. parseTag reads the slot form; repeated or unknown codes are invalid; plain pet:gearoff[:IDs] is unchanged.
 *  2. Gate off: the slot form is an unknown tag (nothing comes off) and the page refuses to sign it.
 *  3. Gate on: the plan names the pet + slot, passes the pre-sign check, and the replay takes off exactly that piece (the rest stays worn,
 *     the piece stays the player's, in the stash); an empty slot is refused before signing; a second burn for the same slot is refused.
 *  4. Swap (pet:wear) of one slot after it is unchanged; take all off (pet:gearoff:ID) still takes everything.
 *   node tools/gear-piece-off-test.js [--boot FILE] */
'use strict';
const LP = require('./lib/live-pick');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows.reduce((m, r) => Math.max(m, r.tx_index), 0) + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('f' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amount == null ? 0.00000001 : amount) * 1e8), tag: tag, tag_hex: Buffer.from(tag, 'utf8').toString('hex') });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const { last } = require('./lib/last-burn');
const items = w => Object.keys(w.items).map(k => w.items[k]);
const gate0 = V.pieceOffGate();
/* Dec 29 2026: replayed with the rules file's own gates (the run's shared checkpoint); this test's gate moves only after it. Moved before, the
 * chain's history from the gate on became this file's own and it replayed thousands of blocks alone. */
let wTip = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
V._setPieceOff(null);
const T0 = LP.calm(V, wTip, tip, 8), nb = T0 + 1;
const w0 = T0 > tip ? run([], T0) : wTip; wTip = null;

/* 1 */
const pt = V.parseTag('pet:gearoff:4321:HA');
ok(pt.action === 'gearoff' && pt.ids.join() === '4321' && pt.slots.join() === 'head,body', 'parseTag: pet:gearoff:4321:HA = hat + armor of #4321');
ok(V.parseTag('pet:gearoff:4321:hh').action === 'invalid' && V.parseTag('pet:gearoff:4321:X').action === 'invalid' && V.parseTag('pet:gearoff:1:2:H').action === 'invalid', 'parseTag: repeated / unknown codes or two pets with codes are invalid');
ok(V.parseTag('pet:gearoff:12:34').ids.join() === '12,34' && !V.parseTag('pet:gearoff:12:34').slots && V.parseTag('pet:gearoff').action === 'gearoff', 'parseTag: plain pet:gearoff[:IDs] unchanged');
ok(Object.keys(V.OFF_CODES).length === 7 && V.V2_SLOTS.every(s => Object.values(V.OFF_CODES).indexOf(s) >= 0), 'every gear slot has a code');

/* a living pet of a wallet that wears 2+ offable pieces */
const cand = w0.pets.filter(p => !p.dead && !p.released && !p.community && p.owner && LP.lasts(V, p, LP.until(nb + 1)) && V.wornOf(w0, p.id).filter(g => g.owner === p.owner && g.grave == null && g.pledge == null && g.bag == null && g.src !== 'trophy').length >= 2);
const tp = cand[0]; ok(!!tp, 'test pet #' + (tp && tp.id) + ' wears ' + (tp && V.wornOf(w0, tp.id).length) + ' pieces'); /* fixture-ok: picked live with LP.lasts above */
const me = tp.owner, worn = V.wornOf(w0, tp.id).filter(g => g.owner === me), off = worn[0], keep = worn.slice(1);
const empty = V.V2_SLOTS.filter(s => (tp.openSlots || []).indexOf(s) >= 0 && !worn.some(g => g.slot === s))[0];

/* 2 */
const code = Object.keys(V.OFF_CODES).filter(k => V.OFF_CODES[k] === off.slot)[0], tag = 'pet:gearoff:' + tp.id + ':' + code;
let wX = run([row(me, tag, nb)], nb);
ok(last(wX).kind === 'rejected' && V.wornOf(wX, tp.id).length === V.wornOf(w0, tp.id).length, 'gate off: ' + tag + ' is an unknown tag, nothing comes off (' + last(wX).msg + ')'); wX = null;
ok(/later block/.test(V.sendBlock(w0, { tag: tag, amount: 0.00000001 }, T0, { me: me }) || ''), 'gate off: the page refuses to sign it');
ok(!V.stashPlan(w0, me, 'pieceoff', { petId: tp.id, slots: [off.slot] }, nb).ok, 'gate off: stashPlan says not open yet');

/* 3 */
V._setPieceOff(nb);
const pl = V.stashPlan(w0, me, 'pieceoff', { petId: tp.id, slots: [off.slot] }, nb);
ok(pl.ok && pl.tag === tag && pl.amount === V.FORGE_COST && Buffer.byteLength(pl.tag) <= 34, 'plan: ' + pl.tag + ' · ' + pl.label + ' · ' + pl.amount + ' XCPETS');
ok(!V.sendBlock(w0, pl, T0, { me: me }), 'pre-sign: the one-piece take-off goes through');
if (empty) { const ec = Object.keys(V.OFF_CODES).filter(k => V.OFF_CODES[k] === empty)[0]; ok(/wears nothing/.test(V.sendBlock(w0, { tag: 'pet:gearoff:' + tp.id + ':' + ec, amount: 0.00000001 }, T0, { me: me }) || ''), 'pre-sign: an empty slot is refused'); }
ok(/1 dander/.test(V.sendBlock(w0, { tag: tag, amount: 0 }, T0, { me: me }) || ''), 'pre-sign: below 1 dander is refused');
let wO = run([row(me, tag, nb)], nb);
ok(last(wO).kind === 'gearoff' && last(wO).n === 1 && wO.items[off.gid].on == null && wO.items[off.gid].owner === me, 'replay: ' + last(wO).msg + ' (' + off.label + ' back in the stash)');
ok(keep.every(g => wO.items[g.gid].on === tp.id), 'the other ' + keep.length + ' pieces stay worn');
ok(/wears nothing/.test(V.sendBlock(wO, pl, nb, { me: me }) || ''), 'pre-sign: taking the same slot off again is refused');
const other = w0.pets.filter(p => p.owner && p.owner !== me)[0]; /* any pet of another wallet: only ownership is checked */
ok(/not your pet/.test(V.stashPreview(w0, me, 'pieceoff', { petId: other.id, slots: ['head'] }, nb).why || ''), "pre-sign: another player's pet is refused");
/* 4 */
const wr = V.stashPlan(wO, me, 'wear', { petId: tp.id, gids: [off.gid] }, nb + 1);
if (/^g[0-9]+$/.test(off.gid)) { let wW = run([row(me, tag, nb), row(me, wr.tag, nb + 1)], nb + 1); ok(wr.ok && last(wW).kind === 'wear' && wW.items[off.gid].on === tp.id, 'swap back: ' + wr.tag + ' -> ' + last(wW).msg); wW = null; }
wO = null;
let wA = run([row(me, 'pet:gearoff:' + tp.id, nb)], nb);
ok(last(wA).kind === 'gearoff' && V.wornOf(wA, tp.id).filter(g => g.owner === me).length === 0, 'take all off: pet:gearoff:' + tp.id + ' still takes everything (' + last(wA).msg + ')'); wA = null;
V._setPieceOff(gate0);
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
