#!/usr/bin/env node
/* Gear Forge, a second whole-wallet gear up right after the first has nothing left to do (split from gear-forge-gearup-test.js,
 * Nov 29 2026: each whole-wallet gear up replay of this 10k-piece wallet takes ~40 s, together they neared the 600 s CI limit).
 * The rest:
 * pet:gearup on the wallet with the most spare pieces: matches its preview, never lowers a pet's damage, a second one has nothing to do,
 * and the pre-sign check blocks a gear up that would do nothing but lets a useful one through. Dev tooling only.
 * The rest of the Gear Forge (parse, gate, smash, fuse, one-pet gear up, dust roll) is in gear-forge-test.js:
 *  1. parseTag reads the four tags; gate off they are unknown tags and change nothing.
 *  2. smash melts spare copies into Gear Dust, keeps one copy of every piece, never touches worn gear.
 *  3. fuse turns 3 spare copies into 1 piece of the same slot one rarity higher.
 *  4. gearup wears the best spare pieces on chain (no op needed), never lowers a slot, and battles' gear power goes up.
 *  5. dustroll spends 100 Gear Dust for one roll; the pre-sign check refuses forge burns that would do nothing.
 *   node tools/gear-forge-gearup-twice-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount) => ({ tx_index: tx++, tx_hash: ('f' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amount == null ? 0.00000001 : amount) * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const { last } = require('./lib/last-burn'); /* the burn's own row, never a Pantry note on the same burn (refused-burn credit, Fire Sale grace, halving keep) */
const mine = (w, a) => Object.keys(w.items).map(k => w.items[k]).filter(g => g.owner === a);
const kinds = (w, a) => { const m = {}; mine(w, a).forEach(g => { m[g.item] = (m[g.item] || 0) + 1; }); return m; };
const dmgOf = (w, pid) => V.wornOf(w, pid).reduce((s, g) => s + 1 + 2 * (g.tier | 0), 0);

const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
/* the wallet with the most spare pieces */
const spare = {}; Object.keys(w0.items).forEach(k => { const g = w0.items[k]; if (g.owner && g.on == null && g.bag == null) spare[g.owner] = (spare[g.owner] || 0) + 1; });
/* Dec 7 2026: whole-wallet Gear up leaves out pets that die within GEARUP_AHEAD blocks and discarded pets (ACTIVATE_GEARUP_LIVE_BLOCK; before
 * it, at a day line, G Money's gear up dressed 7,592 starving hatchlings and a second burn was needed). The scenario runs with that rule on, and
 * the wallet is the one (of the 8 biggest stashes) whose gear up still has the most to do. */
const gl0 = V.gearUpLiveGate(); V._setGearUpLive(nb);
const me = Object.keys(spare).sort((a, b) => spare[b] - spare[a]).slice(0, 8).map(a => [a, V.gearUpMoves(w0, a, null, nb).length]).sort((x, y) => y[1] - x[1])[0][0];
ok(!!me && spare[me] > 50, 'test wallet ' + (me || '').slice(0, 10) + '… has ' + spare[me] + ' pieces in its stash');
const gate0 = V.forgeGate(); V._setGearForge(nb);
const mv = V.gearUpMoves(w0, me, null, nb), doomed = mv.filter(m => { const p = w0.byId[m.petId]; return p.deathBlock != null && V.clock(nb + V.GEARUP_AHEAD) >= p.deathBlock; }), hidden = mv.filter(m => w0.byId[m.petId].hd === me);
ok(mv.length > 0 && !doomed.length && !hidden.length, 'whole-wallet gear up: ' + mv.length + ' pieces, none on a pet that dies within ' + V.GEARUP_AHEAD + ' blocks (' + doomed.length + ') or a discarded pet (' + hidden.length + ')');
let wG2 = run([row(me, 'pet:gearup', nb), row(me, 'pet:gearup', nb + 1)], nb + 1);
ok(last(wG2).kind === 'rejected', 'a second gear up right after has nothing left to do: ' + last(wG2).msg);
wG2 = null;
/* the day line: the block before a day starts, when starving hatchlings die at the next block. The biggest stash's gear up then left them out
 * (rule on) or dressed them (rule off: what made the second burn necessary at 979,180) */
const G = 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', bL = V.dayStart(V.day(nb) + 1) - 1; /* fixture-ok: G Money, the stash-heaviest wallet (CLAUDE.md test wallet) */
let wL = bL > tip ? run([], bL) : w0; const doomAt = (mvs, w) => mvs.filter(m => { const p = w.byId[m.petId]; return p.deathBlock != null && V.clock(bL + V.GEARUP_AHEAD) >= p.deathBlock; }).length;
V._setGearUpLive(null); const offMv = V.gearUpMoves(wL, G, null, bL), offDoom = doomAt(offMv, wL);
V._setGearUpLive(bL); const onMv = V.gearUpMoves(wL, G, null, bL), onDoom = doomAt(onMv, wL); V._setGearUpLive(nb);
ok(onDoom === 0 && onMv.every(m => wL.byId[m.petId].hd !== G), 'at the day line ' + bL + ': rule on, ' + onMv.length + ' pieces and none on a pet that dies next (rule off: ' + offMv.length + ' pieces, ' + offDoom + ' on dying pets)');
wL = null;
V._setGearForge(gate0); V._setGearUpLive(gl0);
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
