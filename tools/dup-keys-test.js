#!/usr/bin/env node
/* Repeated names (Dec 7 2026, type-checks plan). In a JavaScript object written twice with the same name ({ a: 1, ..., a: 2 }) the
 * SECOND one silently wins. js/v2-rules.js hands the pages one long list (V2Rules) that repeats 560 names: 559 are the same thing
 * twice, but SEASON differs, so anyone who edits the first SEASON would see the change silently ignored. This fails when one object
 * names the same thing twice with DIFFERENT values, anywhere in js/, rjs/ or tools/sync-server/. Identical repeats are harmless and
 * are counted by the type check's ratchet (tools/types-check.js, TS1117), so no new ones creep in.
 * The rule files are never edited for this: the known SEASON pair is listed below until a daily rules bundle (replay SAME) tidies it.
 *   node tools/dup-keys-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const acorn = require('./vendor/acorn.js'), ROOT = path.join(__dirname, '..');
/* file -> { name: why } for a repeat that is known; remove the line once it is tidied */
const KNOWN = {
  'js/v2-rules.js': { SEASON: 'V2Rules export list: the 2nd SEASON (adds DRIP_DAY, WALLET_DAY, EGG_HATCHES) wins and is the right one; tidy in a daily rules bundle (replay SAME)' }
};
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

/* source -> [{ name, line, first, second }] for every object naming one thing twice with different values */
function repeats(src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true, allowReturnOutsideFunction: true, locations: true });
  const out = [];
  (function walk(n) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'ObjectExpression') {
      const seen = {};
      n.properties.forEach(p => {
        if (p.type !== 'Property' || p.computed || p.kind !== 'init') return;
        const k = p.key.type === 'Identifier' ? p.key.name : String(p.key.value), v = src.slice(p.value.start, p.value.end);
        if (Object.prototype.hasOwnProperty.call(seen, k) && seen[k] !== v) out.push({ name: k, line: p.loc.start.line, first: seen[k], second: v });
        seen[k] = v;
      });
    }
    for (const key in n) { const c = n[key]; if (Array.isArray(c)) c.forEach(walk); else if (c && typeof c.type === 'string') walk(c); }
  })(ast);
  return out;
}

/* 1. the finder itself */
ok(repeats('var o = { a: 1, b: 2, a: 1 };').length === 0, 'the same value twice is not reported');
ok(repeats('var o = { a: 1, b: 2, a: 3 };').map(r => r.name).join() === 'a', 'a different value under one name is reported');
ok(repeats('var o = { [x]: 1, [y]: 2, get a() { return 1; }, set a(v) {} };').length === 0, 'computed names and get/set pairs are fine');
ok(repeats('#!/usr/bin/env node\nvar o = { "a": 1, a: 2 };').length === 1, 'quoted names count, a #! line is fine');

/* 2. every script */
const files = cp.execFileSync('git', ['ls-files', 'js/*.js', 'rjs/*.js', 'tools/sync-server/*.js'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter(f => f && !/\.min\.js$/.test(f));
ok(files.length > 100, 'found the scripts (' + files.length + ')');
let found = 0;
files.forEach(f => {
  let list;
  try { list = repeats(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch (e) { ok(false, f + ' could not be read: ' + e.message); return; }
  list.forEach(r => {
    found++;
    const why = KNOWN[f] && KNOWN[f][r.name];
    ok(!!why, f + ':' + r.line + ' names "' + r.name + '" twice with different values; the second silently wins.\n    first:  ' + r.first.slice(0, 120) + '\n    second: ' + r.second.slice(0, 120));
  });
});
/* 3. a known pair that is gone must leave the list, so the list never hides a new one */
Object.keys(KNOWN).forEach(f => Object.keys(KNOWN[f]).forEach(k => {
  let still = false; try { still = repeats(fs.readFileSync(path.join(ROOT, f), 'utf8')).some(r => r.name === k); } catch (e) { /* reported above */ }
  ok(still, f + ': "' + k + '" is no longer repeated; remove it from KNOWN in tools/dup-keys-test.js');
}));
console.log('dup-keys: ' + files.length + ' scripts, ' + found + ' repeated names with different values; ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
