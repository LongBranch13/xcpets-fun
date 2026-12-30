#!/usr/bin/env node
/* listed-pet-presign-test: the check before signing (V2Rules.sendBlock, run by the sign gate) refuses every burn the replay refuses for using
 * a pet listed in Spam City (saleBusy: fight, breed, join, rumble, Rug Me, release, accept), with the replay's own words. Before Dec 21 2026 it
 * never asked, so a breed of a listed pet was signed and then refused on chain (found when pet #1 was listed and dip-test picked it).
 * Snapshot 972901 + a made-up open listing, nothing signed.   node tools/listed-pet-presign-test.js */
'use strict';
const L = require('./lib/load-rules');
const S = L.snap('snap-972901.json'), c = L.load(), V = c.V2Rules; let pass = 0, fail = 0;
const ok = (v, m) => { if (v) pass++; else { fail++; console.log('FAIL', m); } };
const w = L.run(c, S, [], 972901), b = 972902;
const OW = 'bc1ps9av86ymmlzy9zj3a8pn6g94pz4j5e0kagv3td3wutaagfjvekjs26m3s4';
const mine = V2pets => V2pets.filter(p => p.owner === OW && !p.dead && !p.released && !p.community && p.stage >= 4);
const pets = mine(w.pets); const A = pets.find(p => !V.breedable(p, b)), B = pets.find(p => p !== A && !V.breedable(p, b) && !V.kinWhy(A, p) && !V.resPairWhy(A, p, b));
ok(!!(A && B), 'two of the owner\'s adult pets that can breed (#' + (A && A.id) + ' x #' + (B && B.id) + ')');
const breed = { tag: 'pet:breed:' + A.id + ':' + B.id };
ok(V.sendBlock(w, breed, b - 1, { me: OW }) === null, 'not listed: the breed passes the check before signing');
A.deed = 'A100000000000000001'; w.deeds = w.deeds || {}; w.deeds[A.deed] = { petId: A.id, holder: OW, block: b - 2 };
w.listings = [{ n: 1, status: 'open', petId: A.id, seller: OW, give: A.deed, block: b - 1, expire: b + 100, asset: 'XCPETS', price: 1e8 }];
const why = V.sendBlock(w, breed, b - 1, { me: OW }) || '';
ok(/#\d+ is listed in the shop/.test(why), 'listed: the breed is refused before signing (' + why + ')');
w.listings[0].status = 'sold';
ok(V.sendBlock(w, breed, b - 1, { me: OW }) === null, 'listing closed: the breed passes again');
console.log('listed-pet-presign-test: ' + pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
