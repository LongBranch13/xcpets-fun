#!/usr/bin/env node
/* Raid page boss crates (Dec 6 2026, gear crates live from ACTIVATE_GEAR_CRATE_BLOCK): js/v2-raid.js crateLine() lists the crates the rules
 * wrote on a beaten raid (R.crates, never a count of the page's own), marks the player's own, escapes labels, and promises the crate on a
 * live raid only once the rules' crate gate is on. Runs the real file in a vm with a stub window/document.
 *   node tools/raid-crate-line-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'v2-raid.js'), 'utf8');
function load(gateOn) {
  const doc = { readyState: 'loading', addEventListener() {}, getElementById() { return null; }, createElement() { return { style: {} }; }, head: { appendChild() {} }, documentElement: { appendChild() {} }, querySelector() { return null; } };
  const win = { document: doc, V2Rules: { crateOn: b => gateOn && b >= 978985, CRATE: { BOSS_TOP: 3, BOSS_LEG_PCT: 25 } } };
  win.window = win; vm.createContext(win); vm.runInContext(src, win); return win.V2Raid;
}
const R = load(true);
ok(typeof R.crateLine === 'function', 'V2Raid.crateLine is exported');
const won = { crates: [{ rank: 1, petId: 11, owner: 'me', label: 'Crown <b>', gid: 1 }, { rank: 2, petId: 22, owner: 'other', label: 'Boots', gid: 2 }] };
const h = R.crateLine(won, 'won', 979000, 'me', {});
ok(/Boss crates/.test(h) && /#11/.test(h) && /#22/.test(h), 'a beaten raid lists every boss crate from R.crates');
ok(/yours!/.test(h) && h.indexOf('yours!') > h.indexOf('#11') && h.indexOf('yours!') < h.indexOf('#22'), 'the player\'s own crate is marked');
ok(/Crown &lt;b&gt;/.test(h) && !/Crown <b>/.test(h), 'labels are escaped');
ok(/top 3 pets/.test(R.crateLine({}, 'live', 979000, 'me', {})), 'a live raid promises the crates once the gate is on');
ok(R.crateLine({}, 'live', 978000, 'me', {}) === '', 'no promise below the gate');
ok(R.crateLine({}, 'escaped', 979000, 'me', {}) === '', 'nothing on an escaped raid');
ok(load(false).crateLine({}, 'live', 979000, 'me', {}) === '', 'nothing when the rules have the gate off');
console.log((fails ? 'raid-crate-line: ' + fails + ' failed' : 'raid-crate-line: all passed'));
process.exit(fails ? 1 : 0);
