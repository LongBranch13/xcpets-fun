#!/usr/bin/env node
/* Site tour: wait until the live site serves this checkout (Nov 28 2026). The tour runs right after a deploy; with the branch deploy
 * the files can arrive a minute or three after the pages workflow ends. Compares the pages, scripts and styles the newest commit
 * changed (up to 10) with https://xcpets.fun/<file>?cb=<random>; waits up to --wait minutes (default 15).
 *   node tools/sitetour/wait-live.js [--base https://xcpets.fun] [--wait 15] [--files a,b]   exit 0 = live, 1 = still old at the cap */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execSync } = require('child_process');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : d; };
const ROOT = path.resolve(__dirname, '../..'), BASE = opt('--base', 'https://xcpets.fun').replace(/\/+$/, ''), WAIT = +opt('--wait', 15);
let files = opt('--files', '') ? opt('--files').split(',') : [];
if (!files.length) { try { files = execSync('git diff --name-only HEAD^1 HEAD', { cwd: ROOT, encoding: 'utf8' }).split('\n'); } catch (e) { files = []; } }
files = files.map(s => s.trim()).filter(f => /\.(html|js|css)$/.test(f) && !/^(tools|hatchbot|cloud|\.github|previews|api)\//.test(f) && fs.existsSync(path.join(ROOT, f))).slice(0, 10);
if (!files.length) files = ['index.html'];
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  const t0 = Date.now();
  for (;;) {
    const old = [];
    for (const f of files) {
      try { const r = await fetch(BASE + '/' + f + '?cb=' + Math.random().toString(36).slice(2), { cache: 'no-store' }); const b = Buffer.from(await r.arrayBuffer());
        if (!r.ok || sha(b) !== sha(fs.readFileSync(path.join(ROOT, f)))) old.push(f); } catch (e) { old.push(f); }
    }
    if (!old.length) { console.log('live site serves this commit (' + files.join(', ') + ')'); return; }
    if (Date.now() - t0 > WAIT * 60000) { console.log('after ' + WAIT + ' min the live site still serves older ' + old.join(', ')); process.exit(1); }
    console.log('waiting for the deploy: ' + old.join(', ')); await new Promise(r => setTimeout(r, 30000));
  }
})();
