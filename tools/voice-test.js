#!/usr/bin/env node
/* voice-test (Dec 6 2026, art tools; Jake tapped "Build all"). data/voice.json is the voice sheet: tone, the names to use and the words
 * the game never uses (Goody's, baby pet, egg box pets, price hype). Fails when a page, a script, a HatchBot line or the mini app uses a
 * never word, or when the sheet itself loses a part. Comments in code are skipped (a note can quote the wrong word to explain it).
 *   node tools/voice-test.js */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const V = JSON.parse(rd('data/voice.json'));
ok(V.tone.length >= 3 && V.names.length >= 5 && V.never.length >= 3, 'the sheet has tone, names and never words');
V.never.forEach(w => ok(w.word && w.match && w.use && w.why, 'never word "' + w.word + '" says what to use and why'));
const list = d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(html|js|mjs|json)$/.test(f)).map(f => (d === '.' ? '' : d + '/') + f);
const files = ['.', 'js', 'hatchbot', 'hatchbot/updates', 'tg', 'data'].filter(d => fs.existsSync(path.join(ROOT, d))).flatMap(list).filter(f => f !== 'data/voice.json');
const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1').replace(/<!--[\s\S]*?-->/g, ' ');
V.never.forEach(w => { const re = new RegExp(w.match, 'gi'), hits = [];
  files.forEach(f => { const s = noComments(rd(f)); for (const m of s.matchAll(re)) hits.push(f + ': "' + m[0] + '"'); });
  ok(!hits.length, 'nobody writes "' + w.word + '" (say ' + w.use + ')' + (hits.length ? ' (' + hits.slice(0, 8).join('; ') + ')' : '')); });
console.log(`voice: ${n - fails} passed, ${fails} failed (${files.length} files read)`); process.exit(fails ? 1 : 0);
