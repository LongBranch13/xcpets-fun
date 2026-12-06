#!/usr/bin/env node
/* sound-switch-test (Dec 4 2026, art/words/sound audit item 2: "one sound switch"). Sound used to be four saved switches and six audio
 * engines; window.V2Sound (js/xc-select.js, every page) is now the one setting: master on/off + volume, with Effects, Music, Announcer and
 * Siren under it. This runs the real code with a fake browser:
 *   - old saved choices carry over (migrate) and every change is written back to the old keys
 *   - any part turned on turns the master on; master off silences every part
 *   - "Hear it?" / every 🔊 button (V2Sfx.set) turns the whole game on without starting a song for a fresh player
 *   - V2Sfx, the announcer, the altar and the siren read V2Sound and fall back to their old key without it
 *   - one AudioContext for the page, effects go through the volume knob, a Legendary+ reveal buzzes once
 *   node tools/sound-switch-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = rd('js/xc-select.js'), a = SRC.indexOf('/* ONE SOUND SWITCH'), b = SRC.indexOf('/* Speaker toggle on every page');
assert(a > 0 && b > a, 'V2Sound block found in js/xc-select.js');
const SOUND = SRC.slice(a, b);
function browser(store) {
  store = store || {}; let ctxs = 0, buzzes = [];
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const node = () => ({ connect() {}, gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }, start() {}, stop() {}, type: '' });
  function AC() { ctxs++; this.state = 'running'; this.currentTime = 0; this.sampleRate = 8000; this.destination = { dest: 1 }; }
  AC.prototype.createGain = node; AC.prototype.createOscillator = node; AC.prototype.createBiquadFilter = node; AC.prototype.createBufferSource = node;
  AC.prototype.createBuffer = (c, n) => ({ getChannelData: () => new Float32Array(n) }); AC.prototype.resume = function () {};
  const doc = { querySelectorAll: () => [], getElementById: () => null, addEventListener() {} };
  const win = { localStorage: ls, document: doc, AudioContext: AC, console, setTimeout, clearTimeout, CustomEvent: function (t, o) { this.type = t; this.detail = o && o.detail; },
    addEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false }), navigator: { vibrate: p => buzzes.push(p) } };
  win.window = win; win.self = win; win.navigator = win.navigator; const c = vm.createContext(win);
  return { c, win, store, ctxs: () => ctxs, buzzes };
}
function withSound(store) { const B = browser(store); vm.runInContext(SOUND, B.c, { filename: 'V2Sound' }); B.S = B.c.V2Sound; return B; }
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ', name); };

t('a new player starts with sound off; the header speaker gives music + effects', () => { const { S } = withSound(); const s = S.state();
  assert.strictEqual(S.on(), false); assert.strictEqual(s.fx, true); assert.strictEqual(s.music, true); assert.strictEqual(s.voice, false); assert.strictEqual(s.siren, false); assert.strictEqual(s.vol, 'med'); });
t('old saved choices carry over (blips/announcer, altar, siren, music, volume)', () => {
  let s = withSound({ 'xcpets-announcer-voice': '1' }).S.state(); assert(s.on && s.fx && s.voice && !s.music, 'blips on -> effects + announcer');
  s = withSound({ 'xcpets-cem-sfx': 'on', 'xcpets.music': 'off' }).S.state(); assert(s.on && s.fx && !s.voice && !s.music, 'altar on -> effects');
  s = withSound({ 'xcpets.music': 'on', 'xcpets.music.vol': 'high' }).S.state(); assert(s.on && s.music && !s.fx && s.vol === 'high', 'music only stays music only');
  s = withSound({ 'xcpets-firesale-siren': 'on' }).S.state(); assert(s.on && s.siren && !s.fx);
  s = withSound({ 'xcpets.music': 'off', 'xcpets-announcer-voice': '0' }).S.state(); assert(!s.on, 'chose off stays off'); });
t('a part turned on turns the whole switch on; master off silences every part', () => { const { S } = withSound();
  S.set('voice', true); assert(S.on() && S.on('voice')); S.set(null, false); ['fx', 'music', 'voice', 'siren'].forEach(k => assert.strictEqual(S.on(k), false, k));
  S.set(null, true); assert(S.on('voice') && S.on('fx'), 'parts keep their own choice'); S.set('fx', false); assert(!S.on('fx') && S.on()); });
t('every change is saved once and written back to the old keys (older cached scripts and the Telegram app agree)', () => { const B = withSound(), S = B.S;
  S.set('voice', true); S.volume('low'); const saved = JSON.parse(B.store['xcpets-sound-v1']); assert.strictEqual(saved.voice, true); assert.strictEqual(saved.vol, 'low');
  assert.strictEqual(B.store['xcpets-announcer-voice'], '1'); assert.strictEqual(B.store['xcpets.music.vol'], 'low');
  S.set(null, false); assert.strictEqual(B.store['xcpets-announcer-voice'], '0'); assert.strictEqual(B.store['xcpets-cem-sfx'], 'off'); assert.strictEqual(B.store['xcpets.music'], 'off');
  assert.strictEqual(JSON.stringify(withSound(B.store).S.state()), JSON.stringify(S.state()), 'reload reads the same state'); });
t('"Hear it?" / a 🔊 button on a fresh browser: effects on, no song out of nowhere', () => { const { S } = withSound(); S.speaker(true); assert(S.on('fx')); assert.strictEqual(S.on('music'), false);
  S.speaker(false); assert(!S.on()); const m = withSound({ 'xcpets.music': 'on' }).S; m.set(null, false); m.speaker(true); assert(m.on('music'), 'a player who chose music gets it back'); });
t('one AudioContext for the page and one volume node', () => { const B = withSound(), S = B.S; const c1 = S.ctx(), c2 = S.ctx(); assert(c1 && c1 === c2); assert.strictEqual(B.ctxs(), 1); assert(S.out() === S.out()); assert.strictEqual(S.out().gain.value, 1); });
function sfx(B) { vm.runInContext(rd('js/v2-sfx.js'), B.c, { filename: 'js/v2-sfx.js' }); return B.c.V2Sfx; }
t('V2Sfx: plays only when Effects are on, shares the one engine, and its 🔊 is the whole-game switch', () => { const B = withSound(), X = sfx(B);
  assert.strictEqual(X.on(), false); X.set(true); assert(B.S.on() && B.S.on('fx')); X.coin(); X.reveal(1); assert.strictEqual(B.ctxs(), 1, 'no second engine');
  assert(X.ctx() === B.S.ctx()); X.set(false); assert.strictEqual(B.S.on(), false); });
t('a Legendary or Mythic reveal buzzes once with sound on; never with sound off or for lower tiers', () => { const B = withSound(), X = sfx(B);
  X.reveal(3); assert.strictEqual(B.buzzes.length, 0, 'sound off: no buzz'); X.set(true); X.reveal(1); X.reveal(2); assert.strictEqual(B.buzzes.length, 0); X.reveal(3); X.reveal(4); assert.strictEqual(B.buzzes.length, 2); });
t('without V2Sound (an old cached page) V2Sfx keeps the old key', () => { const B = browser({ 'xcpets-announcer-voice': '1' }), X = sfx(B); assert.strictEqual(X.on(), true); X.set(false); assert.strictEqual(B.store['xcpets-announcer-voice'], '0'); });
t('the announcer, altar and siren read the one switch (with their old key as the fallback)', () => {
  const ax = rd('js/v2-arena-extras.js'), al = rd('js/v2-cemetery-altar.js'), fs2 = rd('js/v2-firesale.js'), mu = rd('js/xc-music.js');
  assert(/V2Sound\.on\('voice'\)/.test(ax) && /V2Sound\.set\('voice'/.test(ax), 'announcer');
  assert(/V2Sound\.on\('fx'\)/.test(al) && /V2Sound\.speaker\(/.test(al) && /V2Sound\.out\(\)/.test(al), 'altar');
  assert(/V2Sound\.on\('siren'\)/.test(fs2) && /V2Sound\.set\('siren'/.test(fs2) && /V2Sound\.sub\(/.test(fs2), 'siren follows mute');
  assert(/V2Sound\.ctx/.test(mu) && /!shared/.test(mu), 'music shares the engine and never suspends it');
  /* no new private engine outside the known fallbacks */
  const engines = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).filter(f => /new\s*\(?\s*(window\.|root\.)?(AudioContext|webkitAudioContext|C\b|Ctx\b|AC\b)/.test(rd('js/' + f)));
  engines.forEach(f => assert(/V2Sound|V2Sfx\.ctx/.test(rd('js/' + f)), f + ' makes its own AudioContext: use V2Sound.ctx()')); });
t('the coin clink still wraps V2Wallet.send when v2-sfx.js loads before v2-wallet.js, and only once', () => { const B = withSound(), ev = {};
  B.c.document.addEventListener = (k, f) => { ev[k] = f; }; B.c.addEventListener = (k, f) => { ev[k] = f; }; const X = sfx(B); X.set(true);
  let calls = 0; B.c.V2Wallet = { send: () => { calls++; return { then: () => {} }; } }; (ev.DOMContentLoaded || (() => {}))();
  const w1 = B.c.V2Wallet.send; assert(w1._sfx, 'wrapped after the page loaded'); const outer = function () { return w1.apply(this, arguments); }; B.c.V2Wallet.send = outer;
  (ev.load || (() => {}))(); assert.strictEqual(B.c.V2Wallet.send, outer, 'a later wrapper (ux-polish) is not wrapped again'); B.c.V2Wallet.send(); assert.strictEqual(calls, 1); });
t('God arrivals play their lyre from the one switch on pages without v2-sfx.js', () => { const g = rd('js/v2-god-arrival.js');
  assert(/V2Sound/.test(g) && /S\.on\('fx'\)/.test(g) && /S\.out/.test(g), 'god-arrival reads V2Sound'); });
console.log(`sound-switch: ${n} passed, 0 failed`);
