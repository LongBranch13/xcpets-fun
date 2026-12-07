#!/usr/bin/env node
/* Event backdrops (pet:bg:ID:CODE / :OFF, ACTIVATE_BACKDROP_BLOCK; Evan's idea, Jake chose "On-chain, everyone sees it" Dec 5 2026).
 *  1. rules helpers on small pets: earned = hatched before the window ends and the window has opened; plan tags parse back.
 *  2. live chain (forked replay): gate off = unknown tag; gate on = the owner shows an earned backdrop, everyone else / a not-earned one /
 *     a window not open yet is refused, OFF takes it away, and it stays with the pet through a gift.
 *  3. the picture: V2Bg.backdrop paints only key-colour pixels (background + ground shadow), never the pet.
 *  4. the fast view carries it: the server's pet row (split.js rankPet) writes bg and v2-split.js reads it back.
 *   node tools/backdrop-test.js [--boot FILE] */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), A = process.argv.slice(2), opt = k => { const i = A.indexOf(k); return i >= 0 ? A[i + 1] : null; };
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const hex = s => Buffer.from(s, 'utf8').toString('hex');
const ctx = require('./lib/fork-replay').load(), V = ctx.V2Rules, E = ctx.LiveEngine, LP = require('./lib/live-pick');

/* 1. helpers */
const B = V.BACKDROPS;
ok(V.BACKDROP_CODES.every(c => B[c] && B[c].from < B[c].to && B[c].name), 'every backdrop has a name and a window: ' + V.BACKDROP_CODES.join(', '));
const pp = hb => ({ id: 1, hatchBlock: hb });
ok(V.backdropEarned(pp(B.DOOM.to - 1), 'DOOM', B.DOOM.to + 5) && !V.backdropEarned(pp(B.DOOM.to), 'DOOM', B.DOOM.to + 5), 'Doom: hatched one block before the end earns it, at the end does not');
ok(V.backdropEarned(pp(900000), 'PAUSE', B.PAUSE.to) && !V.backdropEarned(pp(900000), 'KEK1', B.KEK1.from - 1) && V.backdropEarned(pp(900000), 'KEK1', B.KEK1.from), 'an old pet: earned once the window has opened, not before');
ok(!V.backdropEarned({ id: 2 }, 'DOOM', B.DOOM.to) && !V.backdropEarned(pp(1), 'NOPE', B.DOOM.to), 'no hatch block / unknown code: not earned');
ok(JSON.stringify(V.backdropsOf(pp(976600), B.KEK1.from)) === JSON.stringify(['DOOM', 'KEK1']), 'backdropsOf lists the earned ones in order (' + V.backdropsOf(pp(976600), B.KEK1.from).join(',') + ')');
const pl = V.backdropPlan(12, 'DOOM'), po = V.backdropPlan(12, null);
ok(pl.tag === 'pet:bg:12:doom' && pl.amount > 0 && pl.amount <= 0.00000001, 'plan: ' + pl.tag + ' for ' + pl.amount + ' XCPETS');
const t1 = V.parseTag(pl.tag), t0 = V.parseTag(po.tag);
ok(t1.action === 'backdrop' && t1.petId === 12 && t1.code === 'DOOM' && t0.action === 'backdrop' && t0.code === null, 'parseTag reads pet:bg:ID:CODE and :off');
ok(V.parseTag('pet:bg:12:moon').action !== 'backdrop' && V.parseTag('pet:bg:12').action !== 'backdrop', 'unknown code / no code: not a backdrop tag');

/* 2. live chain */
const boot = JSON.parse(fs.readFileSync(path.resolve(opt('--boot') || path.join(ROOT, 'api', 'boot.json')), 'utf8'));
const rows = boot.rows.slice().sort((a, b) => a.block_index - b.block_index || a.tx_index - b.tx_index), tip = boot.tip || rows[rows.length - 1].block_index;
const hashes = Object.assign({}, ctx.XCPETS_BLOCK_HASHES || {}, boot.hashes || {}), nb = tip + 1, opts = t => ({ tip: t, live: E && E.RealCore, dex: boot.dex });
let tx = rows[rows.length - 1].tx_index + 1;
const row = (src, tag, amount, b) => ({ tx_index: tx++, tx_hash: ('b' + tx).padStart(64, '0'), block_index: b, source: src, asset: 'XCPETS', quantity: Math.round(amount * 1e8), tag: hex(tag), status: 'valid' });
const H = t => { const h = Object.assign({}, hashes); for (let b = tip; b <= t; b++) if (!h[b]) h[b] = '0'.repeat(56) + b.toString(16).padStart(8, '0'); return h; };
/* this test's own burns only (tx hash 000…b<n>): a sweep at the same block (a quest coming home) logs after them (Dec 7 2026) */
const last = w => { for (let i = w.log.length - 1; i >= 0; i--) if (!w.log[i].rejectBack && /^0+b\d+$/.test(w.log[i].tx || '')) return w.log[i]; };
let w0 = V.replay(rows, hashes, [], Object.assign(opts(tip), { _forkSave: true }));
const end = LP.until(nb, 10);
const old = w0.pets.find(p => p.owner && p.hatchBlock < B.PAUSE.from && !p.deed && !p.listed && LP.lasts(V, p, end));
const young = w0.pets.find(p => p.owner && p.hatchBlock > B.HWN26.to && p.owner !== (old && old.owner) && LP.lasts(V, p, end));
ok(!!old && !!young, 'picked an old pet #' + (old && old.id) + ' (hatched ' + (old && old.hatchBlock) + ') and a younger one #' + (young && young.id) + ' (hatched ' + (young && young.hatchBlock) + ')');
const O = old.owner, X = young.owner, oid = old.id, yid = young.id; w0 = null;
const run = list => V.replay(rows.concat(list), H(end), [], Object.assign(opts(end), { _forkUse: tip }));
const G0 = V.backdropGate();
V._setBackdropActivation(null);
let w = run([row(O, 'pet:bg:' + oid + ':doom', 0.00000001, nb)]);
ok(last(w).kind === 'rejected' && /unknown pet: tag/.test(last(w).msg) && !w.byId[oid].bg, 'gate off: pet:bg is an unknown tag (' + last(w).msg + ')');
V._setBackdropActivation(nb);
w = run([row(O, 'pet:bg:' + oid + ':doom', 0.00000001, nb)]);
ok(last(w).kind === 'backdrop' && w.byId[oid].bg === 'DOOM', 'owner shows Doom on #' + oid + ': ' + last(w).msg);
w = run([row(X, 'pet:bg:' + oid + ':doom', 0.00000001, nb)]);
ok(last(w).kind === 'rejected' && /owner only/.test(last(w).msg) && !w.byId[oid].bg, 'someone else: refused (' + last(w).msg + ')');
w = run([row(X, 'pet:bg:' + yid + ':hwn26', 0.00000001, nb)]);
ok(last(w).kind === 'rejected' && /not earned/.test(last(w).msg) && !w.byId[yid].bg, 'a pet hatched after Halloween: refused (' + last(w).msg + ')');
if (nb < B.KEK1.from) { w = run([row(O, 'pet:bg:' + oid + ':kek1', 0.00000001, nb)]); ok(last(w).kind === 'rejected' && /opens at block/.test(last(w).msg), 'Kekmas before its window opens: refused (' + last(w).msg + ')'); }
w = run([row(O, 'pet:bg:' + oid + ':pause', 0.00000001, nb), row(O, 'pet:bg:' + oid + ':off', 0.00000001, nb + 1)]);
ok(last(w).kind === 'backdrop' && !w.byId[oid].bg, 'OFF takes it away: ' + last(w).msg);
w = run([row(O, 'pet:bg:' + oid + ':off', 0.00000001, nb)]);
ok(last(w).kind === 'rejected' && /no backdrop/.test(last(w).msg), 'OFF with nothing on: refused (' + last(w).msg + ')');
w = run([row(O, 'pet:bg:' + oid + ':doom', 0.00000001, nb), row(O, 'pet:bg:' + oid + ':doom', 0.00000001, nb + 1)]);
ok(last(w).kind === 'rejected' && /already showing/.test(last(w).msg), 'the same backdrop twice: refused (' + last(w).msg + ')');
const before = run([]); const sig = ww => JSON.stringify(ww.pets.filter(p => p.id !== oid).map(p => [p.id, p.owner, p.care, p.dead ? 1 : 0, p.bg || 0]));
const after = run([row(O, 'pet:bg:' + oid + ':doom', 0.00000001, nb)]);
ok(sig(before) === sig(after), 'a backdrop changes nothing else in the world (other pets identical)');
V._setBackdropActivation(G0);

/* 3. the picture */
global.window = global; require(path.join(ROOT, 'js/v2-bg.js')); const BG = global.V2Bg;
const mk = fill => ({ width: 32, height: 32, data: new Uint8ClampedArray(4096).map((_, i) => fill(i >> 2, i & 3)) });
const KEY = [255, 0, 254, 255], SH = [153, 0, 152, 255], PET = [10, 200, 30, 255];
const kind = px => { const x = px % 32, y = px >> 5; return x >= 10 && x < 22 && y >= 8 && y < 26 ? 'pet' : y === 26 && x >= 10 && x < 22 ? 'shadow' : 'bg'; };
const keyed = [mk((px, c) => (kind(px) === 'pet' ? PET : kind(px) === 'shadow' ? SH : KEY)[c])];
const shown = [mk((px, c) => (kind(px) === 'pet' ? PET : [40, 30, 60, 255])[c]), mk((px, c) => (kind(px) === 'pet' ? PET : [40, 30, 60, 255])[c])];
V.BACKDROP_CODES.forEach(code => { const out = BG.backdrop(shown, keyed, code); let petSame = true, bgChanged = 0, shadowDark = true;
  out.forEach(f => { for (let px = 0; px < 1024; px++) { const i = px * 4, k = kind(px); if (k === 'pet') { if (f.data[i] !== PET[0] || f.data[i + 1] !== PET[1] || f.data[i + 2] !== PET[2]) petSame = false; } else if (f.data[i] !== 40 || f.data[i + 1] !== 30 || f.data[i + 2] !== 60) bgChanged++; } });
  ok(!!BG.BACKDROP_ART[code] && petSame && bgChanged > 600 && out.length === 2, code + ': painted ' + bgChanged + ' background pixels over 2 frames, every pet pixel untouched'); });
ok(BG.backdrop(shown, keyed, 'NOPE') === shown, 'unknown code: frames unchanged');

/* 4. fast view */
const split = fs.readFileSync(path.join(ROOT, 'tools/sync-server/split.js'), 'utf8'), vs = fs.readFileSync(path.join(ROOT, 'js/v2-split.js'), 'utf8');
ok(/if \(p\.bg\) row\.bg = p\.bg;/.test(split) && /bg: row\.bg \|\| null/.test(vs), 'the published pet row carries bg and the fast page reads it');
const pg = fs.readFileSync(path.join(ROOT, 'pet.html'), 'utf8'); ok(/js\/v2-backdrop\.js\?v=/.test(pg), 'pet.html loads the backdrop row');
console.log(fails ? '\n' + fails + ' failed' : '\nall passed'); process.exit(fails ? 1 : 0);
