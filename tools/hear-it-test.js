#!/usr/bin/env node
/* hear-it-test (Dec 3 2026, art/words/sound audit; Jake chose "Yes, add the chip"). Sound starts off, so the hatch crack and the rarity
 * chime were silent for almost everyone. The first egg reveal a player sees with sound off shows the scene's speaker chip as a labelled
 * "🔇 Hear it?" button, once per browser (localStorage xcpets-hearit-v1); it is the same data-sfx button as every 🔊 toggle (V2Sfx.set).
 *   node tools/hear-it-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
function load(soundOn, store) {
  store = store || {}; const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const el = () => ({ style: {}, appendChild() {}, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, classList: { add() {}, remove() {}, contains: () => false, toggle() {} } });
  const doc = { createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, head: el(), documentElement: el(), body: el() };
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, document: doc, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/' }, navigator: { userAgent: 'node' },
    matchMedia: () => ({ matches: false, addEventListener() {} }), setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: () => 0,
    V2Sfx: { on: () => soundOn, toggle: () => '<button data-sfx="1">🔇</button>', set() {} } };
  win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
  vm.runInContext(rd('js/v2-life-anim.js'), c, { filename: 'js/v2-life-anim.js' }); return { L: c.V2LifeAnim, store };
}
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ', name); };
t('first hatch with sound off asks once, then never again', () => { const { L, store } = load(false); assert.strictEqual(L.askSound({ kind: 'hatch' }), true); assert(store[L.HEAR_KEY]); assert.strictEqual(L.askSound({ kind: 'hatch' }), false); });
t('asks on the egg reveals only (hatch, bulk hatch, special birth, rare find)', () => { ['hatch', 'hatch-bulk', 'birth', 'rare'].forEach(k => assert.strictEqual(load(false).L.askSound({ kind: k }), true, k)); ['feed', 'starve', 'gear', 'sold', 'mythic'].forEach(k => assert.strictEqual(load(false).L.askSound({ kind: k }), false, k)); });
t('never asks when sound is already on', () => { const { L, store } = load(true); assert.strictEqual(L.askSound({ kind: 'hatch' }), false); assert(!store[L.HEAR_KEY], 'not marked seen, so turning sound off later never shows it'); });
t('a browser that already saw it is never asked', () => { assert.strictEqual(load(false, { 'xcpets-hearit-v1': '1' }).L.askSound({ kind: 'hatch' }), false); });
t('the chip is the shared speaker button (data-sfx) and keeps a label for screen readers', () => { const s = rd('js/v2-life-anim.js'); assert(/V2Sfx\.toggle\('la-sfx'\)[\s\S]{0,700}askSound\(ev\)[\s\S]{0,200}Hear it\?/.test(s)); assert(/aria-label', 'Hear it\? Turn on game sound'/.test(s)); assert(/data-sfx/.test(rd('js/v2-sfx.js'))); });
console.log(`hear-it: ${n} passed, 0 failed`);
