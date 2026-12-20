#!/usr/bin/env node
/* token-keeps-test: TOKEN KEEPS ITS PET (Jake Dec 20 2026: "a pet should not be able to be given away without its token").
 * Living pets already move only with their token (TOKEN_ONLY). This covers the two Cemetery takeovers that handed a tokenized pet to another
 * wallet and left the token behind, behind ACTIVATE_TOKEN_KEEPS_BLOCK (null = off, replay unchanged):
 *   1. a tied grave: only the wallet holding its token can raise it (seance), and the zombie is theirs; a token sent while the pet lay dead
 *      brings the pet to its new holder when they raise it. Gate off: anyone raises it and the top giver takes it (old rule).
 *   2. a won hunt on a zombie whose token is tied lays it to rest with its owner instead of capturing it. Gate off: captured (old rule).
 * Story on snapshot 972901 with synthetic burns and token events (nothing signed or sent).   node tools/token-keeps-test.js */
'use strict';
const crypto = require('crypto'), fs = require('fs'), vm = require('vm');
const L = require('./lib/load-rules');
const S = L.snap('snap-972901.json'); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const OW = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', SB = 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n';
const PET = 18846, R = 973450, D = 0.00000001, ON = 972905, GATE = 973000;
const b32 = n => n.toString(32).toUpperCase(), sha = s => crypto.createHash('sha256').update(s).digest('hex');
let q = 0, ci = 0; const h = s => sha('tk:' + s + ':' + (q++));
const cr = (a, to, b, fn) => ({ credit_index: 7e6 + (ci++), asset: a, address: to, quantity: 1, block_index: b, tx_index: 5e6 + ci, tx_hash: h('cr' + a + b), calling_function: fn || 'send' });
const c0 = L.load(), V0 = c0.V2Rules, TA = V0.randomDeed(Array.from(crypto.createHash('sha256').update('token-keeps:old').digest()).slice(0, 8));
const iss = (src, b, a) => ({ tx_index: 3e6 + (ci++), tx_hash: h('iss' + a), block_index: b, source: src, issuer: src, asset: a, quantity: 1, divisible: false, locked: true, description: V0.deedDesc(PET), status: 'valid' });
const dexOf = more => ({ issuances: [iss(OW, 973099, TA)], orders: [], matches: [], credits: [cr(TA, OW, 973099, 'issuance')].concat(more || []), destructions: [] });
const TIE = [L.row(973100, OW, D, V0.deedTag(PET, TA))];
const SEANCE_OW = L.row(R, OW, 10000, 'pet:seance:' + PET + ':' + b32(4428)), SEANCE_SB = L.row(R, SB, 10000, 'pet:seance:' + PET + ':' + b32(4133));
/* W(rows, tip, dex, gate): public Cemetery from ON, TOKEN KEEPS gate = gate */
function W(rows, tip, dex, gate) { const c = L.load(), V = c.V2Rules; V._setCemeteryActivation(ON); V._setCemeteryPublic(ON); V._setTokenKeepsActivation(gate);
  const H = Object.assign({}, c.XCPETS_BLOCK_HASHES, S.hashes); rows.forEach(r => { if (!H[r.block_index]) H[r.block_index] = L.fakeHash(r.block_index); });
  return { V, w: V.replay(S.rows.concat(rows), H, [], { tip, live: c.LiveEngine.RealCore, dex }) }; }

/* the gate */
ok(V0.tokenKeepsGate() === null && !V0.tokenKeepsOn(1e9), 'ACTIVATE_TOKEN_KEEPS_BLOCK is off (null) until the daily rules bundle sets it');
{ const { V } = W([], 972901, null, GATE); ok(!V.tokenKeepsOn(GATE - 1) && V.tokenKeepsOn(GATE), 'on from its exact block'); }

/* 0. setup: OW ties the token, the pet dies still OW's and still tied */
{ const { w } = W(TIE, R - 1, dexOf(), GATE); const p = w.byId[PET];
  ok(p.dead && p.owner === OW && p.deed === TA && w.deeds[TA].holder === OW, 'setup: #' + PET + ' died in OW\'s wallet, tied to ' + TA); }

/* 1a. another wallet raises the tied grave */
{ let { w } = W(TIE.concat([SEANCE_SB]), R + 2, dexOf(), null); let p = w.byId[PET];
  ok(p.zombie && p.owner === SB && p.deed == null && p.keepsake === TA && w.deeds[TA].holder === OW, 'gate off (old rule): SB raises OW\'s tied grave, takes the pet, the token stays behind untied');
  ({ w } = W(TIE.concat([SEANCE_SB]), R + 2, dexOf(), GATE)); p = w.byId[PET];
  ok(!p.zombie && p.dead && p.owner === OW && p.deed === TA, 'gate on: SB cannot raise OW\'s tied grave; the pet stays OW\'s and tied');
  ok(w.log.some(e => e.block === R && e.kind === 'rejected' && e.msg.indexOf(V0.TOKEN_KEEPS_WHY) >= 0), 'gate on: SB\'s seance is refused with "' + V0.TOKEN_KEEPS_WHY + '"');
  ok(V0 && w.byId[4133] && w.byId[4133].owner === SB && !w.byId[4133].dead, 'gate on: the refused seance used nothing (SB\'s offered pet #4133 is still SB\'s)'); }
/* 1b. the holder raises it */
{ const { w } = W(TIE.concat([SEANCE_OW]), R + 2, dexOf(), GATE); const p = w.byId[PET];
  ok(p.zombie && p.owner === OW && p.keepsake === TA && w.deeds[TA].holder === OW, 'gate on: OW (owner and token holder) raises it as before; zombie and old token both in OW\'s wallet'); }
/* 1c. the token is sent while the pet lies dead: the pet follows its token when its new holder raises it */
{ const more = [cr(TA, SB, R - 3)];
  let { w } = W(TIE, R - 1, dexOf(more), GATE); let p = w.byId[PET];
  ok(p.dead && p.owner === OW && w.deeds[TA].holder === SB, 'token sent to SB while the pet lies dead: the grave stays OW\'s for now');
  ({ w } = W(TIE.concat([SEANCE_OW]), R + 2, dexOf(more), GATE)); p = w.byId[PET];
  ok(!p.zombie && p.owner === OW && p.deed === TA, 'gate on: OW no longer holds the token, so OW cannot raise it');
  ({ w } = W(TIE.concat([SEANCE_SB]), R + 2, dexOf(more), GATE)); p = w.byId[PET];
  ok(p.zombie && p.owner === SB && p.zombie.by === SB && w.deeds[TA].holder === SB, 'gate on: SB (the token holder) raises it and gets the pet: it went with its token');
  ({ w } = W(TIE.concat([SEANCE_OW]), R + 2, dexOf(more), null)); p = w.byId[PET];
  ok(p.zombie && p.owner === OW && w.deeds[TA].holder === SB, 'gate off (old rule): OW raises it and keeps it while SB holds the token'); }
/* 1d. the pre-sign check refuses it too (same rule, same words) */
{ const { V, w } = W(TIE, R - 1, dexOf(), GATE);
  const why = V.sendBlock(w, { tag: 'pet:seance:' + PET + ':' + b32(4133), amount: 10000 }, R - 1, { me: SB }) || '';
  ok(why.indexOf(V0.TOKEN_KEEPS_WHY) >= 0, 'pre-sign check refuses SB\'s seance on the tied grave: ' + why);
  ok(V.cemGraveWhy(w, w.byId[PET], OW, R) === null, 'pre-sign check lets the holder raise it'); }

/* 2. a hunt on a tied zombie (unit, like hunt-rules-test) */
{ const c = L.load(); vm.runInContext(fs.readFileSync('js/v2-rules.js', 'utf8').replace('cemHuntPlan: cemHuntPlan,', 'testHandle: handle, cemHuntPlan: cemHuntPlan,'), c);
  const V = c.V2Rules, HB = R + 432, G = HB, keys = ['vigor', 'spark', 'grit', 'zoom', 'luck'];
  V._setCemeteryActivation(ON); V._setCemeteryPublic(ON); V._setHuntRulesActivation(G);
  const base = L.run(c, S, [SEANCE_SB], HB), clone = o => JSON.parse(JSON.stringify(o));
  const world = () => { const w = clone(base); w.byId = Object.fromEntries(w.pets.map(p => [p.id, p])); const a = w.byId[13], z = w.byId[PET];
    a.owner = OW; a.stage = 5; a.dead = false; a.released = null; a.neglected = false; a.fightDays = {};
    keys.forEach(k => { a.stats[k] = 500; z.stats[k] = 1; z.zombie.death[k] = 1; z.zDeath[k] = 1; }); z.zombie.keep = 1; z.zombie.bonus = {};
    z.deed = 'TOKEN'; w.deeds = w.deeds || {}; w.deeds.TOKEN = { holder: SB, petId: z.id }; return w; };
  const hunt = w => { const r = L.row(G, OW, 690, 'pet:fight:13:' + PET); w._b = G;
    return V.testHandle(w, r, V.parseTag('pet:fight:13:' + PET), 690, L.fakeHash(G), (r, kind, msg, extra) => { const e = Object.assign({ block: G, tx: r.tx_hash, kind, msg }, extra); w.log.push(e); return e; }); };
  ok(base.byId[PET].zombie && base.byId[PET].owner === SB, 'hunt setup: #' + PET + ' is SB\'s zombie');
  V._setTokenKeepsActivation(null); let w = world(); hunt(w); let H = w.cem.hunts.at(-1), z = w.byId[PET];
  ok(H.won && H.captured && z.owner === OW && !z.deed && z.keepsake === 'TOKEN', 'gate off (old rule): the hunter captures the tied zombie and its token stays behind');
  V._setTokenKeepsActivation(GATE); w = world(); const e = hunt(w); H = w.cem.hunts.at(-1); z = w.byId[PET];
  ok(H.won && !H.captured && !V.isZ(z) && z.graveState === 'hunted', 'gate on: a won hunt lays the tied zombie to rest, no capture');
  ok(z.owner === SB && z.deed === 'TOKEN' && w.deeds.TOKEN.holder === SB, 'gate on: the pet stays with its token holder, still tied');
  ok(H.spin === 1 && !!H.steal, 'gate on: the hunter still gets the win rewards (spin, 2% steal)');
  ok(/its pet token keeps it/.test(e.msg), 'gate on: the hunt line says why: ' + e.msg);
  ok(V.cemGraveWhy(w, z, SB, G + 432) === null && V.cemGraveWhy(w, z, OW, G + 432) === V.TOKEN_KEEPS_WHY, 'gate on: after the grudge days only the token holder can raise it again'); }

console.log('token-keeps-test: ' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
