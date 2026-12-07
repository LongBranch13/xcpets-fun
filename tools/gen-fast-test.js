#!/usr/bin/env node
/* Generation on fast pages (Dec 4 2026). node tools/gen-fast-test.js
 * A fast page holds only some ancestors, so counting its own parents said "Gen 2" for a Gen 8 pet. The server now publishes
 * genN (tools/sync-server/split.js genCounter, whole game) and pages read it first. Checks: genCounter counts like V2Render.genOf
 * (two parents: one more than the older; one-parent jackpot egg: one more than it; missing parent counts as Gen 0 + 1; cycles stop),
 * and a page that holds only the pet itself (v2-papers genOf) answers the published count. */
'use strict';
const S = require('./sync-server/split.js'), fs = require('fs'), path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const P = (id, parents) => ({ id, parents });
const pets = [P(1, []), P(2, []), P(3, [1, 2]), P(4, [3, 2]), P(5, [4]), P(6, [5, 99]), P(7, [8]), P(8, [7])];
const w = { byId: {} }; pets.forEach(p => { w.byId[p.id] = p; });
const g = S.genCounter(w);
ok(g(w.byId[1]) === 0 && g(w.byId[3]) === 1 && g(w.byId[4]) === 2, 'bred: one more than the older parent');
ok(g(w.byId[5]) === 3, 'one-parent jackpot egg: one more than its parent');
ok(g(w.byId[6]) === 4, 'a parent the world never had counts as hatched (Gen 0)');
ok(g(w.byId[7]) > 0 && g(w.byId[7]) < 500, 'a parent cycle stops');
const win = { document: undefined }; const ctx = { window: win, self: win };
const src = fs.readFileSync(path.join(__dirname, '../js/v2-papers.js'), 'utf8');
const vm = require('vm'); vm.createContext(ctx); try { vm.runInContext(src, ctx); } catch (e) { }
const PA = ctx.window.V2Papers;
if (PA && PA.genOf) { const only = { id: 6, parents: [5, 99], genN: 4 }; ok(PA.genOf({ byId: { 6: only } }, only) === 4, 'pet papers read the published count'); ok(PA.genOf({ byId: {} }, { id: 9, parents: [5] }) === 1, 'no published count: counts what the page has'); }
else ok(false, 'v2-papers loads');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
