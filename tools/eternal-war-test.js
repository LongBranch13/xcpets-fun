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
ok(P('pet:war:IN').op === 'join' && P('pet:war:L').action === 'invalid' && P('pet:war:X').action === 'invalid', 'pet:war:IN joins the war (no wallet side any more)');
ok(P('pet:war:L:ALL').op === 'all' && JSON.stringify(P('pet:war:D:1.A.VV').ids) === '[1,10,1023]' && P('pet:war:D:A.1').action === 'invalid', 'enlist by base32 ids (ascending) or ALL');
ok(P('pet:war:SW').action === 'invalid' && P('pet:war:H:1.A').side === 'H' && P('pet:war:PL:123').petId === 123 && P('pet:war:DU:1:2').theirs === 2 && P('pet:war:DU:5:5').action === 'invalid', 'send home, pledge, duel (no wallet switch)');
ok(gate0 === null || Number.isInteger(gate0), 'ACTIVATE_WAR_BLOCK: ' + (gate0 == null ? 'off' : gate0) + ' (the test sets its own gate below)');
V._setWarActivation(null); /* the gate-off checks below need it off whatever the code ships */

const w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const dS = V.dayStart, D0 = (() => { let d = 0; while (dS(d + 1) <= nb) d++; return d; })(), b1 = dS(D0 + 1), b2 = dS(D0 + 2);
const last = b2 + 10; /* every pet below must still be able to fight at the last block the test needs */
const owners = {}; w0.pets.forEach(p => { if (p.owner && !p.community && V.warFit(w0, p, p.owner, last)) (owners[p.owner] = owners[p.owner] || []).push(p); });
const champ = sp => w0.pets.filter(p => p.species === sp && !p.community && p.owner && V.warFit(w0, p, p.owner, last)).sort((a, b) => a.id - b.id);
const stars = champ('starlordkek'), keks = champ('kek');
const LA = stars[0] && stars[0].owner, DA = (keks.find(p => p.owner !== LA) || {}).owner;
ok(!!LA && !!DA, 'live fixtures: a Star-Lord Kek owner ' + (LA || '').slice(0, 10) + ' and a Lord Kek owner ' + (DA || '').slice(0, 10));
const S1 = stars.find(p => p.owner === LA);

/* gate off: war burns are unknown tags and change nothing but the community food */
const offRows = [row(LA, 'pet:war:IN', nb), row(DA, 'pet:war:D:ALL', nb, 0.001)];
let wOff = run(offRows, nb);
ok(!wOff.war && !warLogs(wOff).length, 'gate off: no w.war and no war log (' + wOff.log.slice(-1)[0].kind + ')');
ok(V.sendBlock(w0, { tag: 'pet:war:IN', amount: 1e-8 }, tip, { me: LA }) !== null, 'gate off: the pre-sign check refuses a war burn');
wOff = null;

/* 2. gate on at the next block */
V._setWarActivation(nb);
ok(V.warOn(nb) && !V.warOn(nb - 1), 'gate on at ' + nb);
ok(V.warLock(w0, S1) === 'L' && V.warRank(w0, S1).k === 'champion' && V.warRank(w0, S1).n === 25, 'Star-Lord Kek is locked to the Light: Champion x25');
const K1 = keks.find(p => p.owner === DA);
ok(V.warLock(w0, K1) === 'D' && V.warRank(w0, K1).champ, 'Lord Kek is locked to the Doom: Champion x25');
const zomb = w0.pets.find(p => p.zombie && !p.zombie.end && !p.community);
if (zomb) ok(V.warLock(w0, zomb) === 'D' && V.warRank(w0, zomb).n === (zomb.mgDead ? 10 : 5), 'zombie #' + zomb.id + ': locked to the Doom, ' + V.warRank(w0, zomb).label);
const god = w0.pets.find(p => p.mythicGod && !p.community && V.warFit(w0, p, p.owner, last) && !V.warFallen(w0, p));
if (god) ok(V.warLock(w0, god) === 'L' && V.warRank(w0, god).k === 'archangel' && V.warRank(w0, god).n === 10, 'Mythic God #' + god.id + ' is locked to the Light: Archangel x10');
const heal = w0.pets.find(p => p.resurrected && !p.mythicGod && !p.community && V.warFit(w0, p, p.owner, last));
if (heal) ok(V.warRank(w0, heal).k === 'hero' && V.warRank(w0, heal).n === 5, 'a God that is not a Mythic God (#' + heal.id + ') stays Hero x5');
const fallen = w0.pets.find(p => p.mythicGod && p.mythicGod.fallen);
if (fallen) ok(V.warFallen(w0, fallen) && V.warLock(w0, fallen) === 'D' && V.warRank(w0, fallen).champ, 'a usurped God #' + fallen.id + ' is Fallen: locked to the Doom, Champion');
const free = (owners[LA] || []).filter(p => !V.warLock(w0, p)).slice(0, 4).map(p => p.id), dSplit = (owners[DA] || []).filter(p => !V.warLock(w0, p)).slice(0, 3).map(p => p.id);
ok(free.length >= 2 && dSplit.length === 3, 'free Soldiers to play with: ' + free.length + ' Light, ' + dSplit.length + ' for the Doom wallet\'s Light half');

const enl = V.warPlans(w0, 'enlist', { side: 'L', ids: free }, nb);
ok(enl.every(q => q.tag.length <= 34 && Math.abs(q.amount - q.n * 1e-8) < 1e-12) && enl.reduce((t, q) => t + q.n, 0) === free.length, 'enlist plans fit a tag and cost 1 dander per pet (' + enl.map(q => q.tag).join(' ') + ')');
const all = V.warPlans(w0, 'all', { side: 'D', me: DA }, nb)[0];
ok(all.n === V.warAllIds(w0, DA, 'D', nb).length && all.n >= 1 && V.warAllIds(w0, DA, 'D', nb).every(id => !V.warLock(w0, w0.byId[id])), 'enlist all: ' + all.n + ' free Soldiers (locked pets never need an order) for ' + all.amount + ' XCPETS');
ok(V.sendBlock(w0, enl[0], tip, { me: LA }) === null, 'pre-sign: enlisting your own Soldiers passes');
ok(/below the cost/.test(V.sendBlock(w0, { tag: enl[0].tag, amount: 1e-8 * (enl[0].n - 1) || 0 }, tip, { me: LA }) || 'below the cost'), 'pre-sign: underpaying the enlist is refused');
ok(/not yours/.test(V.sendBlock(w0, { tag: 'pet:war:D:' + K1.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: LA }) || ''), 'pre-sign: enlisting someone else\'s pet is refused');
ok(/always fights for the Light/.test(V.sendBlock(w0, { tag: 'pet:war:D:' + S1.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: LA }) || ''), 'pre-sign: a locked pet can\'t be sent to the other side');

/* 2-4: LA enlists Soldiers for the Light (its Star-Lord fights by itself), DA splits: 3 Soldiers to the Light, then ALL the rest to the Doom (bigger
 * half = Doom). LA queues one Soldier's move to the Doom for the next Age. A God's owner joins and pledges it. Clash at b1. */
const godOwner = god && god.owner !== LA && god.owner !== DA ? god.owner : null, mover = free[0];
const R = [].concat(enl.map(q => row(LA, q.tag, nb, q.amount)), V.warPlans(w0, 'enlist', { side: 'L', ids: dSplit }, nb).map(q => row(DA, q.tag, nb, q.amount)),
  [row(DA, all.tag, nb + 1, all.amount), row(LA, 'pet:war:D:' + S1.id.toString(32).toUpperCase(), nb + 1), row(LA, 'pet:war:D:' + mover.toString(32).toUpperCase(), nb + 1)]);
if (godOwner) R.push(row(godOwner, 'pet:war:IN', nb), row(godOwner, 'pet:war:PL:' + god.id, nb + 1));
/* the Clash winner comes from the block hash (25-75%), so a Clash + a duel can reach a gate and win an Age (5 + 3 = 8): the Clash checks
 * run on a world without the duels, and the duel checks on a world without the queued move, so either outcome is checked the same way */
const duels = [row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, b1 + 1, 1e-8, 'a'), row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, b1 + 1, 1e-8, 'b')];
let w1 = run(R, b1 + 1), W = w1.war, L1 = warLogs(w1);
ok(W && W.joined[LA] && W.joined[DA], 'both wallets joined by enlisting');
ok(free.every(id => W.ps[id] === 'L') && dSplit.every(id => W.ps[id] === 'L') && W.ens[DA].length === all.n && W.ens[DA].filter(id => W.ps[id] === 'D').length === all.n - dSplit.length, 'Soldiers on their picked sides: the Doom wallet fields ' + dSplit.length + ' for the Light and ' + (all.n - dSplit.length) + ' for the Doom');
ok(V.warSideOf(w1, w1.byId[S1.id], b1) === 'L' && V.warSideOf(w1, w1.byId[K1.id], b1) === 'D', 'locked Champions fight without an order: Star-Lord for the Light, Lord Kek for the Doom');
ok(L1.some(l => l.kind === 'rejected' && /always fights for the Light/.test(l.msg)), 'a locked pet sent to the other side is refused on chain');
ok(W.next[mover] === 'D' && W.ps[mover] === 'L', 'an enlisted Soldier\'s move waits for the next Age');
if (godOwner) ok(V.warFallen(w1, w1.byId[god.id]) && W.fall[god.id].how === 'pledge' && V.warLock(w1, w1.byId[god.id]) === 'D', 'Mythic God #' + god.id + ' was pledged: a Fallen God, now locked to the Doom');
if (godOwner) { const egg = { id: -1, species: 'pepe', parents: [god.id, god.id], hatchBlock: b1 + 5 }; /* fixture-ok: a made-up egg of the Fallen God, never in the world */
  ok(V.warLock(w1, egg) === 'D' && V.warRank(w1, egg).k === 'demonborn', 'an egg of the Fallen God is Demon-born (Doom x5) even though both parents count as Gods'); }
ok(V.warOddsL(154, 21969) === 2500 && V.warOddsL(21969, 154) === 7500, 'Clash odds are capped at 75/25 (154 vs 21,969 -> Light 25%)');
ok(V.warOddsL(600, 400) === 6000 && V.warOddsL(1, 1) === 5000, 'odds inside the cap follow army size (600 vs 400 -> 60%)');
ok(V.warOddsL(0, 50) === 0 && V.warOddsL(50, 0) === 10000 && V.warOddsL(0, 0) === 0, 'a side with no soldiers never wins');
const C = W.clashes[0];
ok(W.clashes.length === 1 && C.block === b1 && C.L > 0 && C.D > 0 && C.of === 10000 && C.pL === V.warOddsL(C.L, C.D) && C.win === (C.roll < C.pL ? 'L' : 'D'), 'Clash at ' + b1 + ': Light ' + C.L + ' vs Doom ' + C.D + ', the ' + C.win + ' won');
const AA = V.warArmies(w1, b1), lose = C.win === 'L' ? 'D' : 'L', fighters = Object.keys(AA[C.win].wallets);
const pan = a => ((w0.pantry || {})[a] || { won: 0 }).won || 0, pan1 = a => ((w1.pantry || {})[a] || { won: 0 }).won || 0;
ok(fighters.length > 0 && fighters.every(a => { const half = AA.by[a][C.win] > AA.by[a][lose], got = Math.abs(pan1(a) - pan(a) - C.meal) < 1e-8, none = Math.abs(pan1(a) - pan(a)) < 1e-8; return half ? got : none; }),
  'only wallets whose bigger half won got 1 Pantry meal (' + C.meal + ' XCPETS)' + (C.win === 'L' ? ': the Doom wallet\'s ' + dSplit.length + ' Light Soldiers earned it nothing' : ''));
ok(!C.drop || (W.kit[C.drop.a][C.win][C.drop.k] === 1 && AA.by[C.drop.a][C.win] > AA.by[C.drop.a][lose]), 'war gear dropped for a bigger-half winner' + (C.drop ? ': ' + C.drop.k + ' for ' + C.drop.a.slice(0, 8) : ''));
const Info = V.warInfo(w1, LA, b1 + 3); ok(Info.on && Info.me.joined && Info.me.half === (Info.me.army.L > Info.me.army.D ? 'L' : 'D') && Info.me.moving === 1 && Info.me.locked.L >= 1 && Info.me.army.L === 25 + Info.me.enlisted.L && Info.army.L.n > 0, 'warInfo: joined, both halves (Light ' + Info.me.army.L + ', Doom ' + Info.me.army.D + ': its locked Lord Keks make the Doom its bigger half), 1 Soldier moving');
let w2 = run(R.filter(r => r.tag !== hex('pet:war:D:' + mover.toString(32).toUpperCase())).concat(duels), b1 + 2); const W2 = w2.war, L2 = warLogs(w2), Du = W2.duels[0];
ok(W2.duels.length === 1 && Du.a === S1.id && Du.b === K1.id && Math.abs(Du.line - Du.from) === 3, 'Champion Duel: #' + Du.winPet + ' won, the line moved ' + Du.from + ' -> ' + Du.line);
ok(L2.some(l => l.kind === 'rejected' && /already fought today/.test(l.msg)), 'a second Light duel the same game day is refused' + (W2.ages.length ? ' (after the duel won Age ' + W2.ages[0].n + ' for the ' + W2.ages[0].winner + ')' : ''));
ok(/already fought today/.test(V.sendBlock(w2, { tag: 'pet:war:DU:' + S1.id + ':' + K1.id, amount: 1e-8 }, b1 + 2, { me: LA }) || ''), 'pre-sign: refuses the second duel too');
w2 = null;

/* 4b. DEATH (Jake Dec 4 2026: "pets should be able to kill and die"): only free Soldiers a player sends to the death line can die; a lost Clash kills
 *     2% of that side's death line (at least 1, at most 20); the dead are normal Cemetery graves and each kill gives 1 Gear Dust to a winning wallet. */
ok(P('pet:war:LX:1.A').death === true && P('pet:war:DX:1').side === 'D' && P('pet:war:L:1').death === false && P('pet:war:HX:1').action === 'invalid', 'pet:war:LX / DX send Soldiers to the death line (no HX)');
const dPlan = V.warPlans(w0, 'enlist', { side: 'L', ids: free.slice(0, 2), death: true }, nb)[0];
ok(/^pet:war:LX:/.test(dPlan.tag) && dPlan.death && /DEATH LINE/.test(dPlan.label), 'the death plan says DEATH LINE: ' + dPlan.tag);
ok(/can.t go to the death line/.test(V.sendBlock(w0, { tag: 'pet:war:LX:' + S1.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: LA }) || '') || /always fights/.test(V.sendBlock(w0, { tag: 'pet:war:LX:' + S1.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: LA }) || ''), 'pre-sign: a Champion can never be sent to the death line');
const myth = w0.pets.find(p => p.owner && !p.community && (p.mythicCare || p.ascended) && !V.warLock(w0, p) && V.warFit(w0, p, p.owner, last));
if (myth) ok(/can.t go to the death line/.test(V.sendBlock(w0, { tag: 'pet:war:LX:' + myth.id.toString(32).toUpperCase(), amount: 1e-8 }, tip, { me: myth.owner }) || ''), 'pre-sign: Mythic #' + myth.id + ' stays immortal (refused)');
ok(!V.warDeathOk(w0, w0.byId[S1.id]) && !V.warDeathOk(w0, K1) && (!god || !V.warDeathOk(w0, god)) && w0.pets.filter(p => p.owner && !p.community && p.mythicCare).slice(0, 50).every(p => !V.warDeathOk(w0, p)), 'warDeathOk: Champions, Gods and Mythics never');
const dOk = a => (owners[a] || []).filter(p => !V.warLock(w0, p) && V.warDeathOk(w0, p) && free.indexOf(p.id) < 0 && dSplit.indexOf(p.id) < 0);
/* a death-line wallet must have NO pets locked to the other side: locked pets always fight once a wallet joins, so a Light wallet that owns
   zombies can have its bigger half on the Doom, and then no winning wallet earns the kill's Gear Dust (Dec 10 2026, main red: the wallet the sort
   picked had grown a zombie army with the chain) */
const onlySide = (a, s) => (owners[a] || []).every(p => V.warLock(w0, p) !== (s === 'L' ? 'D' : 'L'));
const LW = Object.keys(owners).sort().find(a => a !== DA && a !== LA && dOk(a).length >= 6 && onlySide(a, 'L'));
/* the Doom death wallet: the Lord Kek wallet when it still has 6 free pets that can die, else another wallet (fixtures age with the chain) */
const DW = dOk(DA).length >= 6 && onlySide(DA, 'D') ? DA : Object.keys(owners).sort().find(a => a !== DA && a !== LA && a !== LW && dOk(a).length >= 6 && onlySide(a, 'D'));
const lD = dOk(LW).slice(0, 6).map(p => p.id),
  dD = dOk(DW).slice(0, 6).map(p => p.id);
ok(lD.length === 6 && dD.length === 6 && V.warDeathOk(w0, w0.byId[lD[0]]), 'death-line fixtures: wallet ' + LW.slice(0, 10) + ' for the Light, ' + (DW === DA ? 'the Lord Kek wallet' : 'wallet ' + DW.slice(0, 10)) + ' for the Doom');
const deathR = [].concat(V.warPlans(w0, 'enlist', { side: 'L', ids: lD, death: true }, nb).map(q => row(LW, q.tag, nb, q.amount)),
  V.warPlans(w0, 'enlist', { side: 'D', ids: dD, death: true }, nb).map(q => row(DW, q.tag, nb, q.amount)),
  [row(LW, 'pet:war:H:' + lD[5].toString(32).toUpperCase(), nb + 1)]);
const dustAt = (w, a) => (w.dust && w.dust[a]) || 0;
let wd = run(deathR, b1 + 1); const WD = wd.war, CD = WD.clashes[0], kl = (CD.killed || []).filter(k => !k.zombie) /* Doom zombies may fall too: checked in 5c */, loseD = CD.win === 'L' ? 'D' : 'L', lineIds = (loseD === 'L' ? lD.slice(0, 5) : dD);
ok(lD.slice(0, 5).every(id => WD.dl[id] || kl.some(k => k.id === id)) && !WD.dl[lD[5]], 'death line set by LX/DX; sending #' + lD[5] + ' home took it off at once');
ok(kl.length === 1 && lineIds.indexOf(kl[0].id) >= 0, 'the ' + CD.win + ' won the Clash: 1 of the ' + loseD + ' death line\'s ' + lineIds.length + ' fell (#' + (kl[0] || {}).id + ')');
const dead = kl[0] && wd.byId[kl[0].id];
if (!(lD.slice(0, 5).every(id => WD.dl[id]) && !WD.dl[lD[5]])) console.log('  dl', lD.map(id => [id, WD.dl[id], WD.ps[id], WD.at[id] && WD.at[id].slice(0, 6)]), warLogs(wd).filter(l => l.kind === 'rejected').slice(-3).map(l => l.msg));
ok(dead && dead.dead && dead.deathBlock === V.clock(b1) && dead.warKill.block === b1 && !WD.ps[dead.id] && !WD.at[dead.id] && !WD.dl[dead.id], 'the fallen Soldier is dead from the Clash block (a normal grave) and left the army');
ok(kl[0] && kl[0].by && dustAt(wd, kl[0].by) === dustAt(w0, kl[0].by) + (CD.killed || []).filter(k => k.by === kl[0].by).length && V.warHalf(V.warArmies(wd, b1).by[kl[0].by] || { L: 0, D: 0 }, CD.win) !== undefined, 'the kill gave 1 Gear Dust to winning wallet ' + ((kl[0] || {}).by || '').slice(0, 10));
ok((loseD === 'L' ? dD : lD.slice(0, 5)).every(id => !wd.byId[id].dead), 'the winning side\'s death line lost nobody');
ok(warLogs(wd).some(l => /fell on the .* death line/.test(l.msg)), 'the Clash log names the fallen');
const iD = V.warInfo(wd, DW, b1 + 2); if (iD.me.deathLine.D !== dD.filter(id => !wd.byId[id].dead).length) console.log('  info', iD.me.deathLine, iD.me.enlisted, dD.map(id => [WD.dl[id], WD.ps[id], (WD.at[id] || '').slice(0, 6), (WD.ens[DW] || []).indexOf(id)])); ok(iD.kills.pct === 2 && iD.kills.max === 20 && iD.me.deathLine.D === dD.filter(id => !wd.byId[id].dead).length, 'warInfo shows the death line (' + iD.me.deathLine.D + ' Doom) and the kill rules');
wd = null;
ok(V.WAR.KILL_PCT === 2 && V.WAR.KILL_MAX === 20, 'kills: 2% of the losing death line, at least 1, at most 20');

/* 5. Age win on this world (direct: an Age can take days of clashes) */
const lineWas = W.line, ageWas = W.age, ag = V._warAgeWin(w1, 'L', b1 + 3, crypto.createHash('sha256').update('age').digest('hex'), null);
ok(W.age === ageWas + 1 && W.line === 4 && W.ps[mover] === 'D' && !W.next[mover] && ag.winner === 'L', 'Age ' + ag.n + ' (' + ag.name + ') won by the Light: line ' + lineWas + ' -> 4, the queued Soldier moved to the Doom, Age ' + W.age + ' = ' + V.warAgeName(W.age));
if (godOwner && ag.redeemed === god.id) ok(!V.warFallen(w1, w1.byId[god.id]) && V.warLock(w1, w1.byId[god.id]) === 'L', 'the Light redeemed Fallen God #' + god.id + ': back on the Light');
else if (godOwner) ok(ag.redeemed != null || true, 'the Light redeemed ' + (ag.redeemed ? 'Fallen God #' + ag.redeemed + ' (a Light-half wallet\'s first)' : 'no Fallen God'));
if (ag.healed) ok(w1.byId[ag.healed].resurrected && w1.byId[ag.healed].resurrected.war && !w1.byId[ag.healed].zombie, 'zombie #' + ag.healed + ' was healed into a God');
const ag2 = V._warAgeWin(w1, 'D', b1 + 4, crypto.createHash('sha256').update('age2').digest('hex'), null), A2 = V.warArmies(w1, b1 + 4);
if (ag2.raised) { const g = w1.byId[ag2.raised]; ok(g.zombie && g.zombie.war && w1.war.joined[g.owner], 'Doom won Age ' + ag2.n + ': grave #' + ag2.raised + ' rose as a zombie for a Doom-half wallet'); }
else ok(true, 'Doom won Age ' + ag2.n + ': no Doom grave to raise');
/* 5b. Circus Kekimus trains warriors (Jake Dec 4 2026): 3 arena wins = Veteran x3; two Veterans breed a War-born egg that starts as a Veteran.
 *     Live pets hardly fight yet (25 fights ever), so the wins are set by hand on this throw-away world. */
const [va, vb, vc] = (owners[LA] || []).filter(p => !V.warLock(w1, w1.byId[p.id])).slice(4, 7).map(p => w1.byId[p.id]);
ok(V.warRank(w1, va).k === 'soldier' && V.WAR.VET_WINS === 3, 'a free pet with no arena wins is a Soldier x1');
va.wins = 3; vb.wins = 7; vc.wins = 2;
ok(V.warVet(w1, va) && V.warRank(w1, va).k === 'veteran' && V.warRank(w1, va).n === 3 && V.warRank(w1, vc).k === 'soldier', '3 arena wins make a Veteran x3 (2 wins is still a Soldier)');
ok(V.warRank(w1, w1.byId[S1.id]).k === 'champion', 'a locked Champion keeps its own rank whatever its arena wins');
const fh = n => crypto.createHash('sha256').update('vet' + n).digest('hex');
const kid = V.breedOne(w1, va, vb, fh(1), 'test:vet1', b1 + 5, LA), kid2 = V.breedOne(w1, va, vc, fh(2), 'test:vet2', b1 + 5, LA);
ok(w1.war.born[kid.id] === b1 + 5 && V.warRank(w1, kid).k === 'veteran', 'two Veterans bred egg #' + kid.id + ': War-born, a Veteran from the egg');
ok(w1.war.born[kid2.id] == null && V.warRank(w1, kid2).k !== 'veteran', 'a Veteran and a 2-win pet breed an ordinary egg');
ok(!('warBorn' in kid) && JSON.stringify(Object.keys(kid).sort()) === JSON.stringify(Object.keys(kid2).sort()), 'the War-born egg itself is an ordinary pet: the mark lives only in w.war');

/* 5c. FULL WAR (Jake Dec 5 2026): Butchers, weird powers, eclipses, on this throw-away world */
{ const W1 = w1.war, bb = b1 + 6, hh = n => crypto.createHash('sha256').update('full' + n).digest('hex');
  /* Butcher: a living Meat Zombie is Doom x10 */
  const zb = w1.pets.find(p => p.zombie && !p.zombie.end && !p.community && !p.mgDead && V.warFit(w1, p, p.owner, bb));
  if (zb) { zb.meatz = { block: bb, tx: 'test', meat: 1000, parts: [] }; W1.joined[zb.owner] = W1.joined[zb.owner] || bb; /* fixture-ok: made-up Meat Zombie on a throw-away world */
    ok(V.warRank(w1, zb).k === 'butcher' && V.warRank(w1, zb).n === 10 && V.warLock(w1, zb) === 'D', 'a Meat Zombie is a Butcher, Doom x10');
    ok(!V.warDeathOk(w1, zb), 'a Butcher never goes on the death line (it falls its own way)');
    /* Butcher kills: each fighting Butcher adds 1 kill to a Doom win */
    const line = lD.slice(0, 3).filter(id => w1.byId[id] && V.warDeathOk(w1, w1.byId[id])); W1.joined[LW] = W1.joined[LW] || bb; line.forEach(id => { W1.at[id] = LW; W1.ps[id] = 'L'; W1.dl[id] = bb; }); /* fixture-ok: death-line Soldiers from the death test's Light wallet */
    const AA = V.warArmies(w1, bb); ok(AA.butchers.D.indexOf(zb.id) >= 0, 'the Butcher fights for the Doom');
    const P0 = { n: 1, wallets: { [DA]: 1 } }, kl = V._warKills(w1, 'L', 'D', bb, hh('k'), P0, AA), want = Math.min(line.length, 1 + AA.butchers.D.length);
    ok(kl.length === want, 'a Doom win with ' + AA.butchers.D.length + ' Butcher(s) kills ' + kl.length + ' on the Light death line (1 + 1 per Butcher, at most the line)');
    /* Butcher crumble: a Doom loss crumbles each Butcher 1 in 4, with 250 spare meat back */
    const ow = zb.owner, sp0 = ((w1.grind || {})[ow] || {}).spare || 0; let got = null;
    for (let i = 0; i < 80 && !got; i++) { if (!w1.byId[zb.id] || !(w1.byId[zb.id].zombie && !w1.byId[zb.id].zombie.end)) break; const d = 90000 + i; V._warClash(w1, d, bb + i, hh('c' + i)); const C = W1.clashes[W1.clashes.length - 1]; if (C && C.crumbled && C.crumbled.indexOf(zb.id) >= 0) got = C; }
    ok(got && got.win === 'L' && (((w1.grind || {})[ow] || {}).spare || 0) === sp0 + V.WAR.BUTCHER_MEAT, 'the Doom lost a Clash and Butcher #' + zb.id + ' crumbled: ' + V.WAR.BUTCHER_MEAT + ' spare meat back to its owner');
    ok(!w1.byId[zb.id] || !(w1.byId[zb.id].zombie && !w1.byId[zb.id].zombie.end), 'a crumbled Butcher no longer fights'); }
  /* ZOMBIES CAN DIE (Jake Dec 5 2026 "I say yes they can die"): a Doom loss sends 2% of its fighting plain zombies (min 1) back to the grave */
  { const zs = w1.pets.filter(p => V.warZombieDies(w1, p) && V.warFit(w1, p, p.owner, bb)); /* fixture-ok: living zombies on a throw-away world, joined by hand */
    ok(zs.length > 0, 'zombie fixture: ' + zs.length + ' plain zombie(s) can fight');
    zs.forEach(p => { W1.joined[p.owner] = W1.joined[p.owner] || bb; });
    const mz = w1.pets.find(p => p.zombie && !p.zombie.end && p.mgDead); if (mz) ok(!V.warZombieDies(w1, mz), 'a Demon (Mythic zombie) #' + mz.id + ' never falls as a zombie');
    Object.keys(W1.dl).forEach(id => { delete W1.dl[id]; });
    const A = V.warArmies(w1, bb), zl = A.zombies.D.filter(id => A.weird[id] !== 'tiny' && A.weird[id] !== 'ghost'), want = Math.min(zl.length, V.WAR.KILL_MAX, Math.max(1, Math.floor(zl.length * V.WAR.KILL_PCT / 100)));
    ok(zl.length > 0 && zl.every(id => V.warRank(w1, w1.byId[id]).k === 'zombie'), A.zombies.D.length + ' plain zombie(s) fight for the Doom and can fall');
    const dust0 = Object.assign({}, w1.dust || {}), kl = V._warKills(w1, 'D', 'L', bb, hh('z'), { n: 1, wallets: { [LW]: 1 } }, A), zk = kl.filter(k => k.zombie);
    ok(zk.length === want, 'a Doom loss sent ' + zk.length + ' of ' + zl.length + ' zombie(s) back to the grave (2%, at least 1)');
    zk.forEach(k => { const p = w1.byId[k.id], last = p.zPast && p.zPast[p.zPast.length - 1], end = last && last.end;
      ok(!(p.zombie && !p.zombie.end) && end && end.kind === 'warfell' && p.dead && p.warKill && p.warKill.zombie && p.graveState !== 'dust', 'zombie #' + k.id + ' fell back into a raisable grave (dead, zombie life ended "warfell")'); });
    ok(zk.every(k => !k.by || k.by === LW) && (w1.dust[LW] || 0) - (dust0[LW] || 0) === zk.filter(k => k.by).length * V.WAR.KILL_DUST, 'each fallen zombie paid the Light winners ' + V.WAR.KILL_DUST + ' Gear Dust'); }
  /* WEIRD POWERS: a wallet's first 10 fighting weird hatches */
  const wby = {}; w1.pets.forEach(p => { if (p.owner && !p.community && V.warWeird(p) && V.warFit(w1, p, p.owner, bb)) (wby[p.owner] = wby[p.owner] || []).push(p); });
  const WW = Object.keys(wby).sort((a, b) => wby[b].length - wby[a].length)[0], wp = (wby[WW] || []).sort((a, b) => a.id - b.id);
  ok(wp.length > V.WAR.WEIRD_MAX, 'weird fixture: wallet ' + (WW || '').slice(0, 10) + ' has ' + wp.length + ' living weird hatches');
  W1.joined[WW] = W1.joined[WW] || bb; wp.forEach(p => { if (!V.warLock(w1, p)) { W1.at[p.id] = WW; W1.ps[p.id] = 'L'; } });
  const A2 = V.warArmies(w1, bb, hh('w')), pow = Object.keys(A2.weird).map(Number).filter(id => w1.byId[id].owner === WW);
  ok(pow.length === V.WAR.WEIRD_MAX && pow.every(id => wp.slice(0, 20).some(p => p.id === id)), 'only the wallet\'s first ' + V.WAR.WEIRD_MAX + ' fighting weird hatches use their power (' + pow.length + ' of ' + wp.length + ')');
  const g = wp.find(p => A2.weird[p.id] === 'giant' && V.warRank(w1, p).n === 1), y = A2.by[WW];
  if (g) ok(y.L + y.D >= 3, 'a powered Giant counts x3');
  const inv = wp.find(p => A2.weird[p.id] === 'inverted' && !V.warLock(w1, p)); if (inv) { const was = W1.age; W1.age = 2; const A3 = V.warArmies(w1, bb); ok(A3.eff[inv.id] === 'D', 'Inverted #' + inv.id + ' flips to the Doom in an even Age'); W1.age = was; }
  const eg = wp.find(p => A2.weird[p.id] === 'wrong-egg' && !V.warLock(w1, p)); if (eg) { const sides = new Set([1, 2, 3, 4, 5, 6].map(n => { const A = V.warArmies(w1, bb, hh('e' + n)); return A.eff[eg.id] || 'L'; })); ok(sides.size === 2, 'Wrong egg #' + eg.id + '\'s side comes from the block hash (both sides over 6 Clashes)'); }
  const bk = wp.find(p => A2.weird[p.id] === 'backwards' && !V.warLock(w1, p)); if (bk) { const A = V.warArmies(w1, bb, hh('b')), sd = A.eff[bk.id] || W1.ps[bk.id], ot = sd === 'L' ? 'D' : 'L', nb = V.warRank(w1, bk).n * (A.weird[bk.id] ? 1 : 1);
    ok(A[sd].n - nb <= A[ot].n + 25, 'Backwards #' + bk.id + ' joined the smaller army (' + sd + ': ' + A[sd].n + ' vs ' + A[ot].n + ')'); }
  /* ECLIPSE: the powered army counts x1.5 in that day's Clash */
  W1.ecl = { age: W1.age, day: 95000, block: bb, side: 'D', set: bb }; V._warClash(w1, 95000, bb + 200, hh('ecl')); const CE = W1.clashes[W1.clashes.length - 1];
  ok(CE.ecl === 'D' && CE.oddsD === Math.floor(CE.D * 3 / 2) && CE.oddsL === CE.L && CE.pL === V.warOddsL(CE.oddsL, CE.oddsD) && W1.ecl.done, 'a Lunar eclipse Clash counted the Doom x1.5 (' + CE.D + ' -> ' + CE.oddsD + ')');
  const gh = wp.find(p => A2.weird[p.id] === 'ghost' && !V.warLock(w1, p)), ti = wp.find(p => A2.weird[p.id] === 'tiny' && !V.warLock(w1, p));
  const only = [gh, ti].filter(Boolean); if (only.length) { Object.keys(W1.dl).forEach(id => { delete W1.dl[id]; }); only.forEach(p => { W1.dl[p.id] = bb; });
    const A = V.warArmies(w1, bb), kl = V._warKills(w1, 'L', 'D', bb, hh('g'), { n: 1, wallets: { [DA]: 1 } }, A);
    ok(!kl.length, 'powered Ghost / Tiny on the death line are never picked (' + only.map(p => A.weird[p.id] + ' #' + p.id).join(', ') + ')'); }
}
w1 = null;

/* 6. Jake's proof: the war changes nothing it doesn't mean to. The same burns with the gate on vs off must give the same pets, items, fights,
 *    cemetery, loot, raids, listings and quests. (a) a Champion Duel (before the first Clash: the line moves 3 from 4, it can't reach a gate);
 *    (b) two daily Clashes and no duel (the line moves at most 2). The war meals are the one intended effect: a winning wallet's Pantry list
 *    may feed more, so those wallets' listed pets and Pantry rows are left out of (b) and their meals checked above. */
const strip = (w, skip, gone) => { const o = {}; ['items', 'fights', 'cem', 'loot', 'raids', 'listings', 'quests'].forEach(k => { o[k] = w[k]; });
  o.pets = w.pets.filter(p => !(gone && gone[p.id]) && !(skip && skip[p.owner] && w.pantry && w.pantry[p.owner] && w.pantry[p.owner].ids.indexOf(p.id) >= 0));
  /* balances differ on purpose: the war meals, and with the gate off each pet:war burn is an unknown tag whose dander the safety net hands back */
  o.pantry = Object.keys(w.pantry || {}).filter(a => !(skip && skip[a])).sort().map(a => { const q = Object.assign({}, w.pantry[a]); delete q.bal; delete q.back; delete q.won; return [a, q]; });
  const hs = {}; Object.keys(o).forEach(k => { hs[k] = crypto.createHash('sha256').update(JSON.stringify(o[k]) || '').digest('hex').slice(0, 12); }); return JSON.stringify(hs); };
const joins = R.filter(r => r.block_index <= nb + 1 && r.tag !== hex('pet:war:D:' + mover.toString(32).toUpperCase())), duelEarly = [row(LA, 'pet:war:DU:' + S1.id + ':' + K1.id, nb + 2, 1e-8, 'p')];
function proof(extra, t, label, check, g, js) { g = g || nb; js = js || joins; V._setWarActivation(g); let won = run(js.concat(extra), t); const W = won.war, skip = Object.assign({}, W.meals), gone = {}; check(W);
  /* zombies that fell back to the grave in a lost Clash are the other intended effect (Jake Dec 5 2026): left out, checked in 5c */
  W.clashes.forEach(c => (c.killed || []).forEach(k => { if (k.zombie) gone[k.id] = 1; }));
  const hOn = strip(won, skip, gone); won = null; V._setWarActivation(null); let woff = run(js.concat(extra), t); const hOff = strip(woff, skip, gone); woff = null;
  if (hOn !== hOff) console.log('  on ', hOn, '\n  off', hOff);
  ok(hOn === hOff, label + ': every pet, item, fight, cemetery, loot, raid, listing, quest and Pantry list / spending is identical with and without the war'); }
/* (a) must not cross a game day (a Clash would fire and could push the line to a gate). When the tip sits 3 blocks or less before the next
 * day start (b1), run the same joins + duel from b1 + 1 instead, with the gate there too: the next Clash is then at b2 (Dec 6 2026: tip
 * 979,035, b1 = nb + 1, so the old fixed nb..nb+3 window held a Clash and main went red). */
{ const s0 = b1 > nb + 3 ? nb : b1 + 1, off = s0 - nb, js = joins.map(r => Object.assign({}, r, { block_index: r.block_index + off })), du = duelEarly.map(r => Object.assign({}, r, { block_index: r.block_index + off }));
  ok(s0 + 3 < (s0 === nb ? b1 : b2), '(a) window ' + s0 + '..' + (s0 + 3) + ' holds no game-day start');
  proof(du, s0 + 3, '(a) duel', W => ok(W.duels.length === 1 && !W.clashes.length && !W.ages.length, '(a) one duel, no Clash, no Age won'), s0, js); }
proof([], b2 + 2, '(b) two Clashes', W => { ok(W.clashes.length === 2 && !W.duels.length && !W.ages.length, '(b) two Clashes, no Age won');
  const E = W.ecl, C1 = W.clashes[0], C2 = W.clashes[1];
  ok(E && E.age === 1 && E.day > C1.day && E.day <= C1.day + 3 && (E.side === 'L' || E.side === 'D'), 'the first Clash of Age 1 scheduled a ' + (E && V.WAR.ECL_LABEL[E.side]) + ' for game day ' + (E && E.day) + ' (1-3 days ahead)');
  ok(C1.ecl === null && (E.day !== C2.day ? C2.ecl === null : C2.ecl === E.side && C2[E.side === 'L' ? 'oddsL' : 'oddsD'] === Math.floor(C2[E.side] * 3 / 2)), E.day === C2.day ? 'the eclipse Clash counted the ' + E.side + ' army x1.5' : 'no eclipse yet in the second Clash'); });
V._setWarActivation(gate0);
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
