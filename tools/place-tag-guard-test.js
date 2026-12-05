#!/usr/bin/env node
/* Place-numbered tags name pets only through a fixed anchor block (Jake, Dec 2 2026: "new tags name pets by number or by a fixed anchor block only").
 * A runs tag (skip, take, skip, take...) counts places in a list of the signer's pets. Counted at the burn's own block, a pet hatched, moved or
 * discarded while the burn waits shifts every later place, and the burn hits the wrong pets (G Money's 68 shifted discards, Nov 25 2026).
 * So every runs tag carries an anchor code (t.a) and every place list is read at frAnchor(b, t.a), never at b.
 *  1. every call to a place list (refList, hdPlaceList, spinList, cemRunsList) passes an anchor: A, or frAnchor(...)
 *     (a line may opt out with 'place-anchor-ok' and a reason, e.g. tags signed before the anchor gate)
 *  2. every parseTag result with runs also has an anchor a:
 *  3. runIds only counts over one of those place lists (a new list must join PLACE_LISTS and this test)
 *  4. no new place list: a function named ...List(w, src, A, b) that is not in PLACE_LISTS
 *  5. live: frAnchor(b, code) never moves past b, and lands in the 1,024 blocks before it */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8'), LINES = SRC.split('\n');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok  ', m); } else { fail++; console.log('FAIL', m); } };
const PLACE_LISTS = ['refList', 'hdPlaceList', 'spinList', 'cemRunsList', 'qpList' /* party quests (pet:qp), read at frAnchor(b, t.a) */];

/* 1. every call passes an anchor */
const badCall = [];
LINES.forEach((l, i) => { if (/place-anchor-ok/.test(l)) return;
  const re = new RegExp('\\b(' + PLACE_LISTS.join('|') + ')\\(\\s*w\\s*,\\s*[\\w.]+\\s*,\\s*', 'g'); let m;
  while ((m = re.exec(l))) { if (/function\s*$/.test(l.slice(0, m.index))) continue; /* the definition */
    if (/\*/.test(l.slice(0, m.index)) && /^\s*(\/\*|\*)/.test(l)) continue; /* a comment line */
    const rest = l.slice(m.index + m[0].length);
    if (!/^(A\b|frAnchor\()/.test(rest)) badCall.push('js/v2-rules.js:' + (i + 1) + ' ' + m[1] + '(' + rest.slice(0, 30)); } });
ok(!badCall.length, 'every place list is read at an anchor block' + (badCall.length ? ': ' + badCall.join(' | ') : ''));

/* 2. parseTag: runs => a */
const p0 = LINES.findIndex(l => /^  function parseTag\(/.test(l)); let p1 = p0 + 1; while (p1 < LINES.length && !/^  }/.test(LINES[p1])) p1++;
ok(p0 > 0 && p1 - p0 > 20, 'parseTag found (' + (p1 - p0) + ' lines)');
const noA = [], body = LINES.slice(p0, p1).join('\n'), re2 = /return \{ action: /g; let m2, nRuns = 0;
while ((m2 = re2.exec(body))) { let i = m2.index + 7, d = 0; for (; i < body.length; i++) { if (body[i] === '{') d++; else if (body[i] === '}' && --d === 0) break; }
  const o = body.slice(m2.index + 7, i + 1), top = o.replace(/function \([^)]*\) \{[^]*?\}/g, ''); /* fields of this object, not of a callback inside it */
  if (/\bruns\s*:/.test(top)) { nRuns++; if (!/[{,]\s*a\s*:/.test(top)) noA.push((/action: '(\w+)'/.exec(o) || [])[1] + ' at js/v2-rules.js:' + (p0 + body.slice(0, m2.index).split('\n').length)); } }
ok(nRuns >= 10, 'parseTag has ' + nRuns + ' runs tags');
ok(!noA.length, 'every runs tag carries an anchor code' + (noA.length ? ': ' + noA.join(', ') : ''));

/* 3. runIds counts only over a place list */
const badRun = [];
LINES.forEach((l, i) => { const re = /\brunIds\(\s*([^,]+?)\s*,/g; let m;
  while ((m = re.exec(l))) { const arg = m[1]; if (/function\s*$/.test(l.slice(0, m.index)) || /^\s*(\/\*|\*)/.test(l)) continue;
    const direct = new RegExp('^(' + PLACE_LISTS.join('|') + ')\\(').test(arg);
    const viaVar = /^\w+$/.test(arg) && new RegExp('\\b' + arg + '\\s*=\\s*(' + PLACE_LISTS.join('|') + ')\\(').test(LINES.slice(Math.max(0, i - 6), i + 1).join('\n'));
    if (!direct && !viaVar && !/place-anchor-ok/.test(l)) badRun.push('js/v2-rules.js:' + (i + 1) + ' runIds(' + arg); } });
ok(!badRun.length, 'runIds counts only over an anchored place list' + (badRun.length ? ': ' + badRun.join(' | ') : ''));

/* 4. no unlisted place list */
const extra = [];
LINES.forEach((l, i) => { const m = /^\s*function (\w+List)\(w, \w+, A, b\b/.exec(l); if (m && PLACE_LISTS.indexOf(m[1]) < 0) extra.push(m[1] + ' at js/v2-rules.js:' + (i + 1)); });
ok(!extra.length, 'no place list outside PLACE_LISTS' + (extra.length ? ': ' + extra.join(', ') : ''));
PLACE_LISTS.forEach(n => ok(new RegExp('function ' + n + '\\(w, \\w+, A, b').test(SRC), n + '(w, src, A, b) is still a place list'));

/* 5. frAnchor on the real rules */
const vm = require('vm'), win = { URLSearchParams, URL, TextEncoder, TextDecoder, console: { log() {}, warn() {}, error() {} }, localStorage: { getItem: () => null, setItem() {} }, location: { search: '' }, navigator: {} };
win.window = win; win.self = win; const c = vm.createContext(win);
for (const f of ['js/species-registry.js', 'rjs/config.js', 'rjs/pet-core.js', 'rjs/game-core.js', 'rjs/bonus-gear.js', 'rjs/real-core.js', 'rjs/chain.js', 'js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js']) {
  const p = path.join(ROOT, f); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), c, { filename: f }); }
const V = c.V2Rules, M = V.FR_ANCHOR_MOD || 1024;
let worst = null;
if (typeof V.frAnchor === 'function') for (let b = 978000; b < 978000 + 3 * M; b += 7) for (let code = 0; code < M; code += 37) { const A = V.frAnchor(b, code); if (!(A <= b && A > b - M && A % M === code % M)) { worst = [b, code, A]; break; } }
ok(typeof V.frAnchor !== 'function' || !worst, 'frAnchor(b, code) is the last block <= b with that code' + (worst ? ': ' + worst.join(' ') : ''));
console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
