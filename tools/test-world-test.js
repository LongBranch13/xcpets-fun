#!/usr/bin/env node
/* Test world built once per run (Dec 3 2026). Every browser check job used to build the same ~900 MB world itself (~3.5 min,
 * ~14 builds per page PR push). Now one 'world' job per workflow builds it, the Actions cache carries it (.github/actions/test-world),
 * and the check jobs start their rig on that copy. Fails when a workflow starts a rig without the shared world, or when a check job
 * could be skipped by a failed world job (it must build its own world instead).
 *   node tools/test-world-test.js */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), ROOT = path.join(__dirname, '..'), DIR = path.join(ROOT, '.github', 'workflows');
let bad = 0; const ok = (n, c) => { console.log((c ? 'ok   ' : 'FAIL ') + n); if (!c) bad++; };
const jobsOf = s => { const at = s.search(/^jobs:/m); return (at >= 0 ? s.slice(at) : '').split(/\n  (?=[A-Za-z_-]+:\s*\n)/).slice(1); };
for (const f of fs.readdirSync(DIR).filter(x => /\.ya?ml$/.test(x))) {
  const s = fs.readFileSync(path.join(DIR, f), 'utf8');
  if (!/\n  pull_request:/.test(s)) continue;
  for (const j of jobsOf(s)) {
    const name = /^([A-Za-z_-]+):/.exec(j)[1];
    if (!/tools\/(layout-check|playtest)\/rig\.js(?![^\n]*--build-only)/.test(j)) continue;
    ok(f + ' ' + name + ': starts its rig on the shared world (--data /tmp/xcpets-world)', /rig\.js --data \/tmp\/xcpets-world/.test(j));
    ok(f + ' ' + name + ': restores the run\'s world (test-world with the world job\'s key)', /uses: \.\/\.github\/actions\/test-world\s*\n\s*with: \{ key: '\$\{\{ needs\.world\.outputs\.key \}\}' \}/.test(j) && /needs: world/.test(j));
    ok(f + ' ' + name + ': a failed world job never skips the check (!cancelled())', /if: \$\{\{ !cancelled\(\)/.test(j));
    ok(f + ' ' + name + ': no second feed pull after the restore (the copy carries the feed it was built from)', !/uses: \.\/\.github\/actions\/use-feed/.test(j));
  }
}
const A = fs.readFileSync(path.join(ROOT, '.github/actions/test-world/action.yml'), 'utf8');
ok('test-world falls back to the newest feed when the copy is missing', /inputs\.build != 'true' && steps\.restore\.outputs\.cache-hit != 'true'\s*\n\s*uses: \.\/\.github\/actions\/use-feed/.test(A));
ok('test-world saves and restores the same paths', (A.match(/\/tmp\/xcpets-world\n\s*api\n\s*t\n/g) || []).length === 2);
const key = cp.execFileSync(process.execPath, [path.join(ROOT, 'tools/layout-check/world-key.js')], { encoding: 'utf8' }).trim();
ok('world key = rules signature + feed hash (' + key + ')', /^[0-9a-z]{8,}-[0-9a-f]{16}$/.test(key));
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
