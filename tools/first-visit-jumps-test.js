#!/usr/bin/env node
/* first-visit jumps (Dec 5 2026, cheap-phone audit): a brand-new visitor's Home on slow 4G + 4x CPU moved under the finger (layout shift
 * 0.25): the headline fonts swapped in ~1 s after the first paint (the tagline went from 2 lines to 1), the Season bar landed in the empty
 * top strip at ~24 s (+69 px), and Coach Peepo's sticker took a row under the Hatch button at ~23 s and gave it back 14 s later (+/-68 px).
 * Measured after: 0.04. This test keeps the three causes away on every page:
 *  1. every page that links css/fonts.css preloads the three latin font files the first screen draws with, at the exact url fonts.css uses
 *  2. a first-visit Home hides the whole top strip (no saved height yet, so any late bar would push the page)
 *  3. Home's Peepo sticker floats (absolute) instead of taking a row */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; } else { fail++; console.log('FAIL ' + m); } }
const FONTS = ['bangers-400-latin.woff2', 'comic-neue-700-latin.woff2', 'press-start-2p-400-latin.woff2'];
const fcss = fs.readFileSync(path.join(ROOT, 'css/fonts.css'), 'utf8');
FONTS.forEach(f => { ok(fcss.includes('url(../fonts/site/' + f + ')'), 'fonts.css still uses ' + f); ok(fs.existsSync(path.join(ROOT, 'fonts/site', f)), f + ' exists'); });
function pages(dir, out) { fs.readdirSync(dir, { withFileTypes: true }).forEach(e => { const p = path.join(dir, e.name);
  if (e.isDirectory()) { if (!/^(node_modules|\.git|api|t|tools|img|fonts|data)$/.test(e.name) && dir === ROOT) pages(p, out); } else if (/\.html$/.test(e.name)) out.push(p); }); return out; }
let n = 0;
pages(ROOT, []).forEach(p => { const s = fs.readFileSync(p, 'utf8'), rel = path.relative(ROOT, p);
  const m = /<link rel="stylesheet" href="((?:\.\.\/)*)css\/fonts\.css\?v=[^"]*">/.exec(s); if (!m) return; n++;
  FONTS.forEach(f => { const pre = '<link rel="preload" href="' + m[1] + 'fonts/site/' + f + '" as="font" type="font/woff2" crossorigin>';
    const i = s.indexOf(pre); ok(i >= 0, rel + ' preloads ' + f + ' (crossorigin, else the browser downloads it twice)'); ok(i < 0 || i < m.index, rel + ' preloads ' + f + ' before css/fonts.css'); }); });
ok(n >= 30, 'found the pages that link fonts.css (' + n + ')');
const front = fs.readFileSync(path.join(ROOT, 'css/front.css'), 'utf8');
ok(/html\.fv-new #topStrip\{display:none\}/.test(front), 'a first-visit Home hides the top strip');
const tut = fs.readFileSync(path.join(ROOT, 'css/tutorial.css'), 'utf8');
ok(/#heroHatch\+\.tut-point\{position:absolute/.test(tut) && /\.fv3-copy\{position:relative\}/.test(tut), "Home's Peepo sticker floats under the Hatch button");
const tjs = fs.readFileSync(path.join(ROOT, 'js/v2-tutorial.js'), 'utf8');
ok(/btn\.parentNode\.insertBefore\(t, btn\.nextSibling\)/.test(tjs), 'the sticker is still placed right after the button (the CSS rule needs #heroHatch+.tut-point)');
console.log('first-visit-jumps-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
