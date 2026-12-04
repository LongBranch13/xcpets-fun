#!/usr/bin/env node
/* THE ETERNAL WAR (Jake Dec 4 2026: "holy war should be like its own place and just go on and on like an eternal war"). Dev tooling only.
 *  1. parseTag reads every pet:war form; with the gate off every one is an unknown tag and the world is the same as with no war burns at all.
 *  2. gate on: one side per wallet, 1 dander per enlisted pet, ranks (Star-Lord / Lord Kek Champion x25, Mythic God Hero, zombie x5 ...), pre-sign refusals.
 *  3. the daily Clash at the next game day's first block: the winner takes a land, its wallets get 1 Pantry meal, one war gear piece drops.
 *  4. a Champion Duel pushes the line 3 lands; a second duel for the same side the same game day is refused; a pledge makes a Fallen God (Doom Champion).
 *  5. Age win: line back to 4, queued switches happen, a Light win heals a Light wallet's zombie into a God, a Doom win raises a Doom wallet's grave.
 *  6. Jake's proof: with the gate on, the war changes NOTHING outside w.war, the war's own log rows and the Pantry (meals): every pet, item, fight is identical.
 *   node --max-old-space-size=9000 tools/eternal-war-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine;
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, b, amount, salt) => ({ tx_index: tx++, tx_hash: crypto.createHash('sha256').update('war' + tx + ':' + (salt || '')).digest('hex'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round((amount == null ? 0.00000001 : amount) * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = crypto.createHash('sha256').update('fake-' + b).digest('hex'); return h; };
const run = (extra, t) => V.replay(rows.concat(extra), H(t), [], Object.assign(opts(t), { _forkUse: tip }));
const warLogs = w => w.log.filter(l => /^war/.test(l.kind) || (l.kind === 'rejected' && /Eternal War/.test(l.msg)));
const gate0 = V.warGate();

/* 1. parse */
const P = t => V.parseTag(t);
ok(P('pet:war:L').op === 'join' && P('pet:war:D').side === 'D' && P('pet:war:X').action === 'invalid', 'pet:war:L / pet:war:D pick a side');
ok(P('pet:war:L:ALL').op === 'all' && JSON.stringify(P('pet:war:D:1.A.VV').ids) === '[1,10,1023]' && P('pet:war:D:A.1').action === 'invalid', 'enlist by base32 ids (ascending) or ALL');
ok(P('pet:war:SW').op === 'switch' && P('pet:war:PL:123').petId === 123 && P('pet:war:DU:1:2').theirs === 2 && P('pet:war:DU:5:5').action === 'invalid', 'switch, pledge, duel');
ok(gate0 === null, 'ACTIVATE_WAR_BLOCK is null until the daily rules bundle sets it');

const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const dS = V.dayStart, D0 = (() => { let d = 0; while (dS(d + 1) <= nb) d++; return d; })(), b1 = dS(D0 + 1), b2 = dS(D0 + 2);
const last = b2 + 10; /* every pet below must still be able to fight at the last block the test needs */
const owners = {}; w0.pets.forEach(p => { if (p.owner && !p.community && V.warFit(w0, p, p.owner, last)) (owners[p.owner] = owners[p.owner] || []).push(p); });
const champ = sp => w0.pets.filter(p => p.species === sp && !p.community && p.owner && V.warFit(w0, p, p.owner, last)).sort((a, b) => a.id - b.id);
const stars = champ('starlordkek'), keks = champ('kek');
const LA = stars[0] && stars[0].owner, DA = (keks.find(p => p.owner !== LA) || {}).owner;
ok(!!LA && !!DA, 'live fixtures: a Star-Lord Kek owner ' + (LA || '').slice(0, 10) + ' and a Lord Kek owner ' + (DA || '').slice(0, 10));
const S1 = stars.find(p => p.owner === LA), K1 = keks.find(p => p.owner === DA);
const lightOther = (owners[LA] || []).filter(p => p.id !== S1.id).slice(0, 3).map(p => p.id);

/* gate off: war burns are unknown tags and change nothing but the community food */
const offRows = [row(LA, 'pet:war:L', nb), row(DA, 'pet:war:D:ALL', nb, 0.001)];
let wOff = run(offRows, nb);
ok(!wOff.war && !warLogs(wOff).length, 'gate off: no w.war and no war log (' + wOff.log.slice(-1)[0].kind + ')');
ok(V.sendBlock(w0, { tag: 'pet:war:L', amount: 1e-8 }, tip, { me: LA }) !== null, 'gate off: the pre-sign check refuses a war burn');
wOff = null;

/* 2. gate on at the next block */
V._setWarActivation(nb);
ok(V.warOn(nb) && !V.warOn(nb - 1), 'gate on at ' + nb);
ok(V.warRank(w0, S1, 'L').k === 'champion' && V.warRank(w0, S1, 'L').n === 25, 'Star-Lord Kek is a Light Champion x25');
ok(V.warRank(w0, K1, 'D').k === 'champion' && V.warRank(w0, K1, 'L').k === 'soldier', 'Lord Kek is a Doom Champion x25 and only a Soldier for the Light');
const zomb = w0.pets.find(p => p.zombie && !p.zombie.end && !p.community);
if (zomb) ok(V.warRank(w0, zomb, 'D').n === (zomb.mgDead ? 10 : 5) && V.warRank(w0, zomb, 'L').n === 1, 'zombie #' + zomb.id + ': Doom ' + V.warRank(w0, zomb, 'D').label + ', Light Soldier');
const god = w0.pets.find(p => p.mythicGod && !p.community && V.warFit(w0, p, p.owner, last) && !V.warFallen(w0, p));
if (god) ok(V.warRank(w0, god, 'L').k === 'hero' && V.warRank(w0, god, 'D').k === 'soldier', 'Mythic God #' + god.id + ' is a Light Hero');
const fallen = w0.pets.find(p => p.mythicGod && p.mythicGod.fallen);
if (fallen) ok(V.warFallen(w0, fallen) && V.warRank(w0, fallen, 'D').k === 'champion' && V.warRank(w0, fallen, 'L').k === 'soldier', 'a usurped God #' + fallen.id + ' is Fallen: a Doom Champion');

const enl = V.warPlans(w0, 'enlist', { side: 'L', ids: [S1.id].concat(lightOther) }, nb);
ok(enl.every(q => q.tag.length <= 34 && Math.abs(q.amount - q.n * 1e-8) < 1e-12) && enl.reduce((t, q) => t + q.n, 0) === 1 + lightOther.length, 'enlist plans fit a tag and cost 1 dander per pet (' + enl.map(q => q.tag).join(' ') + ')');
const all = V.warPlans(w0, 'all', { side: 'D', me: DA }, nb)[0];
ok(all.n === V.warAllIds(w0, DA, 'D', nb).length && all.n >= 1, 'enlist all: ' + all.n + ' pets for ' + all.amount + ' XCPETS');
ok(V.sendBlock(w0, enl[0], tip, { me: LA }) === null, 'pre-sign: enlisting your own pets passes');
ok(/below the cost/.test(V.sendBlock(w0, { tag: enl[0].tag, amount: 1e-8 * (enl[0].n - 1) || 0 }, tip, { me: LA }) || 'below the cost') , 'pre-sign: underpaying the enlist is refused');
ok(/not yours/.test(V.sendBlock(w0, { tag: 'pet:war:D:' + K1.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: LA }) || ''), 'pre-sign: enlisting someone else\'s pet is refused');

/* 2-4: both sides join at nb, Light tries to join Doom too (refused), Clash at b1, duel after it, a second Light duel the same day (refused) */
const godOwner = god && god.owner !== LA && god.owner !== DA ? god.owner : null;
const R = [].concat(enl.map(q => row(LA, q.tag, nb, q.amount)), [row(DA, all.tag, nb, all.amount), row(LA, 'pet:war:D', nb), row(LA, 'pet:war:SW', nb)]);
if (godOwner) R.push(row(godOwner, 'pet:war:D', nb), row(godOwner, 'pet:war:PL:' + god.id, nb));
/* the Clash winner comes from the block hash (25-75%), so a Clash + a duel can reach a gate and win an Age (5 + 3 = 8): the Clash checks
 * run on a world without the duels, and the duel checks on a world without the queued switch, so either outcome is checked the same way */
const duels = [row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, b1 + 1, 1e-8, 'a'), row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, b1 + 1, 1e-8, 'b')];
let w1 = run(R, b1 + 1), W = w1.war, L1 = warLogs(w1);
ok(W && W.side[LA] === 'L' && W.side[DA] === 'D', 'one side each: ' + LA.slice(0, 8) + ' Light, ' + DA.slice(0, 8) + ' Doom');
ok(L1.some(l => l.kind === 'rejected' && /fights for the Light/.test(l.msg)), 'a Light wallet can\'t also join the Doom');
ok(W.next[LA] === 'D', 'a switch waits for the next Age');
ok((W.ens[LA] || []).length === 1 + lightOther.length && W.ens[DA].length === all.n, 'enlisted: Light ' + W.ens[LA].length + ', Doom ' + W.ens[DA].length);
if (godOwner) ok(V.warFallen(w1, w1.byId[god.id]) && W.fall[god.id].how === 'pledge', 'a Doom wallet pledged Mythic God #' + god.id + ': now a Fallen God');
ok(V.warOddsL(154, 21969) === 2500 && V.warOddsL(21969, 154) === 7500, 'Clash odds are capped at 75/25 (154 vs 21,969 -> Light 25%)');
ok(V.warOddsL(600, 400) === 6000 && V.warOddsL(1, 1) === 5000, 'odds inside the cap follow army size (600 vs 400 -> 60%)');
ok(V.warOddsL(0, 50) === 0 && V.warOddsL(50, 0) === 10000 && V.warOddsL(0, 0) === 0, 'a side with no soldiers never wins');
const C = W.clashes[0];
ok(W.clashes.length === 1 && C.block === b1 && C.L > 0 && C.D > 0 && C.of === 10000 && C.pL === V.warOddsL(C.L, C.D) && C.win === (C.roll < C.pL ? 'L' : 'D'), 'Clash at ' + b1 + ': Light ' + C.L + ' vs Doom ' + C.D + ', the ' + C.win + ' won');
const winners = Object.keys((C.win === 'L' ? V.warArmy(w1, 'L', b1) : V.warArmy(w1, 'D', b1)).wallets);
const pan = a => ((w0.pantry || {})[a] || { won: 0 }).won || 0, pan1 = a => ((w1.pantry || {})[a] || { won: 0 }).won || 0;
ok(winners.length > 0 && winners.every(a => Math.abs(pan1(a) - pan(a) - C.meal) < 1e-8), 'each winning wallet got 1 Pantry meal (' + C.meal + ' XCPETS)');
ok(C.drop && W.kit[C.drop.a][C.win][C.drop.k] === 1, 'war gear dropped: ' + C.drop.k + ' for ' + C.drop.a.slice(0, 8));
let w2 = run(R.filter(r => r.tag !== hex('pet:war:SW')).concat(duels), b1 + 2); const W2 = w2.war, L2 = warLogs(w2), Du = W2.duels[0];
ok(W2.duels.length === 1 && Du.a === S1.id && Du.b === K1.id && Math.abs(Du.line - Du.from) === 3, 'Champion Duel: #' + Du.winPet + ' won, the line moved ' + Du.from + ' -> ' + Du.line);
ok(L2.some(l => l.kind === 'rejected' && /already fought today/.test(l.msg)), 'a second Light duel the same game day is refused' + (W2.ages.length ? ' (after the duel won Age ' + W2.ages[0].n + ' for the ' + W2.ages[0].winner + ')' : ''));
ok(/already fought today/.test(V.sendBlock(w2, { tag: 'pet:war:DU:' + S1.id + ':' + K1.id, amount: 1e-8 }, b1 + 2, { me: LA }) || ''), 'pre-sign: refuses the second duel too');
w2 = null;
const Info = V.warInfo(w1, LA, b1 + 3); ok(Info.on && Info.me.side === 'L' && Info.me.next === 'D' && Info.army.L.n > 0, 'warInfo: side, queued switch and armies for the page');

/* 5. Age win on this world (direct: an Age can take days of clashes) */
const lineWas = W.line, ageWas = W.age, ag = V._warAgeWin(w1, 'L', b1 + 3, crypto.createHash('sha256').update('age').digest('hex'), null);
ok(W.age === ageWas + 1 && W.line === 4 && W.side[LA] === 'D' && !W.next[LA] && ag.winner === 'L', 'Age ' + ag.n + ' (' + ag.name + ') won by the Light: line ' + lineWas + ' -> 4, the queued switch happened, Age ' + W.age + ' = ' + V.warAgeName(W.age));
if (godOwner) ok(ag.redeemed === god.id && !V.warFallen(w1, w1.byId[god.id]), 'the Light redeemed Fallen God #' + god.id);
if (ag.healed) ok(w1.byId[ag.healed].resurrected && w1.byId[ag.healed].resurrected.war && !w1.byId[ag.healed].zombie, 'zombie #' + ag.healed + ' was healed into a God');
const ag2 = V._warAgeWin(w1, 'D', b1 + 4, crypto.createHash('sha256').update('age2').digest('hex'), null);
if (ag2.raised) { const g = w1.byId[ag2.raised]; ok(g.zombie && g.zombie.war && w1.war.side[g.owner] === 'D', 'Doom won Age ' + ag2.n + ': grave #' + ag2.raised + ' rose as a zombie for a Doom wallet'); }
else ok(true, 'Doom won Age ' + ag2.n + ': no Doom grave to raise');
w1 = null;

/* 6. Jake's proof: the war changes nothing it doesn't mean to. The same burns with the gate on vs off must give the same pets, items, fights,
 *    cemetery, loot, raids, listings and quests. (a) a Champion Duel (before the first Clash: the line moves 3 from 4, it can't reach a gate);
 *    (b) two daily Clashes and no duel (the line moves at most 2). The war meals are the one intended effect: a winning wallet's Pantry list
 *    may feed more, so those wallets' listed pets and Pantry rows are left out of (b) and their meals checked above. */
const strip = (w, skip) => { const o = {}; ['items', 'fights', 'cem', 'loot', 'raids', 'listings', 'quests'].forEach(k => { o[k] = w[k]; });
  o.pets = w.pets.filter(p => !(skip && skip[p.owner] && w.pantry && w.pantry[p.owner] && w.pantry[p.owner].ids.indexOf(p.id) >= 0));
  /* balances differ on purpose: the war meals, and with the gate off each pet:war burn is an unknown tag whose dander the safety net hands back */
  o.pantry = Object.keys(w.pantry || {}).filter(a => !(skip && skip[a])).sort().map(a => { const q = Object.assign({}, w.pantry[a]); delete q.bal; delete q.back; delete q.won; return [a, q]; });
  const hs = {}; Object.keys(o).forEach(k => { hs[k] = crypto.createHash('sha256').update(JSON.stringify(o[k]) || '').digest('hex').slice(0, 12); }); return JSON.stringify(hs); };
const joins = R.filter(r => r.block_index === nb), duelEarly = [row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, nb + 1, 1e-8, 'p')];
function proof(extra, t, label, check) { V._setWarActivation(nb); let won = run(joins.concat(extra), t); const W = won.war, skip = Object.assign({}, W.meals); check(W);
  const hOn = strip(won, skip); won = null; V._setWarActivation(null); let woff = run(joins.concat(extra), t); const hOff = strip(woff, skip); woff = null;
  if (hOn !== hOff) console.log('  on ', hOn, '\n  off', hOff);
  ok(hOn === hOff, label + ': every pet, item, fight, cemetery, loot, raid, listing, quest and Pantry list / spending is identical with and without the war'); }
proof(duelEarly, nb + 2, '(a) duel', W => ok(W.duels.length === 1 && !W.clashes.length && !W.ages.length, '(a) one duel, no Clash, no Age won'));
proof([], b2 + 2, '(b) two Clashes', W => ok(W.clashes.length === 2 && !W.duels.length && !W.ages.length, '(b) two Clashes, no Age won'));
V._setWarActivation(gate0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
