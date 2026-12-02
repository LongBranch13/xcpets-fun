#!/usr/bin/env node
/* tools/feed-pull.js puts the feed branch's api/ and t/ files into a checkout only when that feed is newer, writes files only
 * (nothing staged), and leaves the checkout alone when the branch is missing.   node tools/feed-pull-test.js */
'use strict';
const cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'FAIL ') + m); if (!c) fail++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'feedpull-')), sh = (cmd, cwd) => String(cp.execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }));
const G = 'git -c user.name=t -c user.email=t@t -c init.defaultBranch=main';
try {
  const bare = path.join(tmp, 'o.git'), work = path.join(tmp, 'w'), pub = path.join(tmp, 'p');
  sh(G + ' init -q --bare ' + bare);
  sh(G + ' clone -q ' + bare + ' ' + work);
  fs.mkdirSync(path.join(work, 'tools')); fs.mkdirSync(path.join(work, 'api'));
  fs.copyFileSync(path.join(__dirname, 'feed-pull.js'), path.join(work, 'tools', 'feed-pull.js'));
  fs.writeFileSync(path.join(work, 'api', 'meta.json'), JSON.stringify({ blockHeight: 100 }));
  fs.writeFileSync(path.join(work, 'api', 'README.md'), 'readme');
  sh(G + ' add -A && ' + G + ' commit -qm main && ' + G + ' push -q origin HEAD:main', work);
  const run = a => sh('node tools/feed-pull.js ' + (a || ''), work);
  ok(/keeping this checkout/.test(run()), 'no feed branch: the checkout is left as it is');
  /* publish a feed commit with no parent, like api-feed.yml does */
  sh(G + ' clone -q ' + bare + ' ' + pub);
  fs.mkdirSync(path.join(pub, 't'));
  fs.writeFileSync(path.join(pub, 'api', 'meta.json'), JSON.stringify({ blockHeight: 105 }));
  fs.writeFileSync(path.join(pub, 'api', 'boot.json'), JSON.stringify({ tip: 105 }));
  fs.writeFileSync(path.join(pub, 't', '7.json'), '{}');
  const tree = sh('GIT_INDEX_FILE=' + path.join(tmp, 'idx') + ' sh -c "' + G + ' add -f api/meta.json api/boot.json t && ' + G + ' write-tree"', pub).trim();
  const c = sh(G + ' commit-tree ' + tree + ' -m feed', pub).trim();
  sh(G + ' push -q origin ' + c + ':refs/heads/feed', pub);
  ok(/feed block 100 -> 105/.test(run()), 'a newer feed is put into the checkout');
  ok(JSON.parse(fs.readFileSync(path.join(work, 'api', 'meta.json'))).blockHeight === 105 && fs.existsSync(path.join(work, 't', '7.json')) && fs.existsSync(path.join(work, 'api', 'boot.json')), 'api/ and t/ files written');
  ok(fs.readFileSync(path.join(work, 'api', 'README.md'), 'utf8') === 'readme', 'files that live on main stay');
  ok(sh(G + ' diff --cached --name-only', work).trim() === '', 'nothing staged');
  ok(/as new as feed/.test(run()), 'run again: nothing to do');
  fs.writeFileSync(path.join(work, 'api', 'meta.json'), JSON.stringify({ blockHeight: 200 }));
  ok(/as new as feed/.test(run()) && JSON.parse(fs.readFileSync(path.join(work, 'api', 'meta.json'))).blockHeight === 200, 'an older feed never replaces a newer checkout copy');
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(fail ? fail + ' failed' : 'all ok'); process.exit(fail ? 1 : 0);
