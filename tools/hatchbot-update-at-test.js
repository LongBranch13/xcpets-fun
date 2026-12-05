'use strict';
/* POST AT BLOCK (Dec 3 2026): a prepared HatchBot update with "atBlock": N is merged ahead of time and the regular run
 * posts it once when the replay tip reaches N (hatchbot/announce.js dueUpdates), never late, never twice, never by hand. */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const A = require('../hatchbot/announce.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hb-at-'));
const put = (n, o) => fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify(o));
put('launch', { atBlock: 1000, posts: [{ text: 'gm' }] });
put('plain', { posts: [{ text: 'old series, posted by hand only' }] });
put('holey', { atBlock: 1000, posts: [{ text: 'opens at {OPEN}' }] });
fs.writeFileSync(path.join(dir, 'broken.json'), '{nope');
const due = (tip, seen) => A.dueUpdates(dir, tip, new Set(seen || [])).map(u => u.name);
ok(due(999).length === 0, 'before its block: nothing due');
ok(JSON.stringify(due(1000)) === '["launch"]', 'at its block: the launch file is due (not the plain series, not one with a placeholder, a broken file skipped)');
ok(JSON.stringify(due(1000 + A.UPDATE_LATE)) === '["launch"]', 'still due ' + A.UPDATE_LATE + ' blocks late (a slow run or a few missed runs)');
ok(due(1001 + A.UPDATE_LATE).length === 0, 'never posted later than that');
ok(due(1005, ['update-at:launch']).length === 0, 'never twice: the memory key stops it');
ok(A.dueUpdates(path.join(dir, 'missing'), 1000, new Set()).length === 0, 'no updates folder: nothing due');
/* hand posting refuses an atBlock file (it would go out twice) */
fs.mkdirSync(path.join(__dirname, '..', 'hatchbot', 'updates'), { recursive: true });
const tmpName = '_at-test-' + process.pid, tmpFile = path.join(__dirname, '..', 'hatchbot', 'updates', tmpName + '.json');
fs.writeFileSync(tmpFile, JSON.stringify({ atBlock: 1000, posts: [{ text: 'gm' }] }));
let r; try { r = cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'hatchbot', 'announce.js'), '--update', tmpName], { env: Object.assign({}, process.env, { TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', FORCE_UPDATE: '' }), encoding: 'utf8' }); } finally { fs.unlinkSync(tmpFile); }
ok(r.status !== 0 && /posts itself at block 1000/.test(r.stderr + r.stdout), 'hand posting an atBlock file is refused');
/* every real update file with atBlock parses and has posts */
const real = path.join(__dirname, '..', 'hatchbot', 'updates');
for (const f of fs.readdirSync(real).filter(f => /\.json$/.test(f))) { const U = JSON.parse(fs.readFileSync(path.join(real, f), 'utf8'));
  if (U.atBlock != null) ok(Number(U.atBlock) > 0 && (U.posts || []).some(x => x && x.text) && !(U.posts || []).some(x => /\{[A-Z_]+\}/.test(x.text || '')), f + ': atBlock ' + U.atBlock + ' with posts ready'); }
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? 'hatchbot-update-at-test: ' + bad + ' failed' : 'hatchbot-update-at-test: all ok'); process.exit(bad ? 1 : 0);
