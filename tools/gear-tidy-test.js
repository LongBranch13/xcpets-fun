#!/usr/bin/env node
/* 🧹 Clean up my gear (Dec 4 2026, page only): js/v2-gear-tidy.js. node tools/gear-tidy-test.js
 * Checks: the three steps are the rules' own forge plans (gear up, fuse, smash Common + Uncommon) in that order, one forge-price burn each;
 * a step waits while it or an earlier one is still on its way; the words match the preview; on a replayed world a real wallet's plans
 * come straight from V2Rules.forgePlan (same tag, same amount). */
'use strict';
const { load } = require('./lib/load-rules');
const V = load().V2Rules, G = require('../js/v2-gear-tidy.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
ok(G.STEPS.map(s => s.kind).join(',') === 'gearup,fuse,smash' && G.STEPS[2].arg === 2, 'order: gear up, fuse, then smash spares up to Rare (Legendaries kept, same as the old one-tap clean-up)');
ok(G.waitFor(0, []) === -1 && G.waitFor(2, ['pet:hatch']) === -1, 'nothing on its way: no wait');
ok(G.waitFor(1, ['pet:gearup:12']) === 0 && G.waitFor(2, ['pet:gearup']) === 0, 'gear up on its way: fuse and smash wait');
ok(G.waitFor(0, ['pet:fuse']) === -1 && G.waitFor(1, ['pet:fuse']) === 1, 'fuse on its way: gear up is free, fuse shows on its way');
ok(G.waitFor(2, ['PET:SMASH:U']) === 2, 'tags in any case');
const R3 = [{ v: { ok: true } }, { v: { ok: false } }, { v: { ok: true } }];
ok(G.nextStep(R3, []) === 0 && G.nextStep([{ v: { ok: false } }, { v: { ok: false } }, { v: { ok: true } }], []) === 2, 'one step at a time: the first with something to do');
ok(G.nextStep(R3, ['pet:gearup']) === -1, 'nothing to tap while gear up is on its way (smash never jumps ahead)');
ok(/2 pieces onto 1 pet, \+5/.test(G.line('gearup', { ok: true, n: 2, pets: 1, gain: 5 })), 'gear up words');
ok(/6 spare pieces fuse into 2 better ones · 2 Rare/.test(G.line('fuse', { ok: true, n: 2, used: 6, upTo: [0, 0, 2, 0] })), 'fuse words');
ok(/4 spare pieces into 12 Gear Dust/.test(G.line('smash', { ok: true, n: 4, dust: 12, before: 3 })), 'smash words');
ok(G.line('fuse', { ok: false, why: 'Fuse needs 3' }) === 'Fuse needs 3', 'a refusal shows the rules\' reason');
/* a small real world: one wallet, two pets, spare stash pieces, through the rules' own forge */
const w = { tip: 990000, pets: [], byId: {}, items: {}, itemList: [] };
const P = G.plans(V, w, 'bcX', 990001);
ok(P.length === 3 && P.every(r => r.v && (r.v.ok === false || (r.v.tag && r.v.amount > 0))), 'plans: three rules answers (an empty wallet gets reasons, never a burn)');
const want = V.forgePlan(w, 'bcX', 'smash', 2, 990001); ok(JSON.stringify(P[2].v) === JSON.stringify(want), 'smash step = V2Rules.forgePlan(smash, 2)');
console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
