#!/usr/bin/env node
/* one-sound-switch-test (Dec 4 2026, art/text/sound audit). Game sound has ONE switch: V2Sfx (js/v2-sfx.js, saved as xcpets-announcer-voice).
 * Before, the cemetery altar (xcpets-cem-sfx) and the Fire Sale siren (xcpets-firesale-siren) kept their own on/off and their own AudioContext,
 * and 10 game pages never loaded js/v2-sfx.js, so a God arrival or an egg reveal there was silent even with sound on.
 * Fails when: the old altar/siren "on" no longer carries over; a change of the switch stops telling the page ('xcpets-sound'); a page that plays
 * game sound (God arrival, Fire Sale, the game script with its reveals) does not load js/v2-sfx.js; a script makes its own AudioContext
 * without asking V2Sfx.ctx() first (music, js/xc-music.js, is its own switch and keeps its own).
 *   node tools/one-sound-switch-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

function boot(saved) {
  const store = Object.assign({}, saved), events = [];
  const win = { localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    dispatchEvent: e => events.push(e), addEventListener() {} };
  const doc = { readyState: 'complete', querySelectorAll: () => [], getElementById: () => null, addEventListener() {} };
  win.window = win; win.document = doc;
  const ctx = vm.createContext(Object.assign(win, { CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; }, setTimeout }));
  vm.runInContext(rd('js/v2-sfx.js'), ctx);
  return { S: ctx.V2Sfx, store, events };
}

let b = boot({});
ok(b.S && !b.S.on(), 'sound starts off for a new player');
b.S.set(true);
ok(b.S.on() && b.store['xcpets-announcer-voice'] === '1', 'turning it on saves the one setting');
ok(b.events.some(e => e.type === 'xcpets-sound' && e.detail && e.detail.on === true), "a change tells the page ('xcpets-sound', on: true)");
b.S.set(false);
ok(!b.S.on() && b.events.some(e => e.type === 'xcpets-sound' && e.detail.on === false), "turning it off tells the page too");

ok(boot({ 'xcpets-cem-sfx': 'on' }).S.on(), "a player who had the altar's sound on keeps sound on");
ok(boot({ 'xcpets-firesale-siren': 'on' }).S.on(), 'a player who had the Fire Sale siren on keeps sound on');
ok(!boot({ 'xcpets-cem-sfx': 'on', 'xcpets-announcer-voice': '0' }).S.on(), 'a player who turned the shared sound off stays off');

/* every page that plays game sound loads the switch */
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
const loud = pages.filter(p => /js\/(v2-god-arrival|v2-firesale|v2)\.js\?/.test(rd(p)));
const missing = loud.filter(p => !/["']js\/v2-sfx\.js\?v=[0-9a-f]{6,}["']/.test(rd(p)));
ok(loud.length >= 20, loud.length + ' pages play game sound');
ok(!missing.length, 'each of them loads js/v2-sfx.js with a hex ?v= token' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''));

/* one AudioContext: a script making its own asks V2Sfx.ctx() first */
const own = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && !/^(v2-sfx|xc-music)\.js$/.test(f)).filter(f => {
  const s = rd('js/' + f); return s.split('\n').some(l => /new\s*\(\s*(window|root)\.AudioContext|new\s+(C|Ctx)\(\)/.test(l) && /AudioContext/.test(s) && !/V2Sfx\.ctx/.test(l)); });
ok(!own.length, 'no script opens its own AudioContext without V2Sfx.ctx() first' + (own.length ? ' (' + own.join(', ') + ')' : ''));

console.log(`one-sound-switch: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
