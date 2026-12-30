#!/usr/bin/env node
/* Picture worker (Dec 3 2026, cheap-phone audit): js/v2-render.js draws hybrid pictures for lazy() cards in js/v2-pic-worker.js instead of on the
 * page's main thread (one hybrid = 0.3-1.9 s on a fast computer, the Motel froze 1.7 s on a cheap phone). Checks, on the fixture chain's hybrids:
 *  1. the worker (a bare worker global: no document, no localStorage) loads the page's own script URLs, picked from play.html's script tags;
 *  2. every picture the worker draws is identical (pixels + frame fields) to the page's own drawing, at stages 0/1/3/5, with and without gear,
 *     and with a keyed backdrop;
 *  3. a lazy() card on the page never draws a hybrid itself: it waits, the worker draws, and the card ends with exactly the pixels a page without the
 *     worker paints (Mythic outline, hunger, looks: the whole petFrames);
 *  4. a worker that fails to load turns itself off and the card is drawn on the page, same pixels;
 *  5. pictures drawn outside lazy() are drawn at once (no waiting) and kept (a second call draws nothing).
 * node tools/pic-worker-test.js */
'use strict';
const WC = require('./lib/work-clock'); /* time caps grow with this machine's load (tools/time-cap-guard-test.js) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load, snap, run } = require('./lib/load-rules');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } return c; };
const PAGE = fs.readFileSync(path.join(ROOT, 'play.html'), 'utf8');
/* the scripts play.html runs, in order: its script tags, then the display files its loader adds after boot (var L=[...]) */
const srcs = [...PAGE.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1]).concat(...[...PAGE.matchAll(/var L=\[([^\]]+)\]/g)].map(m => JSON.parse('[' + m[1] + ']'))).map(u => 'https://xcpets.fun/' + u);
const DISPLAY = srcs.map(u => u.replace('https://xcpets.fun/', '').split('?')[0]).filter(f => /^js\/(species-registry|v2-clown-hair|[a-z0-9-]+-sprites?)\.js$/.test(f));
/* the look layers that wrap petFrames (keyed copies, Mythic signature, ice, zombies, god looks): a waiting card must not leave any of them holding a blank */
const LOOKS0 = ['js/v2-bg.js', 'js/v2-looks.js', 'js/weird-looks.js'], LOOKS1 = ['js/mythic-sig.js', 'js/season-ice.js', 'js/v2-zombie-look.js', 'js/v2-zombies.js', 'js/v2-mythic-god.js'];
function fileOf(u) { return path.join(ROOT, new URL(u, 'https://xcpets.fun/').pathname.slice(1)); }
const ImageData = function (d, w, h) { this.data = d; this.width = w; this.height = h; };
/* a page: the rules (load-rules) + the display files play.html loads + v2-render, with timers and an IntersectionObserver we drive by hand */
function page(o) {
  const c = load(), obs = [];
  Object.assign(c, { setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {}, requestAnimationFrame: () => 0, ImageData });
  c.document.readyState = 'loading';
  if (o && o.worker) { c.IntersectionObserver = function (cb) { this.observe = el => obs.push({ cb, el }); this.unobserve = () => {}; }; c.document.scripts = srcs.map(src => ({ src })); c.Worker = o.worker; }
  for (const f of DISPLAY.concat(LOOKS0, ['js/v2-render.js'], LOOKS1)) try { vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }); } catch (e) { if (!LOOKS0.concat(LOOKS1).includes(f)) throw e; console.log('   (skipped ' + f + ': ' + e.message + ')'); }
  c.__show = () => { const L = obs.splice(0); L.forEach(x => x.cb([{ isIntersecting: true, target: x.el }])); };
  return c;
}
/* a dedicated worker: a bare global, importScripts reads the repo's files, messages go through a macrotask like the real thing */
function makeWorker(opt) {
  const made = [];
  function W(url) { const self = this; made.push(self); self.url = url; self.posted = 0; self.dead = false;
    const g = { console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams, URL, TextEncoder, TextDecoder, ImageData, location: new URL(url), navigator: { userAgent: 'worker' } };
    g.self = g; g.importScripts = (...us) => { for (const u of us) { if (opt && opt.breakLoad && /v2-rules/.test(u)) throw new Error('NetworkError: failed to load ' + u); vm.runInContext(fs.readFileSync(fileOf(u), 'utf8'), wc, { filename: u }); } };
    g.postMessage = m => { const d = structuredClone(m); setTimeout(() => { if (!self.dead && self.onmessage) self.onmessage({ data: d }); }, 0); };
    const wc = vm.createContext(g); vm.runInContext(fs.readFileSync(fileOf(url), 'utf8'), wc, { filename: 'v2-pic-worker.js' }); self.g = g; }
  W.prototype.postMessage = function (m) { const d = structuredClone(m), g = this.g; this.posted++; setTimeout(() => { if (!this.dead) g.onmessage({ data: d }); }, 0); };
  W.prototype.terminate = function () { this.dead = true; };
  W.made = made; return W;
}
const tick = () => new Promise(r => setTimeout(r, 0));
async function settle(c, n) { for (let i = 0; i < (n || 400); i++) { c.__show(); await tick(); } }
const same = (a, b) => JSON.stringify(a.map(f => [Array.from(f.data), Object.keys(f).filter(k => k !== 'data').sort().map(k => k + '=' + JSON.stringify(f[k]))])) === JSON.stringify(b.map(f => [Array.from(f.data), Object.keys(f).filter(k => k !== 'data').sort().map(k => k + '=' + JSON.stringify(f[k]))]));

(async () => {
  const W = makeWorker(), pg = page({ worker: W }), s = snap(), tip = s.tip || Math.max(...s.rows.map(r => r.block_index)), w = run(pg, s, [], tip);
  const hyb = w.pets.filter(p => p.art && p.art.hybrid); ok(hyb.length >= 10, 'fixture chain has hybrids (' + hyb.length + ')');
  const R = pg.V2Render, ref = page(), RR = ref.V2Render, items = (pg.V2Gear.ITEMS || []).map(x => x.id);
  console.log('1. worker loads the page\'s own scripts');
  const L = srcs.filter(u => /\/js\/(species-registry|pet-core|bonus-gear|v2-gear|v2-fit|v2-rules|v2-clown-hair|v2-render|[a-z0-9-]+-sprites?)\.js/.test(u));
  ok(L.some(u => /v2-rules\.js\?v=/.test(u)) && L.some(u => /v2-render\.js\?v=/.test(u)) && L.some(u => /homer-sprite\.js\?v=/.test(u)), 'play.html lists rules, render and sprite files with tokens');
  console.log('2. worker pictures = page pictures');
  const ww = new W('https://xcpets.fun/js/v2-pic-worker.js?v=1'); let got = null; ww.onmessage = e => { got = e.data; };
  ww.postMessage({ init: L }); await tick(); await tick(); ok(got && got.ready === true, 'worker ready (' + (got && got.err) + ')');
  let n = 0, bad = 0;
  for (const p of hyb) for (const st of [0, 1, 3, 5]) { const ids = [items[(p.id * 7) % items.length], items[(p.id * 13) % items.length]];
    for (const a of [[p.art, st, [], []], [p.art, st, ids, []], [Object.assign({}, p.art, { background: 'solid', bgColor: '#ff00fe', pattern: 'none' }), st, ids, ['v2-black-eye']]]) {
      got = null; ww.postMessage({ k: 'x' + n, a }); while (!got) await tick(); n++;
      const mine = RR.framesWith.apply(null, JSON.parse(JSON.stringify(a)));
      if (!ok(!got.err && same(got.fr, mine), 'pet #' + p.id + ' stage ' + st + ' same pixels ' + (got.err || ''))) { if (++bad > 5) break; } } }
  { const bySp = {}; w.pets.forEach(p => { if (p.art && !p.art.hybrid && !bySp[p.species]) bySp[p.species] = p; });
    for (const p of Object.values(bySp)) for (const st of [1, 5]) { const ids = items.filter(id => pg.V2Rules.itemOf(id) && pg.V2Rules.eligible && pg.V2Rules.eligible(pg.V2Rules.itemOf(id), p.species, null, p.tier)).slice(p.id % 20, p.id % 20 + 4), a = [p.art, st, ids, []];
      got = null; ww.postMessage({ k: 'g' + n, a }); while (!got) await tick(); n++;
      ok(!got.err && same(got.fr, RR.framesWith.apply(null, JSON.parse(JSON.stringify(a)))), p.species + ' #' + p.id + ' with gear stage ' + st + ' same pixels ' + (got.err || '')); } }
  console.log('   ' + n + ' pictures compared');
  console.log('3. lazy() cards wait for the worker and paint the same pixels');
  const B = pg.V2Rules.BLOCKS_PER_DAY || 144, N7 = pg.V2Rules.NEGLECT_DAYS || 7;
  const geared = w.pets.filter(p => p.art && !p.art.hybrid && !p.dead && R.gearShow.shownWorn(w, p.id, p).length).slice(0, 30); ok(geared.length >= 5, 'fixture pets wearing gear (' + geared.length + ')');
  const kinds = hyb.concat(geared).concat(hyb.map(p => Object.assign({}, p, { stage: 5, stageName: 'Mythic', dead: false, released: false })), /* Mythic: outline + signature */
    hyb.map(p => Object.assign({}, p, { stage: Math.max(1, p.stage), dead: false, released: false, mythicCare: false, deathBlock: (pg.V2Rules.day(tip) + N7 - 3) * B }))); /* 4 days unfed: hunger look */
  const cards = kinds.map(p => ({ p, c: { isConnected: true, style: {}, getContext: () => null } }));
    cards.forEach(x => R.lazy(x.c, () => R.petFrames(x.p, w), true));
  const runs0 = W.made.length; pg.__show(); ok(cards.every(x => !x.c._fr), 'no card drew a hybrid on the page (all waiting)');
  ok(W.made.length === runs0 + 1, 'one worker started');
  await settle(pg); const st = R._pic();
  ok(cards.every(x => x.c._fr), 'every card painted after the worker answered (' + cards.filter(x => x.c._fr).length + '/' + cards.length + ')');
  let px = 0; for (const x of cards) { const want = RR.petFrames(x.p, w); if (x.c._fr && same(x.c._fr, want)) px++; else console.log('   differs #' + x.p.id); }
  ok(px === cards.length, 'card pixels = a page without the worker (' + px + '/' + cards.length + ')');
  ok(st.memo > 0 && st.sent === 0 && st.waiting === 0, 'memo filled, nothing left waiting ' + JSON.stringify(st));
  console.log('3b. hybrid Gods and pop-ups never draw on the page');
  { const gods = hyb.slice(0, 6).map((p, i) => Object.assign({}, p, { id: 900000 + i, stage: 5, stageName: 'Mythic', dead: false, released: false, zombie: null, mythicGod: { seat: i + 1 } }));
    let here = 0; const names = ['hybridRender', '_dynastAnchor'], V = pg.V2Rules, keep = names.map(n => V[n]); names.forEach((n, i) => { V[n] = function () { here++; return keep[i].apply(this, arguments); }; });
    const gc = gods.map(p => ({ p, c: { isConnected: true, style: {}, getContext: () => null } })); gc.forEach(x => R.lazy(x.c, () => R.petFrames(x.p, w), true));
    const then = []; gods.slice(0, 2).concat(hyb.slice(-2).map(p => Object.assign({}, p, { stage: 4 }))).forEach((p, i) => R.petFramesThen(p, w, { noHunger: true }, fr => { then[i] = { p, fr }; }));
    await settle(pg, 600); names.forEach((n, i) => { V[n] = keep[i]; });
    ok(here === 0, 'no hybrid was drawn on the page (' + here + ' draws)');
    ok(gc.every(x => x.c._fr && x.c._fr.length === 8 && x.c._fr[0].godLook), 'every God card painted with its God look');
    ok(gc.every(x => x.c._fr && same(x.c._fr, RR.petFrames(x.p, w))), 'God cards = the pixels a page without the worker paints');
    ok(then.length === 4 && then.every(x => x && same(x.fr, RR.petFrames(x.p, w, { noHunger: true }))), 'petFramesThen hands over the same frames');
    const st2 = R._pic(); ok(st2.sent === 0 && st2.waiting === 0, 'nothing left waiting ' + JSON.stringify(st2)); }
  console.log('4. a worker that fails to load: drawn on the page');
  { const WB = makeWorker({ breakLoad: true }), pb = page({ worker: WB }), Rb = pb.V2Render, cs = hyb.slice(0, 4).map(p => ({ p, c: { isConnected: true, style: {}, getContext: () => null } }));
    cs.forEach(x => Rb.lazy(x.c, () => Rb.petFrames(x.p, w), true)); pb.__show(); await settle(pb);
    ok(Rb._pic().dead, 'worker turned off'); ok(cs.every(x => x.c._fr && same(x.c._fr, RR.petFrames(x.p, w))), 'cards painted on the page, same pixels'); }
  console.log('5. pictures outside lazy(): drawn at once and kept');
  { const p = hyb[hyb.length - 1], a = R.framesWith(p.art, 3, [], []); ok(a && a.length && a[0].data.length === 4096, 'drawn at once');
    const t = Date.now(); for (let i = 0; i < 20; i++) R.framesWith(p.art, 3, [], []); ok(Date.now() - t < WC.cap(200), 'kept: 20 more asks took ' + (Date.now() - t) + ' ms');
    const b = R.framesWith(p.art, 3, [], []); b[0].data[0] = 7; ok(R.framesWith(p.art, 3, [], [])[0].data[0] !== 7 || a[0].data[0] === 7, 'a caller changing its pixels does not change the kept picture'); }
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL', e && e.stack || e); console.log(pass + ' passed, ' + (fail + 1) + ' failed'); process.exit(1); });
