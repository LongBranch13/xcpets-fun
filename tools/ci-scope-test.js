#!/usr/bin/env node
/* Smart checks (tools/ci-scope.js, Dec 4 2026): a pull request runs only the tests its files can affect, and EVERYTHING when it
 * touches the rules, wallet / sign / burn code, the fast-load layer, shared test code, CI, shared code or a file it can't place.
 *   node tools/ci-scope-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const S = require('./ci-scope');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const all = fs.readdirSync(__dirname).filter(f => /-test\.js$/.test(f)).sort();
const sc = f => S.scope(Array.isArray(f) ? f : [f]);

for (const f of ['js/v2-rules.js', 'rjs/chain.js', 'js/v2-wallet.js', 'js/v2-chain.js', 'js/v2-sales.js', 'js/handoff.js', 'js/v2.js', 'js/v2-split.js',
  'js/v2-verify-worker.js', 'tools/lib/fork-replay.js', 'tools/run-tests', 'tools/fixtures/known-failures.txt', '.github/workflows/tests.yml',
  'package.json', 'tools/ci-scope.js']) {
  const r = sc(f); ok(r.mode === 'all' && r.tests.length + r.skip.length === all.length, f + ' runs everything (but the held tests, tools/fixtures/held-tests.json)');
}
{ const r = sc('weird/thing.bin'); ok(r.mode === 'all', 'a file it can\'t place runs everything (' + r.why[0] + ')'); }
{ const r = sc([]); ok(r.mode === 'all', 'no changed files (git failed?) runs everything'); }
{ const r = sc('tools/fixtures/test-times.json'); ok(r.mode === 'some', 'test-times.json (only the split) is not a reason to run everything'); }

/* a docs-only change: only the tests that always run (they list a directory or build names) plus any that name the file */
{ const r = sc('docs-only-made-up-note.md'), always = all.filter(t => S.opaque('tools/' + t));
  ok(r.mode === 'some' && always.every(t => r.tests.includes(t)) && r.tests.length === always.length, 'an unknown note: only the ' + always.length + ' always-run tests'); }
/* CLAUDE.md is read by rules-pin-test (its Current MD5 line) */
{ const r = sc('CLAUDE.md'); ok(r.tests.includes('rules-pin-test.js'), 'CLAUDE.md picks rules-pin-test.js (it reads the Current MD5 line)'); }
/* a changed test runs */
{ const t = all.find(f => !S.opaque('tools/' + f) && f !== 'ci-scope-test.js'), r = sc('tools/' + t); ok(r.tests.includes(t), 'a changed test runs (' + t + ')'); }
/* a page script picks the tests that load it, by name or through a page */
{ const r = sc('js/v2-pantry.js'); ok(r.mode === 'some' && r.tests.includes('pantry-interactions-test.js'), 'js/v2-pantry.js picks pantry-interactions-test.js (it loads it in node)');
  ok(r.tests.length < all.length, 'js/v2-pantry.js does not run everything (' + r.tests.length + ' of ' + all.length + ')'); }
/* a test that runs another one reaches it */
ok(S.reach('tools/resume-equiv-back-test.js').has('tools/resume-equiv-test.js'), 'resume-equiv-back reaches resume-equiv-test.js (it spawns it)');
ok(S.reach('tools/resume-equiv-back-test.js').has('js/v2-rules.js'), '...and through it the rules');
/* a page reaches its scripts; game code's comments and links are not loads */
{ const page = S.reach('play.html'); ok(page.has('js/v2-pantry.js') || fs.readFileSync(path.join(__dirname, '..', 'play.html'), 'utf8').indexOf('v2-pantry.js') < 0, 'play.html reaches the scripts it loads'); }
ok(!S.edges('js/v2-rules.js').has('tools/dip-test.js'), 'a test named in v2-rules.js comments is not a load');
ok(![...S.edges('js/v2-wallet.js')].some(g => /\.html$/.test(g)), 'a page name in game code is a link, not a load');
ok(!S.reach('tools/lib/load-rules.js').has('js/dragon-sprite.js'), 'the species registry\'s sprite list is data (loading it in node loads no sprite)');
ok(S.edges('tools/hatchbot-quiet-test.mjs').size >= 0, 'edges() works on an .mjs test');
/* a bare 'index.html' is the top-level page, not every pet page's */
{ const g = [...S.edges('tools/api-hardening-test.js')].filter(f => /index\.html$/.test(f)); ok(g.every(f => !/^pet\//.test(f)), 'a bare index.html is not every pet/*/index.html'); }
ok(![...S.reach('js/v2-power-tip.js')].some(g => /^tools\//.test(g)), 'game code never reaches tools/');
/* machines: at most 3; a small pick takes one */
{ const p = S.parts(['ci-scope-test.js']); ok(p.parts === 1, 'one small test = 1 machine'); ok(S.parts(all).parts === 3, 'the whole suite = 3 machines'); }
/* CLI: JSON out, git diff of nothing = everything (never silently nothing) */
{ const out = path.join(require('os').tmpdir(), 'ci-scope-' + process.pid + '.json');
  cp.execFileSync(process.execPath, [path.join(__dirname, 'ci-scope.js'), '--files', 'js/v2-pantry.js', '--json', out], { encoding: 'utf8' });
  const j = JSON.parse(fs.readFileSync(out, 'utf8')); fs.rmSync(out, { force: true });
  ok(j.mode === 'some' && j.parts >= 1 && j.parts <= 3 && Array.isArray(j.tests) && j.tests.length > 0, 'CLI writes the pick as JSON (' + j.tests.length + ' tests, ' + j.parts + ' machine(s))'); }
/* the tests workflow uses it and still runs everything on main, nightly and by hand */
{ const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'tests.yml'), 'utf8');
  ok(/tools\/ci-scope\.js/.test(wf), 'tests.yml asks ci-scope.js which tests a pull request runs');
  ok(/github\.event_name != 'pull_request'|github\.event_name == 'pull_request'/.test(wf) && /--only-file/.test(wf), 'tests.yml passes the pick to run-tests (--only-file) only for pull requests'); }
/* every artifact upload of a dot folder (.ci-times) says include-hidden-files: upload-artifact@v4 skips hidden files by default, so the pick
 * (only.txt) and the times never reached the parts and a 64-test PR ran all 310 tests on one machine (Dec 4 2026, PR 524) */
{ const dir = path.join(__dirname, '..', '.github', 'workflows'), bad = [];
  for (const f of fs.readdirSync(dir).filter(f => /\.ya?ml$/.test(f))) { const t = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    t.forEach((l, i) => { if (!/upload-artifact@/.test(l)) return; const blk = t.slice(i, i + 6).join('\n'), m = blk.match(/path:\s*'?"?([^,'"}\n]+)/);
      if (m && /(^|\/)\.[^./]/.test(m[1].trim()) && !/include-hidden-files:\s*true/.test(blk)) bad.push(f + ':' + (i + 1) + ' ' + m[1].trim()); }); }
  ok(!bad.length, 'every upload of a dot folder sets include-hidden-files: true' + (bad.length ? ' (' + bad.join('; ') + ')' : '')); }
{ const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'tests.yml'), 'utf8');
  ok(/MODE" = some \] && \[ ! -s \.ci-times\/only\.txt \]/.test(wf) && /exit 1/.test(wf), 'a part with a pick but no list stops with an error (never runs everything on a split sized for a few)'); }
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
