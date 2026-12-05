#!/usr/bin/env node
/* Holo foil take-off (Dec 1 2026, Arvik: "can't get the holo foil off my viking crew"). Tying a pet to a pet token earns the Holo foil look
 * and it goes straight on that pet (rules, unchanged). The pet page now lists each look the pet wears with where it came from and its own
 * Take off, the Flex Forge card has "Take off all N", and every take-off for several pets opens ONE confirm window (one pet:look burn per pet).
 * Runs the real js/v2-look-picker.js against the real rules (lookPlans / ownedLooks / lookPick) with a tiny DOM stub. Display only. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const ctx = require('./lib/load-rules').load(), V = ctx.V2Rules;
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const A = '1TestHolderAddressxxxxxxxxxxxxxxxx', TIP = V.lookPickGate() + 5000;
const mkPet = (id, extra) => Object.assign({ id, owner: A, name: 'Pet' + id, species: 'pepe', stats: {}, earn: { looks: ['holo-foil'], log: [{ look: 'holo-foil', block: TIP - 10, why: 'tied to a pet token (Proof of Pet)' }] }, deed: { asset: 'A1' } }, extra || {});
const pets = [mkPet(11), mkPet(12), mkPet(13), mkPet(14, { earn: null, deed: null })];
const w = { tip: TIP, pets, byId: {}, lookCopies: {}, log: [], burnedBy: {} }; pets.forEach(p => { w.byId[p.id] = p; });
[11, 12, 13].forEach(id => { const k = 'earn:holo-foil:' + id; w.lookCopies[k] = { key: k, kind: 'earn', id: 'holo-foil', src: id, holder: A, at: id, since: TIP - 9 }; });
/* tiny DOM: elements remember innerHTML; querySelectorAll finds data-* buttons in it */
const made = [];
function elem(tag) { const e = { tag, className: '', children: [], innerHTML: '', style: {}, isConnected: true, appendChild(c) { this.children.push(c); return c; }, remove() { this.removed = true; }, setAttribute() {}, getAttribute() { return null; },
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
  querySelectorAll(sel) { const m = /^\[data-([a-z]+)\]$/.exec(sel) || /^\.[a-z-]+$/.exec(sel) && null; if (!m) return []; const out = [], re = new RegExp('data-' + m[1] + '(?:="([^"]*)")?', 'g'); let x;
    while ((x = re.exec(this.innerHTML))) out.push({ dataset: { [m[1]]: x[1] }, disabled: false, onclick: null }); this['_' + m[1]] = out; return out; } }; made.push(e); return e; }
const doc = { readyState: 'complete', head: elem('head'), body: elem('body'), getElementById: () => null, createElement: elem, addEventListener() {} };
const sent = [];
const win = Object.assign(ctx, { document: doc, location: { pathname: '/pet.html', search: '', hash: '' }, URLSearchParams, setInterval: () => 0, setTimeout: () => 0, alert() {},
  V2Mock: { ME: A, world: () => w, state: () => ({ tip: TIP }) }, V2Wallet: { send: (pl, me) => { sent.push([pl.tag, me]); return Promise.resolve(); } } });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/v2-look-picker.js'), 'utf8'), ctx);
const LP = win.V2LookPicker;
/* pet page row */
const row = elem('section'); LP.flexLink(row, w, w.byId[11], A);
ok(/Holo foil/.test(row.innerHTML) && /tied to a pet token/.test(row.innerHTML), 'pet page says the pet wears Holo foil and why (tied to a pet token)');
ok((row._woff || []).length === 1 && !/data-woff="0" disabled/.test(row.innerHTML), 'pet page: one Take off button, enabled after the look-picker gate');
row._woff[0].onclick();
const m1 = doc.body.children[doc.body.children.length - 1];
ok(/card #11/.test(m1.innerHTML) && (m1.innerHTML.match(/<code>/g) || []).length === 1 && /pet:look:11:EF:off/.test(m1.innerHTML), 'Take off opens one confirm for pet:look:11:EF:off');
const row2 = elem('section'); LP.flexLink(row2, w, w.byId[14], A);
ok(!(row2._woff || []).length && /no looks on this card yet/.test(row2.innerHTML), 'a pet wearing nothing gets no Take off');
/* take off all: ONE window, 3 burns, each a real look memo the rules accept */
const n0 = doc.body.children.length; LP.send(LP.offAll({ code: 'EF', on: [11, 12, 13] }));
ok(doc.body.children.length === n0 + 1, 'Take off all opens one window, not one per pet');
const m2 = doc.body.children[doc.body.children.length - 1], tags = (m2.innerHTML.match(/<code>([^<]*)<\/code>/g) || []).map(s => s.replace(/<\/?code>/g, ''));
ok(JSON.stringify(tags) === JSON.stringify(['pet:look:11:EF:off', 'pet:look:12:EF:off', 'pet:look:13:EF:off']), '3 cards = 3 burns: ' + tags.join(', '));
ok(/3 cards/.test(m2.innerHTML), 'window title counts the cards');
tags.forEach(t => { const pt = V.parseTag(t); ok(pt.action === 'look' && pt.ops.length === 1 && pt.ops[0].on === false, t + ' parses as a look-off memo'); });
/* the rules really take it off (same function the replay calls) */
const r = V._lookPick(w, w.byId[12], [{ code: 'EF', on: false }], TIP + 1);
ok(r.done.length === 1 && w.lookCopies['earn:holo-foil:12'].at === 0 && !V.shownLooks(w, w.byId[12]).length, 'rules: the copy comes off #12 and it shows no look; the copy stays the wallet\'s');
ok(V.shownLooks(w, w.byId[11]).length === 1, '#11 still wears its own');
/* Flex Forge card offers Take off all only when the look is on 2+ pets */
const st = elem('div'); LP.panel(st, w, w.byId[11], A, {});
ok(/data-alloff="EF"/.test(st.innerHTML) && /Take off all 2/.test(st.innerHTML), 'Flex Forge card: "Take off all 2" (on #11 and #13)');
/* look-all-off (Dec 3 2026): from ACTIVATE_LOOK_ALL_BLOCK "Take off all N" is ONE pet:look:ALL:CODE:off burn, on the Flex Forge card and the pet page */
const G0 = V.lookAllGate(); V._setLookAllActivation(TIP - 1);
const all = LP.offAll({ code: 'EF', kind: 'earn', on: [11, 13] }, w);
ok(all.length === 1 && all[0].all === 'EF' && all[0].n === 2, 'after the gate: Take off all = one entry for both pets');
ok(LP.offAll({ code: 'SC', kind: 'flame', on: [11, 13] }, w).length === 2, 'flame looks still go one burn per pet');
LP.send(all); const m3 = doc.body.children[doc.body.children.length - 1], t3 = (m3.innerHTML.match(/<code>([^<]*)<\/code>/g) || []).map(s => s.replace(/<\/?code>/g, ''));
ok(JSON.stringify(t3) === JSON.stringify(['pet:look:ALL:EF:off']) && /2 cards/.test(m3.innerHTML) && /2 card changes in 1 burn /.test(m3.innerHTML), 'one window, one burn for 2 cards: ' + t3.join(', '));
ok(V.parseTag(t3[0]).action === 'lookall', 'the memo parses as the take-off-everywhere burn');
const row3 = elem('section'); LP.flexLink(row3, w, w.byId[11], A);
ok(/data-wall="0"/.test(row3.innerHTML) && /Take off all 2 \(1 burn\)/.test(row3.innerHTML), 'pet page: "Take off all 2 (1 burn)" next to Take off');
row3._wall[0].onclick(); ok(/pet:look:ALL:EF:off/.test(doc.body.children[doc.body.children.length - 1].innerHTML), 'pet page button opens the one-burn window');
V._setLookAllActivation(G0);
const row4 = elem('section'); LP.flexLink(row4, w, w.byId[11], A); ok(!/data-wall/.test(row4.innerHTML), 'before the gate: no take-off-everywhere button');
if (fails) { console.log(fails + ' failed'); process.exit(1); } console.log('all ok');
