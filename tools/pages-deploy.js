#!/usr/bin/env node
/* Site deploy with its own version (Dec 14 2026, HatchBot: "burn feed 13 blocks behind", feed 980,046 while the feed branch was at 980,057).
 *
 * Why: actions/deploy-pages names every deploy after the commit (GITHUB_SHA) and reads the deploy's status back by that name. Since Dec 2 the
 * feed lives on the `feed` branch, so main's commit stays the same for days while pages.yml publishes a new feed every ~13 minutes: every
 * one of those deploys had the SAME name. On Dec 13 at 23:13 UTC GitHub stopped putting the new ones live, yet each run printed "Reported
 * success!" within 5 s, because the status it read was the old, finished deploy with that name. The site kept the 23:11 copy for 1 h+
 * while 5 deploys "succeeded". A step's env cannot replace GITHUB_SHA for the action (checked Dec 14), so this script makes the deploy
 * itself with the same API the action uses, named `<sha>-<run>-<attempt>` (or, if GitHub refuses that, the newest commit the deploy
 * carries: a feed commit or main's), and waits for THAT deploy's own status.
 *
 *   node tools/pages-deploy.js --artifact <id>          deploy the uploaded github-pages artifact; prints page_url / version to GITHUB_OUTPUT
 *   node tools/pages-deploy.js --verify-live <url>      wait until <url>/deployed.json names this run (the site really serves it)
 *
 * Needs (in a workflow with permissions pages: write, id-token: write): GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_RUN_ID,
 * GITHUB_RUN_ATTEMPT, ACTIONS_ID_TOKEN_REQUEST_URL / _TOKEN. Test: node tools/pages-deploy-test.js */
'use strict';
const fs = require('fs');
const API = () => process.env.GITHUB_API_URL || 'https://api.github.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* one name per deploy: a re-run of the same run gets its own too */
function buildVersion(env) {
  env = env || process.env;
  return [env.GITHUB_SHA, env.GITHUB_RUN_ID, env.GITHUB_RUN_ATTEMPT || '1'].filter(Boolean).join('-');
}
/* Names to try, best first (Dec 14 2026: GitHub answered HTTP 404 to `<sha>-<run>-<attempt>`, so Pages may want a real commit). Every deploy is
 * started by a new main commit OR a new feed commit (the feed branch is one fresh commit per feed), so the NEWER of the two is new for this
 * deploy; only a plain re-run repeats a name. use-feed leaves the feed commit at refs/remotes/origin/feed. */
function newestCommit(git) {
  git = git || (a => require('child_process').execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim());
  const main = process.env.GITHUB_SHA; let feed = null;
  try { const [sha, at] = git(['log', '-1', '--format=%H %ct', 'refs/remotes/origin/feed']).split(' '); const [, mainAt] = git(['log', '-1', '--format=%H %ct', main || 'HEAD']).split(' ');
    if (sha && +at > +mainAt) feed = sha; } catch (e) { }
  return feed || main;
}
function versions(git) { return Array.from(new Set([buildVersion(), newestCommit(git)].filter(Boolean))); }
const DONE = 'succeed';
const FINAL_FAIL = { deployment_failed: 1, deployment_content_failed: 1, deployment_cancelled: 1, deployment_lost: 1 };

async function idToken(io) {
  const u = process.env.ACTIONS_ID_TOKEN_REQUEST_URL, t = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!u || !t) throw new Error('no OIDC token (the job needs permissions id-token: write)');
  const r = await io.fetch(u, { headers: { Authorization: 'bearer ' + t, Accept: 'application/json' } });
  if (!r.ok) throw new Error('OIDC token: HTTP ' + r.status);
  const j = await r.json(); if (!j.value) throw new Error('OIDC token: empty answer'); return j.value;
}
function gh(io, path, opts) {
  const o = Object.assign({ headers: {} }, opts || {});
  o.headers = Object.assign({ Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json' }, o.headers);
  return io.fetch(/^https?:/.test(path) ? path : API() + path, o);
}

/* create the deploy and wait for its OWN status. Returns { version, id, page_url }. Throws on any failure (pages.yml then falls back). */
async function deploy(artifactId, io) {
  io = Object.assign({ fetch: globalThis.fetch, sleep, now: Date.now, log: console.log, timeoutMs: 10 * 60e3, everyMs: 5000 }, io || {});
  if (!artifactId) throw new Error('no artifact id (actions/upload-pages-artifact output artifact_id)');
  const repo = process.env.GITHUB_REPOSITORY, names = io.names || versions();
  const oidc = await idToken(io);
  /* Pages may want a real commit as the deploy's name: try our own name first, then the newest commit this deploy carries (see versions) */
  let version = null, body = null, lastErr = '';
  for (const v of names) {
    const r = await gh(io, '/repos/' + repo + '/pages/deployments', { method: 'POST', body: JSON.stringify({ artifact_id: Number(artifactId), pages_build_version: v, oidc_token: oidc }) });
    const b = await r.json().catch(() => ({}));
    if (r.ok) { version = v; body = b; break; }
    lastErr = 'HTTP ' + r.status + ' ' + (b.message || ''); io.log('create deployment as ' + v + ': ' + lastErr + ' ' + JSON.stringify(b).slice(0, 300));
    if (r.status !== 404 && r.status !== 422 && r.status !== 400) throw new Error('create deployment: HTTP ' + r.status + ' ' + (b.message || ''));
  }
  if (!version) throw new Error('create deployment: refused under every name (' + names.join(', ') + '), last ' + lastErr);
  const id = body.id || (body.status_url || '').split('/').pop();
  /* the status of THIS deploy: never fall back to the commit's name (that is what reported someone else's "success") */
  const statusUrl = body.status_url || (id && id !== version ? API() + '/repos/' + repo + '/pages/deployments/' + id : API() + '/repos/' + repo + '/pages/deployments/' + version);
  io.log('Created deployment ' + version + ' (id ' + id + ')');
  const t0 = io.now(); let last = '', notFound = 0;
  while (io.now() - t0 < io.timeoutMs) {
    await io.sleep(io.everyMs);
    const s = await gh(io, statusUrl);
    if (s.status === 404) { if (++notFound > 6) throw new Error('deployment ' + version + ' not found'); continue; }
    if (!s.ok) { io.log('status: HTTP ' + s.status + ', asking again'); continue; }
    const st = String((await s.json()).status || '');
    if (st !== last) { io.log('status: ' + st); last = st; }
    if (st === DONE) return { version, id, page_url: body.page_url || '' };
    if (FINAL_FAIL[st]) throw new Error('deployment ' + version + ': ' + st);
  }
  /* never leave a half-done deploy blocking the next one */
  try { await gh(io, API() + '/repos/' + repo + '/pages/deployments/' + id + '/cancel', { method: 'POST' }); } catch (e) { }
  throw new Error('deployment ' + version + ' did not finish in ' + Math.round(io.timeoutMs / 60e3) + ' min (last status ' + (last || 'none') + ')');
}

/* Did the site really change? deployed.json names the run that built it (pages.yml writes it). */
async function verifyLive(site, io) {
  io = Object.assign({ fetch: globalThis.fetch, sleep, now: Date.now, log: console.log, timeoutMs: 6 * 60e3, everyMs: 15000 }, io || {});
  const want = String(process.env.GITHUB_RUN_ID || ''), t0 = io.now(); let seen = null;
  while (true) {
    try { const r = await io.fetch(site.replace(/\/$/, '') + '/deployed.json?cb=' + io.now() + Math.random().toString(36).slice(2), { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); seen = j; if (String(j.run) === want) { io.log('The site serves this deploy (run ' + want + ', ' + j.at + ').'); return { ok: true, seen }; } } } catch (e) { }
    if (io.now() - t0 >= io.timeoutMs) break;
    await io.sleep(io.everyMs);
  }
  return { ok: false, seen };
}

function out(k, v) { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, k + '=' + v + '\n'); }
async function main(argv) {
  const ai = argv.indexOf('--artifact'), vi = argv.indexOf('--verify-live');
  if (ai >= 0) {
    const r = await deploy(argv[ai + 1]);
    out('page_url', r.page_url); out('version', r.version);
    return 0;
  }
  if (vi >= 0) {
    const r = await verifyLive(argv[vi + 1]);
    if (r.ok) return 0;
    console.log('::error::The deploy reported success but ' + argv[vi + 1] + ' still serves ' + (r.seen ? 'run ' + r.seen.run + ' from ' + r.seen.at : 'nothing readable') +
      ' (this run is ' + process.env.GITHUB_RUN_ID + '). Players see an old copy of the site and feed.');
    return 1;
  }
  console.log('usage: --artifact <id> | --verify-live <site url>'); return 2;
}
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.log('::error::' + (e && e.message || e)); process.exit(1); });
module.exports = { buildVersion, versions, newestCommit, deploy, verifyLive };
