#!/usr/bin/env node
/* Held tests (tools/fixtures/held-tests.json, Dec 20 2026, Jake: "Eternal war isn't ready for a while we aren't done building it"): tests of a
 * feature still being built and not launched never block other work. This checks the hold can't hide anything live:
 *   - every held test exists and names files that exist;
 *   - its feature's gate is still off in js/v2-rules.js (once it launches, the hold must go: this fails with what to do);
 *   - tools/ci-scope.js leaves it out of a pull request that doesn't touch it and keeps it in one that does;
 *   - tools/run-tests shows its failure as HELD and doesn't count it, and still counts any other failure.
 *   node tools/held-tests-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const T = __dirname, ROOT = path.resolve(T, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const H = JSON.parse(fs.readFileSync(path.join(T, 'fixtures', 'held-tests.json'), 'utf8')); delete H._doc;
const rules = fs.readFileSync(path.join(ROOT, 'js', 'v2-rules.js'), 'utf8');
for (const [t, h] of Object.entries(H)) {
  ok(fs.existsSync(path.join(T, t)) && typeof h.why === 'string' && h.why.length > 20, t + ': exists and says why it is held');
  ok((h.files || []).length && h.files.every(f => fs.existsSync(path.join(ROOT, f))), t + ': its files exist (' + (h.files || []).join(', ') + ')');
  const g = new RegExp('\\bvar ' + h.gate + '\\s*=\\s*null\\b');
  ok(!!h.gate && g.test(rules), t + ': ' + h.gate + ' is still off in js/v2-rules.js' + (g.test(rules) ? '' : ': the feature is launching, so remove its entry from tools/fixtures/held-tests.json (its test blocks merges again)'));
}
const CS = require('./ci-scope');
const t0 = Object.keys(H)[0];
if (t0) {
  const other = CS.scope(['js/v2-rules.js']), mine = CS.scope([H[t0].files[0]]), self = CS.scope(['tools/' + t0]);
  ok(other.mode === 'all' && !other.tests.includes(t0) && other.skip.includes(t0), 'a rules PR runs everything but leaves out ' + t0);
  ok(mine.tests.includes(t0) && !mine.skip.includes(t0) && self.tests.includes(t0), 'a PR that changes ' + H[t0].files[0] + ' or the test itself runs ' + t0);
  ok(CS.scope([]).tests.includes(t0), 'no changed files (main, nightly): everything runs, held tests too');
}
/* run-tests: a held test's failure is HELD, another's still counts */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'held-')), tdir = path.join(dir, 'tools');
fs.mkdirSync(path.join(tdir, 'fixtures'), { recursive: true }); fs.mkdirSync(path.join(tdir, 'lib'), { recursive: true });
for (const f of ['run-tests']) fs.copyFileSync(path.join(T, f), path.join(tdir, f));
for (const f of fs.readdirSync(path.join(T, 'lib'))) if (/\.js$/.test(f)) fs.copyFileSync(path.join(T, 'lib', f), path.join(tdir, 'lib', f));
for (const f of fs.readdirSync(path.join(T, 'fixtures'))) if (fs.statSync(path.join(T, 'fixtures', f)).isFile()) fs.copyFileSync(path.join(T, 'fixtures', f), path.join(tdir, 'fixtures', f)); /* run-tests builds its snapshot fixtures first */
fs.writeFileSync(path.join(tdir, 'fixtures', 'known-failures.txt'), '');
fs.writeFileSync(path.join(tdir, 'fixtures', 'held-tests.json'), JSON.stringify({ 'a-test.js': { why: 'held for this check only', files: [] } }));
fs.writeFileSync(path.join(tdir, 'a-test.js'), "console.log('FAIL held feature broke'); process.exit(1);\n");
fs.writeFileSync(path.join(tdir, 'b-test.js'), "console.log('ok fine');\n");
const run = extra => { const r = cp.spawnSync(process.execPath, [path.join(tdir, 'run-tests'), '--jobs', '2', '--report', path.join(dir, 'rep.json')].concat(extra || []), { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env, { NODE_OPTIONS: '' }) }); let rep = null; try { rep = JSON.parse(fs.readFileSync(path.join(dir, 'rep.json'), 'utf8')); } catch (e) { } return { code: r.status, out: (r.stdout || '') + (r.stderr || ''), rep }; };
const a = run();
ok(a.code === 0 && /HELD a-test\.js/.test(a.out) && a.rep && a.rep.bad === 0 && a.rep.held.length === 1 && !a.rep.failing.length, 'run-tests: a held test\'s failure shows as HELD, the run stays green and main-red sees nothing (exit ' + a.code + ')');
fs.writeFileSync(path.join(tdir, 'b-test.js'), "console.log('FAIL real bug'); process.exit(1);\n");
const b = run();
ok(b.code === 1 && b.rep && b.rep.bad === 1 && b.rep.failing.some(f => f.test === 'b-test.js'), 'run-tests: any other failure still fails the run');
fs.writeFileSync(path.join(dir, 'skip.txt'), 'a-test.js\n');
const c = run(['--skip-file', path.join(dir, 'skip.txt')]);
ok(!/a-test\.js/.test(c.out), 'run-tests --skip-file leaves the held test out');
fs.rmSync(dir, { recursive: true, force: true });
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
