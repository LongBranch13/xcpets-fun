#!/usr/bin/env node
'use strict';
/* Rules-merge rehearsal (Dec 2 2026, Jake: "We still had another issue today with the game rebuilding itself. Why can't we find
 * all these bugs"). On Dec 1 2026 every rules merge took the burn check down for ~15 min and pages fell back to rebuilding the game
 * themselves, and no test saw it: the tests check the rules and the pages, never the real sync service switching to new rules.
 *
 * This runs the REAL sync service (tools/sync-server/index.js from --before, as installed on the server, restarted on every exit
 * like systemd does) against a fake outside world on this machine (fake.js; hooks.js redirects GitHub, the Counterparty nodes and
 * mempool.space to it). The chain is the real one from api/boot.json, so worlds are built and checked at full size. Then:
 *   1. boot: the service follows main (= --before), builds its world and loads its burn check
 *   2. merge: main moves to --after (a rules PR, or by default --before with a comment added to js/v2-rules.js = new rules).
 *      The site keeps the old rules until the server has published a world for the new ones (pages.yml waits for it), then
 *      deploys them (DEPLOY_S later). New blocks land every BLOCK_S seconds throughout.
 *   3. crash: the service is killed (a crash or a server repair) and started again.
 * Every 2 s it asks the burn check (POST /xp/v1/check) and the published world the way a page on the live rules would.
 * It fails when, after the merge or the crash, the burn check a live page can use is gone longer than --budget seconds,
 * or a live page finds no world for its rules (the slow rebuild), or the new rules never take over.
 *   node --max-old-space-size=4096 tools/rules-rollover/run.js [--before DIR] [--after DIR] [--boot api/boot.json] [--budget 120]
 *        [--too-large 1] [--no-crash] [--report FILE]
 * Reads nothing outside this machine. */
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto'), http = require('http'), { spawn } = require('child_process');
const { fakeWorld } = require('./fake');
const ROOT = path.resolve(__dirname, '..', '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] != null && !/^--/.test(argv[i + 1]) ? argv[i + 1] : (argv.indexOf(k) >= 0 ? '1' : d); };
const BEFORE = path.resolve(opt('--before', ROOT));
const BOOT = path.resolve(opt('--boot', path.join(ROOT, 'api', 'boot.json')));
const BUDGET_S = +opt('--budget', 120), BLOCK_S = +opt('--block-s', 90), DEPLOY_S = +opt('--deploy-s', 120);
const EXPECT_FAIL = argv.indexOf('--expect-fail') >= 0; /* self-check: the old server code (before Dec 1 2026's fix) must fail */
const TOO_LARGE = opt('--too-large', '1') !== '0', CRASH = argv.indexOf('--no-crash') < 0, REPORT = opt('--report', '');
const BOOT_MAX_MIN = +opt('--boot-max-min', 40), ROLL_MAX_MIN = +opt('--roll-max-min', 45), SETTLE_S = +opt('--settle-s', 180);
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'xp-rollover-'));
const log = s => console.log(new Date().toISOString().slice(11, 19) + ' ' + s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* the "after" commit: given, or the "before" files with a comment added to the rules (new rsig, same game) */
function afterDir() {
  const a = opt('--after', '');
  if (a) return path.resolve(a);
  const dir = path.join(work, 'after');
  const RF = require(path.join(BEFORE, 'tools', 'sync-server', 'rules-follow.js'));
  copyTree(BEFORE, dir, RF);
  fs.appendFileSync(path.join(dir, 'js', 'v2-rules.js'), '\n/* rules-merge rehearsal: same rules, new signature */\n');
  return dir;
}
/* copy what the server's rules follower would download (its seed list and everything they name), plus the service's own folder */
function copyTree(from, to, RF) {
  const want = RF.SEED.slice(), seen = new Set();
  while (want.length) {
    const rel = want.shift(); if (seen.has(rel)) continue; seen.add(rel);
    const f = path.join(from, rel); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) continue;
    fs.mkdirSync(path.dirname(path.join(to, rel)), { recursive: true }); fs.copyFileSync(f, path.join(to, rel));
    if (/\.js$/.test(rel)) RF.namedPaths(rel, fs.readFileSync(f, 'utf8')).forEach(p => { if (!seen.has(p)) want.push(p); });
  }
}
function rsigOf(dir) { const s = require(path.join(dir, 'tools', 'sync-server', 'snapshot.js')); return s.rulesSig(s.loadBytes(dir)); }
function fakeSha(tag) { return crypto.createHash('sha1').update('rehearsal:' + tag).digest('hex'); }

function getJson(port, p, body) {
  return new Promise(res => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'text/plain' } : {}, timeout: 3000 }, r => {
      let b = ''; r.on('data', d => { b += d; }); r.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) { } res({ status: r.statusCode, j }); });
    });
    req.on('timeout', () => { req.destroy(); res({ status: 0, j: null }); }); req.on('error', () => res({ status: 0, j: null }));
    if (body) req.write(body); req.end();
  });
}

(async () => {
  const boot = JSON.parse(fs.readFileSync(BOOT, 'utf8'));
  const AFTER = afterDir();
  const shaA = fakeSha('before'), shaB = fakeSha('after');
  const rsigA = rsigOf(BEFORE), rsigB = rsigOf(AFTER);
  if (rsigA === rsigB) { console.log('FAIL --after has the same rules signature as --before: nothing to rehearse'); process.exit(1); }
  const fake = await fakeWorld({ boot, commits: { [shaA]: BEFORE, [shaB]: AFTER }, mainSha: shaA, tooLarge: TOO_LARGE });
  const port = 20000 + Math.floor(Math.random() * 20000), data = path.join(work, 'data');
  log('rehearsal in ' + work + ': chain at ' + boot.tip + ' (' + boot.rows.length + ' burns), rules ' + rsigA + ' -> ' + rsigB + (TOO_LARGE ? ', nodes answer 422 response_too_large' : ''));

  /* the service, kept running like systemd does (Restart=always, RestartSec=5) */
  const svc = { proc: null, exits: [], stop: false, out: fs.openSync(path.join(work, 'service.log'), 'a') };
  const env = Object.assign({}, process.env, {
    XP_UPSTREAMS: fake.base + '/v2', XP_PORT: String(port), XP_DATA: data, XP_BOOT_CACHE: BOOT, XP_REHEARSAL_FAKE: fake.base,
    XP_RULES_EVERY_S: '60', XP_BACKOFF_BASE_MS: '2000',
    NODE_OPTIONS: ((process.env.NODE_OPTIONS || '') + ' --require ' + path.join(__dirname, 'hooks.js')).trim() });
  function start() {
    svc.proc = spawn(process.execPath, [path.join(BEFORE, 'tools', 'sync-server', 'index.js')], { env, stdio: ['ignore', svc.out, svc.out] });
    svc.proc.on('exit', (code, sig) => { svc.exits.push({ at: Date.now(), code, sig }); log('service exited (' + (sig || code) + ')'); svc.proc = null; if (!svc.stop) setTimeout(() => { if (!svc.stop) start(); }, 5000); });
  }
  start();

  /* a page on the live rules: which rules the site serves now */
  const roll = { mergedAt: 0, worldBAt: 0, deployAt: 0 };
  const liveRsig = () => (roll.deployAt && Date.now() >= roll.deployAt ? rsigB : rsigA);
  const tips = []; /* [at, tip] */
  const tipBefore = ms => { let t = boot.tip; for (const [at, n] of tips) if (at <= Date.now() - ms) t = n; return t; };
  const samples = [];
  async function sample(phase) {
    const want = liveRsig(), need = tipBefore(60000);
    const [ck, wl] = await Promise.all([
      getJson(port, '/xp/v1/check', JSON.stringify({ plans: [{ tag: 'pet:hatch', amount: 1 }], me: '', pending: [] })),
      getJson(port, '/xp/v1/world/' + want + '/latest.json')]);
    const c = ck.j || {}, w = wl.j || {};
    const s = { at: Date.now(), phase, want, ck: !!(c.ok === true && c.rsig === want && c.tip >= need), ckWhy: c.ok ? (c.rsig !== want ? 'other rules' : c.tip < need ? 'behind' : 'ok') : (c.error || c.state || (ck.status ? 'http ' + ck.status : 'no answer')),
      up: wl.status > 0, world: wl.status === 0 || !!(w.rsig === want && w.tip > 0), worldTip: w.tip || 0, tip: fake.state.tip };
    if (rsigB && !roll.worldBAt && roll.mergedAt) { const b = await getJson(port, '/xp/v1/world/' + rsigB + '/latest.json'); if (b.j && b.j.rsig === rsigB) { roll.worldBAt = Date.now(); roll.deployAt = roll.worldBAt + DEPLOY_S * 1000; log('world for the new rules published (tip ' + b.j.tip + '); the site deploys them in ' + DEPLOY_S + ' s'); } }
    samples.push(s);
    if (!sample.lastLog || s.at - sample.lastLog >= 30000 || (samples.length > 1 && samples[samples.length - 2].ck !== s.ck)) { sample.lastLog = s.at;
      log(phase + ': chain ' + s.tip + ', burn check for the live rules ' + (s.ck ? 'OK' : 'DOWN (' + s.ckWhy + ')') + ', world for them ' + (s.world ? 'at ' + s.worldTip : 'MISSING')); }
    return s;
  }
  let blockTimer = null;
  function blocks() { blockTimer = setInterval(() => { const n = fake.block(); tips.push([Date.now(), n]); }, BLOCK_S * 1000); }
  /* longest run of samples in [from, to) where key is false, in seconds */
  function longestGap(key, from, to) { let worst = 0, start = 0, why = ''; const part = samples.filter(s => s.at >= from && s.at < to);
    for (const s of part) { if (!s[key]) { if (!start) start = s.at; const g = s.at - start; if (g > worst) { worst = g; why = s.ckWhy; } } else start = 0; }
    return { sec: Math.round(worst / 1000), why }; }
  const fails = [];
  const finish = async (code) => {
    svc.stop = true; clearInterval(blockTimer); if (svc.proc) svc.proc.kill('SIGKILL'); fake.close();
    const tail = fs.readFileSync(path.join(work, 'service.log'), 'utf8').split('\n').filter(l => /rules:|snapshot|check|restart|sync:/.test(l)).slice(-40);
    const rep = { ok: code === 0, fails, rsigA, rsigB, budgetS: BUDGET_S, merge: roll, exits: svc.exits, tooLarge: fake.state.tooLarge, asked: fake.state.asked, results: module.exports.results || null, samples: samples.map(x => [x.at, x.phase, x.ck ? 1 : 0, x.ckWhy, x.world ? 1 : 0, x.tip]), log: tail };
    if (REPORT) fs.writeFileSync(REPORT, JSON.stringify(rep, null, 1));
    console.log('--- service log (last lines) ---\n' + tail.join('\n'));
    console.log(code === 0 ? 'PASS rules-merge rehearsal' : 'FAIL rules-merge rehearsal: ' + fails.join('; '));
    if (EXPECT_FAIL) { const caught = code !== 0 && fails.some(f => /no burn check|no world/.test(f));
      console.log(caught ? 'PASS self-check: the rehearsal catches the old server code\'s outage' : 'FAIL self-check: the old server code was expected to fail the rehearsal and did not');
      process.exit(caught ? 0 : 1); }
    process.exit(code);
  };

  /* 1. boot: wait until the burn check answers for the live rules at the chain's tip */
  const t0 = Date.now();
  while (true) {
    const s = await sample('boot');
    if (s.ck && s.world) break;
    if (Date.now() - t0 > BOOT_MAX_MIN * 60000) { fails.push('the service never got a world and a burn check for the first rules in ' + BOOT_MAX_MIN + ' min (' + s.ckWhy + ')'); return finish(1); }
    await sleep(2000);
  }
  log('booted in ' + Math.round((Date.now() - t0) / 1000) + ' s: world + burn check up for ' + rsigA);
  blocks();
  /* a minute of normal play first, so new blocks are being followed before the merge */
  { const until = Date.now() + 60000; while (Date.now() < until) { await sample('steady'); await sleep(2000); } }

  /* 2. merge the rules PR */
  roll.mergedAt = Date.now(); fake.merge(shaB); log('main moved to the new rules');
  /* settled = the new rules are live and the burn check had no gap over SHORT_S (it is busy ~2 s per new block, which pages ride out) */
  const SHORT_S = 10;
  const calm = (from, ms) => Date.now() - from >= ms && longestGap('ck', Date.now() - ms, Date.now() + 1).sec <= SHORT_S && longestGap('world', Date.now() - ms, Date.now() + 1).sec === 0;
  let settledAt = 0;
  while (true) {
    const s = await sample('merge');
    const onB = s.want === rsigB && s.ck && s.world;
    if (s.want === rsigB) { if (!settledAt) settledAt = s.at; if (s.ck && s.world && calm(settledAt, SETTLE_S * 1000)) break; }
    if (Date.now() - roll.mergedAt > ROLL_MAX_MIN * 60000) { fails.push('the new rules never took over within ' + ROLL_MAX_MIN + ' min (world for them ' + (roll.worldBAt ? 'published' : 'never published') + ', check ' + s.ckWhy + ')'); break; }
    await sleep(2000);
  }
  const mEnd = Date.now();
  const mCk = longestGap('ck', roll.mergedAt, mEnd), mW = longestGap('world', roll.mergedAt, mEnd), mUp = longestGap('up', roll.mergedAt, mEnd);
  log('merge: longest time with no burn check for the live rules ' + mCk.sec + ' s (' + (mCk.why || '-') + '), with no world for them ' + mW.sec + ' s, server silent ' + mUp.sec + ' s');
  if (mCk.sec > BUDGET_S) fails.push('after the rules merge, pages had no burn check for ' + mCk.sec + ' s (budget ' + BUDGET_S + ' s; ' + mCk.why + ')');
  if (mUp.sec > 30) fails.push('after the rules merge, the server did not answer at all for ' + mUp.sec + ' s');
  if (mW.sec > 0) fails.push('after the rules merge, pages found no world for their rules for ' + mW.sec + ' s (the slow rebuild)');
  const results = module.exports.results = { boot: { sec: Math.round((roll.mergedAt - t0) / 1000) }, merge: { checkGapS: mCk.sec, worldGapS: mW.sec, worldBAfterS: roll.worldBAt ? Math.round((roll.worldBAt - roll.mergedAt) / 1000) : null } };

  /* 3. crash: kill the service and let it start again */
  if (CRASH && !fails.some(f => /never took over/.test(f))) {
    const at = Date.now(); log('killing the service (crash / server repair)');
    if (svc.proc) svc.proc.kill('SIGKILL');
    settledAt = 0;
    while (true) {
      const s = await sample('crash');
      if (s.ck && s.world && Date.now() - at > 10000) { if (!settledAt) settledAt = s.at; if (calm(settledAt, 60000)) break; } else settledAt = 0;
      if (Date.now() - at > 20 * 60000) { fails.push('after a restart the burn check never came back within 20 min (' + s.ckWhy + ')'); break; }
      await sleep(2000);
    }
    const cCk = longestGap('ck', at, Date.now()), cW = longestGap('world', at, Date.now()), cUp = longestGap('up', at, Date.now());
    if (cUp.sec > 30) fails.push('after a restart, the server did not answer at all for ' + cUp.sec + ' s');
    log('crash: no burn check for ' + cCk.sec + ' s (' + (cCk.why || '-') + '), no world for ' + cW.sec + ' s');
    results.crash = { checkGapS: cCk.sec, worldGapS: cW.sec };
    if (cCk.sec > BUDGET_S) fails.push('after a restart, pages had no burn check for ' + cCk.sec + ' s (budget ' + BUDGET_S + ' s; ' + cCk.why + ')');
    if (cW.sec > 0) fails.push('after a restart, pages found no world for ' + cW.sec + ' s');
  }
  finish(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL rehearsal crashed: ' + (e && e.stack || e)); process.exit(1); });
