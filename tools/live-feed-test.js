#!/usr/bin/env node
/* Live place (Nov 28 2026, Jake: "under places there is a place called Live ... it supposed to show whats happening"): the page said
 * "0 events in the last 14 days". Pages paint from the published fast world, which has an empty log and only some of the pets, and the
 * Live list (js/v2-live.js events) reads the replay log, every pet and the full feed history. The world builder now works the list out
 * on the full world (tools/sync-server/split.js liveOf -> view/p/99902.json, summary.live) with the pets it names, and the page shows
 * that list plus whatever it read after that world (V2Live.list). The 📺 Big screen (js/v2-watch.js) uses the same list.
 * Same cause on My Pets: the replay log of the last 432 blocks is published too (view/p/99903.json, js/v2-view-log.js).
 *   node tools/live-feed-test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const ROOT = path.resolve(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const LR = require('./lib/load-rules'), S = require('./sync-server/split'), Live = require('../js/v2-live');
const c = LR.load(), V = c.V2Rules, s = LR.snap();
let w = LR.run(c, s, [], s.tip);

/* 1. the server step on a full world */
const pub = Live.forServer(w, V);
ok(pub.ev.length > 100, 'forServer: the full world has events (' + pub.ev.length + ')');
ok(pub.ev.every(e => e._srv && e.j === undefined), 'published events are marked and carry no sort scratch');
ok(pub.ids.length > 0 && pub.ev.every(e => Live.petsNamed(e).every(i => pub.ids.indexOf(i) >= 0)), 'every pet a row names is in the pet list (' + pub.ids.length + ')');
ok(pub.ev.every(e => !e.ids || e.ids.length <= 300), 'long id lists (packs, starvation) are cut to 300');

/* 2. a fast world: empty log, none of the pets. The old page worked the list out from it and got nothing. */
const fast = { _view: 1, tip: w.tip, log: [], pets: [], byId: {} };
ok(Live.events(fast, V).length === 0, 'the bug: events() on a fast world finds nothing');
const got = Live.list(fast, V, { pub: { tip: pub.tip, ev: JSON.parse(JSON.stringify(pub.ev)) } });
ok(got.length === pub.ev.length, 'list(): a fast world shows the published events (' + got.length + ')');
/* blocks the page read after the published world come from its own log */
const pet = w.pets.find(p => p && !p.dead && !p.released && !p.community);
const fast2 = { _view: 1, tip: w.tip + 1, log: [{ kind: 'feed', block: w.tip + 1, tx: 'newtx', petIds: [pet.id], msg: 'fed' }], pets: [pet], byId: { [pet.id]: pet } };
const got2 = Live.list(fast2, V, { pub: { tip: pub.tip, ev: JSON.parse(JSON.stringify(pub.ev)) } });
ok(got2.length === pub.ev.length + 1 && got2[0].tx === 'newtx' && got2[0].block === w.tip + 1, 'list(): a block read after the published world shows first');
const full = Live.list(w, V);
ok(full.length === pub.ev.length, 'list() on a full world is the full world\'s own list');

/* 2b. the newer places show up (they had no rows at all) */
{ const ps = w.pets.filter(p => p && !p.dead && !p.released && !p.community).slice(0, 3), [A, B, C] = ps, T = w.tip, gid = Object.keys(w.items)[0];
  const lw = { tip: T, pets: ps, byId: { [A.id]: A, [B.id]: B, [C.id]: C }, items: w.items, log: [
    { block: T, tx: 'l1', kind: 'loot', msg: 'Daily Loot day 7 (Gold Chest): a Golden Egg #' + A.id + ' (Rare Pepe)', prize: 'golden', chest: 'gold', streak: 7, petId: A.id },
    { block: T, tx: 'l2', kind: 'loot', msg: 'Daily Loot day 1: 3 free meals = 3 meals (9 XCPETS) into the Pantry', prize: 'meal3', streak: 1, petId: null },
    { block: T, tx: 'w1', kind: 'welcome', msg: 'Holder welcome gift: ...', eggs: [A.id, B.id, C.id], meals: 3 },
    { block: T, tx: 'g1', kind: 'grind', msg: 'Meat Grinder: ground 40 pets', petIds: new Array(40).fill(0).map((_, i) => 9e6 + i), meat: 120, spins: 0, newPets: [B.id], golden: true },
    { block: T, tx: 'd1', kind: 'dip', msg: '#' + A.id + ' took a dip', petId: A.id, dip: { cut: 72, left: 10 } },
    { block: T, tx: 't1', kind: 'throne', msg: 'SEAT BATTLE for Seat 3: #' + B.id + ' took the throne from #' + C.id + ', who is now a Fallen God', petId: B.id, seat: 3 },
    { block: T, tx: 'u1', kind: 'gearup', msg: 'Gear up', petIds: [A.id], petId: A.id, n: 2, gain: 3 },
    { block: T, tx: 's1', kind: 'smash', msg: 'Smashed', n: 4, dust: 40 },
    { block: T, tx: 'f1', kind: 'fuse', msg: 'Fused', n: 1, gid: gid, gids: [gid] }] };
  const E = Live.events(lw, V), txt = k => { const e = E.find(e => e.tx === k); return e ? e.t.map(x => typeof x === 'string' ? x : '#' + (x.pet != null ? x.pet : '?')).join('') : ''; };
  ok(/^A Daily Loot Gold Chest gave #\d+ \(a Golden Egg, day 7 of a streak\)$/.test(txt('l1')), 'Daily Loot egg row: ' + txt('l1'));
  ok(txt('l2') === 'A Daily Loot chest gave 3 free meals', 'Daily Loot meals row: ' + txt('l2'));
  ok(/welcome gift: 3 eggs and 3 meals\. Best egg: #\d+$/.test(txt('w1')), 'welcome gift row: ' + txt('w1'));
  ok(/^The Meat Grinder ground 40 pets into 120 meat and out popped a GOLDEN SAUSAGE: #\d+$/.test(txt('g1')), 'Meat Grinder row: ' + txt('g1'));
  ok(txt('d1') === '#' + A.id + ' cannonballed into Gooby\u2019s pool (breed cooldown cut by 72 blocks)', 'Pool Dip row: ' + txt('d1'));
  ok(txt('t1') === '#' + B.id + ' won a seat battle and took Seat 3 of the Pantheon from #' + C.id + ', now a Fallen God', 'seat battle row: ' + txt('t1'));
  ok(/geared up: 2 pieces \(\+3 per hit\)$/.test(txt('u1')) && /40 Gear Dust$/.test(txt('s1')) && /better piece: /.test(txt('f1')), 'Gear Forge rows: ' + [txt('u1'), txt('s1'), txt('f1')].join(' | '));
}

/* 3. rare hatches: the server has no renderer, so the line is a {rare} piece the page words with V2Render.rareInfo */
const ctx = { console, setTimeout, clearTimeout, setInterval() {}, Intl };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
ctx.V2Render = { rareInfo: p => p && p.art && p.art.rareHatch && p.art.rareHatch.kind === 'djpepe' ? { kind: 'djpepe', legend: true, name: 'DJ Pepe', label: 'Legend · DJ Pepe', banner: 'LEGEND!', icon: '🎧' } : null };
vm.runInContext(rd('js/v2-live.js'), ctx, { filename: 'js/v2-live.js' });
const rp = { id: 7, art: { rareHatch: { version: 1, kind: 'djpepe' } } };
ok(!!Live.rareMark(rp) && !Live.rareMark({ id: 8, art: {} }), 'rareMark: the server spots a rare hatch from the pet alone');
const ev = { block: 5, tx: 't', cat: 'birth', icon: '🌀', pet: 7, rare: { kind: 'djpepe', mark: 1 }, t: [{ pet: 7 }, { rare: 7 }], _srv: 1 };
const h = ctx.V2Live.hydrate(ev, { byId: { 7: rp } });
ok(h.t[1] === ' hatched from a Legend egg: DJ Pepe!' && h.icon === '🎧' && h.rare.banner === 'LEGEND!', 'hydrate: the page words a published rare row (' + JSON.stringify(h.t[1]) + ')');
ok(ctx.V2Live.hydrate({ block: 5, tx: 'u', cat: 'birth', t: [{ pet: 9 }, { rare: 9 }] }, { byId: {} }).t[1] === ' hatched from a rare egg!', 'hydrate: a rare pet the page lacks still gets a line');

/* 4. the pages use it */
const lv = rd('js/v2-live.js'), wt = rd('js/v2-watch.js'), sp = rd('js/v2-split.js');
ok(/EV = feedList\(w, V\);/.test(lv), 'Live page builds its rows with list()');
ok(/\(L\.list \|\| L\.events\)\(w, V\)/.test(wt), 'Big screen builds its queue with list()');
ok(/liveFeed: liveFeed/.test(sp) && /lastSummary\.live/.test(sp), 'v2-split.js reads summary.live and loads the file');
ok(/\\\/view\\\/p\\\/\\d\{5\}\\\.json\$/.test(rd('sw.js')), 'sw.js treats view/p/NNNNN.json as a world file (the Live list is one)');
ok(/parts\[3\] === 'p' && \/\^\\d\{5\}\\\.json\$\//.test(rd('tools/sync-server/server.js')), 'the running server already serves view/p/NNNNN.json (no service update needed)');

/* 4b. js/v2-view-log.js puts the published lines on a fast world, plus raw lines only for blocks after it */
const wLog432 = w.log.filter(l => l.block > s.tip - 432).length;
function viewLogRun(pack, rows) {
  const fw = { _view: 1, tip: s.tip, log: [] }, x = { console, setTimeout: (f) => f(), clearTimeout() {}, document: { readyState: 'complete' }, addEventListener() {} };
  x.window = x; x.V2BootSync = { base: () => 'http://srv' }; x.V2Mock = { world: () => fx.w }; const fx = { w: fw };
  x.V2Split = { rowsToLog: (list) => list.map(r => ({ block: r.block_index, kind: 'raw' })), recentLog: () => Promise.resolve(pack) };
  x.fetch = (u) => { x.asked = u; return Promise.resolve({ ok: true, json: () => Promise.resolve({ rows: { list: rows } }) }); };
  vm.createContext(x); vm.runInContext(rd('js/v2-view-log.js'), x);
  return new Promise(r => setTimeout(r, 30)).then(() => ({ w: fw, asked: x.asked, again: (nw) => { fx.w = nw; vm.runInContext('void 0', x); } }));
}
const vlP = viewLogRun({ v: 1, tip: s.tip, log: [{ block: s.tip - 3, kind: 'feed', petIds: [1] }] }, [{ block_index: s.tip - 1 }, { block_index: s.tip + 1 }]).then(r => {
  ok(r.w.log.length === 2 && r.w.log[0].kind === 'feed' && r.w.log[1].kind === 'raw' && r.w.log[1].block === s.tip + 1, 'view-log: published lines first, then raw lines only after that world (' + r.w.log.map(l => l.kind + '@' + l.block).join(', ') + ')');
  ok(/since=/.test(r.asked) && new URL(r.asked).searchParams.get('since') === String(s.tip), 'view-log asks the server only for blocks after the published lines (' + r.asked + ')');
  /* Dec 3 2026: and with dt, so the server leaves out the whole Spam City market list (~130 KB on the wire per page load) */
  ok(new URL(r.asked).searchParams.get('dt') === String(s.tip), 'view-log asks for the market changes since that block only (dt)');
});

/* 5. the real writer, end to end */
(async () => {
  await vlP;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'livefeed-'));
  try {
    await S.write(out, w, { tip: w.tip, rsig: 'rtest', ctx: c });
    const sm = JSON.parse(fs.readFileSync(path.join(out, 'summary.json'), 'utf8'));
    ok(sm.live === 'view/p/99902.json', 'summary.live names the Live file (' + sm.live + ')');
    const pk = JSON.parse(fs.readFileSync(path.join(out, 'p', '99902.json'), 'utf8'));
    ok(pk.v === 1 && pk.tip === s.tip && pk.ev.length === pub.ev.length, 'view/p/99902.json holds the events (' + pk.ev.length + ')');
    ok(pk.pets.length === pub.ids.length && pk.pets.every(p => typeof p.owner === 'string' && p.id != null), 'and every pet they name, with its owner (' + pk.pets.length + ')');
    ok(pk.pets.every(p => p._h == null || (pk.hashes && pk.hashes[p._h])), 'pet art hashes point into the file\'s own hash list');
    ok(!sm.shardSig || !sm.shardSig['99902'], 'the Live file is not counted as a pet shard');
    /* same cause on My Pets: the replay's own burn lines of the last 432 blocks */
    ok(sm.recentLog === 'view/p/99903.json', 'summary.recentLog names the recent burn lines (' + sm.recentLog + ')');
    const rl = JSON.parse(fs.readFileSync(path.join(out, 'p', '99903.json'), 'utf8'));
    ok(rl.v === 1 && rl.tip === s.tip && rl.log.length > 0 && rl.log.every(l => l.block > s.tip - 432 && l.block <= s.tip), 'view/p/99903.json: ' + rl.log.length + ' lines, all inside the last 432 blocks');
    ok(rl.log.some(l => l.kind === 'feed' && Array.isArray(l.petIds) && l.petIds.length) && rl.log.length === wLog432, 'they are the replay\'s own lines (feeds name their pets), every one of them');
  } catch (e) { ok(false, 'split.write ran: ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  w = null;
  try { fs.rmSync(out, { recursive: true, force: true }); } catch (e) {}
  console.log(`live-feed: ${n - fails} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})();
