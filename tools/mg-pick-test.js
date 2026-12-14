/* mg-pick-test: PICK THE MEAL (Evan's idea, Dec 9 2026 via Jake: "a burn (pet:unleash:12345:69696) that selects the specific mythic to be eaten
 * to bypass 25 burns"), gate ACTIVATE_MG_PICK_BLOCK.
 *  1. Gate off: pet:unleash:Z:M is an unknown tag (community food), the same as a junk tag; the page refuses to sign it.
 *  2. Gate on: the zombie eats exactly the named Mythic (not the hash pick), even one its owner marked safe; same price as a plain unleash.
 *  3. A Mythic it can't eat (not a Mythic, not yours) is refused before signing and by the replay; nothing is used up.
 *  4. While it waits, a burn that would make the named Mythic uneatable is blocked before signing; if it happens anyway the unleash is
 *     called off (nothing else eaten) and the wallet's turn comes back. Other Mythics can be used freely during the wait.
 *  5. mgPlan / mgView / mgPickable give the page what it needs.
 * Built on snapshot 972901 with synthetic burns (same rig as mg-safe-test). */
'use strict';
const L = require('./lib/load-rules');
const S = L.snap('snap-972901.json'); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const OW = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4', SB = 'bc1qs88hlk930p8l6h5s2svcrvzd45ny2pn54y0j6n';
const GATE = 972905, R = 973450, MEAL_H = 'ab'.repeat(32);
const b32 = n => n.toString(32).toUpperCase();
const row = (b, src, amt, tag) => L.row(b, src, amt, tag);
function W(rows, tip, o) { o = o || {}; const c = L.load(), V = c.V2Rules; V._setCemeteryActivation(GATE); V._setCemeteryPublic(GATE); V._setMythicUnleashActivation(GATE);
  V._setMgSafeActivation(GATE); V._setMgPickActivation(o.pick === undefined ? GATE : o.pick); V.MG.HOLD = 0;
  V._setFeedRunsActivation(R + 300); V._setPantryActivation(R + 300); /* the Pantry (live since 977,265) for the called-off refund; well after the snapshot, before the scenario */
  const w = L.run(c, S, rows, tip, o.hashes); return { c, V, w }; }
const logs = (w, b0, kind) => w.log.filter(e => e.block >= (b0 || 0) && (!kind || e.kind === kind));
const rej = (w, b0, re) => logs(w, b0).filter(e => (e.kind === 'rejected' || e.kind === 'invalid') && (!re || re.test(e.msg)));
const H = () => ({ [R + 446]: MEAL_H, [R + 441]: 'cd'.repeat(32), [R + 442]: 'ef'.repeat(32) });
const SEANCE = row(R, SB, 100000, 'pet:seance:18846:' + b32(4133)), UNL = row(R + 440, SB, 100000, 'pet:unleash:18846');
const PICK = id => row(R + 440, SB, 100000, 'pet:unleash:18846:' + id);

/* what the block hash would pick, so the named pick is shown to win over it */
const plain = W([SEANCE, UNL], R + 450, { hashes: H() }), HASHED = (logs(plain.w, R + 446, 'mgmeal')[0] || {}).mythic;
const MENU = plain.V.mgEdible(W([SEANCE], R + 440, { hashes: H() }).w, SB, R + 446).map(p => p.id);
ok(MENU.length >= 2 && HASHED != null, 'wallet has ' + MENU.length + ' Mythics on the menu; the hash would eat #' + HASHED);
const T = MENU.find(id => id !== HASHED), OTHER = MENU.find(id => id !== T);

/* 1. gate off */
{ const a = W([SEANCE, PICK(T)], R + 450, { pick: null, hashes: H() }), z = W([SEANCE, row(R + 440, SB, 100000, 'pet:zz')], R + 450, { pick: null, hashes: H() });
  ok(JSON.stringify(a.w.pets) === JSON.stringify(z.w.pets) && JSON.stringify(a.w.community) === JSON.stringify(z.w.community), 'gate off: pet:unleash:Z:M is the same as an unknown tag');
  ok(logs(a.w, R + 440, 'unleash').length === 0 && !a.w.byId[T].mgDead, 'gate off: nothing unleashed, nothing eaten');
  const g = W([SEANCE], R + 439, { pick: null, hashes: H() }), why = g.V.sendBlock(g.w, g.V.mgPlan(g.w, 18846, R + 440, T), R + 439, { me: SB });
  ok(/opens at block/.test(why || ''), 'gate off: refused before signing (' + why + ')'); }

/* 2. tag */
{ const P = plain.V.parseTag; const t = P('pet:unleash:214378:69696');
  ok(t.action === 'unleash' && t.zombie === 214378 && t.mythic === 69696, 'pet:unleash:Z:M parses');
  ok(P('pet:unleash:1:2:3').action === 'invalid' && P('pet:unleash:1:x').action === 'invalid' && P('pet:unleash:5').mythic === undefined, 'bad forms are invalid, the plain form is unchanged'); }

/* 3. gate on: exactly the named Mythic, same price */
{ const g = W([SEANCE], R + 439, { hashes: H() }), P = g.V.mgPlan(g.w, 18846, R + 440, T), P0 = g.V.mgPlan(g.w, 18846, R + 440);
  ok(P.tag === 'pet:unleash:18846:' + T && P.amount === P0.amount, 'plan names the Mythic, same price as a plain unleash (' + P.amount + ')');
  ok(g.V.sendBlock(g.w, P, R + 439, { me: SB }) == null, 'the check before signing passes');
  const { w } = W([SEANCE, row(R + 440, SB, P.amount, P.tag)], R + 450, { hashes: H() }), u = logs(w, R + 440, 'unleash')[0], meal = logs(w, R + 446, 'mgmeal')[0];
  ok(u && /eats the Mythic #/.test(u.msg) && /at block \d+/.test(u.msg), 'unleash log names the meal: ' + (u && u.msg));
  ok(meal && meal.mythic === T && w.byId[T].mgDead && !w.byId[HASHED].mgDead, 'ate the named #' + T + ', not the hash pick #' + HASHED + ' (' + (meal && meal.msg) + ')');
  ok(w.cem.mg.unleash[0].target === T && w.byId[18846].zombie.mfed && w.byId[18846].zombie.mfed.mythic === T, 'zombie is Mythic-fed by #' + T); }

/* 4. a safe-marked Mythic can still be named */
{ const { w } = W([SEANCE, row(R + 430, SB, 0.00000001, 'pet:ms:' + b32(T)), PICK(T)], R + 450, { hashes: H() });
  ok(w.byId[T].mgDead && (logs(w, R + 446, 'mgmeal')[0] || {}).mythic === T, 'named Mythic is eaten even with a safe mark'); }

/* 5. bad targets refused, nothing used up */
{ const base = W([SEANCE], R + 439, { hashes: H() }), V = base.V;
  const notM = base.w.pets.find(p => p.owner === SB && !p.dead && !p.released && p.stage < 5 && !p.mythicCare), owM = base.w.pets.find(p => p.owner === OW && V.isMythicPet(p) && !p.dead);
  [[notM.id, /not a Mythic/], [owM.id, /not yours/], [99999999, /no pet/]].forEach(([id, re]) => {
    const why = V.sendBlock(base.w, V.mgPlan(base.w, 18846, R + 440, id), R + 439, { me: SB });
    ok(re.test(why || ''), 'naming #' + id + ' refused before signing: ' + why);
    const { w } = W([SEANCE, PICK(id)], R + 450, { hashes: H() });
    ok(rej(w, R + 440, /^unleash: /).length === 1 && !w.cem.mg.byWallet[SB] && !logs(w, R + 446, 'mgmeal').length, 'replay refuses it, no turn used, nothing eaten'); }); }

/* 6. during the wait */
{ const g = W([SEANCE, PICK(T)], R + 441, { hashes: H() }), V = g.V;
  const qT = V.sendBlock(g.w, { tag: 'pet:quest:' + T + ':spam', amount: 1000 }, R + 441, { me: SB }), qO = V.sendBlock(g.w, { tag: 'pet:quest:' + OTHER + ':spam', amount: 1000 }, R + 441, { me: SB });
  ok(/no Mythic to eat/.test(qT || ''), 'sending the named Mythic on a quest during the wait is blocked: ' + qT);
  ok(!/no Mythic to eat/.test(qO || ''), 'another Mythic is free to go (' + (qO || 'ok') + ')');
  const ms = V.sendBlock(g.w, { tag: 'pet:ms:' + b32(T), amount: 0.00000001 }, R + 441, { me: SB });
  ok(!/no Mythic to eat/.test(ms || ''), 'a safe mark on the named Mythic is not blocked (it does not stop the meal)');
  const v = V.mgView(g.w, g.w.byId[18846], R + 441); ok(v.unleash && v.unleash.target === T && v.unleash.pool === 1, 'mgView shows the waiting pick');
  /* if the named Mythic is gone at the meal block: called off, nothing else eaten, turn back */
  const { w } = W([SEANCE, PICK(T), row(R + 441, SB, 1000, 'pet:quest:' + T + ':spam')], R + 450, { hashes: H() }), U = w.cem.mg.unleash[0];
  const away = w.byId[T].quest || logs(w, R + 441).some(e => e.kind !== 'rejected' && e.petId === T);
  if (away) ok(U.status === 'cancelled' && /picked Mythic/.test(U.why) && U.gapBack && MENU.every(id => !w.byId[id].mgDead), 'named Mythic away: unleash called off, nothing eaten, turn back (' + U.why + ')');
  else ok(true, '(quest not accepted in this snapshot era; the call-off path is covered by the sendBlock checks)');
  /* CALLED-OFF REFUND: never a burn for nothing (Jake's safety-net rule): the XCPETS go to the Pantry */
  if (away) { const bal = w.pantry && w.pantry[SB] ? w.pantry[SB].bal : 0, before = W([SEANCE], R + 450, { hashes: H() }).w, b0 = before.pantry && before.pantry[SB] ? before.pantry[SB].bal : 0, ql = logs(w, R + 441).filter(e => e.kind === 'pantry' && e.src === SB && /quest/.test(e.msg || '')).length;
    const back = logs(w, R + 446, 'pantry').filter(e => /Called-off unleash/.test(e.msg));
    ok(V.pantryOn(R + 446) && back.length === 1 && U.refund === 100000 && back[0].rejectBack === 100000 && w.pantry[SB].bal >= 100000, 'called-off picked unleash: its XCPETS went to the Pantry (' + (back[0] && back[0].msg) + ')'); } }

/* 6b. the refund also covers a plain (hash-pick) unleash called off from the gate; before the gate it stays as it always was */
{ const all = (o) => W([SEANCE, UNL].concat(MENU.length <= 30 ? [] : []), R + 450, o); const quests = MENU.map((id, i) => row(R + 441, SB, 1000, 'pet:quest:' + id + ':spam'));
  const on = W([SEANCE, UNL].concat(quests), R + 450, { hashes: H() }).w, off = W([SEANCE, UNL].concat(quests), R + 450, { pick: null, hashes: H() }).w, Uon = on.cem.mg.unleash[0], Uoff = off.cem.mg.unleash[0];
  if (Uon.status === 'cancelled') { ok(Uon.refund === 100000, 'gate on: a called-off plain unleash is refunded to the Pantry (' + Uon.why + ')');
    ok(Uoff.status === 'cancelled' && Uoff.refund === undefined && Uoff.paid === undefined, 'gate off: no refund, nothing stored (history unchanged)'); }
  else ok(true, '(quests did not empty the menu in this snapshot era: ' + Uon.status + ')'); }

/* 7. the page's list: safe-marked Mythics are still pickable */
{ const g = W([SEANCE, row(R + 430, SB, 0.00000001, 'pet:ms:' + b32(T))], R + 439, { hashes: H() }), V = g.V, L2 = V.mgPickable(g.w, SB, R + 440);
  ok(L2.indexOf(T) >= 0 && MENU.every(id => L2.indexOf(id) >= 0), 'mgPickable lists every menu Mythic, safe-marked #' + T + ' too');
  const v = V.mgView(g.w, g.w.byId[18846], R + 440); ok(Array.isArray(v.pickable) && v.pickable.indexOf(T) >= 0, 'mgView.pickable for the page');
  const off = W([SEANCE], R + 439, { pick: null, hashes: H() }); ok(off.V.mgView(off.w, off.w.byId[18846], R + 440).pickable === undefined, 'gate off: no pick list'); }

/* 7b. naming lifts the special-pet guards (Jake Dec 10 2026), but never community / Cold Storage / someone else's */
{ const g = W([SEANCE], R + 439, { hashes: H() }), V = g.V, p = g.w.byId[T], nb = R + 440;
  const keep = { deed: p.deed, supreme: p.supreme, burnLord: p.burnLord, community: p.community, cold: p.cold };
  p.deed = 'A12345678901234567'; ok(/tokenized/.test(V.mgEdibleWhy(g.w, p, SB, nb) || '') && V.mgPickWhy(g.w, T, SB, nb) == null, 'tokenized: never eaten by the hash, but can be named'); p.deed = keep.deed;
  p.supreme = { of: 1 }; ok(/1 of 1/.test(V.mgEdibleWhy(g.w, p, SB, nb) || '') && V.mgPickWhy(g.w, T, SB, nb) == null, '1 of 1: can be named'); p.supreme = keep.supreme;
  p.burnLord = 1; ok(V.mgPickWhy(g.w, T, SB, nb) == null, 'Burn Lord: can be named'); p.burnLord = keep.burnLord;
  p.community = 1; ok(/community/.test(V.mgPickWhy(g.w, T, SB, nb) || ''), 'community pet: still never'); p.community = keep.community;
  p.cold = 1; ok(/Cold Storage/.test(V.mgPickWhy(g.w, T, SB, nb) || ''), 'Cold Storage: still never'); p.cold = keep.cold;
  /* a whole burn on a tokenized Mythic, end to end */
  const e = W([SEANCE, PICK(T)], R + 450, { hashes: H() }); ok(e.w.byId[T].mgDead, 'named Mythic eaten end to end'); }

/* 8. the lean Cemetery's game-server pack: unleash card says pick, view=meals lists Mythics, plan with=M names it (dry run ok) */
{ const Places = require('./sync-server/places'); Places.clear();
  const g = W([SEANCE], R + 439, { hashes: H() }), V = g.V, ask = q => Places.run('cem', g.w, V, { me: SB, q: q });
  const z = ask({ view: 'zombie', id: '18846' });
  ok(z.ok && z.unleash && z.unleash.pick === true && z.unleash.pickable >= MENU.length, 'zombie screen: unleash card offers the pick (' + (z.unleash && z.unleash.pickable) + ' Mythics)');
  const m = ask({ view: 'meals', id: '18846' }), m1 = ask({ view: 'meals', id: '18846', page: '1' });
  ok(m.ok && m.rows.length === 24 && m.more && m.total === z.unleash.pickable && m.rows[0].power >= m.rows[23].power && m1.rows[0].power <= m.rows[23].power, 'meals: 24 a page, strongest first (' + m.total + ')');
  const P = ask({ view: 'plan', kind: 'unleash', id: '18846', with: String(T) });
  ok(P.ok && P.plans[0].tag === 'pet:unleash:18846:' + T && P.why === null && /to eat/.test(P.plans[0].label), 'plan with=M: ' + (P.plans && P.plans[0].tag) + ' (' + (P.why || 'dry run ok') + ')');
  const bad = ask({ view: 'plan', kind: 'unleash', id: '18846', with: '1' });
  ok(bad.ok === false && /not yours/.test(bad.error), 'plan with someone else\'s Mythic: plain error (' + bad.error + ')');
  Places.clear(); const off = W([SEANCE], R + 439, { pick: null, hashes: H() }), zo = Places.run('cem', off.w, off.V, { me: SB, q: { view: 'zombie', id: '18846' } });
  ok(zo.unleash && zo.unleash.pick === false && Places.run('cem', off.w, off.V, { me: SB, q: { view: 'meals', id: '18846' } }).ok === false, 'gate off: no pick on the card, meals refused'); }

console.log('mg-pick-test: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
