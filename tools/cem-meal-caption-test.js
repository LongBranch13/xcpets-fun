// Cemetery moments: the zombie meal caption (Dec 7 2026). A sacrifice meal's log line ("#Z ate 3 sacrificed pets: hunger full, halo +12 ...")
// names no pets, and the moment said "ate 0 pets ()" on the live lean Cemetery. js/v2-cem-anim.js now reads the count (and halo) from the line.
// node tools/cem-meal-caption-test.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const store = {}, el = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {} }, appendChild() {}, setAttribute() {}, addEventListener() {} });
const document = { createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: el(), body: el(), documentElement: el() };
const ctx = { console, document, URLSearchParams, location: { search: '', hostname: 'localhost', href: 'http://localhost/' }, navigator: { userAgent: 'node' },
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } }, setTimeout, clearTimeout, setInterval, clearInterval };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js/v2-cem-anim.js'), 'utf8'), ctx, { filename: 'js/v2-cem-anim.js' });
const A = ctx.V2CemAnim; ok(!!A && typeof A.collect === 'function' && typeof A.caption === 'function', 'V2CemAnim loads with collect + caption');
const ME = 'bc1qme', Z = { id: 500, name: 'Fedooru', owner: ME, zombie: { raisedAt: 900 } };
const byId = { 500: Z, 11: { id: 11, owner: ME }, 12: { id: 12, owner: ME } };
const w = { tip: 1000, byId, pets: Object.values(byId), log: [
  { kind: 'zfeed', petId: 500, block: 990, tx: 'aa', msg: '#500 ate 3 sacrificed pets: hunger full, halo +12 (40 of 100)' },
  { kind: 'zfeed', petId: 500, block: 995, tx: 'bb', msg: '#500 ate 2 pets (#11, #12): hunger full' },
  { kind: 'zfeed', petId: 500, block: 996, tx: 'cc', msg: '#500 ate 1 sacrificed pet: hunger full' }] };
store['xcpets-cem-anim-seen-' + ME] = '{}';
const evs = A.collect(w, ME, 1000).filter(e => e.kind === 'zmeal');
ok(evs.length === 3, 'three meal moments (' + evs.length + ')');
const cap = evs.map(e => A.caption(e, w));
ok(/ate 3 sacrificed pets\. Hunger full, halo \+12/.test(cap[0]) && !/\(\)/.test(cap[0]), 'sacrifice meal: count + halo, no empty brackets (' + cap[0] + ')');
ok(/ate 2 pets \(#11, #12\)\. Hunger full/.test(cap[1]), 'named meal unchanged (' + cap[1] + ')');
ok(/ate 1 sacrificed pet\. Hunger full/.test(cap[2]) && !/pets/.test(cap[2]), 'one sacrificed pet, singular (' + cap[2] + ')');
ok(/ate a sacrificed meal\. Hunger full/.test(A.caption({ kind: 'zmeal', id: 500, victims: [] }, w)), 'an older server event with no count still reads well');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
