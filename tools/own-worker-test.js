#!/usr/bin/env node
/* Own-pets worker (Dec 1 2026, big wallets "a constant issue"). node tools/own-worker-test.js
 * js/v2-own-worker.js builds a big wallet's remaining pets off the page. Jake: "none of the things we add can break or affect other
 * parts of the game ... just not accidently". So this runs the real worker and the page's own code (js/v2-split.js openList, the old
 * path) on the same published view files and checks:
 *  1. every pet the worker sends is field for field the pet the page builds itself (look, owner, worn gear, every field);
 *  2. every asked id arrives once, in the asked order, in pieces no bigger than the slice;
 *  3. a shard that cannot be downloaded comes back as 'missing' (the page then builds those ids itself), the rest still arrive;
 *  4. a page that does not hand the worker the rules files gets an 'error' (the page then falls back to its old batches).
 * The browser check on real wallets (G Money, Evan, smaller) is in the PR. Display only: nothing is signed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const split = require('./sync-server/split');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (c) pass++; else fail++; };
const RULES = ['js/pet-core.js', 'js/bonus-gear.js', 'js/v2-gear.js', 'js/v2-fit.js', 'js/v2-rules.js'];
const quiet = { log() {}, warn() {}, error() {}, info() {} };
function canon(v) { return JSON.stringify(v, function (k, x) { if (x && typeof x === 'object' && !Array.isArray(x)) { const o = {}; Object.keys(x).sort().forEach(kk => { o[kk] = x[kk]; }); return o; } return x; }); }
function store() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }
function baseCtx() {
  const ls = store();
  const c = { console: quiet, localStorage: ls, sessionStorage: ls, location: { search: '', hostname: 'xcpets.fun', href: 'https://xcpets.fun/play.html' }, navigator: { userAgent: 'node' },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, URLSearchParams, URL, TextEncoder, TextDecoder, Promise, Date, Math, JSON };
  c.document = { scripts: [], getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, getContext: () => null }), addEventListener() {}, body: null, documentElement: { style: {} } };
  c.addEventListener = () => {}; c.window = c; c.self = c;
  return vm.createContext(c);
}
function load(ctx, rel) { vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel }); }
/* a world with real looks: one wallet ('carol') spread over three 2,000-id shards, other owners mixed in, some dead, some wearing gear */
function makeWorld(PetCore) {
  const bh = ['00000000000000000001a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f7', '00000000000000000002f1e2d3c4b5a69788796a5b4c3d2e1f0a1b2c3d4e5f60'];
  const pets = [], items = {}, itemList = [];
  const ids = []; for (let i = 1; i <= 300; i++) ids.push(i); for (let i = 1900; i <= 2300; i++) ids.push(i); for (let i = 4000; i <= 4400; i++) ids.push(i);
  ids.forEach((id, k) => {
    const tx = 'ab' + String(id).padStart(62, '0'), h = bh[id % 2], art = PetCore.generate({ blockHash: h, petId: tx, blockHeight: 975000 + (id % 50) });
    const p = { id, owner: id % 9 === 0 ? 'bob' : id % 13 === 0 ? 'dave' : 'carol', name: 'P' + id, species: art.species, tier: art.tier, stage: 1 + (id % 4), care: id * 7 % 500,
      dead: id % 17 === 0, released: false, wins: id % 5, losses: id % 3, hatchTx: tx, hatchBlock: 975000 + (id % 50), stats: art.stats, capacity: 3, feedDays: { 1: 1 }, art };
    pets.push(p);
    if (id % 6 === 0) { const g = { id: 'g' + id, gid: id, slot: 'head', rarity: 'rare', on: id, owner: p.owner, name: 'Hat ' + id }; items[g.id] = g; itemList.push(g); }
  });
  return { tip: 978300, pets, items, itemList, community: { burned: 1, leaderboard: [] }, log: [] };
}
/* runs js/v2-own-worker.js in a worker-like sandbox: importScripts reads the repo, fetch reads the view folder */
function runWorker(view, msg, opt) {
  opt = opt || {};
  return new Promise((resolve) => {
    const ctx = baseCtx(), out = [];
    delete ctx.window; delete ctx.document; delete ctx.localStorage; delete ctx.sessionStorage;
    ctx.importScripts = function () { for (const u of arguments) { const s = String(u).split('?')[0]; const rel = s.startsWith('https://xcpets.fun/') ? s.slice('https://xcpets.fun/'.length) : 'js/' + s; load(ctx, rel); } };
    ctx.fetch = function (url) {
      const rel = String(url).replace('https://node.test/view/', '');
      if (opt.failShard && rel.indexOf(opt.failShard) >= 0) return Promise.reject(new Error('net'));
      const f = path.join(view, rel);
      if (!fs.existsSync(f)) return Promise.resolve({ ok: false, status: 404 });
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(f, 'utf8'))) });
    };
    ctx.AbortController = AbortController;
    ctx.postMessage = function (m) { out.push(JSON.parse(JSON.stringify(m))); if (m.cmd === 'done' || m.cmd === 'error') resolve(out); };
    load(ctx, 'js/v2-own-worker.js');
    ctx.onmessage({ data: msg });
  });
}
(async () => {
  const pc = baseCtx(); load(pc, 'js/pet-core.js');
  const world = makeWorld(pc.PetCore);
  const carol = world.pets.filter(p => p.owner === 'carol' && !p.dead).map(p => p.id); /* split.write lets go of world.pets */
  const view = fs.mkdtempSync(path.join(os.tmpdir(), 'ownworker-'));
  await split.write(view, world, { tip: world.tip, rsig: 'rtest', ctx: pc });
  const summary = JSON.parse(fs.readFileSync(path.join(view, 'summary.json'), 'utf8'));
  const ownersRows = JSON.parse(fs.readFileSync(path.join(view, 'owners.json'), 'utf8'));
  const shardNames = Object.keys(summary.shardSig || {}).sort();
  ok(shardNames.length === 3 && shardNames.every(nm => fs.existsSync(path.join(view, 'p', nm + '.json'))), 'the test world has 3 pet shards with digests');
  const raw0 = JSON.parse(fs.readFileSync(path.join(view, 'p', shardNames[0] + '.json'), 'utf8'));
  ok(raw0.v === 3 && Object.keys(raw0.pets).some(k => raw0.pets[k]._h != null), 'shards are the slim v3 kind (looks rebuilt from the block hash)');

  /* the old path: the page's own scripts, the page's own openList with the page's owner table */
  const page = baseCtx(); page.setTimeout = () => 0;
  RULES.concat(['js/v2-art.js', 'js/v2-split.js']).forEach(f => load(page, f));
  page.V2Split.adoptOwners(ownersRows);
  const ask = carol.slice(10).reverse(); /* newest first, the way a big wallet's page asks */
  const expect = {};
  shardNames.forEach(nm => { const j = JSON.parse(fs.readFileSync(path.join(view, 'p', nm + '.json'), 'utf8'));
    ask.forEach(id => { if (j.pets[String(id)]) expect[id] = page.V2Split.openList([JSON.parse(JSON.stringify(j.pets[String(id)]))], j.hashes)[0]; }); });
  ok(Object.keys(expect).length === ask.length, 'the page builds all ' + ask.length + ' asked pets the old way');

  const msg = { cmd: 'start', scripts: RULES.map(f => 'https://xcpets.fun/' + f + '?v=1'), ids: ask, folder: 'https://node.test/', owners: ownersRows,
    shardSig: summary.shardSig, keep: { on: false, rsig: 'rtest', me: 'carol' }, slice: 100 };
  const out = await runWorker(view, msg);
  const parts = out.filter(m => m.cmd === 'pets'), done = out[out.length - 1], got = [].concat.apply([], parts.map(m => m.pets));
  ok(done && done.cmd === 'done' && done.missing.length === 0 && done.sent === ask.length, 'the worker ends with done, ' + (done && done.sent) + ' sent, none missing');
  ok(parts.every(m => m.pets.length <= 100) && parts.length >= Math.ceil(ask.length / 100), 'pets arrive in pieces no bigger than the slice (' + parts.length + ' pieces)');
  const seen = new Set(got.map(p => p.id));
  ok(got.length === ask.length && seen.size === ask.length && ask.every(id => seen.has(id)), 'every asked id arrives exactly once');
  const shardOf = id => Math.floor(id / 2000);
  const order = []; ask.forEach(id => { if (order[order.length - 1] !== shardOf(id)) order.push(shardOf(id)); });
  const gotOrder = []; got.forEach(p => { if (gotOrder[gotOrder.length - 1] !== shardOf(p.id)) gotOrder.push(shardOf(p.id)); });
  ok(canon(order) === canon(gotOrder), 'shards arrive in the asked order (newest first), whichever download finishes first');
  let same = 0; const bad = [];
  got.forEach(p => { const e = JSON.parse(JSON.stringify(expect[p.id])); if (canon(e) === canon(p)) same++; else if (bad.length < 3) bad.push(p.id); });
  ok(same === ask.length, 'every pet from the worker equals the page-built pet field for field (' + same + ' of ' + ask.length + (bad.length ? ', first different ' + bad.join(',') : '') + ')');
  ok(got.every(p => p.owner === 'carol' && p.art && p.art.seed), 'owners and looks are filled in (owner name, art from the block hash)');
  const worn = got.filter(p => p.worn && p.worn.length);
  ok(worn.length > 0 && worn.every(p => canon(p.worn) === canon(JSON.parse(JSON.stringify(expect[p.id].worn)))), 'worn gear rides along unchanged (' + worn.length + ' pets wearing gear)');

  const out2 = await runWorker(view, msg, { failShard: 'p/00001.json' });
  const d2 = out2[out2.length - 1], got2 = [].concat.apply([], out2.filter(m => m.cmd === 'pets').map(m => m.pets));
  const inMid = ask.filter(id => shardOf(id) === 1);
  ok(d2.cmd === 'done' && canon(d2.missing.slice().sort((a, b) => a - b)) === canon(inMid.slice().sort((a, b) => a - b)) && got2.length === ask.length - inMid.length,
    'a shard that fails twice comes back as missing (' + d2.missing.length + ' ids, built by the page), the other ' + got2.length + ' still arrive');

  const out3 = await runWorker(view, Object.assign({}, msg, { scripts: msg.scripts.slice(1) }));
  ok(out3.length === 1 && out3[0].cmd === 'error', 'without every rules file the worker says error (the page falls back to its old batches)');

  /* the page side: the switch and the fallbacks are wired */
  const src = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8');
  ok(/q\('ownworker'\) !== '0'/.test(src), '?ownworker=0 turns the worker off');
  ok(/if \(!ownWork\(pg\)\) drain\(\)/.test(src), 'no worker (old browser, switch off, no id order) = the old page batches');
  fs.rmSync(view, { recursive: true, force: true });
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
