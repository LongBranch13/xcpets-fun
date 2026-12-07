// Gooby's pair pick (Dec 7 2026, pair-pick-fast): V2Motel.picker keeps the part of V2Rules.breedPicker that doesn't depend on parent A and adds
// the pair checks for each new parent A. This test runs the page's own picker (from js/v2-motel.js) next to the rules' breedPicker on a real
// snapshot and checks that every pet gets the same reason, in the same order, for many parent A picks (cousins, Gods, my pets, others).
// node tools/motel-picker-same-test.js [snap-file]
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { load, snap, run, ROOT } = require('./lib/load-rules.js');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const src = fs.readFileSync(path.join(ROOT, 'js/v2-motel.js'), 'utf8');
const m = /  var PK = \{ w: null, k: '', v: null \};[\s\S]*?\n  function picker\([\s\S]*?\n  var PB = \{ w: null, k: '', v: null \};\n/.exec(src);
ok(!!m, 'picker and its caches load from js/v2-motel.js');
const c = load(), V = c.V2Rules, s = snap(process.argv[2]), tip = s.tip, w = run(c, s, [], tip);
vm.runInContext(m[0] + '\nwindow.__picker = picker;', c);
const picker = c.__picker;

const live = w.pets.filter(p => !p.dead && !p.released && !p.community && p.stage >= 3); // fixture-ok: compared at the snapshot's own tip, no burn waits for a later block
const by = {}; live.forEach(p => { (by[p.owner] = by[p.owner] || []).push(p); });
const me = Object.keys(by).sort((a, b) => by[b].length - by[a].length)[0];
const kids = live.filter(p => p.owner === me && p.parents && p.parents.length === 2).slice(0, 4);
const gods = live.filter(p => p.resurrected).slice(0, 2);
const others = live.filter(p => p.owner !== me).slice(0, 2);
const picks = [null].concat(by[me].slice(0, 3), kids, gods, others).map(p => p == null ? null : String(p.id)).concat(['999999999', String(by[me][0].id)]);
const same = (a, b) => a.length === b.length && a.every((x, i) => x.p === b[i].p && (x.why || null) === (b[i].why || null));
let nWhy = 0;
picks.forEach(sel => {
  const want = V.breedPicker(w, me, tip, sel, null), got = picker(w, me, tip, sel, null);
  nWhy += got.partners.filter(x => x.why && x.why !== want.mine[0]?.why).length;
  ok(same(want.mine, got.mine) && same(want.partners, got.partners), 'parent A ' + (sel || 'none') + ': same mine (' + got.mine.length + ') and dates (' + got.partners.length + ') with the same reasons');
});
const pend = {}; pend[by[me][1].id] = 1;
ok(same(V.breedPicker(w, me, tip, String(by[me][0].id), pend).partners, picker(w, me, tip, String(by[me][0].id), pend).partners), 'a waiting breed burn gives the same reasons');
const kinSeen = picks.some(sel => sel && picker(w, me, tip, sel, null).partners.some(x => /inbreed|kin|parent|sibling/i.test(x.why || '')));
ok(kinSeen || !kids.length, 'the picks include a family (no inbreeding) reason, so the pair checks are really compared');
console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
