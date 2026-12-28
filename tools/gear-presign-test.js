#!/usr/bin/env node
/* GEAR pre-sign checks (Dec 3 2026, place-by-place audit place 6). Dev tooling only. Never signs or broadcasts.
 *   node tools/feed-pull.js && node --max-old-space-size=9000 tools/gear-presign-test.js
 * 1) pet:look had no check before signing (it sat in DRY_SKIP with a TODO): a look the wallet doesn't hold, a look that is not on the pet,
 *    a pet that isn't yours, all burned for nothing. sendBlock now runs lookWhy: the rules' own lookPick, with every change put back.
 *    Checked on the real chain against lookPick on a copy-on-write world (V2Rules.dryWorld), and the world must not change.
 * 2) pet:dustroll:ID:SLOT in a slot where no piece fits the pet rolled another slot (paidRoll falls back) after the player picked one:
 *    sendBlock now refuses it, and V2Rules.slotRollable tells the page which slots to grey out. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { ROOT } = require('./lib/load-rules');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, LP = require('./lib/live-pick'); /* the shared checkpoint on disk: one replay for every test asking for this tip */
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const boot = JSON.parse(fs.readFileSync(path.join(ROOT, 'api/boot.json'), 'utf8')), H = Object.assign({}, ctx.XCPETS_BLOCK_HASHES, boot.hashes);
let w = V.replay(boot.rows, H, [], { tip: boot.tip, live: ctx.LiveEngine.RealCore, dex: boot.dex, _forkSave: true });
/* Dec 28 2026 (CI: 600 s at tip 981,916): when the next block starts a game day, every check before signing first runs that day's Pantry feeds
 * on a copy-on-write view (~2.5 s each, ~130 checks here). The test is about looks, so it then starts one block later, feeds done. */
if (V.day(boot.tip + 1) !== V.day(boot.tip)) { const t1 = boot.tip + 1; H[t1] = H[t1] || '0'.repeat(56) + t1.toString(16).padStart(8, '0');
  w = V.replay(boot.rows, H, [], { tip: t1, live: ctx.LiveEngine.RealCore, dex: boot.dex, _forkUse: boot.tip }); console.log('a game day starts at ' + t1 + ': the test starts there'); }
const tip = w.tip || boot.tip, b = tip + 1;
ok(V.lookPickOn(b), 'look picker is on at ' + b);
function lookFp(w) { const h = crypto.createHash('sha256'), C = w.lookCopies || {}; Object.keys(C).sort().forEach(k => h.update(k + '=' + C[k].at + '|' + C[k].holder + ';'));
  w.pets.forEach(p => { if (p.flameLooks && p.flameLooks.length) h.update(p.id + ':' + p.flameLooks.join(',') + ';'); }); return h.digest('hex'); }
const fp0 = lookFp(w), amt = V.lookPlan(1, []).amount;
const send = (me, tag, pending) => V.sendBlock(w, { tag, amount: amt }, tip, { me, pending: pending || [] });
/* one copy-on-write world is kept for as long as no try wrote to it (st.n): a fresh one per try wrapped every pet on the chain again, ~70 s of this test (Dec 25 2026) */
let dry = null; const dryW = () => { if (!dry || dry.st.n) { const st = { n: 0 }; dry = { st, W: V.dryWorld(w, st) }; } return dry.W; };
const rules = (me, id, ops) => { const W = dryW(), P = W.byId[id]; const fw = V.petFree(W, P, me, b); if (fw) return 'looks: ' + fw; const r = V._lookPick(W, P, ops, b); return r.done.length ? null : 'looks: ' + r.refused.join('; '); };
/* wallets holding a quest / earned copy */
const holders = {}; Object.values(w.lookCopies || {}).forEach(c => { if (c.kind !== 'flame') (holders[c.holder] = holders[c.holder] || []).push(c); });
const addrs = Object.keys(holders).filter(a => w.pets.some(p => p.owner === a && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)) && !p.cold)).slice(0, 10);
ok(addrs.length > 0, 'wallets holding a quest or earned look: ' + addrs.length);
let n = 0, agree = 0; const bad = [];
addrs.forEach(me => { const mine = w.pets.filter(p => p.owner === me && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)) && !p.cold).slice(0, 3), own = V.ownedLooks(w, me).filter(o => o.code);
  const other = w.pets.find(p => p.owner && p.owner !== me && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)));
  const tries = [];
  own.slice(0, 3).forEach(o => { mine.forEach(p => { tries.push([p.id, [{ code: o.code, on: true }]]); tries.push([p.id, [{ code: o.code, on: false }]]); }); });
  ['EF', 'QG', 'KL', 'EC'].forEach(code => tries.push([mine[0].id, [{ code, on: true }]]));
  if (own[0]) tries.push([mine[0].id, [{ code: own[0].code, on: true }, { code: own[0].code, on: false }]]);
  if (other) tries.push([other.id, [{ code: (own[0] || { code: 'EF' }).code, on: true }]]);
  tries.forEach(([id, ops]) => { const tag = V.lookPlan(id, ops).tag, c = send(me, tag), r = rules(me, id, ops); n++;
    if (!!c === !!r) agree++; else bad.push(tag + ' check=' + c + ' rules=' + r); }); });
ok(n > 20 && agree === n, 'looks: the check before signing agrees with the rules on ' + agree + ' of ' + n + ' real tries' + (bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''));
ok(lookFp(w) === fp0, 'looks: the checks never changed the world (wallet copies and flame looks)');
const me0 = addrs[0], p0 = w.pets.find(p => p.owner === me0 && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)) && !p.cold);
ok(/waiting to confirm/.test(String(send(me0, 'pet:look:' + p0.id + ':EF:on', ['pet:look:' + p0.id + ':KL:off']))), 'looks: a second looks burn for the same pet while one is on its way is refused');
const theirs = w.pets.find(p => p.owner && p.owner !== me0 && !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)));
ok(/owner only/.test(String(send(me0, 'pet:look:' + theirs.id + ':EF:on'))), 'looks: someone else\'s pet is refused (owner only)');

/* 2) dust roll in a slot nothing fits */
const SL = ['head', 'hand', 'body', 'back', 'face', 'feet'], OUT = V.PICK_SLOT_OUT;
let empty = null; const seen = new Set(); for (const p of w.pets) { if (p.dead || p.released || p.community || !p.owner) continue; const k = p.species + '|' + p.tier + '|' + ((p.hybrid && p.hybrid.shape) || ''); if (seen.has(k)) continue; if (seen.size >= 400) break; seen.add(k); /* one pet per kind: a pool depends on species, tier and body */ const s = SL.find(s2 => !V.slotRollable(p, s2, b)); if (s) { empty = { p, s }; break; } }
console.log('     ' + seen.size + ' kinds of pet checked for an empty roll slot');
const full = w.pets.find(p => !p.dead && !p.released && !p.community && LP.lasts(V, p, LP.until(b)) && p.owner && SL.every(s => V.slotRollable(p, s, b)));
ok(!!full, 'slotRollable: a pet that every slot fits (#' + (full && full.id) + ')');
if (empty) { console.log('     #' + empty.p.id + ' ' + empty.p.species + ' has no ' + empty.s + ' piece');
  const keep = (w.dust || {})[empty.p.owner]; w.dust = w.dust || {}; w.dust[empty.p.owner] = 500; /* give the owner Dust so only the slot can refuse */
  const why = V.sendBlock(w, { tag: 'pet:dustroll:' + empty.p.id + ':' + OUT[empty.s], amount: V.FORGE_COST }, tip, { me: empty.p.owner, pending: [] }),
    any = V.sendBlock(w, { tag: 'pet:dustroll:' + empty.p.id, amount: V.FORGE_COST }, tip, { me: empty.p.owner, pending: [] });
  if (keep === undefined) delete w.dust[empty.p.owner]; else w.dust[empty.p.owner] = keep;
  ok(/another slot/.test(String(why)), 'dust roll in a slot no piece fits is refused before signing: ' + why);
  ok(!any, 'the same dust roll in any slot passes'); }
else console.log('     (no pet with an empty slot on the chain today: refusal case skipped)');
dry = w = null;
console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
