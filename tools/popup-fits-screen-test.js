#!/usr/bin/env node
/* popup-fits-screen-test (Dec 28 2026, Jake: "this window is cut off on top and bottom and i cannot scroll it", the Unleash window with 209
 * Mythics on a laptop). Root cause: a pop-up centred over the page (position:fixed; inset:0; align-items:center) whose box has no height limit
 * and no scroll runs off BOTH ends when its content is long. tools/layout-check only sees pop-ups it opens, so each new one could do it again.
 * This test finds every full-screen layer in js/ and css/, puts far too much content in its box with the real styles, and checks in a real
 * browser (laptop and phone) that the first line and the last button can both be scrolled into view. A new pop-up must be in BOXES (its box),
 * or in EXEMPT with a reason, or the test fails.   node tools/popup-fits-screen-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

/* layer -> its box (class or id), and `inner`: the part of the box that scrolls when the box itself is a fixed-height column */
const BOXES = {
  '.mg-dlg-wrap': ['.mg-dlg'], '.bd-modal': ['div'], '.eggpop': ['.ep-box'], '#wrDlg': ['.in'], '#xpRemind': ['.xr-box'], '.ftg-ov': ['.ftg-box'], '.wspin': ['.wsb'],
  '.bl-ov': ['.bl-box'], '.gt-ov': ['.gt-box'], '#cbOv': ['.cb-card'], '.cp-bg': ['.cp'], '.fab-bg': ['.fab'], '.mgr-bg': ['.mgr'], '.sg-bg': ['.sg'], '.pn-dlg': ['.pn-dlg-in'],
  '.qs-modal': ['div'], '#psOv': ['#psSheet'], '#xhOv': ['.xh-box'], '.reveal': ['.box'], '.sh-modal': ['.box'], '.sh-ov': ['.sh-sheet'], '.cl-sheet': ['.cl-sheet-card'],
  '.ip-sheet': ['.ip-sh-box'], '.fpick': ['.box'], '.cs-ov': ['div'], '#petdex': ['.box'], '#dlOv': ['.dl-card'],
  '.csac-bg': ['.csac', '.csac-b'], '.dz-modal': ['.dz-box', '.dz-body'], '.pk-modal': ['.pk-box', '.pk-list'], '.xcs-ov': ['.xcs-sh', '.xcs-ls'],
};
const EXEMPT = {
  '.ca-ov': 'a short scene, one picture and a caption, a tap anywhere closes it', '.la-ov': 'same', '.qa-ov': 'same', '#wrAge': 'same',
  '#xcpMaint': 'the maintenance page: two fixed lines', '.sheet': 'tg/ mini app: its box is pinned to the bottom with its own max-height and scroll (.sheetBox)',
};

const files = ['js', 'css'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(js|css)$/.test(f) && !/\.min\.js$/.test(f) && f !== 'v2-rules.js').map(f => d + '/' + f));
/* a script's styles are its quoted strings; code between them (function () { ... }) is not CSS and would break the sheet built from it */
const bal = t => (t.match(/[([]/g) || []).length === (t.match(/[)\]]/g) || []).length;
const cssText = f => { const t = rd(f).replace(/\/\*[\s\S]*?\*\//g, ''); return f.endsWith('.css') ? t : [...t.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map(m => m[1]).filter(x => /[{}]/.test(x)).join('\n'); };
const rulesOf = f => [...cssText(f).matchAll(/([^{}'`;]+)\{([^{}'`]*)\}/g)].map(m => [(f.endsWith('.js') ? m[1].split('\n').pop() : m[1]).trim(), m[2]]).filter(r => /^[.#:*@a-z]/i.test(r[0]) && bal(r[0]) && bal(r[1]));
const isLayer = d => /position:\s*fixed/.test(d) && /inset:\s*0/.test(d) && /(align-items|place-items)\s*:|display:\s*none|overflow/.test(d) && !/pointer-events:\s*none/.test(d);
const layers = new Map(), inline = [];
files.forEach(f => {
  rulesOf(f).forEach(([sel, d]) => { if (isLayer(d) || (sel === '.reveal' && /fixed/.test(d))) sel.split(',').forEach(s => layers.set(s.trim(), f)); });
  /* a layer styled in place: the next cssText after it is its box */
  const T = [...rd(f).matchAll(/cssText\s*=\s*'([^']*)'/g)].map(m => m[1]);
  T.forEach((c, i) => { if (isLayer(c)) inline.push([f, c, T[i + 1] || '']); });
});
ok(layers.size >= 25 && inline.length >= 2, 'found the full-screen layers: ' + layers.size + ' by name, ' + inline.length + ' styled in place');
for (const s of Object.keys(BOXES)) ok(layers.has(s), s + ' was found in the code (gone for good? take it out of BOXES)');
for (const [s, f] of layers) ok(BOXES[s] || EXEMPT[s], s + ' (' + f + ') is checked' + (BOXES[s] || EXEMPT[s] ? '' : ': add its box to BOXES in tools/popup-fits-screen-test.js'));

const el = (sel, css, kids) => '<div ' + (!sel || sel === 'div' ? '' : sel[0] === '#' ? 'id="' + sel.slice(1) + '"' : 'class="' + sel.slice(1) + ' on"') + (css ? ' style="' + css.replace(/"/g, '&quot;') + '"' : '') + '>' + kids + '</div>';
const LONG = '<h3 class="t-first" style="margin:0">First line</h3><div style="height:2400px;flex:none;width:20px"></div><button class="t-last">Last button</button>';
const base = rd('css/game.css') + '\n' + rd('css/v2.css') + '\n';
const cases = [...layers].filter(([s]) => BOXES[s]).map(([s, f]) => { const [box, inner] = BOXES[s];
  const css = f.endsWith('.css') ? rd(f) : rulesOf(f).map(([a, d]) => a + '{' + d + '}').join('\n');
  return { name: s, css, html: el(s, '', el(box, '', inner ? el(inner, '', LONG) : LONG)) }; })
  .concat(inline.map(([f, a, b]) => ({ name: f + ' (in place)', css: '', html: el('', a, el('', b, LONG)) })));

(async () => {
  const { chromium } = (() => { for (const p of [process.env.PW, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) { if (p) try { return require(p); } catch (e) { } } throw new Error('playwright not found'); })();
  const br = await chromium.launch(require('./lib/chrome').launchOpts());
  const reach = async (pg, c, screens) => {
    await pg.setContent('<!doctype html><html><head><style>' + (base + c.css + (screens ? '\n' + rd('css/screens.css') : '')).replace(/<\/style/gi, '') + '\n*{animation:none!important;transition:none!important}.dl-card{display:block!important}</style></head><body>' + c.html + '</body></html>');
    return pg.evaluate(() => { const H = innerHeight, bad = [];
      for (const k of ['.t-first', '.t-last']) { const e = document.querySelector(k);
        /* scroll only what a player can scroll (auto / scroll), never an overflow:hidden box a script could move */
        for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) { p.scrollTop = k === '.t-first' ? 0 : 1e6; }
        const r = e.getBoundingClientRect(); if (r.height < 2 || r.top < -1 || r.bottom > H + 1) bad.push(k.slice(3) + ' at ' + Math.round(r.top) + '..' + Math.round(r.bottom) + ' of ' + H); }
      return bad.join(', '); }); };
  for (const [nm, vp] of [['laptop', { width: 1280, height: 640 }], ['phone', { width: 390, height: 700 }]]) {
    const pg = await br.newPage({ viewport: vp });
    for (const c of cases) { const bad = await reach(pg, c, true); ok(!bad, nm + ': ' + c.name + ' can be scrolled from its first line to its last button' + (bad ? ' (' + bad + ')' : '')); }
    /* the check itself works: the old Unleash window fails it */
    const old = await reach(pg, { css: '', html: el('', 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:12px', el('', 'max-width:520px;width:100%;padding:14px', LONG)) }, false);
    ok(!!old, nm + ': a box with no limit and no scroll is caught');
    await pg.close();
  }
  await br.close();
  console.log(fail ? 'popup-fits-screen-test: ' + fail + ' FAILED' : 'popup-fits-screen-test: all passed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
