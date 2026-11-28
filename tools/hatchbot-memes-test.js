#!/usr/bin/env node
/* HatchBot /meme list (hb-memes/manifest.json -> hatchbot/memes.json via hatchbot/build-memes.js).
 * 1) every listed picture is a real PNG Telegram's sendPhoto takes by URL (under 5 MB, width + height <= 10000,
 *    side ratio <= 20), has a caption that fits a photo caption (1024), and no two listed files are byte-identical;
 * 2) every PNG in hb-memes/ is listed (a picture added without a manifest row never reaches /meme);
 * 3) build-memes.js --live leaves out a picture that never shows up on the site and keeps the rest
 *    (fetch is stubbed; no network);
 * 4) the hatchbot-worker deploy runs when only the manifest changes (it used to need a hatchbot/ file change). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), { spawnSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), DIR = path.join(ROOT, 'hb-memes');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const man = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const bad = [], seen = new Map();
for (const r of man) {
  const p = path.join(DIR, r.file);
  if (!fs.existsSync(p)) { bad.push(r.file + ' missing'); continue; }
  const b = fs.readFileSync(p);
  if (b.slice(0, 8).toString('hex') !== '89504e470d0a1a0a') { bad.push(r.file + ' not a PNG'); continue; }
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (b.length > 5 * 1024 * 1024) bad.push(r.file + ' over 5 MB');
  if (w + h > 10000 || Math.max(w / h, h / w) > 20) bad.push(r.file + ' size ' + w + 'x' + h);
  if (!r.caption || r.caption.length > 1024) bad.push(r.file + ' caption');
  const k = crypto.createHash('sha256').update(b).digest('hex');
  if (seen.has(k)) bad.push(r.file + ' same picture as ' + seen.get(k)); else seen.set(k, r.file);
}
ok(!bad.length, man.length + ' memes are sendable, captioned and unique' + (bad.length ? ': ' + bad.slice(0, 10).join('; ') : ''));
const listed = new Set(man.map(r => r.file));
const unlisted = fs.readdirSync(DIR).filter(f => /\.png$/.test(f) && !listed.has(f));
ok(!unlisted.length, 'every hb-memes picture is in the manifest' + (unlisted.length ? ': ' + unlisted.join(', ') : ''));

/* --live with a stubbed fetch: one picture never appears */
const tmp = fs.mkdtempSync(path.join(process.env.XCPETS_TEST_TMP || os.tmpdir(), 'hbm-'));
const gone = man[1].file, stub = path.join(tmp, 'stub.js');
fs.writeFileSync(stub, 'global.fetch = async u => ({ ok: !String(u).includes(' + JSON.stringify('/' + gone) + ') });');
const copy = path.join(tmp, 'hatchbot'); fs.mkdirSync(copy);
fs.copyFileSync(path.join(ROOT, 'hatchbot', 'build-memes.js'), path.join(copy, 'build-memes.js'));
fs.symlinkSync(DIR, path.join(tmp, 'hb-memes')); fs.symlinkSync(path.join(ROOT, 't'), path.join(tmp, 't'));
const run = spawnSync(process.execPath, ['-r', stub, path.join(copy, 'build-memes.js'), '--live'], { encoding: 'utf8', env: Object.assign({}, process.env, { HB_MEME_WAIT_MS: '1' }) });
const out = fs.existsSync(path.join(copy, 'memes.json')) ? JSON.parse(fs.readFileSync(path.join(copy, 'memes.json'), 'utf8')) : [];
ok(run.status === 0 && out.length === man.length - 1 && !out.some(m => m.url.endsWith('/' + gone)), '--live drops only the picture that is not on the site (' + out.length + ' of ' + man.length + ')');
ok(/left out of \/meme/.test(run.stdout), '--live warns about the dropped picture');
fs.rmSync(tmp, { recursive: true, force: true });

const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'hatchbot-worker.yml'), 'utf8');
ok(/paths:[^\n]*'hb-memes\/manifest\.json'/.test(wf), 'worker redeploys when the meme manifest changes');
ok(/build-memes\.js --live/.test(wf), 'deploy waits for new meme pictures on the site');
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
