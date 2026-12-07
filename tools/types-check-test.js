#!/usr/bin/env node
/* Type checks ratchet (Dec 7 2026): the logic of tools/types-check.js without running the checker (that is the `types` workflow).
 * Also keeps tools/types/globals.d.ts honest: every shared name it declares must really be made somewhere (window.X = ..., a
 * top-level function or var), or be a browser name, so the list can never hide a typo like V2SFX.
 *   node tools/types-check-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const T = require('./types-check.js'), ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };

/* 1. parse tsc's plain output */
const out = [
  "js/a.js(3,5): error TS2304: Cannot find name 'V2SFX'.",
  "js/a.js(9,1): error TS2339: Property 'value' does not exist on type 'Element'.",
  "  Type 'Function' has no construct signatures.",
  "js\\b.js(1,2): error TS1117: An object literal cannot have multiple properties with the same name.",
  "Found 3 errors."
].join('\n');
const list = T.parse(out);
ok(list.length === 3, 'reads 3 warnings, skips explanation lines (' + list.length + ')');
ok(list[0].file === 'js/a.js' && list[0].line === 3 && list[0].code === 'TS2304', 'file, line and kind');
ok(list[2].file === 'js/b.js', 'Windows slashes become /');
const abs = T.parse("tools/x.js(8,2): error TS2306: File '/home/a/repo/js/v2-art.js' is not a module.", '/home/a/repo')[0];
ok(abs.msg === "File 'js/v2-art.js' is not a module.", 'full paths in the wording become repo paths (same key on every machine)');

/* 2. ratchet */
const base = T.tally(list);
ok(T.compare(base, list).added.length === 0, 'the same warnings pass');
const moved = list.map(e => Object.assign({}, e, { line: e.line + 40 }));
ok(T.compare(base, moved).added.length === 0, 'moved lines still pass (known by file, kind and wording)');
const more = list.concat([{ file: 'js/a.js', line: 50, col: 1, code: 'TS2339', msg: "Property 'value' does not exist on type 'Element'." }]);
const r = T.compare(base, more);
ok(r.added.length === 1 && r.added[0].was === 1 && r.added[0].now === 2, 'one more of a known warning fails');
ok(T.compare(base, list.concat([{ file: 'js/clean.js', line: 1, col: 1, code: 'TS2362', msg: 'x' }])).added[0].file === 'js/clean.js', 'a clean file stays clean');
const fewer = T.compare(base, list.slice(1));
ok(fewer.added.length === 0 && fewer.fixed === 1, 'fixing one passes and is counted');
ok(T.keyOf({ code: 'TS1', msg: 'x'.repeat(500) }).length < 200, 'long wording is cut');
/* 2b. a PR is judged on its own files (Dec 7 2026: main red from PRs checked before the check existed blocked every PR) */
const add2 = T.compare(base, more.concat([{ file: 'js/other.js', line: 1, col: 1, code: 'TS2362', msg: 'y' }])).added;
const sp = T.split(add2, new Set(['js/a.js']));
ok(sp.mine.length === 1 && sp.mine[0].file === 'js/a.js' && sp.main.length === 1 && sp.main[0].file === 'js/other.js', 'a PR fails only on new warnings in files it changes');
ok(T.split(add2, null).mine.length === 2, 'no file list (main, or the PR changes the checker) = every file counts');

/* 3. the checker is pinned (a new tsc release can't turn main red by itself) */
ok(/^\d+\.\d+\.\d+$/.test(T.PIN.typescript) && /^\d+\.\d+\.\d+$/.test(T.PIN['@types/node']), 'exact versions are pinned');
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/types.yml'), 'utf8');
ok(/node tools\/types-check\.js --install/.test(wf), 'the types workflow installs the pinned checker and runs the check');
ok(/--changed-from HEAD\^1/.test(wf) && /fetch-depth: 2/.test(wf), 'pull requests are judged on their own files (merge commit vs its main parent)');
ok(/--issue/.test(wf) && /issues: write/.test(wf), 'main keeps a types-red issue while it has new warnings');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/types/tsconfig.json'), 'utf8'));
ok(cfg.include.some(p => /js\/\*\*/.test(p)) && cfg.include.some(p => /rjs\/\*\*/.test(p)), 'js/ and rjs/ are checked');
ok(cfg.compilerOptions.noEmit === true, 'nothing is built or shipped');
const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/types/baseline.json'), 'utf8'));
ok(Object.keys(baseline).length > 50, 'the baseline lists files');

/* 4. every declared shared name is really made somewhere */
const BROWSER = new Set(['navigation', 'importScripts', 'xcErr']); /* xcErr: the error reporter the script-heal snippet puts in every page's <head> */
const dts = fs.readFileSync(path.join(ROOT, 'tools/types/globals.d.ts'), 'utf8');
const names = (dts.match(/^declare var (\w+)/gm) || []).map(l => l.split(' ')[2]);
ok(names.length > 100, 'globals.d.ts names the shared parts (' + names.length + ')');
const files = cp.execFileSync('git', ['ls-files', 'js/*.js', 'rjs/*.js', 'hatchbot/*.js', 'tools/sync-server/*.js', '*.html', 'tools/build-script-heal.js'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const all = files.map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
names.forEach(n => {
  if (BROWSER.has(n)) return;
  const made = new RegExp('(\\.|\\[[\'"])' + n + '([\'"]\\])?\\s*=[^=]|\\bfunction\\s+' + n + '\\s*\\(|\\b(var|let|const|class)\\s+' + n + '\\b|[\'"]' + n + '[\'"]\\s*[,)]').test(all);
  ok(made, 'globals.d.ts declares ' + n + ' but nothing makes it: a typo would hide behind it');
});
console.log('types-check-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
