#!/usr/bin/env node
/* overlay-cover (Dec 3 2026, Jake: "This hybrid doesn't look great", Pehubook #317725, a Vikbo with Odd eyes). Display only.
 * The card layer for throwbacks (js/weird-looks.js) drew a dashed oval at a fixed height of the card, so it cut across the eyes of every
 * throwback pet wherever the trait really was. Rule (owner): a look drawn over a pet never covers the pet.
 * This paints real pets in a headless browser with every card layer weird-looks.js has (weird hatches, mutations, throwbacks), takes the
 * card with the layer shown and hidden, and measures how much of the pet's face (the top 60% of its body) the layer changes.
 *   - every layer but Tiny (its lens shows the pet bigger) and Glitch (its tear is the pet's own pixels) changes < 4% of the face
 *   - every layer stays under 25% of the whole pet, Tiny included
 * Also (node only): the Odd eyes glint (V2Render oddEyeGlint) puts exactly one white pixel in an odd eye that had none, and none in one that had one.
 *   node tools/overlay-cover-test.js */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const SCRIPTS = ['rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js',
  'js/species-registry.js'].concat(require(path.join(ROOT, 'js/species-registry.js')).scripts(), ['js/v2-bg.js', 'js/v2-looks.js', 'js/weird-looks.js', 'js/v2-render.js']);
const src = fs.readFileSync(path.join(ROOT, 'js/weird-looks.js'), 'utf8');
ok(!/wl-ring/.test(src), 'weird-looks.js: no throwback ring over the pet');

/* ---------------- node: the Odd eyes glint ---------------- */
{ const st = {}, ls = { getItem: k => st[k] || null, setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } }, nop = function () { return { observe() {}, disconnect() {} }; };
  const el = () => ({ getContext: () => null, style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} } });
  const win = { console: { log() {}, warn() {}, error() {}, info() {} }, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/', pathname: '/' }, navigator: { userAgent: 'node' },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0, URLSearchParams, URL, TextEncoder, TextDecoder, Uint8ClampedArray, Map, WeakMap, Set, MutationObserver: nop, ResizeObserver: nop, IntersectionObserver: nop };
  win.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, addEventListener() {}, body: null, documentElement: { style: {} }, readyState: 'complete', head: { appendChild() {} } };
  win.addEventListener = () => {}; win.window = win; win.self = win; win.globalThis = win; const c = vm.createContext(win);
  for (const f of SCRIPTS) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f });
  const P = c.PetCore, V = c.V2Rules, R = c.V2Render, W0 = { items: {}, pets: [], byId: {} };
  /* Pehubook #317725: a Bobo body in Viking colours with the Viking beard, Odd eyes (right, magenta) */
  const art = P.generate({ blockHash: '00'.repeat(32), petId: 'overlay-cover', blockHeight: 978000 });
  Object.assign(art, { species: 'bobo', eyes: 'classic', pattern: 'belly', background: 'solid', bgColor: '#14213d', shades: false, cheeks: false }); delete art.bgV2;
  ['band', 'armor', 'cape', 'weapon', 'crown', 'hat', 'eyewear', 'held', 'neck', 'face'].forEach(k => { if (k in art) art[k] = 'none'; });
  art.hybrid = { key: 'hyb:viking:bobo', a: 'viking', b: 'bobo', roots: ['viking', 'bobo'], name: 'Vikbo', shape: 'bobo', color: 'viking', feature: 'head', eyes: 'tinted', fix: 1, parts: [{ sp: 'viking', part: 'beard' }] };
  const pet = (id, extra) => Object.assign({ id, species: 'hyb:viking:bobo', stage: 3, art: JSON.parse(JSON.stringify(art)), lookFix: 1 }, extra);
  const white = (d, j) => Math.min(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]) > 225;
  const plain = R.petFrames(pet(9001, {}), W0, { noHunger: 1 })[0].data, odd = R.petFrames(pet(9002, { shows: 'oddeyes', oddEye: { eye: 1, col: 3 } }), W0, { noHunger: 1 })[0].data;
  const diff = []; for (let j = 0; j < 1024; j++) if (plain[j * 4] !== odd[j * 4] || plain[j * 4 + 1] !== odd[j * 4 + 1] || plain[j * 4 + 2] !== odd[j * 4 + 2]) diff.push(j);
  const near = new Set(diff); diff.forEach(j => [1, -1, 32, -32].forEach(o => near.add(j + o))); const wDiff = [...near].filter(j => j >= 0 && j < 1024 && white(odd, j)); /* the glint may sit where the plain eye was white too */
  ok(diff.length >= 6, 'Odd eyes recolours the eye (' + diff.length + ' px)');
  ok(wDiff.length === 1, 'the odd eye has one white glint (' + wDiff.length + ')');
  const isMag = j => odd[j * 4] > 200 && odd[j * 4 + 1] < 120 && odd[j * 4 + 2] > 150;
  ok(wDiff.length === 1 && [1, 32, 33].some(o => isMag(wDiff[0] + o)), 'the glint sits at the top-left corner of the odd colour');
  /* a species whose hand-placed eye already has a glint ('g', Wojak) gets no second one */
  const wa = Object.assign(JSON.parse(JSON.stringify(art)), { species: 'wojak' }); delete wa.hybrid;
  const wp = (id, ex) => Object.assign({ id, species: 'wojak', stage: 3, art: wa }, ex), w0 = R.petFrames(wp(9003, {}), W0, { noHunger: 1 })[0].data, w1 = R.petFrames(wp(9004, { shows: 'oddeyes', oddEye: { eye: 0, col: 0 } }), W0, { noHunger: 1 })[0].data;
  const gN = (V.ODD_EYE_SPOTS.wojak[3][0][2].match(/g/g) || []).length; let added = 0; for (let j = 0; j < 1024; j++) if (white(w1, j) && !white(w0, j)) added++;
  ok(gN > 0 && added <= gN, 'an odd eye with its own glint gets no extra one (' + added + ' white px, the spot has ' + gN + ')');
}

/* ---------------- browser: no card layer covers the pet ---------------- */
let chromium; try { chromium = require('playwright').chromium; } catch (e) { try { chromium = require('playwright-core').chromium; } catch (e2) { chromium = null; } }
if (!chromium) { console.log('overlay-cover: ' + pass + ' passed, ' + fail + ' failed (no playwright: browser part skipped)'); process.exit(fail ? 1 : 0); }
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', json: 'application/json', png: 'image/png' };
const PAGE = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#140f24">' + SCRIPTS.map(f => '<script src="/' + f + '"></script>').join('') +
  '<div id="g" style="display:flex;flex-wrap:wrap;gap:12px;padding:12px"></div></body>';
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/__overlay.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); }
  const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f).slice(1)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const KINDS = [['tiny', { rh: 'tiny' }], ['two-headed', { rh: 'two-headed' }], ['inverted', { rh: 'inverted' }], ['ghost', { rh: 'ghost' }], ['backwards', { rh: 'backwards' }], ['wrong-egg', { rh: 'wrong-egg' }],
  ['glitch', { mutation: { kind: 'glitch', seed: 'ab' } }], ['palette', { mutation: { kind: 'palette', set: 'goldrush' } }], ['palette neon', { mutation: { kind: 'palette', set: 'neon' } }],
  ['frost', { shows: 'frost' }], ['socks', { shows: 'socks' }], ['oddeyes', { shows: 'oddeyes', oddEye: { eye: 1, col: 3 } }]];
const FREE = { tiny: 1, glitch: 1 }; /* Tiny's lens shows the pet twice as big; Glitch is the whole card as a broken screen (scanlines, a torn band of the pet's own pixels) */
(async () => {
  await new Promise(res => server.listen(0, '127.0.0.1', res)); const base = 'http://127.0.0.1:' + server.address().port;
  const b = await chromium.launch(require('./lib/chrome').launchOpts());
  try {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1000 }, reducedMotion: 'reduce' }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
    await p.goto(base + '/__overlay.html', { waitUntil: 'load' });
    await p.waitForFunction(() => window.V2Render && window.V2Weird && window.PetCore, null, { timeout: 60000 });
    for (const sp of ['pepe', 'bobo', 'doge', 'hyb:viking:bobo']) {
      const cells = await p.evaluate(([sp, KINDS]) => { const g = document.getElementById('g'); g.innerHTML = ''; const out = [];
        KINDS.forEach(([name, k], n) => { const art = PetCore.generate({ blockHash: '00'.repeat(32), petId: 'ovl' + n + sp, blockHeight: 978000 }); art.background = 'solid'; art.bgColor = '#1b2430'; art.pattern = 'none'; delete art.bgV2;
          if (sp.indexOf('hyb:') === 0) { art.species = 'bobo'; art.hybrid = { key: sp, a: 'viking', b: 'bobo', roots: ['viking', 'bobo'], name: 'Vikbo', shape: 'bobo', color: 'viking', feature: 'head', eyes: 'tinted', fix: 1, parts: [{ sp: 'viking', part: 'beard' }] }; } else art.species = sp;
          const pet = { id: 7000 + n, species: sp, stage: 3, art, lookFix: 1 }; if (k.rh) art.rareHatch = { version: 1, kind: k.rh, block: 975000, expected: 'snibby', actual: art.species }; if (k.mutation) pet.mutation = k.mutation; if (k.shows) { pet.shows = k.shows; pet.oddEye = k.oddEye; }
          const fr = V2Render.petFrames(pet, { items: {}, pets: [], byId: {} }, { noHunger: 1 }), key = V2Render.petFrames(Object.assign({}, pet, { id: 8000 + n, mutation: null, shows: null, art: Object.assign({}, art, { bgColor: '#ff00fe', rareHatch: art.rareHatch ? Object.assign({}, art.rareHatch, { kind: k.rh === 'inverted' || k.rh === 'ghost' || k.rh === 'wrong-egg' ? 'none' : k.rh }) : undefined }) }), { items: {}, pets: [], byId: {} }, { noHunger: 1 });
          const box = document.createElement('div'); box.style.cssText = 'position:relative;width:256px;height:256px'; const c = document.createElement('canvas'); c.width = c.height = fr[0].width || 32; c.style.cssText = 'width:256px;height:256px;image-rendering:pixelated;display:block'; box.appendChild(c); g.appendChild(box);
          V2Render.paint(c, fr[0]); const kd = key[0].data, S = key[0].width || 32, sil = []; let t = 99, bt = -1;
          for (let j = 0; j < S * S; j++) { const y = Math.floor(j / S), x = j % S; if (y < S * 5 / 32 && x >= S * 26 / 32) continue; if (!(kd[j * 4] === 255 && kd[j * 4 + 1] === 0 && kd[j * 4 + 2] === 254)) { sil.push(j); t = Math.min(t, y); bt = Math.max(bt, y); } }
          out.push({ name, S, sil, face: t + (bt - t) * 0.6, layer: !!c._wlx }); });
        return out; }, [sp, KINDS]);
      await p.waitForTimeout(300);
      const boxes = await p.$$('#g > div');
      for (let i = 0; i < cells.length; i++) { const C = cells[i];
        if (!C.layer) { ok(C.name === 'giant', sp + ' ' + C.name + ': the card layer is drawn'); continue; }
        const on = (await boxes[i].screenshot()).toString('base64');
        await p.evaluate(i => { const o = document.querySelectorAll('#g > div')[i].querySelector('.wl'); o.style.visibility = 'hidden'; }, i);
        const off = (await boxes[i].screenshot()).toString('base64');
        await p.evaluate(i => { const o = document.querySelectorAll('#g > div')[i].querySelector('.wl'); o.style.visibility = ''; }, i);
        const r = await p.evaluate(async ([a, bb, C]) => { const load = s => new Promise(res => { const im = new Image(); im.onload = () => { const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const g = cv.getContext('2d'); g.drawImage(im, 0, 0); res(g.getImageData(0, 0, im.width, im.height)); }; im.src = 'data:image/png;base64,' + s; });
          const A = await load(a), B = await load(bb), W = A.width, cell = W / C.S; let face = 0, faceN = 0, all = 0, allN = 0;
          C.sil.forEach(j => { const y = Math.floor(j / C.S), x = j % C.S, inFace = y <= C.face; let ch = 0, n = 0;
            for (let yy = Math.floor(y * cell) + 1; yy < Math.floor((y + 1) * cell) - 1; yy++) for (let xx = Math.floor(x * cell) + 1; xx < Math.floor((x + 1) * cell) - 1; xx++) { const q = (yy * W + xx) * 4; n++; if (Math.abs(A.data[q] - B.data[q]) + Math.abs(A.data[q + 1] - B.data[q + 1]) + Math.abs(A.data[q + 2] - B.data[q + 2]) > 60) ch++; }
            const cov = n && ch / n > 0.3; allN++; if (cov) all++; if (inFace) { faceN++; if (cov) face++; } });
          return { face: faceN ? face / faceN : 0, all: allN ? all / allN : 0 }; }, [on, off, C]);
        if (process.env.OVL_SHOTS) { fs.mkdirSync(process.env.OVL_SHOTS, { recursive: true }); fs.writeFileSync(path.join(process.env.OVL_SHOTS, sp.replace(/:/g, '-') + '-' + C.name.replace(/ /g, '-') + '.png'), Buffer.from(on, 'base64')); }
        const fp = Math.round(r.face * 100), ap = Math.round(r.all * 100);
        ok(FREE[C.name] || r.face < 0.04, sp + ' ' + C.name + ': the card layer covers ' + fp + '% of the face' + (FREE[C.name] ? ' (allowed: it shows the pet itself)' : ' (< 4%)'));
        ok(FREE[C.name] || r.all < 0.25, sp + ' ' + C.name + ': the card layer covers ' + ap + '% of the pet (< 25%)'); }
    }
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  } finally { await b.close(); server.close(); }
  console.log('overlay-cover: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
