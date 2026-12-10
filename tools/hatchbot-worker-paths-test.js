#!/usr/bin/env node
/* Dec 10 2026: the fix for HatchBot's wrong "every throne is taken" post changed hatchbot/fast.mjs, but the Cloudflare bot never redeployed:
 * hatchbot-worker.yml only redeploys on a push that touches a file in its `paths` list, and fast.mjs (plus fomo.mjs, fast-names.json, memes.json,
 * tokens.json) was never on it. This walks every local file the Worker imports, from hatchbot/worker.js on, and fails if one is missing.
 *   node tools/hatchbot-worker-paths-test.js */
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/hatchbot-worker.yml'), 'utf8');
const m = /push:\s*\n\s*branches:[^\n]*\n\s*paths:\s*\[([^\]]*)\]/.exec(wf);
let fails = 0; const ok = (c, s) => { console.log((c ? 'ok   ' : 'FAIL ') + s); if (!c) fails++; };
ok(!!m, 'hatchbot-worker.yml has a push paths list');
const paths = m ? m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : [];
const seen = new Set(), todo = ['hatchbot/worker.js'];
while (todo.length) { const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
  const full = path.join(ROOT, f); if (!fs.existsSync(full) || !/\.(m?js)$/.test(f)) continue;
  const src = fs.readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const re = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g; let x;
  while ((x = re.exec(src))) todo.push(path.relative(ROOT, path.resolve(path.dirname(full), x[1])).split(path.sep).join('/')); }
for (const f of [...seen].sort()) if (fs.existsSync(path.join(ROOT, f))) ok(paths.includes(f), f + ' is in hatchbot-worker.yml push paths (a change to it redeploys the bot)');
console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0);
