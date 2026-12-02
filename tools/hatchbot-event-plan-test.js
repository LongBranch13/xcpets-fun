#!/usr/bin/env node
/* HatchBot never misses a kind of moment again (Dec 2 2026). No network, no replay, sends nothing.
 *   node tools/hatchbot-event-plan-test.js
 * Why: Pantheon seat battles (log kind 'throne') shipped Nov 26 2026 with no HatchBot post, and the first Mythic God (block 978,357) went
 * out as a one-liner on a logo banner, 5 hours late, folded among "new Mythic" posts. This test:
 *   1) fails when js/v2-rules.js writes a log kind that hatchbot/event-plan.js does not list (post it, or say why it stays quiet);
 *   2) checks every kind planned as an announce post really is handled by hatchbot/announce.js;
 *   3) runs the Pantheon posts on a made-up world: a new seat, the first seat, a God with no seat, a won / held / walkover seat battle;
 *      each has its own key, animation, TOP priority, no wallet address, and a seat already posted keeps its old key;
 *   4) checks TOP moments are never folded into the roundup, however busy the run, and a God is not also posted as "a new Mythic";
 *   5) checks an unplanned kind in the live log is reported (the run's warning). */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const fails = []; const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails.push(name); };
const PLAN = require('../hatchbot/event-plan.js'), A = require('../hatchbot/announce.js'), HB = require('./hatchbot-pantheon.js');
const rules = fs.readFileSync(path.join(ROOT, 'js/v2-rules.js'), 'utf8'), ann = fs.readFileSync(path.join(ROOT, 'hatchbot/announce.js'), 'utf8');

/* 1) every log kind the rules write has a plan */
const kinds = new Set();
for (const m of rules.matchAll(/\bL\(r, '([A-Za-z0-9_]+)'/g)) kinds.add(m[1]);
for (const m of rules.matchAll(/log\.push\(\{[^}]{0,240}?kind: '([A-Za-z0-9_]+)'/g)) kinds.add(m[1]);
for (const m of rules.matchAll(/\blog: '([a-z]+cold)'/g)) kinds.add(m[1]);           /* community pet hand-offs (COMMUNITY_HANDOFF .log) */
ok('found the rules\' log kinds (' + kinds.size + ')', kinds.size >= 60 && kinds.has('mgrise') && kinds.has('throne') && kinds.has('rabbitcold'));
const missing = [...kinds].filter(k => !PLAN.planOf(k));
ok('every log kind has a HatchBot plan' + (missing.length ? ' (missing: ' + missing.join(', ') + ')' : ''), missing.length === 0);
Object.entries(PLAN.PLAN).forEach(([k, v]) => { if (!v.post && !(v.quiet && v.quiet.length > 3)) ok(k + ': a quiet kind says why', false); });

/* 2) announce posts are really handled */
const COLD = (ann.match(/const COLD_POST = \{([\s\S]*?)\};/) || [])[1] || '';
Object.entries(PLAN.PLAN).filter(([, v]) => v.post === 'announce').forEach(([k, v]) => {
  const has = v.via === 'log' ? (ann.includes("x.kind === '" + k + "'") || new RegExp('\\b' + k + ':').test(COLD))
    : v.via === 'pantheon' ? /hatchbot-pantheon\.js'\)\)\.events\(w\)/.test(ann) && (k === 'mgrise' ? /kind !== 'mgrise'/.test(fs.readFileSync(path.join(__dirname, 'hatchbot-pantheon.js'), 'utf8')) : true)
    : v.via === 'motel' ? ann.includes("x.kind === 'breed'") : v.via === 'gifts' ? ann.includes("hatchbot-gifts.js')).messages(w)") : false;
  ok(k + ' is posted by announce.js (' + v.via + ')', has); });
const pan = fs.readFileSync(path.join(__dirname, 'hatchbot-pantheon.js'), 'utf8');
PLAN.BIG_TABLES.forEach(pre => ok('a post exists for ' + pre + '*', ann.includes("'" + pre) || pan.includes("'" + pre)));

/* 3) Pantheon posts on a made-up world */
const sp = s => ({ wojak: 'Wojak', pepe: 'Pepe', doge: 'Doge' })[s] || s;
const pet = (id, name, species, more) => Object.assign({ id, name, species, owner: 'bc1qexampleownershouldnotappearanywhere0000', stage: 5 }, more || {});
const byId = { 69000: pet(69000, 'Zotoheboo', 'wojak', { mythicGod: { seat: 1 } }), 500: pet(500, 'Kekzilla', 'pepe', { mythicGod: { seat: 2 } }), 777: pet(777, 'Dogelord', 'doge', { mythicGod: { seat: 0 } }), 175803: pet(175803, 'Puz', 'dodo') };
const seat1 = { n: 1, petId: 69000, name: 'Zotoheboo', species: 'wojak', block: 978357, tx: '8fb8c119', owner: 'bc1qexampleownershouldnotappearanywhere0000', eatenBy: 175803 };
const seat2 = { n: 2, petId: 500, name: 'Kekzilla', species: 'pepe', block: 979000, tx: 'aa22' };
const w = { byId, pets: Object.values(byId), log: [{ block: 979100, tx: 'ff00', kind: 'mgrise', petId: 777, seat: 0, msg: '#777 rose as a MYTHIC GOD with no seat' }],
  cem: { mg: { seats: [seat1, Object.assign({}, seat2, { petId: 777, won: 979200, wonTx: 'bb33', owner: 'x' })], battles: [
    { n: 1, seat: 2, challenger: 777, holder: 500, winner: 777, loser: 500, block: 979200, tx: 'bb33' },
    { n: 2, seat: 1, challenger: 500, holder: 69000, winner: 69000, loser: 500, block: 979300, tx: 'cc44' },
    { n: 3, seat: 1, challenger: 777, holder: 9999, winner: 777, loser: 9999, block: 979400, tx: 'dd55', walkover: true }] } } };
const titles = n => ['Keeper of the Genesis Block', 'Herald of Kek'][n - 1] || 'Seat ' + n;
const E = HB.events(w, { verse: s => ['Sing to me, Muse, of ' + s.name + ',', 'who sat at block ' + s.block + '.'], title: titles, species: sp, usurp: () => ['Now sing of the Usurper,', 'the new God.'], fall: () => ['the fall,'] });
const byKey = k => E.find(e => e.key.indexOf(k) === 0);
const s1 = byKey('pantheon-1-');
ok('seat 1 keeps its old key (never posts twice)', s1 && s1.key === 'pantheon-1-8fb8c119');
ok('the first seat is THE FIRST GOD, with its throne animation', s1 && /THE FIRST GOD HAS RISEN/.test(s1.text) && s1.art.kind === 'ascend' && s1.art.num === 'I' && s1.art.id === 69000);
ok('the seat post names pet, seat, title, Homer and the seat link', s1 && /Zotoheboo #69000 the Wojak/.test(s1.text) && /SEAT I of XXI: Keeper of the Genesis Block/.test(s1.text) && /Homer Pepe sings/.test(s1.text) && /pantheon\.html#seat-1/.test(s1.text));
ok('a seat won in a battle is posted as the battle, not as a rise', !byKey('pantheon-2-'));
const g0 = byKey('mgrise0-'); ok('a God with no seat gets a post', g0 && /EVERY THRONE IS TAKEN/.test(g0.text) && g0.art.kind === 'ascend');
const b1 = byKey('throne-1-'), b2 = byKey('throne-2-'), b3 = byKey('throne-3-');
ok('a won seat battle: the throne has fallen, Fallen God named, clash animation', b1 && /THE THRONE HAS FALLEN/.test(b1.text) && /KEKZILLA is now a FALLEN GOD/.test(b1.text) && b1.art.kind === 'clash' && b1.art.won === true && b1.art.ids.join() === '777,500');
ok('a held seat battle: the throne holds', b2 && /THE THRONE HOLDS/.test(b2.text) && b2.art.won === false);
ok('a walkover: free throne', b3 && /FREE THRONE/.test(b3.text));
ok('no Pantheon post shows a wallet address or the word wallet', E.length === 5 && E.every(e => !/bc1|wallet/i.test(e.text) && e.text.length <= 1000));
/* through collect(): TOP priority, only new ones */
const V = { speciesLabel: sp, petSpeciesLabel: p => sp(p.species) };
let col = []; try { col = A.collect(V, Object.assign({ tip: 979400 }, w), 979400, 978300); } catch (e) { console.log('collect threw: ' + e.message); }
const pc = col.filter(e => /^(pantheon|throne|mgrise0)-/.test(e.key));
ok('collect() posts every Pantheon moment at TOP priority', pc.length === 5 && pc.every(e => e.prio === A.TOP && e.art));
ok('collect() leaves out Pantheon moments from before the last run', A.collect(V, Object.assign({ tip: 979400 }, w), 979400, 979350).filter(e => /^(pantheon|throne|mgrise0)-/.test(e.key)).map(e => e.key).join() === 'throne-3-dd55');

/* 4) never folded into the roundup; Gods are not "new Mythics" */
const many = Array.from({ length: 12 }, (_, i) => ({ key: 'mythic-' + i, at: 100 + i, prio: 5, text: 'm' + i })).concat([{ key: 'pantheon-3-x', at: 200, prio: A.TOP, text: 'god' }, { key: 'throne-9-y', at: 201, prio: A.TOP, text: 'battle' }]);
const picked = A.pickPosts(many, 300);
ok('TOP moments always get their own post in a busy run', picked.some(e => e.key === 'pantheon-3-x') && picked.some(e => e.key === 'throne-9-y'));
ok('the rest share one roundup', picked.filter(e => /^roundup-/.test(e.key)).length === 1 && picked.length <= A.MAX_POSTS + 2);
ok('a quiet run is untouched', A.pickPosts(many.slice(0, 3), 300).length === 3);
const st = { mythics: [1] }, wm = { tip: 5, pets: [pet(1, 'a', 'pepe'), pet(69000, 'Zotoheboo', 'wojak', { mythicGod: { seat: 1 } }), pet(2, 'b', 'pepe')], byId: {} };
wm.pets.forEach(p => { wm.byId[p.id] = p; });
const nm = A.newMythics(V, wm, st).map(e => e.key);
ok('a God back from its grave is not also "a new Mythic"', nm.join() === 'mythic-2');

const wE = { tip: 9, pets: [pet(1, 'a', 'pepe'), pet(3, 'old', 'pepe'), pet(4, 'new', 'pepe')], byId: {}, everMythic: { 1: 1, 3: 2, 4: 8 } };
wE.pets.forEach(p => { wE.byId[p.id] = p; });
ok('a Mythic that first hit Mythic before the last run is never "new" again (came back after leaving the list)', A.newMythics(V, wE, { mythics: [1] }, 5).map(e => e.key).join() === 'mythic-4');
const five = [280657, 280658, 280659, 280660, 280661]; const w5 = { byId: {} }; five.forEach(id => { w5.byId[id] = pet(id, 'P' + id, 'pepe'); });
const g5 = A.groupMythics(five.map(id => ({ key: 'mythic-' + id, at: 9, prio: 5, text: 't' })).concat([{ key: 'raise-x', at: 9, prio: 3, text: 'r' }]), w5, V, 978401);
ok('5 Mythics in one run are one post with a lineup, not 5 posts', g5.length === 2 && /5 NEW MYTHICS/.test(g5[1].text) && g5[1].art.kind === 'lineup' && g5[1].keys.length === 5);
ok('1 or 2 Mythics keep their own posts', A.groupMythics(five.slice(0, 2).map(id => ({ key: 'mythic-' + id, at: 9, prio: 5, text: 't' })), w5, V, 1).length === 2);

/* 5) the live-run warning */
const said = []; const log0 = console.log; console.log = s => said.push(String(s));
let odd; try { odd = A.unplanned({ log: [{ block: 10, kind: 'feed' }, { block: 11, kind: 'brandnewthing' }, { block: 3, kind: 'olderthing' }] }, 5, 20); } finally { console.log = log0; }
ok('an unplanned kind in the new blocks is reported on the run', odd.join() === 'brandnewthing' && said.some(s => /::warning::.*brandnewthing.*event-plan/.test(s)));

if (fails.length) { console.log('\n' + fails.length + ' failed'); process.exit(1); }
console.log('\nall passed');
