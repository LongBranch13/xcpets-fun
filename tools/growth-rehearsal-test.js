#!/usr/bin/env node
/* Growth rehearsal (tools/growth-rehearsal.js) at a tiny scale: the oldest 300 burns at x1 and x1.1, with the per-species rank files.
 *  1. the fake rows: x1 is the real list untouched; twins keep the address type and length, sit right after their original, never
 *     collide, and the share of copied rows follows the fraction;
 *  2. a real run (child processes, replay + split.write): x1.1 has more rows, pets and owners than x1 and every number is filled in;
 *  3. split.write writes no species folder unless asked (the live server never asks), and speciesRanks orders by power, wins, id.
 *   node tools/growth-rehearsal-test.js     (~10 s; needs api/boot.json: node tools/feed-pull.js) */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const G = require('./growth-rehearsal'), split = require('./sync-server/split');
const ROOT = path.resolve(__dirname, '..');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

/* 1. rows */
const rows = [];
for (let i = 0; i < 400; i++) rows.push({ tx_index: 1000 + i, tx_hash: require('crypto').createHash('sha256').update('t' + i).digest('hex'), block_index: 900000 + (i >> 3), source: i % 2 ? 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q' : '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD', quantity: 1e8, tag: '7065743a6861746368', status: 'valid' });
const one = G.scaleRows(rows, 1);
ok(one.length === rows.length && one.every((r, i) => r === rows[i]), 'x1 is the real list, the same row objects in chain order');
const t11 = G.scaleRows(rows, 1.1), extra = t11.length - rows.length;
ok(extra > 20 && extra < 70, 'x1.1 copies about a tenth of the rows (' + extra + ' of ' + rows.length + ')');
const x3 = G.scaleRows(rows, 3);
ok(x3.length === rows.length * 3, 'x3 = every row and two copies (' + x3.length + ')');
ok(new Set(x3.map(r => r.tx_hash)).size === x3.length, 'every copy has its own tx hash');
const tw = G.twinAddr('bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q', 1), tl = G.twinAddr('1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD', 2);
ok(tw.length === 42 && tw.startsWith('bc1qtke38j72qv4d8eljn7pccaykypw8luy') && tw !== 'bc1qtke38j72qv4d8eljn7pccaykypw8luytfwdn7q' && /^[qpzry9x8gf2tvdw0s3jn54khce6mua7l]+$/.test(tw.slice(4)), 'bech32 twin keeps prefix, length and alphabet (' + tw + ')');
ok(tl.length === 34 && tl[0] === '1' && tl !== '1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD' && G.twinAddr('1JwWsArppwALMEdXWPmpDBcP1jwWsAPYkD', 1) !== tl, 'legacy twin keeps its type; copies 1 and 2 differ');
ok(x3.every((r, i) => i === 0 || x3[i - 1].block_index < r.block_index || (x3[i - 1].block_index === r.block_index && x3[i - 1].tx_index < r.tx_index)), 'chain order kept (copies right after their original)');

/* 3. species ranks (pure) */
const sr = split.speciesRanks([
  { id: 5, o: 0, sp: 'kek', sg: [1, 1, 1, 1, 1], w: 0 }, { id: 2, o: 1, sp: 'kek', sg: [2, 2, 2, 2, 2], w: 0 }, { id: 3, o: 0, sp: 'kek', sg: [5, 0, 0, 0, 0], w: 4 },
  { id: 4, o: 0, sp: 'kek', sg: [9, 9, 9, 9, 9], dead: 1 }, { id: 6, o: 0, sp: 'wizard', sg: [1, 0, 0, 0, 0], w: 1 }, { id: 7, o: 0, sp: 'wizard', sg: [9, 9, 9, 9, 9], cm: 1 }]);
ok(JSON.stringify(sr.kek.map(r => r[0])) === '[2,3,5]' && sr.wizard.length === 1, 'speciesRanks: power, then wins, then id; dead and community pets left out');

/* 2. a real tiny run */
const boot = path.join(ROOT, 'api', 'boot.json');
if (!fs.existsSync(boot)) console.log('skip: no api/boot.json (node tools/feed-pull.js) for the real run');
else {
  const keep = fs.mkdtempSync(path.join(os.tmpdir(), 'xcp-growth-test-')), json = path.join(keep, 'out.json');
  const t0 = Date.now();
  let err = null;
  try { cp.execFileSync(process.execPath, [path.join(__dirname, 'growth-rehearsal.js'), '--rows', '300', '--scales', '1,1.1', '--species-rank', '--heap', '3000', '--json', json, '--keep', keep], { stdio: ['ignore', 'inherit', 'inherit'], timeout: 110000 }); } catch (e) { err = e; }
  ok(!err, 'growth-rehearsal ran x1 and x1.1 on the oldest 300 burns (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  if (!err) {
    const out = JSON.parse(fs.readFileSync(json, 'utf8')).scales, a = out[0], b = out[1];
    ok(a.scale === 1 && b.scale === 1.1 && b.rows > a.rows && b.pets > a.pets && b.owners > a.owners, 'x1.1: more rows (' + a.rows + ' -> ' + b.rows + '), pets (' + a.pets + ' -> ' + b.pets + ') and owners (' + a.owners + ' -> ' + b.owners + ')');
    ok(out.every(r => r.replayMs >= 0 && r.splitMs >= 0 && r.peakRssMB > 0 && r.view.files > 0 && r.view.bytes > 0 && r.species && r.species.files > 0), 'every scale has replay time, peak memory, split time, view files / bytes and species ranks');
    const sp = path.join(keep, '1', split.SPECIES_DIR), f = fs.existsSync(sp) ? fs.readdirSync(sp).filter(n => n.endsWith('.json')) : [];
    const one1 = f.length ? JSON.parse(fs.readFileSync(path.join(sp, f[0]), 'utf8')) : null;
    ok(one1 && one1.v === 1 && one1.n === one1.rows.length && one1.rows.every(r => one1.owners[r[1]] != null), 'a species file has its rows and their owners (' + f.length + ' species)');
    ok(fs.existsSync(path.join(keep, '1', 'summary.json')), 'the view files were written (summary.json)');
  }
  fs.rmSync(keep, { recursive: true, force: true });
}

/* 3b. off by default: the live server's write() call has no speciesRank */
const snap = fs.readFileSync(path.join(__dirname, 'sync-server', 'snapshot.js'), 'utf8');
ok(!/speciesRank/.test(snap), 'the sync server never asks for species ranks (off by default)');
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
