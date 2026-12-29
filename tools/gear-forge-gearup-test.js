#!/usr/bin/env node
/* Gear Forge, whole-wallet gear up (split from tools/gear-forge-test.js, Nov 29 2026: together they reached the 600 s limit on CI).
 * pet:gearup on the wallet with the most spare pieces: matches its preview, never lowers a pet's damage, a second one has nothing to do,
 * and the pre-sign check blocks a gear up that would do nothing but lets a useful one through. Dev tooling only.
 * The rest of the Gear Forge (parse, gate, smash, fuse, one-pet gear up, dust roll) is in gear-forge-test.js:
 *  1. parseTag reads the four tags; gate off they are unknown tags and change nothing.
 *  2. smash melts spare copies into Gear Dust, keeps one copy of every piece, never touches worn gear.
 *  3. fuse turns 3 spare copies into 1 piece of the same slot one rarity higher.
 *  4. gearup wears the best spare pieces on chain (no op needed), never lowers a slot, and battles' gear power goes up.
 *  5. dustroll spends 100 Gear Dust for one roll; the pre-sign check refuses forge burns that would do nothing.
 *   node tools/gear-forge-gearup-test.js [--boot FILE] */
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
/* Dec 28 2026: the preview is asked of the world the burn really meets, block nb with its own sweeps done and no burn in it. At 982,087 an
 * unleashed zombie ate Mythic #4405 in that very block, its gear came home to the stash, and Gear up rightly put on 2 more pieces than the tip's preview. */
let wB = run([], nb);
const gp = V.forgePreview(wB, me, 'gearup', [], nb), pets = Array.from(new Set(gp.moves.map(m => m.petId)));
const wG = run([row(me, 'pet:gearup', nb)], nb);
ok(gp.ok && last(wG).kind === 'gearup' && last(wG).n === gp.n, 'gear up: ' + last(wG).msg + ' (preview ' + gp.n + ')');
ok(pets.every(id => dmgOf(wG, id) >= dmgOf(wB, id)) && pets.some(id => dmgOf(wG, id) > dmgOf(wB, id)), 'no pet lost damage per hit, ' + pets.length + ' gained (no local op involved: this is chain gear, the gear battles read)');
wB = null;
/* a second gear up right after: tools/gear-forge-gearup-twice-test.js (one more 40 s replay of this wallet's gear up) */
ok(/nothing|already/.test(V.sendBlock(wG, { tag: 'pet:gearup', amount: 0.00000001 }, nb, { me: me }) || ''), 'pre-sign: a gear up that would do nothing is blocked');
ok(!V.sendBlock(w0, { tag: 'pet:gearup', amount: 0.00000001 }, nb, { me: me }), 'pre-sign: a useful gear up goes through');
V._setGearForge(gate0); V._setGearUpLive(gl0);
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
