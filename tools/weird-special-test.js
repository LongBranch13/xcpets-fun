#!/usr/bin/env node
/* Special pets can hatch weird (Jake Dec 31 2026): ACTIVATE_WEIRD_SPECIAL_BLOCK in js/v2-rules.js.
 *  1. Every road a special takes out of an egg (1-in-777 slot, Legend egg, Season find, Ark alien, Grinder's Aspie) rolls it, at the odds set.
 *  2. Looks only: with the look taken off, the art is the one the same egg gave before the gate. Regular eggs and everything below the gate: identical.
 *  3. Every special species draws every weird look at every stage, really changed; a Wrong egg shows an ordinary shell. Labels name both.
 *  WEIRD_SPECIAL_OUT=file.json writes the frames for a picture. node tools/weird-special-test.js */
'use strict';
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), vm = require('vm'), path = require('path');
const { load } = require('./lib/load-rules'), SPR = ['wizard', 'kek', 'djpepe', 'contest', 'homer', 'funtrump', 'rabbit', 'groyper', 'aspie'].map(s => 'js/' + s + '-sprite.js').concat('js/kekmas-sprites.js');
const c = load(SPR), V = c.V2Rules, H = s => crypto.createHash('sha256').update(String(s)).digest('hex'); c.PetCore.sha256Hex = H;
c.document.readyState = 'loading'; c.document.head = { appendChild() {} }; c.setInterval = () => 0; c.clearInterval = () => {};
for (const f of ['js/species-registry.js', 'js/v2-render.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), c);
const R = c.V2Render, G = 1000000, bh = 'a'.repeat(64), J = x => JSON.stringify(x), ODDS = 77, LEG = ['wizard', 'kek', 'djpepe', 'god'];
let n = 0; const ok = (v, m) => { assert(v, m); n++; };
/* the live odds: 1 in 776, as often as a regular egg (Jake Dec 31 2026). Then 1 in 77 for the rest, so every road gets enough hits to look at */
ok(V.WEIRD_SPECIAL_ODDS === 776, 'live odds 1 in 776'); V._setWeirdSpecialActivation(G);
{ let hit = 0, of = 100000; for (let i = 0; i < of; i++) if (V._specialWeird({ species: 'rabbit', tierIndex: 3 }, bh, H('live' + i), G).rareHatch) hit++; const m = of / 776; ok(Math.abs(hit - m) <= 5 * Math.sqrt(m), 'live rate: ' + hit + ' of ' + of + ', expected ' + m.toFixed(1)); console.log('  live odds: ' + hit + ' weird of ' + of); }
V._setWeirdSpecialActivation(null, ODDS);
const at = (g, f) => { V._setWeirdSpecialActivation(g); return f(); }, weird = a => !!(a.rareHatch && V.WEIRD_KINDS.includes(a.rareHatch.kind)), special = a => weird(a) && a.rareHatch.origin === 'special';
const near = (hit, of, label) => { const m = of / ODDS; ok(Math.abs(hit - m) <= 5 * Math.sqrt(m) + 1, label + ': ' + hit + ' of ' + of + ', expected ' + m.toFixed(1)); console.log('  ' + label + ': ' + hit + ' weird of ' + of); };
function looksOnly(on, off, id) { ok(!weird(off), 'never both before the gate ' + id); const a = Object.assign({}, on), b = Object.assign({}, off); delete a.rareHatch; delete b.rareHatch; ok(J(a) === J(b), 'only the look differs ' + id);
  const r = on.rareHatch; ok(r.version === 1 && r.block === G && (r.legend || null) === ((off.rareHatch || {}).kind || null), 'record ' + id); if (r.kind === 'wrong-egg') ok(r.actual === on.species && r.expected && r.expected !== on.species, 'wrong egg keeps the special ' + id); }

/* 1 + 2. the slot and the Legend eggs come out of the same hatchArt as every egg */
let slot = 0, slotW = 0, leg = 0, legW = 0, plain = 0;
for (let i = 0; slot < 1500 || leg < 25; i++) { const id = H('ws' + i), is777 = parseInt(H(bh + id + 'XCPETS:v2:naka777').slice(0, 12), 16) % 777 === 0; if (!is777 && i >= 60000) { if (slot >= 1500) break; continue; }
  const off = at(null, () => V.hatchArt(bh, id, G)), on = at(G, () => V.hatchArt(bh, id, G)), l = !!off.rareHatch && LEG.includes(off.rareHatch.kind);
  if (is777) slot++; else if (l) leg++; else plain++;
  if (special(on)) { ok(is777 || l, 'only specials roll it'); if (is777) slotW++; else legW++; looksOnly(on, off, i); } else ok(J(on) === J(off), 'no hit = same egg ' + i);
  if (is777) ok(J(at(G + 1, () => V.hatchArt(bh, id, G))) === J(off), 'below the gate nothing changes'); }
near(slotW, slot, '1-in-777 slot'); console.log('  Legend eggs: ' + legW + ' weird of ' + leg + '; ' + plain + ' other eggs unchanged'); ok(leg >= 20 && plain > 50000, 'enough eggs');
const legArt = k => { const a = at(null, () => V.hatchArt(bh, H('base'), G)); a.species = k === 'god' ? 'starlordkek' : k; a.rareHatch = { version: 1, kind: k, block: G }; return a; };
LEG.forEach(k => { let hit = 0; for (let i = 0; i < 4000; i++) { const off = legArt(k), raw = legArt(k), on = at(G, () => V._specialWeird(raw, bh, H(k + i), G)); if (special(on)) { hit++; looksOnly(on, off, k + i); } else ok(J(on) === J(off)); } near(hit, 4000, 'Legend ' + k); });
[['Season finds', ['snowman', 'softreindeer', 'minerat']], ['Ark aliens', ['greypepe', 'starman']]].forEach(([label, L]) => { let hit = 0; for (let i = 0; i < 3000; i++) { const sp = L[i % L.length], id = H(label + i) + ':' + i, off = at(null, () => V._kxArt(bh, id, G, sp)), on = at(G, () => V._kxArt(bh, id, G, sp)); if (special(on)) { hit++; looksOnly(on, off, sp + i); } else ok(J(on) === J(off)); } near(hit, 3000, label); });
{ let hit = 0; for (let i = 0; i < 3000; i++) { const id = H('grind' + i) + ':88001', off = at(null, () => V._grinderSpecialArt(bh, id, G)), on = at(G, () => V._grinderSpecialArt(bh, id, G)); if (special(on)) { hit++; looksOnly(on, off, 'aspie' + i); } else ok(J(on) === J(off)); } near(hit, 3000, "Grinder's Aspie"); }

/* 1 of 1s never roll (Jake Dec 31 2026: "1 of ones dont need it"): Santa Claus is the one found in an egg; the granted ones are checked too */
{ const ones = ['santa', 'yeti', 'sasquatch', 'chupacabra']; let rolled = 0; for (let i = 0; i < 2000; i++) { const id = H('Season finds' + i) + ':' + i; for (const sp of ones) ok(J(at(G, () => V._kxArt(bh, id, G, sp))) === J(at(null, () => V._kxArt(bh, id, G, sp))), sp + ' never hatches weird ' + i); if (special(at(G, () => V._kxArt(bh, id, G, 'snowman')))) rolled++; } ok(rolled > 5, 'the same eggs do roll for a Snowman (' + rolled + ')'); }

/* 3. the art */
const SPS = ['rabbit', 'groyper', 'homer', 'funtrump', 'wizard', 'kek', 'djpepe', 'starlordkek', 'aspie', 'greypepe', 'starman', 'snowman', 'softreindeer', 'minerat'], out = [];
const base = c.PetCore.generate({ blockHash: bh, petId: H('pic'), blockHeight: G });
for (const sp of SPS) { const L = { wizard: 'wizard', kek: 'kek', djpepe: 'djpepe', starlordkek: 'god' }[sp], art0 = Object.assign({}, base, { species: sp, tierIndex: 3, background: 'solid', bgColor: '#2a3a4e', pattern: 'none' }), row = { sp, frames: [] };
  const plainArt = L ? Object.assign({}, art0, { rareHatch: { version: 1, kind: L, block: G } }) : art0; row.frames.push(null);
  for (const kind of V.WEIRD_KINDS) { const art = Object.assign({}, art0, { rareHatch: Object.assign({ version: 1, kind, block: G, origin: 'special' }, L ? { legend: L } : {}, kind === 'wrong-egg' ? { expected: 'doge', actual: sp } : {}) });
    for (let st = 0; st < 6; st++) { const a = R.framesWith(art, st, [], [], 0), b = R.framesWith(plainArt, st, [], [], 0); ok(a.length && a.every(f => f.data.length === 4096), sp + ' ' + kind + ' draws at stage ' + st);
      const same = J(Array.from(R.nativeFrame(a[0]).data)) === J(Array.from(R.nativeFrame(b[0]).data)); if (kind === 'wrong-egg') ok(st ? same : !same, sp + ' wrong egg: ordinary shell, then itself (stage ' + st + ')'); else ok(st ? !same : same, sp + ' ' + kind + ' stage ' + st + (st ? ' looks weird' : ' keeps its own egg'));
      if (kind === 'wrong-egg' && !st) ok(J(Array.from(a[0].data)) === J(Array.from(R.framesWith(Object.assign({}, art0, { species: 'doge' }), 0, [], [], 0)[0].data)), sp + ' wrong egg = a plain Doge egg');
      if (st === (kind === 'wrong-egg' ? 0 : 4)) { const d = R.nativeFrame(a[0]); row.frames.push({ w: d.width || 32, h: d.height || 32, d: Array.from(d.data) }); if (!row.frames[0]) { const e = R.nativeFrame(R.framesWith(plainArt, 4, [], [], 0)[0]); row.frames[0] = { w: 32, h: 32, d: Array.from(e.data) }; } } }
    if (kind === 'tiny') { const d = R.framesWith(art, 4, [], [], 0)[0].data; ok([27, 28, 29, 30, 31].every(x => [0, 1, 2, 3, 4].every(y => d[(y * 32 + x) * 4] === d[0])), sp + ' tiny leaves nothing behind in the corner'); }
    const i = R.rareInfo({ art }); ok(i && i.weird && i.special && !!i.legend === !!L, sp + ' ' + kind + ' label'); if (L) ok(i.label.startsWith((L === 'god' ? 'God' : 'Legend') + ' · '), 'Legend label'); ok(/1 in 776\b|Legend egg/.test(R.rareChip({}, { art })), sp + ' chip'); }
  out.push(row); }
if (process.env.WEIRD_SPECIAL_OUT) fs.writeFileSync(process.env.WEIRD_SPECIAL_OUT, J({ kinds: ['normal'].concat(V.WEIRD_KINDS), rows: out }));
console.log('PASS ' + n + ' checks');
