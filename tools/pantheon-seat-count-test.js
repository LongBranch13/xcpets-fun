#!/usr/bin/env node
/* Dec 10 2026 (Jake: "Only 3 seats in the pantheon are filled"): at block 979,511 two Gods rose with no seat because their wallets already
 * held one (one seat per wallet), and HatchBot posted "EVERY THRONE IS TAKEN... all 21 seats are full" for both. A God with seat 0 is
 * NOT a full Pantheon: both HatchBot lanes (tools/hatchbot-pantheon.js events, hatchbot/fast.mjs events) must say why it has no seat.
 *   node tools/pantheon-seat-count-test.js */
'use strict';
const path = require('path');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const HP = require('./hatchbot-pantheon');
const seats = [1, 2, 3].map(n => ({ n, petId: 100 + n, name: 'God' + n, species: 'pepe', block: 978000 + n, tx: 't' + n }));
const msgHeld = '#251845 rose as a MYTHIC GOD with no seat: its wallet already holds Seat 3 (one seat per wallet) (roll 1865, needed under 3999)';
const msgFull = '#9 rose as a MYTHIC GOD with no seat: all 21 are taken, so it can challenge a seated God (roll 1, needed under 3999)';
const opts = { verse: () => [], title: n => 'Title ' + n, species: s => s, usurp: () => [], fall: () => [] };
function world(seatList, gods, log) { return { byId: { 251845: { id: 251845, name: 'Rataru', species: 'pepe' }, 9: { id: 9, name: 'Late', species: 'pepe' } }, cem: { mg: { seats: seatList, gods: gods, battles: [] } }, log }; }

/* tools/hatchbot-pantheon.js guardPost drops any post with the word 'wallet', so the posts say 'player' */
/* 1) one seat per wallet, read from the rules' record */
let ev = HP.events(world(seats, { 251845: { n: 0, oneSeat: 3, petId: 251845 } }, [{ kind: 'mgrise', seat: 0, petId: 251845, block: 979511, tx: 'x', msg: msgHeld }]), opts).filter(e => /^mgrise0-/.test(e.key));
ok(ev.length === 1, 'announcer: the seatless God still gets its post');
ok(ev[0] && !/EVERY THRONE IS TAKEN|21 seats are full/.test(ev[0].text), 'announcer: never says the Pantheon is full when 3 of 21 are filled');
ok(ev[0] && /one seat per player/.test(ev[0].text) && /SEAT III/.test(ev[0].text) && /3 of 21 seats filled/.test(ev[0].text), 'announcer: names the seat its wallet holds and the real count');
/* 1b) the same from the log line's own words only (fast world with no gods table) */
ev = HP.events(world(seats, null, [{ kind: 'mgrise', seat: 0, petId: 251845, block: 979511, tx: 'x', msg: msgHeld }]), opts).filter(e => /^mgrise0-/.test(e.key));
ok(ev[0] && /one seat per player/.test(ev[0].text), 'announcer: reads "already holds Seat N" from the log line');
/* 2) a really full Pantheon keeps the old post */
const full = Array.from({ length: 21 }, (_, i) => ({ n: i + 1, petId: 200 + i, block: 1, tx: 'f' + i }));
ev = HP.events(world(full, { 9: { n: 0, petId: 9 } }, [{ kind: 'mgrise', seat: 0, petId: 9, block: 979600, tx: 'y', msg: msgFull }]), opts).filter(e => /^mgrise0-/.test(e.key));
ok(ev[0] && /EVERY THRONE IS TAKEN/.test(ev[0].text), 'announcer: a full Pantheon still says every throne is taken');
/* 3) unknown reason with seats open: never claims full */
ev = HP.events(world(seats, null, [{ kind: 'mgrise', seat: 0, petId: 9, block: 979600, tx: 'z', msg: '' }]), opts).filter(e => /^mgrise0-/.test(e.key));
ok(ev[0] && !/EVERY THRONE|are full/.test(ev[0].text) && /3 of 21/.test(ev[0].text), 'announcer: an unknown reason with open seats never says full');

/* 4) ONE SEAT OFF: a God seated when the one-seat rule ended (seat.late) is announced as taking its throne, not as a new rise */
const late = seats.concat([{ n: 4, petId: 251845, name: 'Rataru', species: 'pepe', block: 979511, tx: 'x', late: 979700 }]);
ev = HP.events(world(late, {}, []), opts).filter(e => e.key === 'pantheon-4-x');
ok(ev[0] && /TAKES ITS THRONE/.test(ev[0].text) && /SEAT IV/.test(ev[0].text) && !/won the roll/.test(ev[0].text), 'announcer: a late seat takes its throne');
ok(ev[0] && ev[0].at === 979700, 'announcer: a late seat is dated when it sat, not when it rose (else "e.at > from" drops it as old)');
(async () => {
  const F = await import(path.join(__dirname, '..', 'hatchbot', 'fast.mjs'));
  const d = (S, gods, log) => ({ summary: { state: { cem: { mg: { seats: S, gods: gods } } } }, log, pet: () => null, names: {} });
  let e = F.events(d(seats, { 251845: { n: 0, oneSeat: 3 } }, [{ kind: 'mgrise', seat: 0, petId: 251845, name: 'Rataru', block: 979511, tx: 'x', msg: msgHeld }])).filter(x => /^mgrise0-/.test(x.key));
  ok(e[0] && !/EVERY THRONE IS TAKEN|21 seats are full/.test(e[0].text) && /one seat per player/.test(e[0].text) && /3 of 21/.test(e[0].text), 'fast lane: one seat per wallet, real count');
  e = F.events(d(seats, null, [{ kind: 'mgrise', seat: 0, petId: 251845, name: 'Rataru', block: 979511, tx: 'x', msg: msgHeld }])).filter(x => /^mgrise0-/.test(x.key));
  ok(e[0] && /SEAT III/.test(e[0].text), 'fast lane: reads the held seat from the log line');
  e = F.events(d(full, null, [{ kind: 'mgrise', seat: 0, petId: 9, name: 'Late', block: 979600, tx: 'y', msg: msgFull }])).filter(x => /^mgrise0-/.test(x.key));
  ok(e[0] && /EVERY THRONE IS TAKEN/.test(e[0].text), 'fast lane: a full Pantheon still says every throne is taken');
  const k1 = HP.events(world(seats, null, [{ kind: 'mgrise', seat: 0, petId: 251845, block: 979511, tx: 'x', msg: msgHeld }]), opts).filter(x => /^mgrise0-/.test(x.key))[0].key;
  ok(k1 === 'mgrise0-x-251845' && e.length && F.events(d(seats, null, [{ kind: 'mgrise', seat: 0, petId: 251845, block: 979511, tx: 'x', msg: msgHeld }])).filter(x => /^mgrise0-/.test(x.key))[0].key === k1, 'both lanes keep the same key (a God already posted never posts twice)');
  e = F.events(d(late, {}, [])).filter(x => x.key === 'pantheon-4-x');
  ok(e[0] && /TAKES ITS THRONE/.test(e[0].text) && /SEAT IV/.test(e[0].text), 'fast lane: a late seat takes its throne');
  ok(e[0] && e[0].block === 979700, 'fast lane: a late seat is dated when it sat (else FAST_STALE marks it old)');
  console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0);
})();
