#!/usr/bin/env node
/* HatchBot's Cloudflare KV budget (Nov 28 2026: Cloudflare emailed that the account used 50% of the free plan's daily KV limit,
 * 1,000 writes + deletes + lists and 100,000 reads a day, shared by everything on the account). No network, sends nothing.
 *   node tools/hatchbot-kv-budget-test.js
 * Runs the Worker's real 2-minute cron for a simulated day with KV only (the deploy's token can't make the D1 database) and counts
 * every KV call, then checks that KV failing (over the limit) breaks nothing: the cron, /bug, page error reports.
 * Before: 720 lists (/whosthat rounds) + 360 writes (server watch time) + ~144 writes (auto post look time) = over 1,000 a day. */
import { register } from 'node:module';
const fails = []; const ok = (name, cond, extra) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || extra == null ? '' : ' (' + extra + ')')); if (!cond) fails.push(name); };

/* The Worker imports JSON files that wrangler bundles (and memes.json / tokens.json that the deploy builds): load them as modules here. */
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(s, c, next) {
  if (/(memes|tokens)\\.json$/.test(s)) return { url: 'data:text/javascript,export default []', shortCircuit: true };
  return next(s, c);
}
export async function load(u, c, next) {
  if (u.endsWith('.json')) { const fs = await import('node:fs'); return { format: 'module', source: 'export default ' + fs.readFileSync(new URL(u), 'utf8'), shortCircuit: true }; }
  return next(u, c);
}`));

/* a counting KV namespace; fail=true behaves like Cloudflare over the daily limit (every call throws) */
function kvMock() {
  const m = new Map(), n = { read: 0, write: 0, del: 0, list: 0 }, K = { m, n, fail: false };
  const chk = () => { if (K.fail) throw new Error('KV GET failed: 429 Too Many Requests'); };
  K.get = async (k) => { n.read++; chk(); return m.has(k) ? m.get(k) : null; };
  K.put = async (k, v) => { n.write++; chk(); m.set(k, String(v)); };
  K.delete = async (k) => { n.del++; chk(); m.delete(k); };
  K.list = async (o) => { n.list++; chk(); return { keys: [...m.keys()].filter(k => !o || !o.prefix || k.startsWith(o.prefix)).map(name => ({ name })) }; };
  return K;
}
const capped = (K) => K.n.write + K.n.del + K.n.list;

/* fake clock + fake internet: the game server is healthy, the chain moves one block every 10 minutes, the feed follows it */
const T0 = Date.parse('2026-11-28T00:00:00Z'); let now = T0; const realNow = Date.now; Date.now = () => now;
const tip = () => 977900 + Math.floor((now - T0) / 600e3);
const tgCalls = [];
globalThis.fetch = async (url, opt) => {
  const u = String(url), j = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.includes('api.telegram.org')) { tgCalls.push(u.replace(/bot[^/]+/, 'bot*')); return j({ ok: true, result: { message_id: 1 } }); }
  if (u.includes('/xp/v1/health')) return j({ tip: tip(), lastSnapshotTip: tip() - 2, loop: { stepSec: 2 } });
  if (u.includes('/blocks/tip/height')) return new Response(String(tip()));
  if (u.includes('/api/meta.json')) return j({ blockHeight: tip() - 1 });
  return new Response('not here', { status: 404 }); /* everything else (pets.json, the world): the auto posts' look fails and is skipped */
};

const W = (await import('../hatchbot/worker.js')).default;
const BUGS = kvMock(), HB = kvMock();
const env = { BUGS, HB_STATE: HB, TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '-100', HB_TEST_KEY: 'k' };
const cron = async () => { const jobs = []; await W.scheduled({}, env, { waitUntil: (p) => jobs.push(p) }); await Promise.all(jobs); };

/* one quiet day: 720 cron runs */
for (let i = 0; i < 720; i++, now += 120e3) await cron();
const used = capped(BUGS) + capped(HB), reads = BUGS.n.read + HB.n.read;
console.log('one day of cron, KV: ' + JSON.stringify({ BUGS: BUGS.n, HB_STATE: HB.n }));
ok('cron never lists KV (the /whosthat check reads one key)', BUGS.n.list + HB.n.list === 0, BUGS.n.list + HB.n.list);
ok('a quiet day costs under 50 writes/deletes/lists (free plan: 1,000)', used < 50, used);
ok('reads stay far under the 100,000 a day', reads < 5000, reads);

/* /whosthat round in KV: one key, revealed by the cron, then gone */
{ const g = { chat_id: '-100', pet_id: 1765, species: 'pepe', name: 'sabo', ends: now - 1000, started: now - 61000 };
  BUGS.m.set('rounds', JSON.stringify({ '-100': g })); tgCalls.length = 0;
  await cron();
  ok('a finished /whosthat round is revealed and cleared', !BUGS.m.has('rounds') && tgCalls.length >= 1); }

/* the server watch writes only when something real changes */
{ const before = HB.n.write + BUGS.n.write; now += 240e3; await cron(); now += 240e3; await cron();
  ok('healthy server watch: no write per check', HB.n.write + BUGS.n.write === before, HB.n.write + BUGS.n.write - before); }

/* /bug saves the report + the inbox marker for bugs-to-issues.js */
const selftest = (text) => W.fetch(new Request('https://hb.test/selftest', { method: 'POST', headers: { 'X-HB-Test': 'k', 'content-type': 'application/json' }, body: JSON.stringify({ text }) }), env, { waitUntil() {} }).then(r => r.json());
{ const r = await selftest('/bug the feed button stays grey');
  ok('/bug saves the report and sets the inbox marker', [...BUGS.m.keys()].some(k => k.startsWith('bug:')) && BUGS.m.has('inbox') && /got it/i.test(JSON.stringify(r.out)), JSON.stringify(r)); }

/* page error reports: capped per isolate */
{ const w0 = BUGS.n.write;
  for (let i = 0; i < 200; i++) await W.fetch(new Request('https://hb.test/e', { method: 'POST', body: JSON.stringify({ k: 'error', m: 'boom ' + i, f: '/js/x.js', l: i, p: '/play.html' }) }), env, { waitUntil(p) { return p; } });
  ok('200 different page errors in an hour write at most 20 keys', BUGS.n.write - w0 <= 20, BUGS.n.write - w0); }

/* KV over its limit: nothing breaks */
{ BUGS.fail = HB.fail = true; let threw = null;
  try { for (let i = 0; i < 10; i++, now += 120e3) await cron(); } catch (e) { threw = e; }
  ok('KV failing: the cron keeps running (server alerts still go out)', !threw, threw && threw.message);
  const r = await selftest('/bug pets missing after reload');
  ok('KV failing: /bug answers and asks to post in the chat', /couldn't save/.test(JSON.stringify(r.out)) && !r.err, JSON.stringify(r));
  const res = await W.fetch(new Request('https://hb.test/e', { method: 'POST', body: JSON.stringify({ k: 'error', m: 'late boom', f: '/js/y.js', l: 1, p: '/' }) }), env, { waitUntil() {} });
  ok('KV failing: page error reports still answer 204', res.status === 204);
  const r2 = await selftest('/pet 1765');
  ok('KV failing: other commands answer as usual', !r2.err, r2.err);
  BUGS.fail = HB.fail = false; }

Date.now = realNow;
console.log(fails.length ? '\n' + fails.length + ' failed' : '\nall passed');
process.exit(fails.length ? 1 : 0);
