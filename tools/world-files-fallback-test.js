#!/usr/bin/env node
/* Pets still load when the game server answers but its pet files do not arrive (Dec 21 2026, Jake's laptop sat on "The game server isn't
 * answering" all day while the server was fine). Runs the real js/v2-split.js prepare() with a fake network:
 *   - any failed file (summary, the wallet's page, a cut download) or a stale world loads the world copy, every file from the copy;
 *   - a wallet page that is really absent (404) is a wallet with no pets, not a failure;
 *   - when both fail, prepare() says which step failed and why, and never paints an empty wallet;
 *   - the copy's address is the one sw.js uses, and only the real game server falls back to it.
 *   node tools/world-files-fallback-test.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const R = path.join(__dirname, '..') + '/', split = require(R + 'tools/sync-server/split');
const NODE = 'https://node.xcpets.fun', SIG = 'r' + 'a'.repeat(32);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const COPY = /var COPY = '([^']+)'/.exec(fs.readFileSync(R + 'sw.js', 'utf8'))[1];
const nap = (f, ms) => setTimeout(f, Math.min(ms, 5)); // the page's waits, shortened
async function run(opt) {
  const base = opt.base || NODE, asked = [], store = { 'xcpets-v2-me': opt.me || 'carol' };
  const fetch = async url => {
    const u = String(url).replace(/\?.*$/, ''), host = u.startsWith(COPY) ? 'copy' : 'node', p = u.replace(COPY, '').replace(base, ''); asked.push(host + p);
    const how = opt[host] && opt[host](p); // undefined = answer normally
    if (how === 'net') throw new TypeError('Failed to fetch');
    if (how === 'abort') { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
    if (how === 'cut') return { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected end of JSON input'); } };
    if (typeof how === 'number') return { ok: false, status: how, json: async () => ({}) };
    let body = null;
    if (p === '/xp/v1/health') body = { tip: opt.tip || 100 };
    else if (/latest\.json$/.test(p)) body = { rsig: SIG, tip: 98, manifest: (host === 'copy' ? COPY : '') + '/xp/v1/world/w1/manifest.json' };
    else { const f = path.join(opt.dir, p.replace('/xp/v1/world/w1/', '')); if (fs.existsSync(f)) body = JSON.parse(fs.readFileSync(f, 'utf8')); }
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  };
  const win = { V2BootSync: { base: () => base, localOnly: () => false }, addEventListener() {}, dispatchEvent() {} };
  const ctx = { window: win, location: { search: '', href: 'https://xcpets.fun/play.html' }, localStorage: { getItem: k => store[k] || null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch, crypto: globalThis.crypto, TextEncoder, URLSearchParams, URL, AbortController, setTimeout: nap, clearTimeout, Promise, console,
    document: { scripts: [], getElementById: () => null, createElement: () => ({ style: {} }), body: { insertBefore() {} }, addEventListener() {} }, Event: function () {} };
  win.window = win; Object.assign(win, ctx); vm.createContext(ctx); ctx.self = win;
  /* the time limits must not fire in this fake network: only the waits between asks are shortened */
  ctx.AbortController = undefined;
  vm.runInContext(fs.readFileSync(R + 'js/v2-split.js', 'utf8').replace('var sigP = pageRsig();', 'var sigP = Promise.resolve(' + JSON.stringify(SIG) + ');'), ctx);
  const S = win.V2Split, view = await new Promise(res => S.prepare(res));
  return { view, why: S.why(), asked, S };
}
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wff-')), pets = [];
  for (let i = 1; i <= 5; i++) pets.push({ id: i, owner: 'carol', name: 'P' + i, species: 'pepe', tier: 0, stage: 1, care: i, dead: false, wins: 0, losses: 0, released: false });
  await split.write(path.join(dir, 'view'), { tip: 98, pets, items: {}, community: { burned: 1, leaderboard: [] }, log: [] }, { tip: 98, rsig: SIG });
  const own = p => /view\/own\//.test(p), sum = p => /summary\.json$/.test(p), five = r => !!r.view && r.view.pets.length === 5;
  const good = await run({ dir }); ok(five(good) && !good.asked.some(a => /^copy/.test(a)), 'all good: the server\'s world, the copy is not asked');
  ok(good.S.COPY === COPY, 'js/v2-split.js and sw.js name the same copy');
  for (const [name, node] of [['summary never arrives', p => sum(p) && 'net'], ['summary times out', p => sum(p) && 'abort'], ['summary cut short', p => sum(p) && 'cut'], ['wallet page fails', p => own(p) && 503], ['server unreachable', () => 'net']]) {
    const r = await run({ dir, node: p => node(p) || undefined }); ok(five(r), name + ': pets come from the copy');
    ok(r.view && r.view._pages && r.view._pages.folder.startsWith(COPY), name + ': later pages come from the copy too');
  }
  const none = await run({ dir, me: 'dave' }); ok(none.view && none.view.pets.length === 0 && !none.asked.some(a => /^copy/.test(a)), 'a wallet with no pets (404) paints with none, no fallback');
  const both = await run({ dir, node: p => own(p) ? 'abort' : undefined, copy: () => 'net' });
  ok(both.view === null, 'both fail: no world, never an empty wallet'); ok(both.why && both.why.step === 'pets' && both.why.why === 'timeout' && both.why.copy === 'latest network', 'both fail: says why (' + JSON.stringify(both.why) + ')');
  const other = await run({ dir, base: 'http://127.0.0.1:9', node: p => sum(p) ? 'net' : undefined }); ok(other.view === null && !other.asked.some(a => /^copy/.test(a)), 'a test server never falls back to the live copy');
  console.log((fail ? 'FAIL' : 'PASS') + ' world-files-fallback: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
