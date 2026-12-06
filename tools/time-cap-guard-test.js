/* time-cap-guard (Dec 6 2026, issue 572): a test may not judge code by a fixed wall-clock cap. CI runs several test files at once on shared
 * machines, so a fixed "< 800 ms" judges the machine, not the code (places-perf's mate search: 605 ms locally, over 800 on a busy runner,
 * main red and PRs 517 / 491 blocked). Fails on a check line that compares a time (ms, elapsed, took, delay, longMax, Date.now() - t0 ...)
 * with a bare number. Instead:
 *   - count the work the code does (calls, items sorted, cards built), or
 *   - scale the cap with this machine's speed right now: tools/lib/work-clock.js (WC.cap(ms), in a page WC.capAt(ms, await page.evaluate(WC.PAGE))), or
 *   - put the cap between two real timeouts with room on both sides and say so on the line: `time-cap-ok: <reason>` (e.g. "the 8 s cap
 *     was not waited out" checked as < 4000 when the fast path takes ~50 ms).
 *   node tools/time-cap-guard-test.js            (lists every offending line) */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let n = 0, fails = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
function files(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (p.split(path.sep).length - ROOT.split(path.sep).length < 3) files(p, out); }
    else if (/-test\.m?js$|\/run\.js$/.test(p) && !/time-cap-guard-test\.js$/.test(p)) out.push(p);
  }
  return out;
}
/* a check line: ok( / assert / check( / expect( ... ; a time on the left of < or <=, a bare number on the right */
const CHECK = /\b(ok|assert(\.ok)?|check|expect|problem|bad)\s*\(/;
const TIME = /(\b[A-Za-z_$][\w$.]*?(ms|Ms|MS|Millis|elapsed|Elapsed|took|delay|Delay|longMax|longest|dur|Dur)\b|\bms\b|\b(Date\.now|performance\.now)\(\)\s*-\s*[\w$.]+|(\)|\b[\w$.]+)\s*-\s*t\d?\b)\s*\)?\s*<=?\s*(\d[\d_.e]*)\b/;
const OK = /time-cap-ok:|\bWC\.(cap|capAt)\(|\bcapAt\(/;
const bad = [];
function scan(file, text) {
  const lines = text.split('\n'), found = [];
  lines.forEach((l, i) => {
    if (!CHECK.test(l)) return; const m = TIME.exec(l); if (!m) return;
    const num = Number(m[m.length - 1].replace(/_/g, '')); if (!(num >= 10)) return; /* < 1, < 2 ... are counts or factors, not times */
    if (OK.test(l)) return;
    found.push(path.relative(ROOT, file) + ':' + (i + 1) + '  ' + l.trim().slice(0, 140));
  });
  return found;
}
/* the guard itself catches the shapes it should */
{ const t = [
  "ok(searchMs.ms < 800, 'mate search');", "ok(ms < 50, 'split');", "assert.ok(Date.now() - t0 < 3000, 'took');", "ok(x.longMax < 2500, 'long');",
  "ok(gear.oneDelay < 3000, 'input');", "ok(booted && booted - t0 < 200, 'boot');" ].join('\n');
  ok(scan('/x/a-test.js', t).length === 6, 'the guard finds fixed time caps (' + scan('/x/a-test.js', t).length + ' of 6)');
  const g = [ "ok(ms < WC.cap(50), 'split');", "ok(Date.now() - t0 < 4000, 'not waited out'); /* time-cap-ok: the 8 s cap vs a 50 ms fast path */",
    "ok(k.sorted === 0 && k.scored <= 400, 'work');", "ok(cards.length < 200, 'cards');", "ok(ms < WC.capAt(1500, f), 'page');" ].join('\n');
  ok(scan('/x/a-test.js', g).length === 0, 'and leaves counts, scaled caps and explained caps alone'); }
for (const f of files(path.join(ROOT, 'tools'), [])) bad.push(...scan(f, fs.readFileSync(f, 'utf8')));
ok(!bad.length, 'no test judges code by a fixed wall-clock cap' + (bad.length ? ':\n  ' + bad.join('\n  ') : ''));
console.log(fails ? fails + ' of ' + n + ' FAILED' : 'all ' + n + ' passed'); process.exit(fails ? 1 : 0);
