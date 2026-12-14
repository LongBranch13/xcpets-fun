#!/usr/bin/env node
/* dry-sweeps-test (Dec 7 2026): the check before signing judges block tip + 1, but a page's world is swept only to its tip (or a few blocks
 * behind on a fast page). The replay runs every block's sweeps before that block's burns, so anything finishing at the landing block (a seance
 * held to the end of its block, a day-start Pantry feed, a crumble, a raid opening, a breed ask running out) was invisible to the check:
 * the quest nap gap (#4100 at 979,133) was one case. sendBlock now runs those sweeps on a copy-on-write view first (sweptView / dryBlockSweeps).
 *   1. stub: the copy-on-write view counts only real writes (a write of the value already there, a defineProperty of the same value, does not
 *      count, so the usual block keeps the plain world and pays no proxy cost); the world itself never changes.
 *   2. real chain: Evan-sized cemetery case from block 979,100: a seance on grave 8KHN held to the end of 979,100, then pet:rr:8KHN:L4 at
 *      979,104. Judged from the world before 979,104's sweeps, the hand-written check said 'not a zombie' to a burn the chain accepted.
 *   node --max-old-space-size=9000 tools/dry-sweeps-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib/load-rules'), ROOT = L.ROOT, c = L.load(), V = c.V2Rules;
let fails = 0; const ok = (k, m) => { console.log((k ? 'ok   ' : 'FAIL ') + m); if (!k) fails++; };

/* 1. stub world */
const w0 = { tip: 100, byId: {}, pets: [], fire: { next: 5 }, raids: [] };
Object.defineProperty(w0, '_dexPos', { value: 7, enumerable: false, writable: true, configurable: true });
ok(V._sweptWrites(w0, 100) === 0, 'a world with nothing due at the landing block: no writes, the checks read the world itself');
ok(V.sweptView(w0, { tag: 'pet:feed:1', amount: 1 }, 100, { me: 'x' }) === w0, 'sweptView hands back the same world when the sweeps change nothing');
ok(V.sweptView(w0, { tag: 'pet:feed:1' }, 100, { me: 'x' }) === w0 && V.sweptView(w0, { tag: 'pet:feed:1', amount: 1 }, 100, {}) === w0, 'no amount or no wallet (display badges): never a view');
ok(w0._dexPos === 7 && Object.keys(w0).join() === 'tip,byId,pets,fire,raids' && w0.fire.next === 5, 'the world itself is untouched');

/* 2. real chain */
const bootF = path.join(ROOT, 'api', 'boot.json');
if (!fs.existsSync(bootF)) { console.log('skip  real chain: no api/boot.json (node tools/feed-pull.js)'); }
else {
  const boot = JSON.parse(fs.readFileSync(bootF, 'utf8')), B0 = 979100, B1 = 979104, TAG = 'pet:rr:8KHN:L4';
  const tagOf = r => Buffer.from(r.tag, 'hex').toString('utf8');
  const burn = boot.rows.filter(r => r.block_index === B1 && tagOf(r) === TAG)[0];
  if (!burn || boot.tip < B1) console.log('skip  real chain: burn ' + TAG + ' at ' + B1 + ' not in this feed');
  else {
    const rows = boot.rows.filter(r => r.block_index <= B0).sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index);
    const H = Object.assign({}, c.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), amt = Number(burn.quantity) / 1e8, me = burn.source, plan = { tag: TAG, amount: amt };
    let plain = null, swept = null, writes = 0;
    const wEnd = V.replay(rows, H, [], { tip: B1 - 1, live: c.LiveEngine && c.LiveEngine.RealCore, dex: boot.dex, _beforeTail: w => { /* the world before the tail sweeps = a world swept short of the landing block */
      writes = V._sweptWrites(w, B1 - 1); plain = V.sendBlock(w, { tag: TAG }, B1 - 1, { me }); swept = V.sendBlock(w, plan, B1 - 1, { me, pending: [] }); } });
    ok(writes > 0, 'the landing block ' + B1 + ' has sweep work this world has not done (' + writes + ' writes: the held seance)');
    ok(/not a zombie/.test(String(plain || '')), 'without the block sweeps the hand-written check refuses: ' + plain);
    ok(swept == null, 'with them it lets the burn through, as the chain did (' + swept + ')');
    ok(wEnd && wEnd.pets.length > 0, 'replayed to ' + (B1 - 1) + ' (' + (wEnd ? wEnd.pets.length : 0) + ' pets)');
  }
}
console.log(fails ? '\n' + fails + ' failed' : '\nall ok'); process.exit(fails ? 1 : 0);
