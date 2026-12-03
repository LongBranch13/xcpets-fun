#!/usr/bin/env node
/* THE FURNACE + the burn ladder + the Hall of Fame statue (Jake Dec 2 2026: "I want to do a, b, and d from the furnace rewards"). Display only.
 *   node tools/furnace-rewards-test.js
 * Checks: the ladder rungs and their thresholds, THE FURNACE = #1 all-time burner and moves when passed, badges come from the burn rows or (fast page,
 * no rows) the published totals w._burnBy, each wallet shows only its highest rung, every badge image exists at 32x32, the rankings page loads the
 * badges before the boards and draws the statue on the Hall of Fame. */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '..');
const B = require('../js/v2-badges.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(B.ladderOf(99999) === null && B.ladderOf(1e5) === 'burn-kindling' && B.ladderOf(999999) === 'burn-kindling' && B.ladderOf(1e6) === 'burn-torch' && B.ladderOf(5e6) === 'burn-wildfire' && B.ladderOf(1e7) === 'burn-sun-eater' && B.ladderOf(13.9e6) === 'burn-sun-eater', 'ladder: KINDLING 100K, TORCH 1M, WILDFIRE 5M, SUN EATER 10M');
ok(['the-furnace', 'burn-sun-eater', 'burn-wildfire', 'burn-torch', 'burn-kindling'].map(id => B.DEFS[id].name).join(',') === 'THE FURNACE,SUN EATER,WILDFIRE,TORCH,KINDLING', 'badge names');
const F = B.furnaceOf({ a: 3e6, b: 13.8e6, c: 4e6 });
ok(F.address === 'b' && F.amount === 13.8e6 && F.second === 'c' && Math.abs(F.times - 3.45) < 1e-9, 'THE FURNACE is the #1 burner (' + F.address + ', ' + F.times + 'x the next)');
ok(B.furnaceOf({ a: 3e6, b: 13.8e6, c: 14e6 }).address === 'c' && B.furnaceOf({}) === null, 'it moves when someone burns more; nobody = no statue');
/* compute(): a fast page (no rows) reads w._burnBy */
const w = { tip: 990000, pets: [], log: [], byId: {}, _burnBy: { a: [3e6, 0], b: [13.8e6, 1e5], c: [50, 0] } };
const V = { readBurns: () => [], BLOCKS_PER_DAY: 144 }, r = B.compute(w, [], V);
const ids = a => (r.byAddr[a] || []).map(x => x.id).sort().join(',');
ok(ids('b') === 'burn-sun-eater,the-furnace' && ids('a') === 'burn-torch' && !r.byAddr.c, 'fast page: badges from the published totals, highest rung only (' + ids('b') + ' | ' + ids('a') + ')');
/* from the burn rows */
const rows = [{ source: 'x', amount: 2e5, block_index: 980000, tx_hash: 't1' }, { source: 'y', amount: 6e6, block_index: 980001, tx_hash: 't2' }];
const r2 = B.compute({ tip: 990000, pets: [], log: [], byId: {} }, rows, { readBurns: x => x, BLOCKS_PER_DAY: 144 });
ok((r2.byAddr.y || []).some(x => x.id === 'the-furnace') && (r2.byAddr.y || []).some(x => x.id === 'burn-wildfire') && (r2.byAddr.x || []).some(x => x.id === 'burn-kindling'), 'from the burn rows');
const png = f => { const b = fs.readFileSync(path.join(ROOT, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
ok(['the-furnace', 'burn-sun-eater', 'burn-wildfire', 'burn-torch', 'burn-kindling'].every(id => png('img/badges/' + id + '.png') === '32x32') && png('img/furnace-statue.png') === '48x48', 'badge images 32x32 + statue 48x48');
const html = fs.readFileSync(path.join(ROOT, 'ranking.html'), 'utf8'), ib = html.indexOf('"js/v2-badges.js'), ip = html.indexOf('", "js/v2-pages.js');
ok(ib > 0 && ip > ib, 'ranking.html loads the badges before the boards');
const pages = fs.readFileSync(path.join(ROOT, 'js/v2-pages.js'), 'utf8');
ok(/tabsHtml\('hof'\) \+ furnaceStatue\(\)/.test(pages) && /B\.id === 'burn' \? burnSub\(o, i, wk\)/.test(pages), 'the Hall of Fame draws the statue, the burn board shows the titles'); // stale-pin-ok: the hook lines are the feature
if (fails) { console.log(fails + ' failed'); process.exit(1); }
console.log('furnace rewards ok');
