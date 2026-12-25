#!/usr/bin/env node
/* Site deploy with its own version (Dec 14 2026). No network, deploys nothing.
 *   node tools/pages-deploy-test.js
 * The break (Dec 13 2026 23:13 UTC): main's commit stayed the same for days (the feed is on its own branch), every feed deploy was named
 * after that commit, GitHub stopped putting them live, and each run read the OLD deploy's "succeed" under the same name. The site kept the
 * 980,046 feed for 1 h+ while 5 deploys "succeeded".
 *  1) every run (and every re-run) gets its own deploy name; two runs on one commit never share one;
 *  2) the status read is THIS deploy's (its status_url), never the commit's name, and a failed / stuck deploy throws (pages.yml falls back);
 *  3) --verify-live passes only when deployed.json names this run, and fails (saying what the site serves) when an old copy stays;
 *  4) pages.yml deploys through the script first, keeps deploy-pages only as the fallback, and always checks the live site;
 *  5) world watch alerts (and re-runs the deploy) when the site's feed stays behind the feed branch, even with main unchanged. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const PD = require('./pages-deploy.js');
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

(async () => {
  Object.assign(process.env, { GITHUB_REPOSITORY: 'o/r', GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '777', GITHUB_RUN_ATTEMPT: '1', GITHUB_TOKEN: 't',
    ACTIONS_ID_TOKEN_REQUEST_URL: 'https://oidc.example/?x=1', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'rt', GITHUB_API_URL: 'https://api.example' });
  /* 1) names */
  const a = PD.buildVersion({ GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '1' }), b = PD.buildVersion({ GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '2', GITHUB_RUN_ATTEMPT: '1' });
  const c = PD.buildVersion({ GITHUB_SHA: 'abc123', GITHUB_RUN_ID: '1', GITHUB_RUN_ATTEMPT: '2' });
  ok('two runs on the same commit get different deploy names', a !== b);
  ok('a re-run of the same run gets its own name too', a !== c);
  ok('the name still starts with the commit (easy to read in the deploy list)', a.startsWith('abc123-'));

  /* 2) deploy: a fake GitHub where the commit's name answers "succeed" (the old deploy) but this deploy is still syncing, then succeeds */
  const mk = (seq, opts) => { const calls = []; let i = 0; opts = opts || {};
    return { calls, io: { sleep: async () => {}, now: (() => { let t = 0; return () => (t += 1000); })(), log: () => {}, timeoutMs: opts.timeoutMs || 60e3, everyMs: 1,
      fetch: async (u, o) => { calls.push({ u, o }); if (u.startsWith('https://oidc.example')) return res(200, { value: 'jwt' });
        if (o && o.method === 'POST' && /\/pages\/deployments$/.test(u)) { const body = JSON.parse(o.body); calls.created = body; return opts.createFail ? res(400, { message: 'bad' }) : res(200, { id: body.pages_build_version, status_url: 'https://api.example/repos/o/r/pages/deployments/' + body.pages_build_version, page_url: 'https://xcpets.fun/' }); }
        if (/\/cancel$/.test(u)) { calls.cancelled = true; return res(200, {}); }
        if (/\/pages\/deployments\/abc123$/.test(u)) return res(200, { status: 'succeed' }); /* the OLD deploy with the commit's name */
        return res(200, { status: seq[Math.min(i++, seq.length - 1)] }); } } }; };
  let f = mk(['deployment_in_progress', 'syncing_files', 'updating_pages', 'succeed']);
  const r = await PD.deploy('4242', f.io);
  ok('deploy posts the artifact id, its own name and the OIDC token', f.calls.created && f.calls.created.artifact_id === 4242 && f.calls.created.pages_build_version === 'abc123-777-1' && f.calls.created.oidc_token === 'jwt');
  ok('status is read from this deploy, never from the commit\'s name', f.calls.every(x => !/\/pages\/deployments\/abc123$/.test(x.u)));
  ok('waits through syncing until this deploy succeeds', r.version === 'abc123-777-1' && r.page_url === 'https://xcpets.fun/' && f.calls.filter(x => /abc123-777-1$/.test(x.u)).length === 4);
  f = mk(['syncing_files', 'deployment_failed']);
  let err = null; try { await PD.deploy('4242', f.io); } catch (e) { err = e; }
  ok('a failed deploy throws (pages.yml then falls back to deploy-pages)', err && /deployment_failed/.test(err.message));
  f = mk(['syncing_files'], { timeoutMs: 10e3 });
  err = null; try { await PD.deploy('4242', f.io); } catch (e) { err = e; }
  ok('a deploy stuck syncing throws after the time limit and is cancelled', err && /did not finish/.test(err.message) && f.calls.cancelled === true);
  /* Dec 14 2026 first live run: GitHub answered HTTP 404 to the made-up name -> try the newest real commit next */
  { const created = []; let i = 0; const io = Object.assign({}, mk(['succeed']).io, { names: ['abc123-777-1', 'feedsha9'] });
    io.fetch = async (u, o) => { if (u.startsWith('https://oidc.example')) return res(200, { value: 'jwt' });
      if (o && o.method === 'POST') { const v = JSON.parse(o.body).pages_build_version; created.push(v); return v === 'feedsha9' ? res(200, { id: v, status_url: 'https://api.example/repos/o/r/pages/deployments/feedsha9' }) : res(404, { message: 'Not Found' }); }
      return res(200, { status: /feedsha9$/.test(u) ? 'succeed' : 'deployment_failed' }); };
    const r2 = await PD.deploy('4242', io);
    ok('a refused name (HTTP 404) -> the next name is tried, and its own status read', r2.version === 'feedsha9' && created.join() === 'abc123-777-1,feedsha9'); }
  const fakeGit = (feedAt, mainAt) => a => a[a.length - 1] === 'refs/remotes/origin/feed' ? 'feedsha9 ' + feedAt : 'abc123 ' + mainAt;
  ok('newest commit: a feed deploy (feed newer than main) is named after the feed commit', PD.newestCommit(fakeGit(2000, 1000)) === 'feedsha9');
  ok('newest commit: a code deploy (main newer than the feed) is named after main\'s commit', PD.newestCommit(fakeGit(1000, 2000)) === 'abc123');
  ok('newest commit: no feed branch -> main\'s commit', PD.newestCommit(() => { throw new Error('no ref'); }) === 'abc123');
  ok('names: own name first, then the newest commit', PD.versions(fakeGit(2000, 1000)).join() === 'abc123-777-1,feedsha9');
  f = mk(['succeed'], { createFail: true });
  err = null; try { await PD.deploy('4242', f.io); } catch (e) { err = e; }
  ok('a refused create throws', err && /HTTP 400/.test(err.message));
  err = null; try { await PD.deploy('', mk(['succeed']).io); } catch (e) { err = e; }
  ok('no artifact id throws (never deploys nothing)', err && /artifact/.test(err.message));

  /* 3) the live check */
  const site = (runs) => { let i = 0; return { sleep: async () => {}, now: (() => { let t = 0; return () => (t += 20e3); })(), log: () => {}, timeoutMs: 6 * 60e3, everyMs: 15e3,
    fetch: async () => res(200, { sha: 'abc123', at: '2026-12-13T23:12:03Z', run: runs[Math.min(i++, runs.length - 1)] }) }; };
  let v = await PD.verifyLive('https://xcpets.fun', site(['49177177156', '49177177156', '777']));
  ok('live check passes once deployed.json names this run (CDN catching up)', v.ok === true);
  v = await PD.verifyLive('https://xcpets.fun', site(['49177177156']));
  ok('Dec 13: the site keeps the 23:11 copy -> live check fails and says which run it serves', v.ok === false && v.seen && v.seen.run === '49177177156');

  /* 4) the workflow */
  const y = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
  const i0 = y.indexOf('tools/pages-deploy.js --artifact'), i1 = y.indexOf('uses: actions/deploy-pages@v5'), iv = y.indexOf('tools/pages-deploy.js --verify-live');
  ok('pages.yml deploys through tools/pages-deploy.js with the uploaded artifact id', i0 > 0 && /steps\.upload\.outputs\.artifact_id/.test(y));
  ok('deploy-pages runs only when the script failed', i1 > i0 && /id: deploy1\s+if:[^\n]*steps\.deploy0\.outcome == 'failure'/.test(y));
  ok('every deploy checks the live site afterwards', iv > i1 && /permissions:[\s\S]*pages: write[\s\S]*id-token: write/.test(y));
  ok('deployed.json still names the run (what the live check reads)', /deployed\.json/.test(y) && /GITHUB_RUN_ID/.test(y));

  /* 5) where else: world watch saw nothing on Dec 13 (it compared commits only). It now compares the site's feed with the feed branch. */
  const WW = require('./worldwatch.js'), now = Date.parse('2026-12-14T00:30:00Z');
  ok('world watch: site at 980,046 from 23:12, feed branch at 980,057 -> "not taking new deploys"', /not taking new deploys/.test(WW.siteStale({ feedTip: 980057, siteTip: 980046, liveAt: '2026-12-13T23:12:03Z', now }) || ''));
  ok('world watch: a fresh deploy that is 1-2 blocks behind -> quiet', WW.siteStale({ feedTip: 980057, siteTip: 980055, liveAt: '2026-12-14T00:17:00Z', now }) === null);
  ok('world watch: feed ahead but the deploy is only 10 min old -> quiet (next deploy is on its way)', WW.siteStale({ feedTip: 980060, siteTip: 980055, liveAt: '2026-12-14T00:20:00Z', now }) === null);
  ok('world watch: a rules deploy held for its world -> quiet', WW.siteStale({ feedTip: 980057, siteTip: 980046, liveAt: '2026-12-13T23:12:03Z', held: true, now }) === null);
  ok('world watch: unreadable site or feed -> quiet (other checks say so)', WW.siteStale({ feedTip: null, siteTip: 980046, liveAt: '2026-12-13T23:12:03Z', now }) === null);

  if (fails.length) { console.log('\n' + fails.length + ' FAILED'); process.exit(1); }
  console.log('\nall passed');
})().catch(e => { console.log('FAIL crashed: ' + (e && e.stack || e)); process.exit(1); });
